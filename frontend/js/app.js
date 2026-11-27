// CloudTemp Mail — frontend.
// Talks only to this site's own /api/* proxy (same origin). The proxy
// forwards to TempMail Cloud with browser headers + tm_browser cookie,
// because direct browser calls fail (no CORS, browser_required 403).
// Inbox credentials (email, password, token) live only in the visitor's
// own localStorage; they are never sent anywhere except the proxy.
const cfg = window.CLOUDTEMP_CONFIG;
const $ = (id) => document.getElementById(id);

let inbox = null; // { email, password, token, createdAt }
let timer = null;
let seenIds = new Set();

function api(path, opts) {
  return fetch(`${cfg.API_BASE}/api${path}`, opts).then(async (res) => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `API ${res.status}`);
    return data;
  });
}

function saveInbox() {
  if (inbox) localStorage.setItem(cfg.STORAGE_KEY, JSON.stringify(inbox));
}
function loadInbox() {
  try {
    const raw = localStorage.getItem(cfg.STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setStatus(msg) { $("status").textContent = msg; }

async function loadDomains(selected) {
  try {
    const data = await api("/domains");
    const sel = $("domainSelect");
    sel.innerHTML = "";
    data.domains.forEach((d) => {
      const opt = document.createElement("option");
      opt.value = d.domain;
      opt.textContent = d.primary ? `${d.domain} (primary)` : d.domain;
      sel.appendChild(opt);
    });
    if (selected && data.domains.some((d) => d.domain === selected)) sel.value = selected;
    return data.domains;
  } catch (e) {
    setStatus(`Could not load domains: ${e.message}. Retrying…`);
    return [];
  }
}

function showInbox() {
  $("address").value = inbox ? inbox.email : "";
  $("expiry").textContent = inbox
    ? `Created ${new Date(inbox.createdAt).toLocaleString()}. Save the address and password to reopen this inbox later.`
    : "";
}

async function createInbox(custom) {
  setStatus("Creating your inbox…");
  try {
    const body = custom
      ? { localPart: custom.localPart, domain: custom.domain, password: custom.password }
      : {};
    const data = await api("/mailboxes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const email = data.mailbox && data.mailbox.email;
    if (!email || !data.token) throw new Error("TempMail Cloud did not return an inbox.");
    inbox = { email, password: data.password || (custom && custom.password) || "", token: data.token, createdAt: Date.now() };
    seenIds = new Set();
    saveInbox();
    showInbox();
    setStatus("Inbox ready. Waiting for mail…");
    fetchMessages();
  } catch (e) {
    setStatus(`Could not create an inbox: ${e.message}`);
  }
}

function extractOtp(m) {
  if (m.otp) return String(m.otp);
  const text = [m.subject, m.text, m.snippet].filter(Boolean).join(" ");
  const found = text.match(/\b(\d{4,8})\b/);
  return found ? found[1] : "";
}

function renderMessages(messages) {
  $("msgCount").textContent = String(messages.length);
  $("emptyState").style.display = messages.length ? "none" : "block";
  const list = $("msgList");
  list.innerHTML = "";
  messages.forEach((m) => {
    const li = document.createElement("li");
    const subj = document.createElement("div");
    subj.className = "subj";
    subj.textContent = m.subject || "(no subject)";
    const meta = document.createElement("div");
    meta.className = "meta";
    const from = m.from || m.sender || "unknown";
    const when = m.createdAt || m.date ? new Date(m.createdAt || m.date).toLocaleString() : "";
    meta.textContent = `${from} · ${when}`;
    li.append(subj, meta);
    const otp = extractOtp(m);
    if (otp) {
      const tag = document.createElement("span");
      tag.className = "otp-tag";
      tag.textContent = `OTP: ${otp}`;
      li.appendChild(tag);
    }
    li.onclick = () => openMessage(m.id || m._id);
    list.appendChild(li);
  });
}

async function fetchMessages() {
  if (!inbox) return;
  try {
    const data = await api(`/messages?token=${encodeURIComponent(inbox.token)}`);
    const messages = data.messages || [];
    renderMessages(messages);
    const fresh = messages.filter((m) => !seenIds.has(m.id || m._id));
    fresh.forEach((m) => seenIds.add(m.id || m._id));
    setStatus(messages.length ? `${messages.length} message(s)` : "Waiting for mail…");
  } catch (e) {
    setStatus(`Could not reach the inbox: ${e.message}. Retrying…`);
  }
}

async function openMessage(id) {
  if (!inbox || !id) return;
  try {
    const m = await api(`/message?id=${encodeURIComponent(id)}&token=${encodeURIComponent(inbox.token)}`);
    $("viewer").classList.remove("hidden");
    $("viewSubject").textContent = m.subject || "(no subject)";
    $("viewFrom").textContent = m.from || m.sender || "unknown";
    $("viewDate").textContent = m.createdAt || m.date ? new Date(m.createdAt || m.date).toLocaleString() : "";
    const otp = extractOtp(m);
    if (otp) {
      $("otpBox").classList.remove("hidden");
      $("otpCode").textContent = otp;
    } else {
      $("otpBox").classList.add("hidden");
    }
    const body = $("viewBody");
    body.innerHTML = "";
    if (m.html) {
      // Sandboxed iframe so scripts in mail cannot run on this page.
      const frame = document.createElement("iframe");
      frame.setAttribute("sandbox", "");
      body.appendChild(frame);
      frame.srcdoc = m.html;
    } else {
      body.textContent = m.text || m.body || "(empty message)";
    }
    window.scrollTo({ top: $("viewer").offsetTop, behavior: "smooth" });
  } catch (e) {
    setStatus(`Could not open the message: ${e.message}`);
  }
}

$("copyBtn").onclick = async () => {
  if (!inbox) return;
  try { await navigator.clipboard.writeText(inbox.email); setStatus("Copied!"); }
  catch { $("address").select(); document.execCommand("copy"); }
};
$("copyOtpBtn").onclick = async () => {
  try { await navigator.clipboard.writeText($("otpCode").textContent); setStatus("Code copied!"); } catch {}
};
$("refreshBtn").onclick = fetchMessages;
$("newBtn").onclick = () => createInbox(null);
$("domainSelect").onchange = () => {};
$("deleteBtn").onclick = () => {
  // Local only: TempMail Cloud has no guest-delete call wired here.
  localStorage.removeItem(cfg.STORAGE_KEY);
  inbox = null;
  seenIds = new Set();
  $("viewer").classList.add("hidden");
  renderMessages([]);
  createInbox(null);
};
$("customBtn").onclick = () => {
  const localPart = $("customName").value.trim();
  const password = $("customPassword").value;
  const domain = $("domainSelect").value;
  if (!localPart) return setStatus("Enter a name for the custom address.");
  if (!/^[A-Za-z0-9._-]+$/.test(localPart)) return setStatus("Name may only use letters, numbers, dots, dashes and underscores.");
  createInbox({ localPart, domain, password });
};
$("closeViewer").onclick = () => $("viewer").classList.add("hidden");

// Boot: load domains, restore a saved inbox, or create a fresh one.
(async function init() {
  const saved = loadInbox();
  await loadDomains(saved ? saved.email.split("@")[1] : null);
  if (saved && saved.email && saved.token) {
    inbox = saved;
    (saved.email.split("@")[1] || "").length && ($("domainSelect").value = saved.email.split("@")[1]);
    showInbox();
    setStatus("Inbox restored. Waiting for mail…");
    fetchMessages();
  } else {
    await createInbox(null);
  }
  timer = setInterval(fetchMessages, cfg.REFRESH_MS);
})();
