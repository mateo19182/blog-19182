;(function () {
  const form = document.querySelector('.newsletter form')
  if (!form) return
  const LISTS = ['posts', 'updates', 'killswitch']
  // ?posts=0, ?updates=1, ?killswitch=1 preselect the lists.
  const params = new URLSearchParams(location.search)
  for (const name of LISTS) if (params.has(name)) form.elements[name].checked = params.get(name) === '1'
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const button = form.querySelector('button')
    const status = form.querySelector('[role="status"]')
    const es = document.documentElement.lang === 'es'
    const check = form.elements['cf-turnstile-response']?.value
    if (!check) {
      status.textContent = es ? 'Un momento, comprobando que no eres un bot…' : 'One moment, checking you are not a bot…'
      return
    }
    const data = { email: form.elements.email.value, website: form.elements.website.value, 'cf-turnstile-response': check }
    for (const name of LISTS) data[name] = form.elements[name].checked ? 'yes' : 'no'
    if (!LISTS.some((name) => data[name] === 'yes')) {
      status.textContent = es ? 'Elige al menos una lista.' : 'Pick at least one list.'
      return
    }
    button.disabled = true
    status.textContent = ''
    try {
      const response = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (!response.ok) throw new Error('Signup failed')
      status.textContent = es ? 'Revisa tu correo y abre el enlace para confirmar.' : 'Check your inbox and open the link to confirm.'
      form.elements.email.value = ''
    } catch {
      status.textContent = es ? 'No se pudo guardar. Inténtalo de nuevo más tarde.' : 'Could not subscribe. Please try again later.'
    } finally {
      // A Turnstile token works once.
      window.turnstile?.reset()
      button.disabled = false
    }
  })
})()
