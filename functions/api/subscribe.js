// Resend stores the list; the blog needs no database. A signup passes Turnstile
// and only mails a signed confirmation link: bots submit strangers' addresses,
// so an address joins the list once its owner confirms.
const LISTS = [
  ['posts', 'RESEND_POSTS_TOPIC_ID', 'new writings', 'escritos nuevos'],
  ['updates', 'RESEND_UPDATES_TOPIC_ID', 'life updates', 'actualizaciones'],
  ['killswitch', 'RESEND_KILLSWITCH_TOPIC_ID', 'one email if I die', 'un correo si me muero'],
]
const CONFIRM_TTL_MS = 7 * 24 * 60 * 60 * 1000
const encoder = new TextEncoder()

const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const fromBase64url = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const hmacKey = (secret) => crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
const joinNames = (names) => names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]
const joinNamesEs = (names) => names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names.at(-1)}` : names[0]
const escapeHtml = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export async function signToken(payload, secret) {
  const body = base64url(encoder.encode(JSON.stringify(payload)))
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(body)))
  return `${body}.${base64url(signature)}`
}

async function readToken(token, secret, now = Date.now()) {
  const [body, signature] = typeof token === 'string' ? token.split('.') : []
  if (!body || !signature) return null
  try {
    if (!await crypto.subtle.verify('HMAC', await hmacKey(secret), fromBase64url(signature), encoder.encode(body))) return null
    const payload = JSON.parse(new TextDecoder().decode(fromBase64url(body)))
    const lists = LISTS.filter(([name]) => payload.lists?.includes(name))
    if (typeof payload.email !== 'string' || !lists.length || !(payload.expires > now)) return null
    return { email: payload.email, lists }
  } catch {
    return null
  }
}

function page(status, title, paragraphs) {
  const body = paragraphs.map((p) => `<p>${p}</p>`).join('')
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><link rel="stylesheet" href="/static/styles.css?v=lang-urls"></head><body><main class="content"><h1>${title}</h1><section class="newsletter">${body}</section></main></body></html>`, {
    status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

const expiredPage = () => page(400, 'Link expired', [
  'This confirmation link is invalid or expired. <a href="/subscribe">Sign up again</a>.',
  'Este enlace no es válido o ha caducado. <a href="/subscribe">Vuelve a suscribirte</a>.',
])

async function passesTurnstile(token, request, secret) {
  if (typeof token !== 'string' || !token) return false
  const form = new URLSearchParams({ secret, response: token })
  const ip = request.headers.get('CF-Connecting-IP')
  if (ip) form.set('remoteip', ip)
  const result = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form, signal: AbortSignal.timeout(10000) })
  return result.ok && (await result.json()).success === true
}

// The link opens a page with a button rather than subscribing on GET, because
// mail scanners open every link they see.
export async function onRequestGet({ request, env }) {
  const token = new URL(request.url).searchParams.get('token')
  if (!env.SUBSCRIBE_SECRET || !await readToken(token, env.SUBSCRIBE_SECRET)) return expiredPage()
  return page(200, 'Confirm your subscription', [
    `<form method="post" action="/api/subscribe"><input type="hidden" name="token" value="${escapeHtml(token)}"><button type="submit">Confirm / Confirmar</button></form>`,
  ])
}

export async function onRequestPost({ request, env }) {
  const json = request.headers.get('Content-Type')?.includes('application/json')
  const reply = (status, ok) => json
    ? Response.json({ ok }, { status, headers: { 'Cache-Control': 'no-store' } })
    : new Response(ok ? 'Check your inbox to confirm. / Revisa tu correo para confirmar.\n' : 'Could not subscribe. Please go back and try again. / No se pudo guardar. Vuelve e inténtalo de nuevo.\n', { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } })
  if (request.headers.get('Origin') !== new URL(request.url).origin) return reply(403, false)
  if (!env.RESEND_API_KEY || !env.SUBSCRIBE_SECRET || !env.TURNSTILE_SECRET_KEY) return reply(503, false)
  try {
    if (Number(request.headers.get('Content-Length')) > 4096) return reply(413, false)
    const body = await request.text()
    if (body.length > 4096) return reply(413, false)
    let data
    try {
      data = json ? JSON.parse(body) : Object.fromEntries(new URLSearchParams(body))
    } catch { return reply(400, false) }
    if (!data || typeof data !== 'object') return reply(400, false)
    if ('token' in data) return confirm(data.token, request, env)
    if (data.website) return reply(200, true)
    const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : ''
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(400, false)
    const lists = LISTS.filter(([name]) => data[name] === 'yes')
    if (!lists.length) return reply(400, false)
    if (!env.RESEND_SEGMENT_ID || lists.some(([, key]) => !env[key])) return reply(503, false)
    if (!await passesTurnstile(data['cf-turnstile-response'], request, env.TURNSTILE_SECRET_KEY)) return reply(403, false)

    const names = lists.map(([name]) => name)
    const token = await signToken({ email, lists: names, expires: Date.now() + CONFIRM_TTL_MS }, env.SUBSCRIBE_SECRET)
    const link = `${new URL(request.url).origin}/api/subscribe?token=${token}`
    const what = joinNames(lists.map(([, , en]) => en))
    const whatEs = joinNamesEs(lists.map(([, , , es]) => es))
    const digest = await crypto.subtle.digest('SHA-256', encoder.encode(`${email}:${names.join(',')}`))
    const sent = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      // Repeated signups within a day reuse the key, so an address gets one confirmation.
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `confirm:${base64url(new Uint8Array(digest))}` },
      body: JSON.stringify({
        from: env.NEWSLETTER_FROM || 'blog.m19182.dev <writings@m19182.dev>',
        to: [email],
        subject: 'Confirm your subscription',
        html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;background:#e9e7e1;color:#2b2926;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 20px;"><table role="presentation" width="100%" style="max-width:600px;font-family:Geist,-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:17px;line-height:1.65;"><tr><td><p style="margin:0 0 32px;font-size:13px;color:#6a655c;">blog.m19182.dev</p><h1 style="font-size:30px;line-height:1.2;">Confirm your subscription</h1><p>Someone asked to send ${what} to this address. <a href="${link}" style="color:#505050;text-decoration:underline;">Confirm</a> if it was you; otherwise ignore this email and nothing more will arrive.</p><p>Alguien pidió recibir ${whatEs} en esta dirección. <a href="${link}" style="color:#505050;text-decoration:underline;">Confirma</a> si fuiste tú; si no, ignora este correo y no llegará nada más.</p></td></tr></table></td></tr></table></body></html>`,
        text: `Someone asked to send ${what} to this address. Confirm if it was you: ${link}\nOtherwise ignore this email and nothing more will arrive.\n\nAlguien pidió recibir ${whatEs} en esta dirección. Confirma si fuiste tú: ${link}\nSi no, ignora este correo y no llegará nada más.`,
      }),
      signal: AbortSignal.timeout(10000),
    })
    return reply(sent.ok ? 200 : 502, sent.ok)
  } catch {
    return reply(502, false)
  }
}

async function confirm(token, request, env) {
  const signup = await readToken(token, env.SUBSCRIBE_SECRET)
  if (!signup) return expiredPage()
  if (!env.RESEND_SEGMENT_ID || signup.lists.some(([, key]) => !env[key])) return page(503, 'Not available', ['Signups are not set up right now. / Las suscripciones no están disponibles ahora.'])
  const result = await fetch('https://api.resend.com/contacts', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    // Omit unsubscribed so a repeated signup cannot undo an unsubscribe.
    body: JSON.stringify({ email: signup.email, segments: [{ id: env.RESEND_SEGMENT_ID }], topics: signup.lists.map(([, key]) => ({ id: env[key], subscription: 'opt_in' })) }),
    signal: AbortSignal.timeout(10000),
  })
  if (!result.ok) return page(502, 'Something failed', ['Please open the link again later. / Vuelve a abrir el enlace más tarde.'])
  const names = signup.lists.map(([name]) => name)
  const reading = [
    names.includes('posts') && '<a href="/writings">Past writings / Escritos anteriores</a>',
    names.includes('updates') && '<a href="/updates">Previous life updates / Actualizaciones anteriores</a>',
  ].filter(Boolean)
  return page(200, "You're subscribed", [
    `You'll receive ${joinNames(signup.lists.map(([, , en]) => en))}. / Recibirás ${joinNamesEs(signup.lists.map(([, , , es]) => es))}.`,
    ...reading,
  ])
}
