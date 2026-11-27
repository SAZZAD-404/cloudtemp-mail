// GET /api/messages?token=<guest token> — list messages in an inbox.
// Proxies GET https://tempmail.cloud/api/messages with the guest token as
// a Bearer token. Response: { messages: [...] } (empty array when none).
// The token is passed per request and never logged or stored server-side.
const { tmcFetch, sendJson, sendError, onlyMethod } = require("./_lib/tmc");

module.exports = async (req, res) => {
  if (!onlyMethod(req, res, "GET")) return;
  const token = req.query && req.query.token;
  if (!token) return sendError(res, 400, "Missing ?token= query parameter.");
  try {
    const { status, ok, data } = await tmcFetch("/api/messages", { token });
    if (!ok) {
      return sendError(res, status === 401 || status === 403 ? 401 : 502, "Inbox token is invalid or expired.");
    }
    sendJson(res, 200, { messages: data.messages || [] });
  } catch (e) {
    sendError(res, 502, `Could not reach TempMail Cloud: ${e.message}`);
  }
};
