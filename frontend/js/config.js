// CloudTemp Mail — frontend config.
// API_BASE is "" because the site calls its own /api/* serverless proxy
// on the same origin (no CORS, no third-party calls from the browser).
window.CLOUDTEMP_CONFIG = {
  API_BASE: "",
  REFRESH_MS: 10000, // auto-refresh inbox every 10 seconds
  STORAGE_KEY: "cloudtemp-inbox-v1",
};
