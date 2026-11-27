// GET /api/message?id=<message id>&token=<guest token> — read one message.
// Proxies GET https://tempmail.cloud/api/messages/{id} with the guest
// token as a Bearer token. Response is the message object, including
// text, html and otp when present.
//
// NOTE: this lives at /api/message (query param) instead of
// /api/messages/[id], because Vercel would not serve the dynamic
// [id].js route when api/messages.js also exists — requests to
// /api/messages/<id> returned Vercel 404 NOT_FOUND.
const { tmcFetch, sendJson, sendError, onlyMethod } = require("./_lib/tmc");

module.exports = async (req, res) => {
  if (!onlyMethod(req, res, "GET")) return;
  const token = req.query && req.query.token;
  const id = (req.query && (req.query.id || req.query.messageId)) || "";
  if (!token) return sendError(res, 400, "Missing ?token= query parameter.");
  if (!id) return sendError(res, 400, "Missing message id.");
  try {
    const { status, ok, data } = await tmcFetch(`/api/messages/${encodeURIComponent(id)}`, { token });
    if (!ok) {
      if (status === 404) return sendError(res, 404, "Message not found.");
      return sendError(res, status === 401 || status === 403 ? 401 : 502, "Inbox token is invalid or expired.");
    }
    sendJson(res, 200, data.message || data);
  } catch (e) {
    sendError(res, 502, `Could not reach TempMail Cloud: ${e.message}`);
  }
};
