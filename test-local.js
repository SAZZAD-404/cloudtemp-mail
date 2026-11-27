// Local verification for the CloudTemp Mail api handlers.
// Loads each handler with mock req/res objects and calls the REAL
// TempMail Cloud API. Prints only statuses/counts — never tokens or
// passwords. Run: node test-local.js
const domains = require("./api/domains");
const mailboxes = require("./api/mailboxes");
const messages = require("./api/messages");
const messageById = require("./api/messages/[id]");

function mockReq(method, query = {}, body = undefined) {
  return { method, query, body };
}
function mockRes() {
  const res = { statusCode: 200, headers: {}, body: null };
  res.status = (c) => { res.statusCode = c; return res; };
  res.setHeader = (k, v) => { res.headers[k] = v; return res; };
  res.json = (o) => { res.body = o; return res; };
  return res;
}

(async () => {
  const results = [];
  const check = (name, ok, detail) => {
    results.push({ name, ok, detail });
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${detail}`);
  };

  // 1. GET /api/domains
  let res = mockRes();
  await domains(mockReq("GET"), res);
  const domainCount = res.body && res.body.domains ? res.body.domains.length : 0;
  const hasPrimary = res.body && res.body.domains && res.body.domains.some((d) => d.domain === "tempmail.cloud");
  check("GET /api/domains", res.statusCode === 200 && domainCount > 0 && hasPrimary,
    `status=${res.statusCode} domains=${domainCount} primary=tempmail.cloud:${hasPrimary}`);

  // 2. POST /api/mailboxes {} — random guest mailbox (throwaway, empty)
  res = mockRes();
  await mailboxes(mockReq("POST", {}, {}), res);
  const email = res.body && res.body.mailbox && res.body.mailbox.email;
  const token = res.body && res.body.token;
  check("POST /api/mailboxes (random)", res.statusCode === 200 && !!email && !!token,
    `status=${res.statusCode} email_domain=${email ? email.split("@")[1] : "none"} token_present=${!!token}`);

  // 3. GET /api/messages?token=... — fresh inbox should be empty
  res = mockRes();
  await messages(mockReq("GET", { token }), res);
  const msgCount = res.body && Array.isArray(res.body.messages) ? res.body.messages.length : -1;
  check("GET /api/messages (fresh inbox)", res.statusCode === 200 && msgCount === 0,
    `status=${res.statusCode} messages=${msgCount}`);

  // 4. GET /api/messages/{id}?token=... with a fake id — expect 404 from TempMail Cloud
  res = mockRes();
  await messageById(mockReq("GET", { token, id: "nonexistent123" }), res);
  check("GET /api/messages/nonexistent123 (404 path)", res.statusCode === 404,
    `status=${res.statusCode} error=${res.body && res.body.error ? "present" : "missing"}`);

  // 5. GET /api/messages without token — expect 400 from our handler
  res = mockRes();
  await messages(mockReq("GET", {}), res);
  check("GET /api/messages without token (400)", res.statusCode === 400,
    `status=${res.statusCode}`);

  // 6. POST /api/mailboxes with a weak password — expect 400 from our handler
  res = mockRes();
  await mailboxes(mockReq("POST", {}, { localPart: "x", domain: "tempmail.cloud", password: "short" }), res);
  check("POST /api/mailboxes weak password (400)", res.statusCode === 400,
    `status=${res.statusCode}`);

  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed.`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error("HARNESS ERROR", e.message); process.exit(1); });
