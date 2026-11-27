// GET /api/domains — live receiving-domain list from TempMail Cloud.
// Proxies GET https://tempmail.cloud/api/config and returns only the
// active domains, so the frontend dropdown is always up to date.
// Response: { domains: [{ id, domain, primary }], count }
const { tmcFetch, sendJson, sendError, onlyMethod } = require("./_lib/tmc");

module.exports = async (req, res) => {
  if (!onlyMethod(req, res, "GET")) return;
  try {
    const { status, ok, data } = await tmcFetch("/api/config");
    if (!ok) return sendError(res, 502, `TempMail Cloud returned ${status}.`);
    const domains = (data.domains || data || [])
      .filter((d) => d.active !== false)
      .map((d) => ({ id: d.id, domain: d.domain, primary: !!d.primary }));
    sendJson(res, 200, { domains, count: domains.length });
  } catch (e) {
    sendError(res, 502, `Could not reach TempMail Cloud: ${e.message}`);
  }
};
