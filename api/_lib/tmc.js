// Shared TempMail Cloud proxy helpers (Vercel serverless, no npm deps).
//
// Why a proxy exists at all:
//  * tempmail.cloud sends no CORS headers, so a browser page on another
//    origin cannot call its API directly.
//  * Its guest API rejects plain server requests with 403
//    {"code":"browser_required"} unless the request looks like a browser:
//    a browser User-Agent, Referer/Origin https://tempmail.cloud/, and the
//    `tm_browser` cookie the homepage sets. The flow below reproduces that:
//    GET the homepage once, keep its tm_browser cookie, then call the API
//    with the same cookie + browser headers.
//  * Tokens are never logged and never stored server-side. The proxy is
//    stateless: each request fetches a fresh cookie (cheap, one extra GET).

const BASE = "https://tempmail.cloud";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

function browserHeaders(extra = {}) {
  return {
    "User-Agent": UA,
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
    Referer: BASE + "/",
    Origin: BASE,
    ...extra,
  };
}

// Fetch the homepage and return the tm_browser cookie value (or "").
async function getBrowserCookie() {
  try {
    const res = await fetch(BASE + "/", { headers: browserHeaders() });
    // Node's fetch Headers.get("set-cookie") returns null; use getSetCookie().
    const raw = typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [res.headers.get("set-cookie") || ""];
    const joined = raw.join("; ");
    const m = joined.match(/tm_browser=([^;]+)/);
    return m ? `tm_browser=${m[1]}` : "";
  } catch {
    return "";
  }
}

// Call a TempMail Cloud API path with browser headers + a fresh cookie.
// `opts` may carry method / body / token (Bearer).
// Retries once on network errors / 5xx: mailbox creation is intermittently
// refused or dropped from this VM's egress proxy (verified: the same call
// succeeds via curl and on retry).
async function tmcFetch(path, opts = {}) {
  const cookie = await getBrowserCookie();
  const headers = browserHeaders({
    ...(cookie ? { Cookie: cookie } : {}),
    ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    ...(opts.body ? { "Content-Type": "application/json" } : {}),
  });
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(BASE + path, {
        method: opts.method || "GET",
        headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      });
      const text = await res.text();
      let data = null;
      try {
        data = JSON.parse(text);
      } catch {
        data = { raw: text };
      }
      if (res.status >= 500 && attempt < 2) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
        continue;
      }
      return { status: res.status, ok: res.ok, data };
    } catch (e) {
      lastErr = e;
      if (attempt < 2) await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  throw lastErr || new Error("fetch failed");
}

// Vercel handler helpers.
function sendJson(res, status, obj) {
  res.status(status).setHeader("Content-Type", "application/json");
  res.json(obj);
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

function onlyMethod(req, res, method) {
  if (req.method !== method) {
    res.setHeader("Allow", method);
    sendError(res, 405, `Method not allowed. Use ${method}.`);
    return false;
  }
  return true;
}

module.exports = { BASE, tmcFetch, getBrowserCookie, sendJson, sendError, onlyMethod };
