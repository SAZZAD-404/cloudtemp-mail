// POST /api/mailboxes — create a guest mailbox on TempMail Cloud.
// Body: {} for a random address, or
//   { localPart, domain, password } for a custom one.
//   Password rule (enforced by TempMail Cloud): >= 12 chars, with an
//   upper-case, a lower-case, a digit and a special character.
// Response: { mailbox: { email, ... }, password, token }
// The token is returned to the browser once; it is stored in the visitor's
// own localStorage and never logged or stored server-side.
const { tmcFetch, sendJson, sendError, onlyMethod } = require("./_lib/tmc");

function passwordOk(pw) {
  return (
    typeof pw === "string" &&
    pw.length >= 12 &&
    /[A-Z]/.test(pw) &&
    /[a-z]/.test(pw) &&
    /[0-9]/.test(pw) &&
    /[^A-Za-z0-9]/.test(pw)
  );
}

module.exports = async (req, res) => {
  if (!onlyMethod(req, res, "POST")) return;
  try {
    const body = req.body || {};
    const isCustom = body.localPart || body.domain || body.password;
    if (isCustom) {
      if (!body.localPart || !body.domain) {
        return sendError(res, 400, "Custom mailbox needs localPart and domain.");
      }
      if (!passwordOk(body.password)) {
        return sendError(
          res,
          400,
          "Password must be at least 12 characters with upper-case, lower-case, a number and a special character."
        );
      }
    }
    const { status, ok, data } = await tmcFetch("/api/mailboxes", {
      method: "POST",
      body: isCustom
        ? { localPart: body.localPart, domain: body.domain, password: body.password }
        : {},
    });
    if (!ok) {
      const msg =
        (data && (data.message || data.error || data.code)) || `TempMail Cloud returned ${status}.`;
      return sendError(res, status === 400 ? 400 : 502, String(msg));
    }
    sendJson(res, 200, data);
  } catch (e) {
    sendError(res, 502, `Could not reach TempMail Cloud: ${e.message}`);
  }
};
