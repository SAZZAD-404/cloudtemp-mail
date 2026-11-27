# CloudTemp Mail

A new, separate Temp Mail website that uses **TempMail Cloud's guest API**
as its mail source. It is **not** Stella's own Temp Mail (Cloudflare Worker,
her 5 domains) — that project is untouched. This site creates inboxes on
TempMail Cloud's domains and reads them as JSON.

Live site: *not deployed yet* — see Deploy below.

## Architecture

```
frontend/            static site (index.html, css/style.css, js/config.js, js/app.js)
  index.html         inbox UI: address, domain dropdown, custom address, message list/viewer, OTP highlight
  js/app.js          calls only this site's own /api/* proxy (same origin)
api/                 Vercel serverless functions (Node fetch, no npm deps)
  _lib/tmc.js        shared helpers: browser headers + tm_browser cookie flow
  domains.js         GET  /api/domains            -> GET tempmail.cloud/api/config
  mailboxes.js       POST /api/mailboxes          -> POST tempmail.cloud/api/mailboxes
  messages.js        GET  /api/messages?token=.. -> GET tempmail.cloud/api/messages
  messages/[id].js   GET  /api/messages/{id}?token=.. -> GET tempmail.cloud/api/messages/{id}
vercel.json          /api/* -> functions; everything else -> frontend/
```

## Why a proxy is required

Direct browser calls to TempMail Cloud fail for two reasons, both verified
live on 2026-11-28:

1. **No CORS headers** — a page on another origin cannot call
   `tempmail.cloud/api/*` from the browser at all.
2. **`browser_required` 403** — plain server requests are rejected with
   `{"code":"browser_required"}`. The request must look like a browser:
   a browser User-Agent, `Referer`/`Origin: https://tempmail.cloud/`, and
   the `tm_browser` cookie the homepage sets.

The proxy (`api/_lib/tmc.js`) reproduces that flow server-side: it GETs
`https://tempmail.cloud/` once to obtain the `tm_browser` cookie, then
calls the API with the cookie + browser headers. Each proxy request is
stateless and fetches a fresh cookie.

## TempMail Cloud guest API (verified live 2026-11-28)

| Call | Result |
| ---- | ------ |
| `GET /api/config` | `{ domains: [{ id, domain, active, primary }] }` — 43 active domains, primary `tempmail.cloud` |
| `POST /api/mailboxes` `{}` | Random guest mailbox, 201 `{ mailbox: { email }, password, token }` |
| `POST /api/mailboxes` `{ localPart, domain, password }` | Custom mailbox. Password: >= 12 chars, upper + lower + number + special |
| `GET /api/messages` + `Authorization: Bearer <token>` | `{ messages: [] }` |
| `GET /api/messages/{id}` + Bearer token | One message, incl. `text`, `html`, `otp` |

Notes / limits:
- Receive-only: inboxes cannot send or reply.
- The guest token is the only secret. It is returned once to the visitor's
  browser and kept in **their own localStorage**; the proxy never logs it
  and never stores it server-side. Do not commit tokens/passwords to files.
- TempMail Cloud's own official receiving API is **temporarily paused**
  (no new keys, no restart date) — this site uses the guest frontend API
  instead, which needs no account or key.
- If TempMail Cloud changes its guest API, the proxy must be updated by
  hand; there is no browser-based self-heal on this VM.
- Mailboxes created here live on TempMail Cloud's domains, not on
  Stella's domains.

## Local test

```sh
node test-local.js
```

The script loads each handler with mock req/res objects and calls the real
TempMail Cloud API (cookie flow, create a random mailbox, list its empty
messages, read a fake id for the 404 path). It prints only statuses and
counts — never tokens or passwords. Test mailboxes are throwaway and empty.

## Deploy (Vercel)

```sh
vercel deploy        # or import the repo in the Vercel dashboard
```

No environment variables and no build step are needed. The frontend is
static; the four functions in `api/` deploy as serverless functions.
Alternatively set the project Root Directory to `frontend/` and keep
`api/` at the project root — the `vercel.json` rewrites cover the
default layout instead.
