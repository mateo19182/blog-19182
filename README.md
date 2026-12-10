# blog-19182

Mateo's personal blog — [blog.m19182.dev](https://blog.m19182.dev).

A small, dependency-light static site generator (no framework). Markdown in,
HTML out. Clean and minimal: black/white in light mode, dark-green/black in dark.

## Stack

- `build.mjs` — the generator. Reads `content/`, renders `public/`.
- `lib/` — markdown pipeline (markdown-it + wikilinks + KaTeX + Shiki),
  HTML templates, OG-image rendering (satori + resvg), RSS/sitemap.
- `assets/` — `styles.css`, fonts, and what gets copied to `/static`.
- `scripts/` — client JS: theme toggle, site search, link-archive filter, sand-garden easter egg.
- `content/` — the markdown vault (Obsidian-style `[[wikilinks]]`, frontmatter, tags).
- `functions/_middleware.ts` — Cloudflare Pages markdown content-negotiation.

## Develop

```sh
npm install
npm run build        # -> public/
npm run serve        # build + serve at http://localhost:8080
```

## Features

- Writings index + per-tag browsing, Now / Projects / Things-I-Like / Home pages.
- Link archive (~2,600 links) with a live search + category filter.
- Site search: `build.mjs` indexes writings plus Now, Projects and Things I like
  with [Pagefind](https://pagefind.app/) into `public/pagefind/` at the end of every
  build. Each language of a page is its own record (one shared index), so results
  show the text that matched and link to that language's URL. The
  header button, `/` or Ctrl/Cmd-K opens `scripts/search.js`, which loads the
  index on first use.
- Per-page OpenGraph images, RSS (`/index.xml`), `sitemap.xml`, `robots.txt`.
- A raw `.md` copy of every page, served to clients sending `Accept: text/markdown`
  via the Cloudflare Pages middleware
  ([markdown negotiation](https://isitagentready.com/.well-known/agent-skills/markdown-negotiation/)).
- English/Spanish versions. Add a Spanish version of a page as a sibling
  `foo.es.md` (its frontmatter `title` is used). Each language is its own page: the
  original at its URL, the translation under `/es/` (or `/en/` for a Spanish
  original), with `hreflang` links between them; the header and footer toggles
  link to the other one, and links between pages stay in the reader's language.
  Pages without an `.es.md` use the language set in frontmatter, or English by
  default.
- For a Spanish-only page, set `lang: es` in its frontmatter. Its language toggle
  stays disabled until a translation is added.
- Set `unlisted: true` to serve a writing at its URL without adding it to the
  writings index, tags, RSS, or sitemap. The HTML includes a `noindex` meta tag.
- Writings frontmatter: `title`, `date`, `tags` (topical, 1–3 per post), and a
  one-line `summary` shown under the title in the writings list (also the fallback
  meta/RSS description). A translation file may carry its own `summary`.
- Set `draft: true` to leave a writing, page or life update out of the site
  entirely (no page, listing, feed, sitemap, search or newsletter; links to it
  stay plain text). The repository is public, so drafts are still readable on
  GitHub, and their images in `content/data/` are deployed. Removing the flag
  publishes it.
- Projects live in `content/projects.yml` (`title`, `title_es`, `url`, `date`,
  `desc`, `desc_es` as inline Markdown, `hidden: true` to keep an entry off the page).
  `projects.md` / `projects.es.md` only hold the page frontmatter.
- Footer sand-garden easter egg (fill the canvas to win).
- Self-hosted Umami analytics.

## Web editor

`/edit` is a browser editor for `content/`, behind Cloudflare Access. It lists
writings (with their translations), pages, life updates and `projects.yml`;
edits Markdown in CodeMirror with a form for the front matter; and previews
with the site's own markdown pipeline and templates (`lib/page.mjs`, shared with
the build), minus syntax highlighting and "Linked from". It checks the rules in
`AGENTS.md` (`lib/content.mjs`) before saving. A spell checker (`editor/spell.js`, Hunspell
British English and Spanish via nspell; Spanish text also accepts English words)
underlines typos outside code, URLs and maths; right-click (or tap, on a touch
screen) a word for suggestions or to add it to the browser's personal dictionary. The file list and the preview
can be hidden (☰, Vista previa / Alt-P), and Foco (Alt-Z, Esc to leave) leaves only the
text, dimming all but the current paragraph. On a phone the editor and preview take
turns (Vista / Editar), each opening at the paragraph the other showed; the
formatting bar sits above the keyboard and the less used actions are under ⋯.
Adding `/edit` to any page's URL on the site (`/writings/Some-post/edit`) opens
its file in the editor; `functions/_middleware.ts` redirects it. Edits autosave in the browser
(IndexedDB) until saved. Saving shows a diff and makes one commit with every
changed file and pasted image (WebP, ≤2000 px; project thumbnails cropped to
16:10).

Saves go to `main`. New posts start as drafts: `draft: true` keeps them off the
site entirely (links to them from published pages stay plain text, and a project
card linking to one is hidden), while `/edit` shows them to you, full page with
"Página completa". Unticking "Borrador" publishes. The link archive, regenerated
weekly, is read-only.

- `editor/` is the client, bundled by esbuild into `public/edit/` on every build.
- `functions/api/edit/[[path]].js` → `lib/edit-api.mjs` reads and commits
  through the GitHub API. It verifies the `Cf-Access-Jwt-Assertion` JWT
  (signature, audience, issuer, expiry, email) itself, and refuses to overwrite
  a file changed on `main` since it was opened.
- Pages production variables: `GITHUB_TOKEN` (secret; fine-grained token, this
  repository only, Contents read/write), `ACCESS_TEAM_DOMAIN`
  (`m19182.cloudflareaccess.com`), `ACCESS_AUD` (the Access application's
  audience tag) and `EDITOR_EMAIL`.
- The Access application "blog editor" protects `/edit` and `/api/edit` on
  the custom domain and on `blog-19182.pages.dev`. Branch preview deployments
  are turned off.

Locally: `npm run build`, then `npx wrangler pages dev public` with
`GITHUB_TOKEN`, `EDIT_DEV_EMAIL=you@localhost` and `EDIT_BRANCH=<throwaway
branch>` in `.dev.vars` (the Access check is skipped only on localhost when
`EDIT_DEV_EMAIL` is set). Saves are real commits. `npm test` runs all tests.

## Deploy

Cloudflare Pages (git integration):

- Build command: `npm run build`
- Output directory: `public`
- `functions/` is picked up automatically for the markdown-negotiation middleware.

## Newsletter

A small English/Spanish signup form lives at `/subscribe`, linked as Email next
to RSS. It has three lists, each a Resend topic: blog posts (checked by
default), life updates, and a one-time email from
[posthumail](https://github.com/mateo19182/posthumail) if I die.
`?posts=0`, `?updates=1` and `?killswitch=1` preselect them.
Bots submit strangers' addresses to open signup forms, so
`functions/api/subscribe.js` checks the form's Cloudflare Turnstile token
(widget "blog newsletter", its site key in `lib/templates.mjs`) and only emails a
signed confirmation link, valid for 7 days. The link opens a page with a confirm
button, because mail scanners open links; the button adds the email to the one
subscribers segment and opts it in to the chosen topics. Every broadcast names its topic, so the unsubscribe
link only drops that list. Resend stores the subscribers and hosts the
unsubscribe page. There is no
database or additional npm dependency.

To activate it:

1. In Resend, verify your sending domain, create one segment for subscribers,
   three private `opt_out` topics (blog posts, life updates, killswitch), and a
   full-access API key for contacts and broadcasts.
2. In Cloudflare Pages **production** settings, set `RESEND_API_KEY` as a secret,
   `RESEND_SEGMENT_ID` to the segment's ID, and `RESEND_POSTS_TOPIC_ID`,
   `RESEND_UPDATES_TOPIC_ID` and `RESEND_KILLSWITCH_TOPIC_ID`, plus the secrets
   `TURNSTILE_SECRET_KEY` (the widget's) and `SUBSCRIBE_SECRET` (any random
   string; changing it voids pending confirmation links), then redeploy.
   You can also set `NEWSLETTER_FROM` to customize the sender.
3. In GitHub Actions settings, add the secret `RESEND_API_KEY` and the variables
   `RESEND_SEGMENT_ID`, `RESEND_POSTS_TOPIC_ID` and `NEWSLETTER_FROM`, for example
   `blog.m19182.dev <writings@m19182.dev>` using your verified domain. Set the repository
   variable `NEWSLETTER_ENABLED` to `true` when ready to send.

On pushes to `main` that change writings, the newsletter action compares
published URLs against the commit before the push. It sends each new writing's
title, summary and link after the public `newsletter.json` manifest shows the
post is live. Edits, translations, and unlisted posts don't send mail. Making an
unlisted post public does. Renaming a post announces it again. Enabling the action does not send the archive.

The action reuses an existing Resend draft on retry and skips broadcasts already
sent or queued. Keep these broadcasts in Resend so retries retain that history.
If deployment or Resend fails, rerun the failed workflow in GitHub Actions.
Emails are English-only and include the title and first five paragraphs, then
a continue-reading link and an unsubscribe link. Spanish originals use their
English translation. The HTML uses the website's warm background, dark text
and understated links, with system font fallbacks for email clients.
Repeated signups don't reset an existing unsubscribe.

Life updates live here, in Spanish. Each is `content/updates/<yyyy-mm>.md`
(`title`, `date`, short body) with an optional English translation
`<yyyy-mm>.en.md` (`title` and body). The build turns them into one `/updates`
page, newest first, linked from a small line at the bottom of the Now page.
They don't trigger the newsletter action. On the 1st of each month
`.github/workflows/monthly-reminder.yml` opens an issue to update the Now table
and write one. posthumail emails an update to its segment with
`bun cli update send <yyyy-mm>`.

Preview what a push would announce without sending any email:

```sh
npm run build
NEWSLETTER_BEFORE=<commit-before-your-post> npm run newsletter:preview
npm run test:newsletter
```

The normal local server serves static files only. To test the signup endpoint
locally, run `npx wrangler pages dev public` with the Pages variables above in
an untracked `.dev.vars` file. Use a separate test segment and topics.

API references: [contacts](https://resend.com/docs/api-reference/contacts/create-contact)
and [broadcasts](https://resend.com/docs/api-reference/broadcasts/create-broadcast).

## License

Content & code released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
