"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// src/service.js
var import_node_http = __toESM(require("node:http"));
var import_node_fs2 = __toESM(require("node:fs"));
var import_node_path2 = __toESM(require("node:path"));
var import_node_crypto = __toESM(require("node:crypto"));

// ../node_modules/@openchamber/sdk/dist/scrollbar-style.js
var GUEST_SCROLLING_ATTRIBUTE = "data-oc-scrolling";
var GUEST_SCROLLBAR_CSS = `
:root {
  /* Quiet at rest like the app's own thumbs; hover gives a clear grab target. */
  --oc-scrollbar-thumb: color-mix(in srgb, var(--oc-muted, currentColor) 18%, transparent);
  --oc-scrollbar-thumb-hover: color-mix(in srgb, var(--oc-muted, currentColor) 36%, transparent);
  scrollbar-gutter: stable;
}
* {
  scrollbar-width: thin;
  scrollbar-color: transparent transparent;
}
:hover, [${GUEST_SCROLLING_ATTRIBUTE}] {
  scrollbar-color: var(--oc-scrollbar-thumb) transparent;
}
/* Chromium's standard scrollbar properties otherwise override its pseudo-elements. */
@supports selector(::-webkit-scrollbar) {
  *, :hover, [${GUEST_SCROLLING_ATTRIBUTE}] { scrollbar-width: auto; scrollbar-color: auto; }
  ::-webkit-scrollbar { width: 6px; height: 6px; background: transparent; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb {
    background: transparent;
    border-radius: 999px;
    min-width: 24px;
    min-height: 24px;
  }
  :hover::-webkit-scrollbar-thumb, [${GUEST_SCROLLING_ATTRIBUTE}]::-webkit-scrollbar-thumb { background: var(--oc-scrollbar-thumb); }
  ::-webkit-scrollbar-thumb:hover { background: var(--oc-scrollbar-thumb-hover); }
  ::-webkit-scrollbar-corner { background: transparent; }
  ::-webkit-scrollbar-button { display: none; width: 0; height: 0; }
}
@media (forced-colors: active) {
  *, :hover, [${GUEST_SCROLLING_ATTRIBUTE}] { scrollbar-color: auto; }
  ::-webkit-scrollbar-thumb, ::-webkit-scrollbar-thumb:hover { background: CanvasText; }
}
`;
function installGuestScrollbarActivity(doc) {
  const root = doc.documentElement;
  if (root.hasAttribute("data-oc-scrollbar-activity"))
    return;
  root.setAttribute("data-oc-scrollbar-activity", "");
  const timers = /* @__PURE__ */ new WeakMap();
  doc.addEventListener("scroll", (event) => {
    const target = event.target === doc ? root : event.target;
    if (!(target instanceof Element))
      return;
    if (!target.hasAttribute("data-oc-scrolling"))
      target.setAttribute("data-oc-scrolling", "");
    const pending = timers.get(target);
    if (pending !== void 0)
      clearTimeout(pending);
    timers.set(target, setTimeout(() => {
      timers.delete(target);
      target.removeAttribute("data-oc-scrolling");
    }, 1e3));
  }, { capture: true, passive: true });
}
var GUEST_SCROLLBAR_SCRIPT = `(${installGuestScrollbarActivity.toString()})(document);`;

// ../node_modules/@openchamber/sdk/dist/manifest.js
var GUEST_PROVIDER_LOGO_BYTES_MAX = 1024 * 1024;
var TRACKER_URL_TOKENS = ["{id}", "{segment}", "{segments+}"];
var TRACKER_URL_TOKEN_SET = new Set(TRACKER_URL_TOKENS);

// ../node_modules/@openchamber/sdk/dist/session-events.js
var GUEST_SESSION_EVENT_TYPES = [
  "turn-finished",
  "turn-failed",
  "permission-asked",
  "question-asked",
  "turn-started",
  "session-created",
  "session-archived",
  "session-deleted"
];
var SESSION_EVENTS_WIRE_VERSION = 1;
var SESSION_EVENTS_IDLE_MS = 10 * 6e4;
var EVENT_TYPES = new Set(GUEST_SESSION_EVENT_TYPES);
var isGuestSessionEventType = (value) => EVENT_TYPES.has(value);
var readSessionEventRequest = (body) => {
  let wire;
  try {
    const parsed = JSON.parse(body);
    if (Object(parsed) !== parsed || parsed === null)
      return null;
    wire = parsed;
  } catch {
    return null;
  }
  const { v, requestId, event, content } = wire;
  if (v !== SESSION_EVENTS_WIRE_VERSION)
    return null;
  if (String(requestId) !== requestId || requestId.length === 0)
    return null;
  if (Object(event) !== event || event === void 0)
    return null;
  const { id, type, at, session, project, linked, permission, question } = event;
  if (String(id) !== id || id.length === 0)
    return null;
  if (String(type) !== type || !isGuestSessionEventType(type))
    return null;
  if (!Number.isFinite(at))
    return null;
  if (Object(session) !== session || session === void 0)
    return null;
  const sessionId = session.id;
  if (String(sessionId) !== sessionId || sessionId.length === 0)
    return null;
  const parentId = session.parentId;
  if (parentId !== null && (String(parentId) !== parentId || parentId.length === 0))
    return null;
  if (Object(project) !== project || project === void 0)
    return null;
  const directory = project.directory;
  if (directory !== null && (String(directory) !== directory || directory.length === 0))
    return null;
  if (!Array.isArray(linked))
    return null;
  const request = {
    v: SESSION_EVENTS_WIRE_VERSION,
    requestId,
    event: { id, type, at: Number(at), session: { id: sessionId, parentId }, project: { directory }, linked }
  };
  if (permission !== void 0) {
    if (Object(permission) !== permission)
      return null;
    const permissionRequestId = permission.requestId;
    if (String(permissionRequestId) !== permissionRequestId || permissionRequestId.length === 0)
      return null;
    request.event.permission = { requestId: permissionRequestId };
  }
  if (question !== void 0) {
    if (Object(question) !== question)
      return null;
    const { kind, id: questionId } = question;
    if (kind !== "form" && kind !== "page")
      return null;
    if (String(questionId) !== questionId || questionId.length === 0)
      return null;
    request.event.question = { kind, id: questionId };
  }
  if (content !== void 0) {
    if (Object(content) !== content || content.type !== type)
      return null;
    request.content = content;
  }
  return request;
};

// ../node_modules/@openchamber/sdk/dist/service-host.js
var SERVICE_HOST_PATH = "/service/call";
var OPENCHAMBER_HOST_CALLBACK_URL_ENV = "OPENCHAMBER_HOST_CALLBACK_URL";
var SERVICE_HOST_TIMEOUT_MS = 3e4;
var SERVICE_SCHEDULE_IDLE_MS = 10 * 6e4;
var MENTIONS_IDLE_MS = 10 * 6e4;
var ServiceHostError = class extends Error {
  code;
  status;
  constructor(message, code, status2) {
    super(message);
    this.name = "ServiceHostError";
    this.code = code;
    this.status = status2;
  }
};
var createServiceHost = ({ env }) => {
  const call = async (method, input) => {
    const base = env[OPENCHAMBER_HOST_CALLBACK_URL_ENV];
    const token = env.OPENCHAMBER_SERVICE_TOKEN;
    if (!base || !token)
      throw new ServiceHostError("This service was not started by OpenChamber.", "HOST_UNAVAILABLE", 0);
    let response;
    try {
      response = await fetch(`${base.replace(/\/+$/, "")}${SERVICE_HOST_PATH}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ method, input }),
        signal: AbortSignal.timeout(SERVICE_HOST_TIMEOUT_MS)
      });
    } catch {
      throw new ServiceHostError("OpenChamber did not answer.", "HOST_UNAVAILABLE", 0);
    }
    const body = await response.json().catch(() => null);
    if (response.ok && body?.result !== void 0)
      return body.result;
    throw new ServiceHostError(body?.error?.message ?? `OpenChamber answered HTTP ${response.status}.`, body?.error?.code ?? "HOST_UNAVAILABLE", response.status);
  };
  return {
    sessions: {
      start: (input) => call("sessions.start", input),
      send: (sessionId, prompt) => call("sessions.send", { sessionId, prompt }),
      retry: (sessionId) => call("sessions.retry", { sessionId }),
      status: (sessionId) => call("sessions.status", { sessionId }),
      lastReply: (sessionId) => call("sessions.lastReply", { sessionId }),
      stop: (sessionId) => call("sessions.stop", { sessionId }),
      answerPermission: (sessionId, requestId, answer) => call("sessions.answerPermission", { sessionId, requestId, ...answer }),
      answerForm: (sessionId, formId, values, message) => call("sessions.answerForm", { sessionId, formId, values, ...message === void 0 ? {} : { message } })
    },
    setInstructions: (directory, text) => call("instructions.set", { directory, text }),
    emit: (topic, data) => call("panels.emit", { topic, data }),
    readSettings: () => call("settings.read", {}).then(({ settings }) => settings),
    needsConfiguration: (message) => call("status.set", { needsConfiguration: message }),
    setMark: (target, mark) => call("marks.set", { target, mark }),
    providerAccounts: {
      list: () => call("providerAccounts.list", {}).then(({ providers }) => providers),
      activate: (input) => call("providerAccounts.activate", input)
    }
  };
};

// ../node_modules/@openchamber/sdk/dist/contract.js
var GUEST_FILE_STAT_KINDS = ["file", "directory", "other", "missing"];
var GUEST_GENERATE_LATE_KEEP_MS = 60 * 6e4;
var HOST_REQUEST_ERROR_CODES = [
  "HOST_UNAVAILABLE",
  "HOST_TIMEOUT",
  "HOST_REJECTED",
  "DISCONNECTED",
  "DISABLED",
  "BAD_PATH",
  "NO_INTEGRATION",
  "NO_SERVICE",
  "SERVICE_FAILED",
  "REQUEST_FAILED",
  "RESPONSE_TOO_LARGE",
  "NO_SESSION",
  "SESSION_BUSY",
  "NOT_GRANTED",
  "NO_DIRECTORY",
  "NOT_FOUND",
  "FILE_TOO_LARGE",
  "DENIED",
  "NO_MODEL",
  "MODEL_FAILED",
  "UNSUPPORTED"
];
var SERVICE_STATUS_VALUES = ["stopped", "starting", "ready", "failed"];
var hostRequestErrorCodeSet = new Set(HOST_REQUEST_ERROR_CODES);
var serviceStatusSet = new Set(SERVICE_STATUS_VALUES);
var fileStatKindSet = new Set(GUEST_FILE_STAT_KINDS);

// ../node_modules/@openchamber/sdk/dist/service-providers.js
var BROWSER_CONTROL_ACTIONS = [
  "browser.open",
  "browser.snapshot",
  "browser.click",
  "browser.type",
  "browser.select",
  "browser.scroll",
  "browser.back",
  "browser.forward",
  "browser.inspect",
  "browser.capture",
  "browser.resize",
  "browser.close"
];
var BROWSER_PROVIDER_IDLE_MS = 10 * 6e4;
var CONTROL_ACTIONS = new Set(BROWSER_CONTROL_ACTIONS);
var SOURCE_CONTROL_PROVIDER_IDLE_MS = 10 * 6e4;
var NOTIFICATIONS_PROVIDER_IDLE_MS = 10 * 6e4;
var TRACKER_PROVIDER_IDLE_MS = 10 * 6e4;
var QUOTA_PROVIDER_WIRE_VERSION = 1;
var QUOTA_PROVIDER_METHODS = ["usage.read"];
var QUOTA_PROVIDER_IDLE_MS = 10 * 6e4;
var isQuotaProviderMethod = (value) => QUOTA_PROVIDER_METHODS.some((method) => method === value);
var readQuotaProviderRequest = (body) => {
  let wire;
  try {
    const parsed = JSON.parse(body);
    if (Object(parsed) !== parsed || parsed === null)
      return null;
    wire = parsed;
  } catch {
    return null;
  }
  const { v, requestId, method, provider, input } = wire;
  if (v !== QUOTA_PROVIDER_WIRE_VERSION)
    return null;
  if (String(requestId) !== requestId || requestId.length === 0)
    return null;
  if (String(provider) !== provider || provider.length === 0)
    return null;
  if (String(method) !== method || !isQuotaProviderMethod(method))
    return null;
  if (Object(input) !== input || input === null || input === void 0 || Array.isArray(input))
    return null;
  const { credentials } = input;
  if (Object(credentials) !== credentials || credentials === null || Array.isArray(credentials))
    return null;
  if (Object.values(Object(credentials)).some((credential) => Object(credential) !== credential || credential === null || Array.isArray(credential)))
    return null;
  return { v: QUOTA_PROVIDER_WIRE_VERSION, requestId, method, provider, input: { credentials } };
};

// ../node_modules/@openchamber/sdk/dist/service-surface.js
var SURFACE_CONTROLLERS = ["none", "agent", "user"];
var CONTROLLERS = new Set(SURFACE_CONTROLLERS);

// src/limits.js
var import_node_fs = __toESM(require("node:fs"));
var import_node_os = __toESM(require("node:os"));
var import_node_path = __toESM(require("node:path"));
var CLAUDE_IDS = ["anthropic", "claude-agent", "claude-code"];
var CHATGPT_IDS = ["openai", "codex", "chatgpt"];
var QUOTA_PROVIDERS = [...CLAUDE_IDS, ...CHATGPT_IDS];
var ANTHROPIC_URL = process.env.ANTHROPIC_USAGE_URL || "https://api.anthropic.com/api/oauth/usage";
var CHATGPT_URL = process.env.CHATGPT_USAGE_URL || "https://chatgpt.com/backend-api/wham/usage";
var PROVIDERS = [
  { key: "claude", name: "Claude" },
  { key: "chatgpt", name: "ChatGPT" }
];
var toMs = (v) => {
  if (v === null || v === void 0 || v === "") return 0;
  if (typeof v === "number") return v < 1e12 ? v * 1e3 : v;
  const n = Number(v);
  if (Number.isFinite(n)) return n < 1e12 ? n * 1e3 : n;
  const d = Date.parse(v);
  return Number.isFinite(d) ? d : 0;
};
var jwtExp = (token) => {
  try {
    const p = JSON.parse(Buffer.from(String(token).split(".")[1], "base64url").toString("utf8"));
    return p.exp ? p.exp * 1e3 : 0;
  } catch {
    return 0;
  }
};
function driveDirs(name) {
  return process.platform === "win32" ? [..."CDEFGH"].map((d) => `${d}:\\${name}`) : [];
}
function readJsonFirst(files) {
  for (const f of files) {
    try {
      return { file: f, json: JSON.parse(import_node_fs.default.readFileSync(f, "utf8")) };
    } catch {
    }
  }
  return null;
}
var asFile = (p, file) => /\.json$/i.test(p) ? p : import_node_path.default.join(p, file);
var clean = (p) => String(p || "").trim().replace(/^"|"$/g, "");
function claudeLocal(dir) {
  const dirs = [clean(dir), process.env.CLAUDE_CONFIG_DIR, import_node_path.default.join(import_node_os.default.homedir(), ".claude"), ...driveDirs(".claude")].filter(Boolean);
  const r = readJsonFirst([...new Set(dirs)].map((d) => asFile(d, ".credentials.json")));
  const o = r && r.json && r.json.claudeAiOauth;
  if (!o || !o.accessToken) return null;
  return { file: r.file, access: o.accessToken, expires: toMs(o.expiresAt), plan: o.subscriptionType || null };
}
function codexLocal(dir) {
  const dirs = [clean(dir), process.env.CODEX_HOME, import_node_path.default.join(import_node_os.default.homedir(), ".codex"), ...driveDirs(".codex")].filter(Boolean);
  const r = readJsonFirst([...new Set(dirs)].map((d) => asFile(d, "auth.json")));
  const t = r && r.json && r.json.tokens;
  if (!t || !t.access_token) return null;
  return { file: r.file, access: t.access_token, accountId: t.account_id || null, expires: jwtExp(t.access_token), plan: null };
}
async function getJson(url, headers) {
  const r = await fetch(url, { headers: { Accept: "application/json", ...headers }, signal: AbortSignal.timeout(15e3) });
  if (r.status === 401 || r.status === 403) {
    const e = new Error("\u0432\u0445\u043E\u0434 \u0443\u0441\u0442\u0430\u0440\u0435\u043B");
    e.auth = true;
    throw e;
  }
  if (!r.ok) throw new Error(`\u0441\u0435\u0440\u0432\u0435\u0440 \u043E\u0442\u0432\u0435\u0442\u0438\u043B ${r.status}`);
  return r.json();
}
async function fetchClaude(cred) {
  const j = await getJson(ANTHROPIC_URL, { Authorization: `Bearer ${cred.access}`, "anthropic-beta": "oauth-2025-04-20" });
  const w = (x) => x && typeof x.utilization === "number" ? { pct: Math.round(x.utilization), resetAt: toMs(x.resets_at) || null } : null;
  return { five: w(j.five_hour), week: w(j.seven_day) };
}
async function fetchChatGPT(cred) {
  const h = { Authorization: `Bearer ${cred.access}`, "User-Agent": "codex-cli" };
  if (cred.accountId) h["ChatGPT-Account-Id"] = cred.accountId;
  const j = await getJson(CHATGPT_URL, h);
  const rl = j.rate_limit || j.rateLimit || {};
  const now = Date.now();
  const w = (x) => {
    if (!x || typeof x.used_percent !== "number") return null;
    const resetAt = x.reset_at ? toMs(x.reset_at) : x.reset_after_seconds ? now + x.reset_after_seconds * 1e3 : null;
    return { pct: Math.round(x.used_percent), resetAt, seconds: x.limit_window_seconds || null };
  };
  const wins = [w(rl.primary_window), w(rl.secondary_window)].filter(Boolean);
  const five = wins.find((x) => x.seconds && x.seconds <= 86400) || wins[0] || null;
  const week = wins.find((x) => x !== five) || null;
  return { five, week, plan: j.plan_type || null };
}
var HOW = {
  claude: "\u043D\u0435\u0442 \u0432\u0445\u043E\u0434\u0430 \u0432 Claude \u043F\u043E \u043F\u043E\u0434\u043F\u0438\u0441\u043A\u0435: \u0432\u043A\u043B\u044E\u0447\u0438\u0442\u0435 \xAB\u0411\u0440\u0430\u0442\u044C \u0432\u0445\u043E\u0434 \u0438\u0437 Claude Code \u0438 Codex\xBB \u0432 \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0430\u0445 \u0438\u043B\u0438 \u0443\u043A\u0430\u0436\u0438\u0442\u0435 \u043F\u0430\u043F\u043A\u0443 .claude",
  chatgpt: "\u043D\u0435\u0442 \u0432\u0445\u043E\u0434\u0430 \u0432 ChatGPT: \u0432\u043E\u0439\u0434\u0438\u0442\u0435 \u0432 Codex (\u0438\u043B\u0438 \u0432 ChatGPT \u0432 OpenCode) \u0438 \u0432\u043A\u043B\u044E\u0447\u0438\u0442\u0435 \xAB\u0411\u0440\u0430\u0442\u044C \u0432\u0445\u043E\u0434 \u0438\u0437 Claude Code \u0438 Codex\xBB"
};
var EXPIRED = {
  claude: "\u0432\u0445\u043E\u0434 Claude Code \u0438\u0441\u0442\u0451\u043A \u2014 \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u0441\u044F, \u043A\u043E\u0433\u0434\u0430 \u0430\u0433\u0435\u043D\u0442 Claude \u0441\u043D\u043E\u0432\u0430 \u043F\u043E\u0440\u0430\u0431\u043E\u0442\u0430\u0435\u0442",
  chatgpt: "\u0432\u0445\u043E\u0434 Codex \u0438\u0441\u0442\u0451\u043A \u2014 \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u0441\u044F, \u043A\u043E\u0433\u0434\u0430 Codex \u0441\u043D\u043E\u0432\u0430 \u043F\u043E\u0440\u0430\u0431\u043E\u0442\u0430\u0435\u0442"
};
function createLimits({ settings, onUpdate, label = "\u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u0438\u0435" }) {
  const data = { claude: null, chatgpt: null };
  for (const p of PROVIDERS) data[p.key] = { five: null, week: null, at: 0, error: null, source: null, plan: null };
  const fromOC = { claude: null, chatgpt: null };
  let received = null;
  let running = null;
  function credFor(key) {
    const s = settings() || {};
    if (s.useLocal) {
      const c = key === "claude" ? claudeLocal(s.claudePath) : codexLocal(s.codexPath);
      if (c) return { ...c, source: c.file };
    }
    return fromOC[key] ? { ...fromOC[key], source: "OpenCode" } : null;
  }
  async function refreshOne(key) {
    const d = data[key];
    const cred = credFor(key);
    if (!cred) {
      d.error = d.five ? d.error : HOW[key];
      d.source = null;
      return;
    }
    d.source = cred.source;
    if (cred.expires && cred.expires < Date.now() + 3e4) {
      d.error = cred.source === "OpenCode" ? "\u0432\u0445\u043E\u0434 \u0443\u0441\u0442\u0430\u0440\u0435\u043B \u2014 \u043E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \xAB\u0418\u0441\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u043D\u0438\u0435\xBB \u0432 OpenChamber" : EXPIRED[key];
      return;
    }
    try {
      const r = key === "claude" ? await fetchClaude(cred) : await fetchChatGPT(cred);
      Object.assign(d, { five: r.five, week: r.week, plan: r.plan || cred.plan || null, at: Date.now(), error: null });
    } catch (e) {
      d.error = e.auth ? cred.source === "OpenCode" ? "\u0432\u0445\u043E\u0434 \u0443\u0441\u0442\u0430\u0440\u0435\u043B \u2014 \u043E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \xAB\u0418\u0441\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u043D\u0438\u0435\xBB \u0432 OpenChamber" : EXPIRED[key] : `\u043D\u0435\u0442 \u0434\u0430\u043D\u043D\u044B\u0445 (${e.message})`;
    }
  }
  async function refresh() {
    if (running) return running;
    running = (async () => {
      await Promise.all(PROVIDERS.map((p) => refreshOne(p.key)));
      try {
        onUpdate && onUpdate(snapshot());
      } catch {
      }
    })().finally(() => running = null);
    return running;
  }
  function snapshot() {
    const out = { received };
    for (const p of PROVIDERS) {
      const d = data[p.key];
      out[p.key] = { name: p.name, five: d.five, week: d.week, at: d.at || null, error: d.error, source: d.source, plan: d.plan };
    }
    return out;
  }
  async function handleQuota(body) {
    const req = readQuotaProviderRequest(body);
    if (!req) return null;
    const creds = req.input && req.input.credentials || {};
    received = Object.entries(creds).map(([id, c]) => `${id}: ${c && c.type ? c.type : "?"} [${Object.keys(c || {}).filter((k2) => k2 !== "type").join(", ")}]`);
    const pick = (ids) => ids.map((i) => creds[i]).find((c) => c && c.type === "oauth" && c.access);
    const cl = pick(CLAUDE_IDS);
    const gp = pick(CHATGPT_IDS);
    fromOC.claude = cl ? { access: cl.access, expires: cl.expires || 0 } : null;
    fromOC.chatgpt = gp ? { access: gp.access, expires: gp.expires || 0, accountId: gp.accountId || null } : null;
    await refresh();
    const windows = {};
    const put = (k2, w, sec) => {
      if (w && w.pct !== null && w.pct !== void 0) windows[k2] = { usedPercent: w.pct, windowSeconds: sec, resetAt: w.resetAt || null };
    };
    put("5h", data.claude.five, 18e3);
    put("weekly", data.claude.week, 604800);
    put("chatgpt-5h", data.chatgpt.five, 18e3);
    put("chatgpt-weekly", data.chatgpt.week, 604800);
    const errs = PROVIDERS.filter((p) => data[p.key].error && !data[p.key].five).map((p) => `${p.name}: ${data[p.key].error}`);
    if (!Object.keys(windows).length) return { ok: true, data: { ok: false, configured: true, error: errs.join("; ") || "\u043D\u0435\u0442 \u0434\u0430\u043D\u043D\u044B\u0445", usage: null } };
    return {
      ok: true,
      data: { ok: true, configured: true, planLabel: `Claude + ChatGPT (${label})`, ...errs.length ? { error: errs.join("; ") } : {}, usage: { windows } }
    };
  }
  function start() {
    setTimeout(() => void refresh(), 3e3);
    setInterval(() => void refresh(), 5 * 60 * 1e3);
  }
  return { refresh, snapshot, handleQuota, start };
}
function fmtReset(ms) {
  if (!ms) return "";
  const d = new Date(ms);
  const hh = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  if (d.toDateString() === (/* @__PURE__ */ new Date()).toDateString()) return hh;
  return `${["\u0432\u0441", "\u043F\u043D", "\u0432\u0442", "\u0441\u0440", "\u0447\u0442", "\u043F\u0442", "\u0441\u0431"][d.getDay()]} ${hh}`;
}

// src/service.js
var PORT = Number(process.env.OPENCHAMBER_SERVICE_PORT);
var TOKEN = process.env.OPENCHAMBER_SERVICE_TOKEN || "";
var OC = (process.env.OPENCHAMBER_OPENCODE_URL || "").replace(/\/+$/, "");
var DATA = process.env.OPENCHAMBER_SERVICE_DATA_DIR || process.cwd();
var TG = (process.env.TELEGRAM_API_BASE || "https://api.telegram.org").replace(/\/+$/, "");
var host = createServiceHost({ env: process.env });
var TG_TEXT_MAX = 4e3;
var MSG_MAP_MAX = 800;
var ROLE = {
  lead: "\u0420\u0443\u043A\u043E\u0432\u043E\u0434\u0438\u0442\u0435\u043B\u044C",
  developer: "\u0420\u0430\u0437\u0440\u0430\u0431\u043E\u0442\u0447\u0438\u043A",
  reviewer: "\u0420\u0435\u0432\u044C\u044E\u0435\u0440",
  integrator: "\u0418\u043D\u0442\u0435\u0433\u0440\u0430\u0442\u043E\u0440",
  tester: "\u0422\u0435\u0441\u0442\u0438\u0440\u043E\u0432\u0449\u0438\u043A",
  explore: "\u041F\u043E\u0438\u0441\u043A",
  general: "\u041F\u043E\u043C\u043E\u0449\u043D\u0438\u043A"
};
var STATE_FILE = import_node_path2.default.join(DATA, "telegram.json");
var state = { botToken: "", ownerId: null, pairCode: "", project: null, target: null, msgSession: {}, pending: null };
try {
  state = { ...state, ...JSON.parse(import_node_fs2.default.readFileSync(STATE_FILE, "utf8")) };
} catch {
}
if (!state.pairCode) state.pairCode = newCode();
var save = () => {
  try {
    import_node_fs2.default.mkdirSync(DATA, { recursive: true });
    import_node_fs2.default.writeFileSync(STATE_FILE + ".tmp", JSON.stringify(state, null, 2));
    import_node_fs2.default.renameSync(STATE_FILE + ".tmp", STATE_FILE);
  } catch (e) {
    log("\u043D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0441\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u0435", e);
  }
};
function newCode() {
  return String(import_node_crypto.default.randomInt(1e5, 999999));
}
var status = { bot: null, lastError: "", polling: false };
var log = (...a) => console.error("[telegram]", ...a);
async function tg(method, body, { timeoutMs = 2e4 } = {}) {
  if (!state.botToken) throw new Error("\u043D\u0435\u0442 \u0442\u043E\u043A\u0435\u043D\u0430 \u0431\u043E\u0442\u0430");
  const r = await fetch(`${TG}/bot${state.botToken}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const j = await r.json().catch(() => ({ ok: false, description: `HTTP ${r.status}` }));
  if (!j.ok) {
    const err = new Error(j.description || `Telegram: ${method} \u043D\u0435 \u0443\u0434\u0430\u043B\u0441\u044F`);
    err.code = j.error_code;
    throw err;
  }
  return j.result;
}
var esc = (s) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
function chunks(text, max = TG_TEXT_MAX) {
  const out = [];
  let rest = String(text || "");
  while (rest.length > max) {
    let cut2 = rest.lastIndexOf("\n\n", max);
    if (cut2 < max * 0.5) cut2 = rest.lastIndexOf("\n", max);
    if (cut2 < max * 0.5) cut2 = rest.lastIndexOf(" ", max);
    if (cut2 < max * 0.5) cut2 = max;
    let piece = rest.slice(0, cut2);
    if ((piece.match(/```/g) || []).length % 2 === 1) {
      const fence = piece.lastIndexOf("```");
      if (fence > max * 0.3) cut2 = fence;
      piece = rest.slice(0, cut2);
    }
    out.push(piece);
    rest = rest.slice(cut2).replace(/^\s+/, "");
  }
  if (rest) out.push(rest);
  return out.length ? out : [""];
}
var muted = () => state.muteUntil === -1 || (state.muteUntil || 0) > Date.now();
function muteLabel() {
  if (state.muteUntil === -1) return "\u043F\u043E\u043A\u0430 \u043D\u0435 \u0432\u043A\u043B\u044E\u0447\u0438\u0442\u0435";
  const d = new Date(state.muteUntil);
  const hh = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return d.toDateString() === (/* @__PURE__ */ new Date()).toDateString() ? `\u0434\u043E ${hh}` : `\u0434\u043E \u0437\u0430\u0432\u0442\u0440\u0430 ${hh}`;
}
function countMissed() {
  state.missed = (state.missed || 0) + 1;
  save();
}
async function notify(args) {
  if (muted()) return countMissed();
  return sendOwner(args);
}
async function sendOwner({ html = "", body = "", buttons = null, sessionId = null, markdown = false }) {
  if (!state.ownerId) return null;
  const parts = chunks(body, TG_TEXT_MAX - html.length - 400);
  let lastId = null;
  for (let i = 0; i < parts.length; i++) {
    const first = i === 0;
    const last = i === parts.length - 1;
    let b = markdown ? md(parts[i]) : esc(parts[i]);
    if (markdown && parts[i].length > 900) b = `<blockquote expandable>${b}</blockquote>`;
    const head = first && html ? html : !first ? "<i>\u2026\u043F\u0440\u043E\u0434\u043E\u043B\u0436\u0435\u043D\u0438\u0435</i>" : "";
    const text = head + (b ? (head ? "\n\n" : "") + b : "");
    let msg;
    const payload = {
      chat_id: state.ownerId,
      text: text || "\u2026",
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      ...last && buttons ? { reply_markup: { inline_keyboard: buttons } } : {}
    };
    try {
      msg = await tg("sendMessage", payload);
    } catch (e) {
      if (!/parse|entities|tag/i.test(String(e.message))) throw e;
      msg = await tg("sendMessage", { ...payload, text: (first && html ? html + "\n\n" : "") + esc(parts[i]) });
    }
    lastId = msg.message_id;
    if (sessionId) rememberMsg(msg.message_id, sessionId);
  }
  return lastId;
}
function md(src) {
  const blocks = [];
  let s = String(src || "").replace(/```[^\n]*\n([\s\S]*?)```/g, (_, code) => {
    blocks.push(`<pre>${esc(code.replace(/\n$/, ""))}</pre>`);
    return `\0${blocks.length - 1}\0`;
  });
  const inline = [];
  s = s.replace(/`([^`\n]+)`/g, (_, code) => {
    inline.push(`<code>${esc(code)}</code>`);
    return `${inline.length - 1}`;
  });
  s = esc(s).replace(/^#{1,6}\s+(.+)$/gm, "<b>$1</b>").replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>").replace(/__([^_\n]+)__/g, "<b>$1</b>").replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, "$1<i>$2</i>").replace(/^(\s*)[-*]\s+/gm, "$1\u2022 ").replace(/^\s*---+\s*$/gm, "\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500").replace(/\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>').replace(/\n{3,}/g, "\n\n");
  s = s.replace(/\u0001(\d+)\u0001/g, (_, i) => inline[Number(i)]);
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[Number(i)]).trim();
}
function rememberMsg(messageId, sessionId) {
  state.msgSession[messageId] = sessionId;
  const keys = Object.keys(state.msgSession);
  if (keys.length > MSG_MAP_MAX) for (const k2 of keys.slice(0, keys.length - MSG_MAP_MAX)) delete state.msgSession[k2];
  save();
}
var reply = (chatId, text, extra = {}) => tg("sendMessage", { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true, ...extra });
async function ocGet(p) {
  if (!OC) throw new Error("\u043D\u0435\u0442 \u0434\u043E\u0441\u0442\u0443\u043F\u0430 \u043A OpenCode (\u0440\u0430\u0437\u0440\u0435\u0448\u0438\u0442\u0435 \u0447\u0442\u0435\u043D\u0438\u0435 \u0441\u0435\u0441\u0441\u0438\u0439 \u0432 \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0430\u0445 \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u0438\u044F)");
  const r = await fetch(OC + p, { headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/json" } });
  if (!r.ok) throw new Error(`OpenCode ${r.status}`);
  return r.json();
}
var listOf = (j) => Array.isArray(j) ? j : j && (j.data || j.items) || [];
var sessionCache = /* @__PURE__ */ new Map();
function toMs2(v) {
  if (typeof v === "string") {
    const n = Number(v);
    v = Number.isFinite(n) ? n : Date.parse(v);
  }
  if (typeof v !== "number" || !Number.isFinite(v)) return 0;
  return v < 1e11 ? v * 1e3 : v;
}
function normSession(s) {
  if (!s || !s.id) return null;
  const directory = s.directory || s.location && (s.location.directory || s.location.path) || null;
  return {
    id: s.id,
    title: s.title || "\u0421\u0435\u0441\u0441\u0438\u044F",
    agent: s.agent || null,
    parentId: s.parentID || s.parentId || null,
    projectId: s.projectID || s.projectId || null,
    directory,
    updated: toMs2(s.time && (s.time.updated || s.time.created)),
    archived: !!(s.time && s.time.archived)
  };
}
async function recentSessions(limit = 60) {
  let raw;
  try {
    raw = await ocGet(`/api/session?limit=${limit}&order=desc`);
  } catch {
    raw = await ocGet("/api/session");
  }
  const list = listOf(raw).map(normSession).filter(Boolean);
  for (const s of list) sessionCache.set(s.id, s);
  return list.filter((s) => !s.archived).sort((a, b) => b.updated - a.updated);
}
async function sessionInfo(id) {
  if (sessionCache.has(id)) return sessionCache.get(id);
  try {
    const s = normSession(await ocGet(`/api/session/${encodeURIComponent(id)}`));
    if (s) sessionCache.set(id, s);
    return s;
  } catch {
    return null;
  }
}
var baseName = (d) => String(d || "").split(/[\\/]/).filter(Boolean).pop() || String(d || "");
var normDir = (d) => String(d || "").replace(/[\\/]+/g, "/").replace(/\/+$/, "").toLowerCase();
var sameDir = (a, b) => !!a && !!b && normDir(a) === normDir(b);
var underDir = (child, parent) => !!child && !!parent && (normDir(child) + "/").startsWith(normDir(parent) + "/");
var worktreeById = /* @__PURE__ */ new Map();
async function loadWorktrees() {
  try {
    const m = /* @__PURE__ */ new Map();
    for (const p of listOf(await ocGet("/api/project"))) {
      const dir = p.worktree || p.directory || p.path;
      if (p.id && dir && dir !== "/") m.set(p.id, dir);
    }
    worktreeById = m;
  } catch (e) {
    log("\u043F\u0440\u043E\u0435\u043A\u0442\u044B OpenCode:", e.message);
  }
  return worktreeById;
}
var sessionDir = (s) => s.directory || s.projectId && worktreeById.get(s.projectId) || null;
async function projects() {
  await loadWorktrees();
  let list;
  if (Array.isArray(state.ocProjects) && state.ocProjects.length) {
    list = state.ocProjects.map((p) => ({ id: p.id, directory: p.directory, name: p.name || baseName(p.directory), updated: 0 }));
  } else {
    const seen = /* @__PURE__ */ new Map();
    for (const dir of worktreeById.values()) if (!seen.has(normDir(dir))) seen.set(normDir(dir), { id: null, directory: dir, name: baseName(dir), updated: 0 });
    list = [...seen.values()];
  }
  try {
    for (const s of await recentSessions()) {
      const d = sessionDir(s);
      const p = d && list.find((x) => underDir(d, x.directory));
      if (p) p.updated = Math.max(p.updated, s.updated);
    }
  } catch {
  }
  return list.sort((a, b) => b.updated - a.updated || a.name.localeCompare(b.name));
}
var inProject = (s, p) => !!p && underDir(sessionDir(s), p.directory);
async function leadSession(p) {
  await loadWorktrees();
  const roots = (await recentSessions()).filter((s) => !s.parentId && inProject(s, p));
  return roots.find((s) => s.agent === "lead") || roots[0] || null;
}
var KEYBOARD = {
  keyboard: [[{ text: "\u{1F3E0} \u041C\u0435\u043D\u044E" }, { text: "\u{1F4CB} \u0417\u0430\u0434\u0430\u0447\u0438" }, { text: "\u{1F195} \u041D\u043E\u0432\u0430\u044F \u0437\u0430\u0434\u0430\u0447\u0430" }]],
  resize_keyboard: true,
  is_persistent: true,
  input_field_placeholder: "\u0421\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0435 \u0440\u0443\u043A\u043E\u0432\u043E\u0434\u0438\u0442\u0435\u043B\u044E\u2026"
};
var KEY_CMD = { "\u{1F3E0} \u041C\u0435\u043D\u044E": "menu", "\u{1F4CB} \u0417\u0430\u0434\u0430\u0447\u0438": "tasks", "\u{1F195} \u041D\u043E\u0432\u0430\u044F \u0437\u0430\u0434\u0430\u0447\u0430": "new" };
var HELP = [
  "<b>\u041A\u0430\u043A \u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u044C\u0441\u044F</b>",
  "",
  "\u{1F3E0} <b>\u041C\u0435\u043D\u044E</b> \u2014 \u0432\u0441\u0451 \u0443\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u0438\u0435 \u0437\u0434\u0435\u0441\u044C: \u043F\u0440\u043E\u0435\u043A\u0442, \u043A\u043E\u043C\u0443 \u043F\u0438\u0448\u0443, \u0437\u0430\u0434\u0430\u0447\u0438, \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0430.",
  "\u{1F4AC} <b>\u041F\u0438\u0441\u0430\u0442\u044C</b> \u2014 \u043F\u0440\u043E\u0441\u0442\u043E \u043E\u0442\u043F\u0440\u0430\u0432\u044C\u0442\u0435 \u0442\u0435\u043A\u0441\u0442. \u041E\u043D \u0443\u0439\u0434\u0451\u0442 \u0442\u043E\u043C\u0443, \u043A\u0442\u043E \u0443\u043A\u0430\u0437\u0430\u043D \u0432 \u0441\u0442\u0440\u043E\u043A\u0435 \xAB\u041F\u0438\u0448\u0443\xBB.",
  "\u{1F195} <b>\u041D\u043E\u0432\u0430\u044F \u0437\u0430\u0434\u0430\u0447\u0430</b> \u2014 \u043D\u043E\u0432\u044B\u0439 \u0440\u0443\u043A\u043E\u0432\u043E\u0434\u0438\u0442\u0435\u043B\u044C \u0432 \u0442\u0435\u043A\u0443\u0449\u0435\u043C \u043F\u0440\u043E\u0435\u043A\u0442\u0435.",
  "\u{1F4CB} <b>\u0417\u0430\u0434\u0430\u0447\u0438</b> \u2014 \u0432\u0441\u0435 \u0437\u0430\u0434\u0430\u0447\u0438 \u043F\u0440\u043E\u0435\u043A\u0442\u0430; \u043E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u043B\u044E\u0431\u0443\u044E, \u0447\u0442\u043E\u0431\u044B \u043F\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u0442\u044C \u0435\u0451 \u0438\u043B\u0438 \u043F\u0438\u0441\u0430\u0442\u044C \u0442\u0443\u0434\u0430.",
  "",
  "\u041E\u0442\u0432\u0435\u0442\u044B \u0440\u0443\u043A\u043E\u0432\u043E\u0434\u0438\u0442\u0435\u043B\u044F, \u0432\u043E\u043F\u0440\u043E\u0441\u044B \u0438 \u0437\u0430\u043F\u0440\u043E\u0441\u044B \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u0438\u0439 \u043F\u0440\u0438\u0445\u043E\u0434\u044F\u0442 \u0441\u0430\u043C\u0438.",
  "\u041F\u043E\u0434 \u043A\u0430\u0436\u0434\u044B\u043C \u043E\u0442\u0432\u0435\u0442\u043E\u043C \u0435\u0441\u0442\u044C \u043A\u043D\u043E\u043F\u043A\u0430 \xAB\u{1F4AC} \u041E\u0442\u0432\u0435\u0442\u0438\u0442\u044C\xBB \u2014 \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0438\u0439 \u0442\u0435\u043A\u0441\u0442 \u0443\u0439\u0434\u0451\u0442 \u0432 \u044D\u0442\u0443 \u0437\u0430\u0434\u0430\u0447\u0443.",
  "\u{1F515} <b>\u041D\u0435 \u0431\u0435\u0441\u043F\u043E\u043A\u043E\u0438\u0442\u044C</b> \u2014 \u043A\u043D\u043E\u043F\u043A\u0430 \u0432 \u043C\u0435\u043D\u044E \u0438\u043B\u0438 /mute: \u0431\u043E\u0442 \u043F\u0435\u0440\u0435\u0441\u0442\u0430\u043D\u0435\u0442 \u043F\u0440\u0438\u0441\u044B\u043B\u0430\u0442\u044C \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u044F \u0441\u0430\u043C (\u043D\u0430 \u0447\u0430\u0441, \u0434\u043E \u0443\u0442\u0440\u0430 \u0438\u043B\u0438 \u043F\u043E\u043A\u0430 \u043D\u0435 \u0432\u043A\u043B\u044E\u0447\u0438\u0442\u0435). /unmute \u2014 \u0432\u043A\u043B\u044E\u0447\u0438\u0442\u044C.",
  "\u{1F4CA} \u041D\u0430\u043F\u0438\u0448\u0438\u0442\u0435 \xAB\u043B\u0438\u043C\u0438\u0442\xBB \u2014 \u043F\u0440\u0438\u0448\u043B\u044E \u043E\u0441\u0442\u0430\u0442\u043E\u043A \u043B\u0438\u043C\u0438\u0442\u043E\u0432 Claude \u0438 ChatGPT."
].join("\n");
var STATUS_RU = { busy: "\u2699\uFE0F \u0440\u0430\u0431\u043E\u0442\u0430\u0435\u0442", idle: "\u2615 \u0441\u0432\u043E\u0431\u043E\u0434\u0435\u043D", waiting: "\u2753 \u0436\u0434\u0451\u0442 \u0432\u0430\u0448\u0435\u0433\u043E \u043E\u0442\u0432\u0435\u0442\u0430" };
var STATUS_ICON = { busy: "\u2699\uFE0F", idle: "\u2615", waiting: "\u2753" };
var keyOf = /* @__PURE__ */ new Map();
var sidOf = /* @__PURE__ */ new Map();
var keySeq = 0;
function k(sid) {
  if (!keyOf.has(sid)) {
    const key = (++keySeq).toString(36);
    keyOf.set(sid, key);
    sidOf.set(key, sid);
  }
  return keyOf.get(sid);
}
var statusCache = /* @__PURE__ */ new Map();
async function statusOf(sid) {
  const c = statusCache.get(sid);
  if (c && Date.now() - c.at < 3e3) return c.status;
  let st = "idle";
  try {
    st = (await host.sessions.status(sid)).status;
  } catch {
    st = "idle";
  }
  statusCache.set(sid, { at: Date.now(), status: st });
  return st;
}
async function busyHelpers(sid) {
  try {
    const kids = listOf(await ocGet("/api/session/active")).map(normSession).filter((x) => x && x.parentId === sid);
    const out = [];
    for (const kid of kids) if (await statusOf(kid.id) !== "idle") out.push(kid);
    return out;
  } catch {
    return [];
  }
}
var ago = (ms) => {
  if (!ms || ms < 1e12) return "";
  const m = Math.max(0, Math.round((Date.now() - ms) / 6e4));
  if (m < 1) return "\u0442\u043E\u043B\u044C\u043A\u043E \u0447\u0442\u043E";
  if (m < 60) return `${m} \u043C\u0438\u043D \u043D\u0430\u0437\u0430\u0434`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} \u0447 \u043D\u0430\u0437\u0430\u0434`;
  return `${Math.round(h / 24)} \u0434 \u043D\u0430\u0437\u0430\u0434`;
};
var cut = (s, n) => String(s).length > n ? String(s).slice(0, n - 1) + "\u2026" : String(s);
var helpersLine = (list) => list.length ? `\u{1F465} \u041F\u043E\u043C\u043E\u0449\u043D\u0438\u043A\u0438: ${[...new Set(list.map((x) => `${ROLE_ICON[x.agent] || "\u{1F916}"} ${ROLE[x.agent] || x.agent || "\u043F\u043E\u043C\u043E\u0449\u043D\u0438\u043A"}`))].join(", ")}` : "";
async function currentTarget() {
  await loadWorktrees();
  if (state.target) {
    const s = await sessionInfo(state.target);
    if (s && !s.archived && (!state.project || inProject(s, state.project))) return s;
  }
  if (!state.project) return null;
  return leadSession(state.project);
}
var openAsks = () => {
  for (const [id, a] of asks) if (a.at && Date.now() - a.at > 24 * 3600 * 1e3) asks.delete(id);
  return [...asks.entries()].filter(([, a]) => a.kind);
};
async function screenHome() {
  if (!state.project) {
    return {
      text: "\u{1F3E0} <b>\u0413\u043B\u0430\u0432\u043D\u043E\u0435 \u043C\u0435\u043D\u044E</b>\n\n\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043F\u0440\u043E\u0435\u043A\u0442 \u2014 \u0434\u0430\u043B\u044C\u0448\u0435 \u0432\u0441\u0451 \u043E\u0431\u0449\u0435\u043D\u0438\u0435 \u0438\u0434\u0451\u0442 \u0441 \u0435\u0433\u043E \u0440\u0443\u043A\u043E\u0432\u043E\u0434\u0438\u0442\u0435\u043B\u0435\u043C." + (muted() ? `

\u{1F515} \u0423\u0432\u0435\u0434\u043E\u043C\u043B\u0435\u043D\u0438\u044F \u0432\u044B\u043A\u043B\u044E\u0447\u0435\u043D\u044B ${muteLabel()}` : ""),
      rows: [
        [{ text: "\u{1F4C1} \u0412\u044B\u0431\u0440\u0430\u0442\u044C \u043F\u0440\u043E\u0435\u043A\u0442", callback_data: "nav:proj" }],
        [muted() ? { text: "\u{1F514} \u0412\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u0443\u0432\u0435\u0434\u043E\u043C\u043B\u0435\u043D\u0438\u044F", callback_data: "act:unmute" } : { text: "\u{1F515} \u041D\u0435 \u0431\u0435\u0441\u043F\u043E\u043A\u043E\u0438\u0442\u044C", callback_data: "nav:mute" }],
        [{ text: "\u2754 \u041A\u0430\u043A \u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u044C\u0441\u044F", callback_data: "nav:help" }]
      ]
    };
  }
  const t = await currentTarget();
  const lines = ["\u{1F3E0} <b>\u0413\u043B\u0430\u0432\u043D\u043E\u0435 \u043C\u0435\u043D\u044E</b>", "", `\u{1F4C1} \u041F\u0440\u043E\u0435\u043A\u0442: <b>${esc(state.project.name)}</b>`];
  const rows = [];
  let st = null;
  if (t) {
    st = await statusOf(t.id);
    const helpers = await busyHelpers(t.id);
    lines.push(`\u{1F4AC} \u041F\u0438\u0448\u0443: <b>${esc(roleTitle(t))}</b>`);
    lines.push(`${STATUS_RU[st] || st}${helpers.length && st === "idle" ? " \xB7 \u0436\u0434\u0451\u0442 \u043F\u043E\u043C\u043E\u0449\u043D\u0438\u043A\u043E\u0432" : ""}`);
    if (helpers.length) lines.push(helpersLine(helpers));
  } else {
    lines.push("\u{1F4AC} \u0417\u0430\u0434\u0430\u0447 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442 \u2014 \u043D\u0430\u043F\u0438\u0448\u0438\u0442\u0435 \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0435, \u0438 \u0440\u0443\u043A\u043E\u0432\u043E\u0434\u0438\u0442\u0435\u043B\u044C \u043D\u0430\u0447\u043D\u0451\u0442 \u043D\u043E\u0432\u0443\u044E.");
  }
  lines.push("", ...limitsLines());
  if (muted()) lines.push("", `\u{1F515} \u0423\u0432\u0435\u0434\u043E\u043C\u043B\u0435\u043D\u0438\u044F \u0432\u044B\u043A\u043B\u044E\u0447\u0435\u043D\u044B ${muteLabel()}${state.missed ? ` \xB7 \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u043E: ${state.missed}` : ""}`);
  const pending = openAsks();
  if (pending.length) lines.push("", `\u2757 \u0416\u0434\u0443\u0442 \u0432\u0430\u0448\u0435\u0433\u043E \u043E\u0442\u0432\u0435\u0442\u0430: <b>${pending.length}</b>`);
  lines.push("", "<i>\u0427\u0442\u043E\u0431\u044B \u043D\u0430\u043F\u0438\u0441\u0430\u0442\u044C \u2014 \u043F\u0440\u043E\u0441\u0442\u043E \u043E\u0442\u043F\u0440\u0430\u0432\u044C\u0442\u0435 \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0435.</i>");
  if (pending.length) rows.push([{ text: `\u2757 \u041E\u0442\u0432\u0435\u0442\u0438\u0442\u044C \u043D\u0430 \u0432\u043E\u043F\u0440\u043E\u0441\u044B (${pending.length})`, callback_data: "nav:asks" }]);
  rows.push([{ text: "\u{1F4CB} \u0417\u0430\u0434\u0430\u0447\u0438 \xB7 \u043A\u043E\u043C\u0443 \u043F\u0438\u0448\u0443", callback_data: "nav:tasks" }, { text: "\u{1F195} \u041D\u043E\u0432\u0430\u044F \u0437\u0430\u0434\u0430\u0447\u0430", callback_data: "act:new" }]);
  if (t && st === "busy") rows.push([{ text: "\u23F9 \u041E\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C", callback_data: `act:stop:${k(t.id)}` }]);
  rows.push([muted() ? { text: "\u{1F514} \u0412\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u0443\u0432\u0435\u0434\u043E\u043C\u043B\u0435\u043D\u0438\u044F", callback_data: "act:unmute" } : { text: "\u{1F515} \u041D\u0435 \u0431\u0435\u0441\u043F\u043E\u043A\u043E\u0438\u0442\u044C", callback_data: "nav:mute" }]);
  rows.push([{ text: "\u{1F4C1} \u0421\u043C\u0435\u043D\u0438\u0442\u044C \u043F\u0440\u043E\u0435\u043A\u0442", callback_data: "nav:proj" }, { text: "\u{1F504} \u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C", callback_data: "nav:home" }]);
  return { text: lines.join("\n"), rows };
}
function screenMute() {
  return {
    text: "\u{1F515} <b>\u041D\u0435 \u0431\u0435\u0441\u043F\u043E\u043A\u043E\u0438\u0442\u044C</b>\n\n\u0411\u043E\u0442 \u043F\u0435\u0440\u0435\u0441\u0442\u0430\u043D\u0435\u0442 \u0441\u0430\u043C \u043F\u0440\u0438\u0441\u044B\u043B\u0430\u0442\u044C \u043E\u0442\u0432\u0435\u0442\u044B \u0440\u0443\u043A\u043E\u0432\u043E\u0434\u0438\u0442\u0435\u043B\u044F, \u0432\u043E\u043F\u0440\u043E\u0441\u044B, \u0437\u0430\u043F\u0440\u043E\u0441\u044B \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u0438\u0439, \u043E\u0448\u0438\u0431\u043A\u0438 \u0438 \u043F\u0440\u0435\u0434\u0443\u043F\u0440\u0435\u0436\u0434\u0435\u043D\u0438\u044F \u043E \u043B\u0438\u043C\u0438\u0442\u0430\u0445.\n\u041C\u0435\u043D\u044E \u0438 \u043E\u0442\u0432\u0435\u0442\u044B \u043D\u0430 \u0432\u0430\u0448\u0438 \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u044F \u0440\u0430\u0431\u043E\u0442\u0430\u044E\u0442 \u043A\u0430\u043A \u043E\u0431\u044B\u0447\u043D\u043E; \u0432\u043E\u043F\u0440\u043E\u0441\u044B \u043A\u043E\u043F\u044F\u0442\u0441\u044F \u0432 \xAB\u0416\u0434\u0443\u0442 \u043E\u0442\u0432\u0435\u0442\u0430\xBB.\n\n\u041D\u0430 \u0441\u043A\u043E\u043B\u044C\u043A\u043E \u0432\u044B\u043A\u043B\u044E\u0447\u0438\u0442\u044C?",
    rows: [
      [{ text: "1 \u0447\u0430\u0441", callback_data: "act:mute:60" }, { text: "3 \u0447\u0430\u0441\u0430", callback_data: "act:mute:180" }],
      [{ text: "\u0414\u043E 9:00 \u0443\u0442\u0440\u0430", callback_data: "act:mute:morning" }, { text: "\u041F\u043E\u043A\u0430 \u043D\u0435 \u0432\u043A\u043B\u044E\u0447\u0443", callback_data: "act:mute:forever" }],
      [{ text: "\u2B05 \u041D\u0430\u0437\u0430\u0434", callback_data: "nav:home" }]
    ]
  };
}
function setMute(arg) {
  if (arg === "off") {
    state.muteUntil = 0;
  } else if (arg === "forever") {
    state.muteUntil = -1;
  } else if (arg === "morning") {
    const d = /* @__PURE__ */ new Date();
    if (d.getHours() >= 9) d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    state.muteUntil = d.getTime();
  } else {
    state.muteUntil = Date.now() + (Number(arg) || 60) * 6e4;
  }
  if (arg !== "off") state.missed = 0;
  save();
}
function unmuteNote() {
  const n = state.missed || 0;
  state.missed = 0;
  save();
  return `\u{1F514} \u0423\u0432\u0435\u0434\u043E\u043C\u043B\u0435\u043D\u0438\u044F \u0432\u043A\u043B\u044E\u0447\u0435\u043D\u044B.${n ? `
\u041F\u043E\u043A\u0430 \u0431\u044B\u043B\u043E \u0442\u0438\u0445\u043E, \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u043E: ${n}. \u041E\u0442\u0432\u0435\u0442\u044B \u2014 \u0432 \xAB\u{1F4CB} \u0417\u0430\u0434\u0430\u0447\u0438\xBB, \u0432\u043E\u043F\u0440\u043E\u0441\u044B \u2014 \u0432 \xAB\u2757 \u0416\u0434\u0443\u0442 \u043E\u0442\u0432\u0435\u0442\u0430\xBB.` : ""}`;
}
var projectChoices = [];
async function screenProjects() {
  projectChoices = await projects();
  if (!projectChoices.length) return { text: "\u041D\u0435 \u0432\u0438\u0436\u0443 \u043F\u0440\u043E\u0435\u043A\u0442\u043E\u0432. \u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u043F\u0440\u043E\u0435\u043A\u0442 \u0432 OpenChamber \u0438 \u043D\u0430\u0436\u043C\u0438\u0442\u0435 \xAB\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C\xBB.", rows: [[{ text: "\u{1F504} \u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C", callback_data: "nav:proj" }]] };
  const rows = projectChoices.slice(0, 12).map((p, i) => [{ text: `${state.project && sameDir(state.project.directory, p.directory) ? "\u2705" : "\u{1F4C1}"} ${p.name}${p.updated ? ` \xB7 ${ago(p.updated)}` : ""}`, callback_data: `proj:${i}` }]);
  if (state.project) rows.push([{ text: "\u2B05 \u041D\u0430\u0437\u0430\u0434", callback_data: "nav:home" }]);
  return { text: "\u{1F4C1} <b>\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043F\u0440\u043E\u0435\u043A\u0442</b>\n\n\u0421\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u044F \u0431\u0443\u0434\u0443\u0442 \u0443\u0445\u043E\u0434\u0438\u0442\u044C \u0440\u0443\u043A\u043E\u0432\u043E\u0434\u0438\u0442\u0435\u043B\u044E \u044D\u0442\u043E\u0433\u043E \u043F\u0440\u043E\u0435\u043A\u0442\u0430.", rows };
}
async function screenTasks() {
  if (!state.project) return screenProjects();
  await loadWorktrees();
  const all = (await recentSessions()).filter((s) => !s.parentId && inProject(s, state.project)).slice(0, 10);
  const cur = await currentTarget();
  const rows = [];
  const lines = [`\u{1F4CB} <b>\u0417\u0430\u0434\u0430\u0447\u0438</b> \xB7 ${esc(state.project.name)}`, ""];
  if (!all.length) lines.push("\u0417\u0430\u0434\u0430\u0447 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442.");
  for (const s of all) {
    const st = await statusOf(s.id);
    const mark = cur && cur.id === s.id ? "\u{1F449} " : "";
    lines.push(`${mark}${STATUS_ICON[st] || "\u2022"} <b>${esc(cut(s.title, 40))}</b>${ago(s.updated) ? ` \xB7 ${ago(s.updated)}` : ""}`);
    rows.push([{ text: `${cur && cur.id === s.id ? "\u{1F449}" : STATUS_ICON[st] || "\u2022"} ${cut(s.title, 45)}`, callback_data: `task:${k(s.id)}` }]);
  }
  lines.push("", "<i>\u2699\uFE0F \u0440\u0430\u0431\u043E\u0442\u0430\u0435\u0442 \xB7 \u2615 \u0441\u0432\u043E\u0431\u043E\u0434\u043D\u0430 \xB7 \u2753 \u0436\u0434\u0451\u0442 \u043E\u0442\u0432\u0435\u0442\u0430 \xB7 \u{1F449} \u0441\u044E\u0434\u0430 \u0441\u0435\u0439\u0447\u0430\u0441 \u043F\u0438\u0448\u0443</i>");
  rows.push([{ text: "\u{1F195} \u041D\u043E\u0432\u0430\u044F \u0437\u0430\u0434\u0430\u0447\u0430", callback_data: "act:new" }, { text: "\u2B05 \u041C\u0435\u043D\u044E", callback_data: "nav:home" }]);
  return { text: lines.join("\n"), rows };
}
async function screenTask(sid) {
  const s = await sessionInfo(sid);
  if (!s) return { text: "\u0417\u0430\u0434\u0430\u0447\u0430 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430.", rows: [[{ text: "\u2B05 \u0417\u0430\u0434\u0430\u0447\u0438", callback_data: "nav:tasks" }]] };
  const st = await statusOf(sid);
  const helpers = await busyHelpers(sid);
  const cur = await currentTarget();
  const isCur = cur && cur.id === sid;
  let last = null;
  try {
    last = await lastReplyText(sid);
  } catch {
  }
  const lines = [
    `${ROLE_ICON[s.agent] || "\u{1F4AC}"} <b>${esc(s.title)}</b>`,
    `<i>\u{1F4C1} ${esc(projectName(sessionDir(s)) || "")}${ago(s.updated) ? ` \xB7 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u043E ${ago(s.updated)}` : ""}</i>`,
    "",
    `${STATUS_RU[st] || st}${helpers.length && st === "idle" ? " \xB7 \u0436\u0434\u0451\u0442 \u043F\u043E\u043C\u043E\u0449\u043D\u0438\u043A\u043E\u0432" : ""}`
  ];
  if (helpers.length) lines.push(helpersLine(helpers));
  if (isCur) lines.push("\u{1F449} \u0421\u0435\u0439\u0447\u0430\u0441 \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u044F \u0443\u0445\u043E\u0434\u044F\u0442 \u0441\u044E\u0434\u0430");
  if (last) lines.push("", "<b>\u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0439 \u043E\u0442\u0432\u0435\u0442:</b>", `<blockquote>${esc(cut(last.text.replace(/\n{2,}/g, "\n"), 500))}</blockquote>`);
  const key = k(sid);
  const rows = [];
  if (!isCur) rows.push([{ text: "\u{1F4AC} \u041F\u0438\u0441\u0430\u0442\u044C \u0441\u044E\u0434\u0430", callback_data: `act:target:${key}` }]);
  if (last && last.text.length > 500) rows.push([{ text: "\u{1F4DC} \u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u043E\u0442\u0432\u0435\u0442 \u043F\u043E\u043B\u043D\u043E\u0441\u0442\u044C\u044E", callback_data: `act:full:${key}` }]);
  const ctl = [];
  if (st === "busy") ctl.push({ text: "\u23F9 \u041E\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C", callback_data: `act:stop:${key}` });
  ctl.push({ text: "\u{1F501} \u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C", callback_data: `act:retry:${key}` });
  rows.push(ctl);
  rows.push([{ text: "\u2B05 \u0417\u0430\u0434\u0430\u0447\u0438", callback_data: "nav:tasks" }, { text: "\u{1F3E0} \u041C\u0435\u043D\u044E", callback_data: "nav:home" }]);
  return { text: lines.join("\n"), rows };
}
function screenAsks() {
  const list = openAsks();
  if (!list.length) return { text: "\u2705 \u0421\u0435\u0439\u0447\u0430\u0441 \u043D\u0438\u043A\u0442\u043E \u043D\u0435 \u0436\u0434\u0451\u0442 \u0432\u0430\u0448\u0435\u0433\u043E \u043E\u0442\u0432\u0435\u0442\u0430.", rows: [[{ text: "\u2B05 \u041C\u0435\u043D\u044E", callback_data: "nav:home" }]] };
  const rows = list.slice(0, 10).map(([id, a]) => [{ text: `${a.kind === "perm" ? "\u{1F510}" : a.kind === "retry" ? "\u274C" : "\u2753"} ${cut(a.title || "\u0417\u0430\u043F\u0440\u043E\u0441", 50)}`, callback_data: `ask:${id}` }]);
  rows.push([{ text: "\u2B05 \u041C\u0435\u043D\u044E", callback_data: "nav:home" }]);
  return { text: "\u2757 <b>\u0416\u0434\u0443\u0442 \u0432\u0430\u0448\u0435\u0433\u043E \u043E\u0442\u0432\u0435\u0442\u0430</b>\n\n\u041D\u0430\u0436\u043C\u0438\u0442\u0435, \u0447\u0442\u043E\u0431\u044B \u043E\u0442\u0432\u0435\u0442\u0438\u0442\u044C.", rows };
}
var screenHelp = () => ({ text: HELP, rows: [[{ text: "\u2B05 \u041C\u0435\u043D\u044E", callback_data: "nav:home" }]] });
async function show(chatId, screen, editId) {
  const markup = { inline_keyboard: screen.rows };
  if (editId) {
    try {
      await tg("editMessageText", { chat_id: chatId, message_id: editId, text: screen.text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, reply_markup: markup });
      return editId;
    } catch (e) {
      if (/not modified/i.test(String(e.message))) return editId;
    }
  }
  if (state.menuMsgId && state.menuMsgId !== editId) {
    tg("editMessageReplyMarkup", { chat_id: chatId, message_id: state.menuMsgId, reply_markup: { inline_keyboard: [] } }).catch(() => {
    });
  }
  const m = await reply(chatId, screen.text, { reply_markup: markup });
  state.menuMsgId = m.message_id;
  save();
  return m.message_id;
}
async function sendToAgent(chatId, sessionId, text) {
  try {
    await watch(sessionId);
    await host.sessions.send(sessionId, text);
    statusCache.delete(sessionId);
    const s = await sessionInfo(sessionId);
    await reply(chatId, `\u{1F4E8} \u041E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u043E \u2192 <b>${esc(roleTitle(s))}</b>
<i>\u041E\u0442\u0432\u0435\u0442 \u043F\u0440\u0438\u0434\u0451\u0442 \u0441\u044E\u0434\u0430.</i>`, {
      reply_markup: { inline_keyboard: [[{ text: "\u{1F3E0} \u041C\u0435\u043D\u044E", callback_data: "nav:home" }]] }
    });
  } catch (e) {
    await reply(chatId, `\u26A0\uFE0F \u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0442\u043F\u0440\u0430\u0432\u0438\u0442\u044C: ${esc(e.message)}`);
  }
}
async function startNew(chatId, text) {
  if (!state.project) return show(chatId, await screenProjects());
  try {
    const r = await host.sessions.start({ prompt: text, directory: state.project.directory });
    state.target = r.sessionId;
    void watch(r.sessionId);
    save();
    await reply(chatId, `\u{1F195} \u041D\u043E\u0432\u0430\u044F \u0437\u0430\u0434\u0430\u0447\u0430 \u0432 <b>${esc(state.project.name)}</b> \u043D\u0430\u0447\u0430\u0442\u0430.
\u{1F4AC} \u0414\u0430\u043B\u044C\u0448\u0435 \u043F\u0438\u0448\u0443 \u0441\u044E\u0434\u0430. \u041E\u0442\u0432\u0435\u0442 \u0440\u0443\u043A\u043E\u0432\u043E\u0434\u0438\u0442\u0435\u043B\u044F \u043F\u0440\u0438\u0434\u0451\u0442 \u0432 \u044D\u0442\u043E\u0442 \u0447\u0430\u0442.`, {
      reply_markup: { inline_keyboard: [[{ text: "\u{1F3E0} \u041C\u0435\u043D\u044E", callback_data: "nav:home" }]] }
    });
  } catch (e) {
    await reply(chatId, `\u26A0\uFE0F \u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043D\u0430\u0447\u0430\u0442\u044C \u0437\u0430\u0434\u0430\u0447\u0443: ${esc(e.message)}`);
  }
}
function projectName(dir) {
  if (!dir) return "";
  const p = (state.ocProjects || []).find((x) => underDir(dir, x.directory));
  return p ? p.name : baseName(dir);
}
function whereHtml(s, proj) {
  const icon = s.agent && ROLE_ICON[s.agent] || "\u{1F916}";
  const role = s.agent ? ROLE[s.agent] || s.agent : "\u0410\u0433\u0435\u043D\u0442";
  return `${icon} <b>${esc(role)}</b> \xB7 ${esc(s.title)}${proj ? `
<i>\u{1F4C1} ${esc(proj)}</i>` : ""}`;
}
var ROLE_ICON = { lead: "\u{1F9D1}\u200D\u{1F4BC}", developer: "\u{1F468}\u200D\u{1F4BB}", reviewer: "\u{1F50D}", integrator: "\u{1F9E9}", tester: "\u{1F9EA}", explore: "\u{1F5FA}", general: "\u{1F916}" };
function roleTitle(s) {
  if (!s) return "\u0441\u0435\u0441\u0441\u0438\u044F";
  const role = s.agent ? ROLE[s.agent] || s.agent : "";
  return role ? `${role} \xB7 ${s.title}` : s.title;
}
var LIMITS_KB = { inline_keyboard: [[{ text: "\u{1F504} \u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C", callback_data: "act:limits" }, { text: "\u{1F3E0} \u041C\u0435\u043D\u044E", callback_data: "nav:home" }]] };
async function onCommand(chatId, cmd, arg) {
  switch (cmd) {
    case "start":
    case "menu":
      return show(chatId, await screenHome());
    case "help":
      return show(chatId, screenHelp());
    case "mute":
      if (arg) {
        setMute(/^\d+$/.test(arg) ? String(Number(arg) * 60) : arg === "\u0443\u0442\u0440\u043E" || arg === "morning" ? "morning" : "forever");
        return reply(chatId, `\u{1F515} \u0423\u0432\u0435\u0434\u043E\u043C\u043B\u0435\u043D\u0438\u044F \u0432\u044B\u043A\u043B\u044E\u0447\u0435\u043D\u044B ${muteLabel()}. \u0412\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u2014 /unmute \u0438\u043B\u0438 \u043A\u043D\u043E\u043F\u043A\u043E\u0439 \u0432 \u043C\u0435\u043D\u044E.`);
      }
      return show(chatId, screenMute());
    case "unmute":
      setMute("off");
      return reply(chatId, unmuteNote());
    case "limits":
    case "limit": {
      await limitsApi.refresh();
      return reply(chatId, limitsLines().join("\n"), { reply_markup: LIMITS_KB });
    }
    case "project":
    case "projects":
      return show(chatId, await screenProjects());
    case "tasks":
    case "sessions":
      return show(chatId, await screenTasks());
    case "new":
      if (arg) return startNew(chatId, arg);
      return askNewTask(chatId);
    case "status":
      return show(chatId, await screenHome());
    case "stop": {
      const t = await currentTarget();
      if (!t) return reply(chatId, "\u041E\u0441\u0442\u0430\u043D\u0430\u0432\u043B\u0438\u0432\u0430\u0442\u044C \u043D\u0435\u0447\u0435\u0433\u043E.");
      return stopTask(chatId, t.id);
    }
    case "cancel":
      state.pending = null;
      save();
      return show(chatId, await screenHome());
    default:
      return show(chatId, await screenHome());
  }
}
async function askNewTask(chatId, editId) {
  if (!state.project) return show(chatId, await screenProjects(), editId);
  state.pending = { kind: "new" };
  save();
  return show(
    chatId,
    {
      text: `\u{1F195} <b>\u041D\u043E\u0432\u0430\u044F \u0437\u0430\u0434\u0430\u0447\u0430</b> \xB7 ${esc(state.project.name)}

\u041D\u0430\u043F\u0438\u0448\u0438\u0442\u0435, \u0447\u0442\u043E \u043D\u0443\u0436\u043D\u043E \u0441\u0434\u0435\u043B\u0430\u0442\u044C \u2014 \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0438\u043C \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0435\u043C. \u0417\u0430\u0434\u0430\u0447\u0443 \u043F\u043E\u043B\u0443\u0447\u0438\u0442 \u043D\u043E\u0432\u044B\u0439 \u0440\u0443\u043A\u043E\u0432\u043E\u0434\u0438\u0442\u0435\u043B\u044C.`,
      rows: [[{ text: "\u2716 \u041E\u0442\u043C\u0435\u043D\u0430", callback_data: "act:cancel" }]]
    },
    editId
  );
}
async function stopTask(chatId, sid) {
  try {
    const r = await host.sessions.stop(sid);
    statusCache.delete(sid);
    return reply(chatId, r.stopped ? "\u23F9 \u041E\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u043B." : "\u0421\u0435\u0439\u0447\u0430\u0441 \u043D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u0432\u044B\u043F\u043E\u043B\u043D\u044F\u043B\u043E\u0441\u044C.");
  } catch (e) {
    return reply(chatId, `\u26A0\uFE0F \u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C: ${esc(e.message)}`);
  }
}
async function onText(chatId, msg) {
  const text = String(msg.text || "").trim();
  if (!text) return;
  if (KEY_CMD[text]) return onCommand(chatId, KEY_CMD[text], "");
  if (/^(лимит[аыов]*|limits?)[\s.!?]*$/i.test(text.trim())) return onCommand(chatId, "limits", "");
  if (text.startsWith("/")) {
    const [c, ...rest] = text.slice(1).split(/\s+/);
    return onCommand(chatId, c.split("@")[0].toLowerCase(), rest.join(" ").trim());
  }
  if (state.pending && state.pending.kind === "form") return formText(chatId, text);
  if (state.pending && state.pending.kind === "new") {
    state.pending = null;
    save();
    return startNew(chatId, text);
  }
  const replyTo = msg.reply_to_message && state.msgSession[msg.reply_to_message.message_id];
  if (replyTo) return sendToAgent(chatId, replyTo, text);
  if (!state.project) return show(chatId, await screenProjects());
  const t = await currentTarget();
  if (!t) return startNew(chatId, text);
  return sendToAgent(chatId, t.id, text);
}
var asks = /* @__PURE__ */ new Map();
var askId = () => import_node_crypto.default.randomBytes(4).toString("hex");
async function onCallback(q) {
  const chatId = q.message && q.message.chat.id;
  const msgId = q.message && q.message.message_id;
  const data = String(q.data || "");
  const done = (text) => tg("answerCallbackQuery", { callback_query_id: q.id, text: text || void 0 }).catch(() => {
  });
  const clearButtons = (note) => tg("editMessageReplyMarkup", { chat_id: chatId, message_id: msgId, reply_markup: { inline_keyboard: [] } }).then(() => note ? reply(chatId, note) : null).catch(() => {
  });
  try {
    const [kind, a, b] = data.split(":");
    if (kind === "nav") {
      await done();
      const screen = a === "home" ? await screenHome() : a === "proj" ? await screenProjects() : a === "tasks" ? await screenTasks() : a === "asks" ? screenAsks() : a === "mute" ? screenMute() : screenHelp();
      return show(chatId, screen, msgId);
    }
    if (kind === "proj") {
      const p = projectChoices[Number(a)];
      if (!p) return done("\u0421\u043F\u0438\u0441\u043E\u043A \u0443\u0441\u0442\u0430\u0440\u0435\u043B");
      state.project = p;
      state.target = null;
      save();
      await done(p.name);
      return show(chatId, await screenHome(), msgId);
    }
    if (kind === "task") {
      await done();
      return show(chatId, await screenTask(sidOf.get(a)), msgId);
    }
    if (kind === "act") {
      const sid = b ? sidOf.get(b) : null;
      if (a === "mute" || a === "unmute") {
        await done(a === "mute" ? "\u041D\u0435 \u0431\u0435\u0441\u043F\u043E\u043A\u043E\u0438\u0442\u044C" : "\u0423\u0432\u0435\u0434\u043E\u043C\u043B\u0435\u043D\u0438\u044F \u0432\u043A\u043B\u044E\u0447\u0435\u043D\u044B");
        let note = "";
        if (a === "mute") setMute(b);
        else {
          setMute("off");
          note = unmuteNote();
        }
        if (note) await reply(chatId, note);
        return show(chatId, await screenHome(), msgId);
      }
      if (a === "limits") {
        await done();
        await limitsApi.refresh();
        return tg("editMessageText", { chat_id: chatId, message_id: msgId, text: limitsLines().join("\n"), parse_mode: "HTML", reply_markup: LIMITS_KB }).catch(() => {
        });
      }
      if (a === "new") {
        await done();
        return askNewTask(chatId, msgId);
      }
      if (a === "cancel") {
        state.pending = null;
        save();
        await done("\u041E\u0442\u043C\u0435\u043D\u0435\u043D\u043E");
        return show(chatId, await screenHome(), msgId);
      }
      if (!sid) return done("\u0421\u043F\u0438\u0441\u043E\u043A \u0443\u0441\u0442\u0430\u0440\u0435\u043B \u2014 \u043E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u043C\u0435\u043D\u044E \u0437\u0430\u043D\u043E\u0432\u043E");
      if (a === "target") {
        state.target = sid;
        save();
        await done("\u0422\u0435\u043F\u0435\u0440\u044C \u043F\u0438\u0448\u0443 \u0441\u044E\u0434\u0430");
        return show(chatId, await screenHome(), msgId);
      }
      if (a === "reply") {
        state.target = sid;
        save();
        const s = await sessionInfo(sid);
        await done("\u041F\u0438\u0448\u0438\u0442\u0435");
        return reply(chatId, `\u{1F4AC} \u041F\u0438\u0448\u0438\u0442\u0435 \u2014 \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0435\u0435 \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0435 \u0443\u0439\u0434\u0451\u0442 \u0432 <b>${esc(roleTitle(s))}</b>.`, {
          reply_markup: { force_reply: true, input_field_placeholder: `\u041E\u0442\u0432\u0435\u0442: ${cut(s && s.title || "", 40)}` }
        });
      }
      if (a === "stop") {
        await done();
        await stopTask(chatId, sid);
        return show(chatId, await screenTask(sid), msgId);
      }
      if (a === "retry") {
        await host.sessions.retry(sid);
        await done("\u041F\u043E\u0432\u0442\u043E\u0440\u044F\u044E");
        return reply(chatId, "\u{1F501} \u041F\u043E\u0432\u0442\u043E\u0440\u0438\u043B \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0439 \u0437\u0430\u043F\u0440\u043E\u0441.");
      }
      if (a === "full") {
        await done();
        const r = await lastReplyText(sid);
        const s = await sessionInfo(sid);
        if (r) await sendOwner({ html: whereHtml(s, projectName(sessionDir(s))), body: r.text, markdown: true, sessionId: sid, buttons: replyButtons(sid) });
        return;
      }
      return done();
    }
    if (kind === "ask") {
      const ask2 = asks.get(a);
      await done();
      if (!ask2) return show(chatId, screenAsks(), msgId);
      return resendAsk(a, ask2);
    }
    const ask = asks.get(a);
    if (!ask) {
      await done("\u0423\u0436\u0435 \u043D\u0435 \u0430\u043A\u0442\u0443\u0430\u043B\u044C\u043D\u043E");
      return clearButtons();
    }
    if (kind === "perm") {
      const decision = b === "y" ? "allow" : "deny";
      await host.sessions.answerPermission(ask.sessionId, ask.requestId, { decision });
      asks.delete(a);
      await done(decision === "allow" ? "\u0420\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u043E" : "\u041E\u0442\u043A\u043B\u043E\u043D\u0435\u043D\u043E");
      return clearButtons(decision === "allow" ? "\u2705 \u0420\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u043E" : "\u{1F6AB} \u041E\u0442\u043A\u043B\u043E\u043D\u0435\u043D\u043E");
    }
    if (kind === "retry") {
      await host.sessions.retry(ask.sessionId);
      asks.delete(a);
      await done("\u041F\u043E\u0432\u0442\u043E\u0440\u044F\u044E");
      return clearButtons("\u{1F501} \u041F\u043E\u0432\u0442\u043E\u0440\u0438\u043B \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0439 \u0437\u0430\u043F\u0440\u043E\u0441");
    }
    if (kind === "opt") return formChoice(chatId, q, ask, a, b);
    return done();
  } catch (e) {
    const gone = /404|not found|settled/i.test(String(e.message));
    await done(gone ? "\u0423\u0436\u0435 \u043E\u0442\u0432\u0435\u0447\u0435\u043D\u043E \u0432 \u043F\u0440\u0438\u043B\u043E\u0436\u0435\u043D\u0438\u0438" : "\u041E\u0448\u0438\u0431\u043A\u0430");
    if (gone) {
      const [, id] = data.split(":");
      asks.delete(id);
      return clearButtons("\u042D\u0442\u043E\u0442 \u0437\u0430\u043F\u0440\u043E\u0441 \u0443\u0436\u0435 \u0437\u0430\u043A\u0440\u044B\u0442 \u0432 OpenChamber.");
    }
    return reply(chatId, `\u26A0\uFE0F \u041E\u0448\u0438\u0431\u043A\u0430: ${esc(e.message)}`);
  }
}
var replyButtons = (sid) => [[{ text: "\u{1F4AC} \u041E\u0442\u0432\u0435\u0442\u0438\u0442\u044C", callback_data: `act:reply:${k(sid)}` }, { text: "\u{1F3E0} \u041C\u0435\u043D\u044E", callback_data: "nav:home" }]];
async function resendAsk(id, a) {
  if (a.kind === "perm") {
    return sendOwner({
      html: a.html,
      body: a.body,
      buttons: [[{ text: "\u2705 \u0420\u0430\u0437\u0440\u0435\u0448\u0438\u0442\u044C", callback_data: `perm:${id}:y` }, { text: "\u{1F6AB} \u041E\u0442\u043A\u043B\u043E\u043D\u0438\u0442\u044C", callback_data: `perm:${id}:n` }]],
      sessionId: a.sessionId
    });
  }
  if (a.kind === "retry") {
    return sendOwner({ html: a.html, body: a.body, buttons: [[{ text: "\u{1F501} \u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C", callback_data: `retry:${id}` }]], sessionId: a.sessionId });
  }
  if (a.kind === "form") {
    if (!state.pending || state.pending.formId !== a.formId) {
      state.pending = { kind: "form", sessionId: a.sessionId, formId: a.formId, fields: a.fields, i: 0, values: {} };
      save();
    }
    await sendOwner({ html: a.html, body: "", sessionId: a.sessionId });
    return askField(state.ownerId);
  }
  return null;
}
var watches = /* @__PURE__ */ new Map();
var WATCH_MS = 6 * 60 * 60 * 1e3;
var hashText = (s) => import_node_crypto.default.createHash("sha1").update(String(s).trim()).digest("hex").slice(0, 16);
function wasDelivered(sid, text) {
  return (state.delivered && state.delivered[sid] || []).includes(hashText(text));
}
function markDelivered(sid, text) {
  state.delivered = state.delivered || {};
  const list = state.delivered[sid] = (state.delivered[sid] || []).concat(hashText(text)).slice(-30);
  const sids = Object.keys(state.delivered);
  if (sids.length > 200) for (const k2 of sids.slice(0, sids.length - 200)) delete state.delivered[k2];
  save();
  return list;
}
async function watch(sid) {
  const w = watches.get(sid);
  if (w) {
    w.until = Date.now() + WATCH_MS;
    return;
  }
  const entry = { until: Date.now() + WATCH_MS, baseline: void 0 };
  watches.set(sid, entry);
  try {
    const r = await lastReplyText(sid);
    entry.baseline = r ? hashText(r.text) : "";
  } catch {
    entry.baseline = "";
  }
}
async function lastReplyText(sid) {
  let raw;
  try {
    raw = await ocGet(`/api/session/${encodeURIComponent(sid)}/message?limit=8&order=desc`);
  } catch {
    raw = await ocGet(`/api/session/${encodeURIComponent(sid)}/message`);
  }
  const list = listOf(raw);
  const msgs = list.map((m) => {
    if (m && m.info) {
      if (m.info.role !== "assistant") return { user: true, at: m.info.time && m.info.time.created || 0 };
      const text3 = (m.parts || []).filter((x) => x.type === "text" && !x.synthetic).map((x) => x.text || "").join("\n").trim();
      return { text: text3, at: m.info.time && m.info.time.created || 0, done: !!(m.info.time && m.info.time.completed) };
    }
    if (!m || !m.type) return null;
    if (m.type === "user") return { user: true, at: m.time && m.time.created || 0 };
    if (m.type !== "assistant") return null;
    const text2 = (m.content || []).filter((x) => x.type === "text").map((x) => x.text || "").join("\n").trim();
    return { text: text2, at: m.time && m.time.created || 0, done: !!(m.time && m.time.completed) };
  }).filter(Boolean).sort((a, b) => a.at - b.at);
  let i = msgs.length - 1;
  while (i >= 0 && !msgs[i].user) i--;
  const turn = msgs.slice(i + 1).filter((x) => !x.user);
  if (!turn.length || !turn[turn.length - 1].done) return null;
  const text = turn.map((x) => x.text).filter(Boolean).join("\n\n").trim();
  return text ? { text, at: turn[turn.length - 1].at } : null;
}
var lastActiveScan = 0;
async function watchTick() {
  if (!state.ownerId || !state.botToken || !OC) return;
  if (Date.now() - lastActiveScan > 15e3) {
    lastActiveScan = Date.now();
    try {
      for (const s of listOf(await ocGet("/api/session/active")).map(normSession).filter(Boolean)) {
        sessionCache.set(s.id, s);
        if (s.parentId || watches.has(s.id)) continue;
        const st = await host.sessions.status(s.id).catch(() => null);
        if (st && st.status === "busy") await watch(s.id);
      }
    } catch {
    }
  }
  for (const [sid, w] of watches) {
    if (Date.now() > w.until) {
      watches.delete(sid);
      continue;
    }
    try {
      const st = (await host.sessions.status(sid)).status;
      if (st === "busy") continue;
      const r = await lastReplyText(sid);
      if (w.baseline === void 0) continue;
      if (!r || hashText(r.text) === w.baseline || wasDelivered(sid, r.text)) continue;
      w.baseline = hashText(r.text);
      markDelivered(sid, r.text);
      const s = await sessionInfo(sid) || { id: sid, title: "\u0421\u0435\u0441\u0441\u0438\u044F", agent: null };
      await notify({ html: whereHtml(s, projectName(sessionDir(s))), body: r.text, markdown: true, sessionId: sid, buttons: replyButtons(sid) });
    } catch (e) {
      if (/404|not found/i.test(String(e.message))) watches.delete(sid);
    }
  }
}
setInterval(() => void watchTick().catch((e) => log("\u043D\u0430\u0431\u043B\u044E\u0434\u0435\u043D\u0438\u0435", e)), 4e3);
function fieldVisible(f, values) {
  return !f.when || f.when.every((c) => c.op === "eq" ? values[c.key] === c.value : values[c.key] !== c.value);
}
async function askField(chatId) {
  const p = state.pending;
  if (!p || p.kind !== "form") return;
  while (p.i < p.fields.length && (!fieldVisible(p.fields[p.i], p.values) || p.fields[p.i].type === "external")) p.i++;
  if (p.i >= p.fields.length) return finishForm(chatId);
  save();
  const f = p.fields[p.i];
  const head = `\u2753 <b>${esc(f.title)}</b>${f.description ? `
${esc(f.description)}` : ""}`;
  const id = askId();
  asks.set(id, { sessionId: p.sessionId, formId: p.formId, field: f.key });
  if (f.type === "boolean") {
    return reply(chatId, head, { reply_markup: { inline_keyboard: [[{ text: "\u0414\u0430", callback_data: `opt:${id}:1` }, { text: "\u041D\u0435\u0442", callback_data: `opt:${id}:0` }]] } });
  }
  if (f.options && f.options.length) {
    const rows = f.options.slice(0, 20).map((o, i) => [{ text: o.label.slice(0, 60), callback_data: `opt:${id}:${i}` }]);
    if (f.type === "multiselect") rows.push([{ text: "\u2714 \u0413\u043E\u0442\u043E\u0432\u043E", callback_data: `opt:${id}:done` }]);
    const hint = f.type === "multiselect" ? "\n<i>\u041C\u043E\u0436\u043D\u043E \u0432\u044B\u0431\u0440\u0430\u0442\u044C \u043D\u0435\u0441\u043A\u043E\u043B\u044C\u043A\u043E, \u0437\u0430\u0442\u0435\u043C \xAB\u0413\u043E\u0442\u043E\u0432\u043E\xBB.</i>" : f.custom ? "\n<i>\u0418\u043B\u0438 \u043D\u0430\u043F\u0438\u0448\u0438\u0442\u0435 \u0441\u0432\u043E\u0439 \u0432\u0430\u0440\u0438\u0430\u043D\u0442.</i>" : "";
    asks.get(id).options = f.options;
    return reply(chatId, head + hint, { reply_markup: { inline_keyboard: rows } });
  }
  return reply(chatId, head + "\n<i>\u041E\u0442\u0432\u0435\u0442\u044C\u0442\u0435 \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0435\u043C. /cancel \u2014 \u043D\u0435 \u043E\u0442\u0432\u0435\u0447\u0430\u0442\u044C.</i>", { reply_markup: { force_reply: true } });
}
async function formChoice(chatId, q, ask, id, b) {
  const p = state.pending;
  const done = (t) => tg("answerCallbackQuery", { callback_query_id: q.id, text: t }).catch(() => {
  });
  if (!p || p.kind !== "form" || p.formId !== ask.formId) {
    await done("\u0423\u0436\u0435 \u043D\u0435 \u0430\u043A\u0442\u0443\u0430\u043B\u044C\u043D\u043E");
    return;
  }
  const f = p.fields[p.i];
  if (f.type === "boolean") {
    p.values[f.key] = b === "1";
  } else if (f.type === "multiselect") {
    const cur = Array.isArray(p.values[f.key]) ? p.values[f.key] : [];
    if (b !== "done") {
      const v = ask.options[Number(b)].value;
      p.values[f.key] = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
      save();
      return done(`\u0412\u044B\u0431\u0440\u0430\u043D\u043E: ${p.values[f.key].length}`);
    }
  } else {
    p.values[f.key] = ask.options[Number(b)].value;
  }
  asks.delete(id);
  await done("\u041F\u0440\u0438\u043D\u044F\u0442\u043E");
  await tg("editMessageReplyMarkup", { chat_id: chatId, message_id: q.message.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => {
  });
  p.i++;
  return askField(chatId);
}
async function formText(chatId, text) {
  const p = state.pending;
  const f = p.fields[p.i];
  if (!f) return finishForm(chatId);
  let v = text;
  if (f.type === "number" || f.type === "integer") {
    v = Number(text.replace(",", "."));
    if (!Number.isFinite(v) || f.type === "integer" && !Number.isInteger(v)) return reply(chatId, "\u041D\u0443\u0436\u043D\u043E \u0447\u0438\u0441\u043B\u043E. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u0435\u0449\u0451 \u0440\u0430\u0437:");
  } else if (f.type === "boolean") {
    v = /^(да|yes|y|1|true|ок|ok)$/i.test(text);
  } else if (f.type === "multiselect") {
    v = text.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
  }
  p.values[f.key] = v;
  p.i++;
  return askField(chatId);
}
async function finishForm(chatId) {
  const p = state.pending;
  for (const [id, a] of asks) if (a.kind === "form" && a.formId === p.formId) asks.delete(id);
  state.pending = null;
  save();
  try {
    await host.sessions.answerForm(p.sessionId, p.formId, p.values);
    return reply(chatId, "\u2705 \u041E\u0442\u0432\u0435\u0442 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D \u0430\u0433\u0435\u043D\u0442\u0443.");
  } catch (e) {
    return reply(chatId, /404|not found/i.test(e.message) ? "\u0412\u043E\u043F\u0440\u043E\u0441 \u0443\u0436\u0435 \u0437\u0430\u043A\u0440\u044B\u0442 \u0432 OpenChamber." : `\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0442\u0432\u0435\u0442\u0438\u0442\u044C: ${esc(e.message)}`);
  }
}
async function onSessionEvent(req) {
  if (!state.ownerId || !state.botToken) return;
  const ev = req.event;
  const c = req.content || {};
  const s = await sessionInfo(ev.session.id) || { id: ev.session.id, title: c.sessionTitle || "\u0421\u0435\u0441\u0441\u0438\u044F", agent: null, parentId: ev.session.parentId };
  if (c.sessionTitle) s.title = c.sessionTitle;
  const proj = projectName(ev.project && ev.project.directory);
  const where = whereHtml(s, proj);
  const isHelper = !!ev.session.parentId;
  switch (ev.type) {
    case "turn-finished": {
      if (isHelper) return;
      const body = (c.reply || "").trim() || "(\u0431\u0435\u0437 \u0442\u0435\u043A\u0441\u0442\u0430)";
      if (wasDelivered(ev.session.id, body)) return;
      markDelivered(ev.session.id, body);
      await notify({ html: where, body: c.replyTruncated ? body + "\n\u2026" : body, markdown: true, sessionId: ev.session.id, buttons: replyButtons(ev.session.id) });
      return;
    }
    case "turn-failed": {
      const id = askId();
      const html = `\u274C ${where}
<b>\u041E\u0448\u0438\u0431\u043A\u0430</b>`;
      const body = c.error ? `${c.error.message || c.error.type}` : "";
      asks.set(id, { at: Date.now(), kind: "retry", sessionId: ev.session.id, title: `\u041E\u0448\u0438\u0431\u043A\u0430: ${s.title}`, html, body });
      await notify({
        html,
        body,
        buttons: [[{ text: "\u{1F501} \u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C", callback_data: `retry:${id}` }]],
        sessionId: ev.session.id
      });
      return;
    }
    case "permission-asked": {
      const id = askId();
      const detail = [c.action && `\u0414\u0435\u0439\u0441\u0442\u0432\u0438\u0435: ${c.action}`, c.resources && c.resources.length && `\u0427\u0442\u043E: ${c.resources.slice(0, 6).join(", ")}`, c.message].filter(Boolean).join("\n");
      const html = `\u{1F510} ${where}
<b>\u041F\u0440\u043E\u0441\u0438\u0442 \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u0438\u0435</b>`;
      asks.set(id, { at: Date.now(), kind: "perm", sessionId: ev.session.id, requestId: ev.permission && ev.permission.requestId, title: `${ROLE[s.agent] || "\u0410\u0433\u0435\u043D\u0442"}: ${c.action || "\u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u0438\u0435"}`, html, body: detail });
      await notify({
        html,
        body: detail,
        buttons: [[{ text: "\u2705 \u0420\u0430\u0437\u0440\u0435\u0448\u0438\u0442\u044C", callback_data: `perm:${id}:y` }, { text: "\u{1F6AB} \u041E\u0442\u043A\u043B\u043E\u043D\u0438\u0442\u044C", callback_data: `perm:${id}:n` }]],
        sessionId: ev.session.id
      });
      return;
    }
    case "question-asked": {
      const ask = c.ask;
      if (ask && ask.kind === "form") {
        const html = `\u2753 ${where}
<b>${esc(ask.title || "\u0410\u0433\u0435\u043D\u0442 \u0437\u0430\u0434\u0430\u0451\u0442 \u0432\u043E\u043F\u0440\u043E\u0441")}</b>`;
        asks.set("f" + ask.id.slice(-7), { at: Date.now(), kind: "form", sessionId: ev.session.id, formId: ask.id, fields: ask.fields || [], title: ask.title || "\u0412\u043E\u043F\u0440\u043E\u0441 \u0430\u0433\u0435\u043D\u0442\u0430", html });
        if (muted()) return countMissed();
        await sendOwner({ html, body: "", sessionId: ev.session.id });
        state.pending = { kind: "form", sessionId: ev.session.id, formId: ask.id, fields: ask.fields || [], i: 0, values: {} };
        save();
        return askField(state.ownerId);
      }
      await notify({
        html: `\u2753 ${where}
<b>${esc(ask && ask.title || "\u0410\u0433\u0435\u043D\u0442 \u0436\u0434\u0451\u0442 \u043E\u0442\u0432\u0435\u0442\u0430")}</b>`,
        body: "\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \xAB\u{1F4AC} \u041E\u0442\u0432\u0435\u0442\u0438\u0442\u044C\xBB \u0438 \u043D\u0430\u043F\u0438\u0448\u0438\u0442\u0435 \u043E\u0442\u0432\u0435\u0442 \u2014 \u043E\u043D \u0443\u0439\u0434\u0451\u0442 \u0430\u0433\u0435\u043D\u0442\u0443.",
        sessionId: ev.session.id,
        buttons: replyButtons(ev.session.id)
      });
      return;
    }
    default:
      return;
  }
}
var offset = 0;
var pollGen = 0;
async function pollLoop(gen) {
  status.polling = true;
  while (gen === pollGen && state.botToken) {
    try {
      const updates = await tg("getUpdates", { offset, timeout: 50, allowed_updates: ["message", "callback_query"] }, { timeoutMs: 6e4 });
      status.lastError = "";
      for (const u of updates) {
        offset = u.update_id + 1;
        try {
          await handleUpdate(u);
        } catch (e) {
          log("\u043E\u0431\u0440\u0430\u0431\u043E\u0442\u043A\u0430", e);
        }
      }
    } catch (e) {
      status.lastError = String(e.message || e);
      if (e.code === 401 || e.code === 404) {
        status.bot = null;
        await host.needsConfiguration("Telegram \u043D\u0435 \u043F\u0440\u0438\u043D\u044F\u043B \u0442\u043E\u043A\u0435\u043D \u0431\u043E\u0442\u0430. \u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u043F\u0430\u043D\u0435\u043B\u044C Telegram \u0438 \u0432\u0441\u0442\u0430\u0432\u044C\u0442\u0435 \u043D\u043E\u0432\u044B\u0439.").catch(() => {
        });
        break;
      }
      await new Promise((r) => setTimeout(r, 5e3));
    }
  }
  status.polling = false;
}
async function handleUpdate(u) {
  const msg = u.message;
  const q = u.callback_query;
  const chatId = msg ? msg.chat.id : q && q.message ? q.message.chat.id : null;
  const fromId = msg ? msg.from && msg.from.id : q && q.from && q.from.id;
  if (!chatId) return;
  if (!state.ownerId) {
    const text = msg && String(msg.text || "");
    const m = text && text.match(/^\/start(?:@\w+)?\s+(\d{6})$/);
    if (m && m[1] === state.pairCode) {
      state.ownerId = chatId;
      state.ownerName = msg.from && (msg.from.username ? "@" + msg.from.username : msg.from.first_name) || String(chatId);
      state.pairCode = newCode();
      save();
      await host.needsConfiguration(null).catch(() => {
      });
      await host.emit("status", publicStatus()).catch(() => {
      });
      await reply(chatId, "\u{1F517} <b>\u0413\u043E\u0442\u043E\u0432\u043E!</b> \u0411\u043E\u0442 \u043F\u0440\u0438\u0432\u044F\u0437\u0430\u043D \u043A \u0432\u0430\u043C \u2014 \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0438\u043A\u0442\u043E \u0438\u043C \u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u044C\u0441\u044F \u043D\u0435 \u0441\u043C\u043E\u0436\u0435\u0442.\n\n" + HELP, { reply_markup: KEYBOARD });
      return show(chatId, await screenProjects());
    }
    if (msg) await reply(chatId, "\u0427\u0442\u043E\u0431\u044B \u043F\u0440\u0438\u0432\u044F\u0437\u0430\u0442\u044C \u0431\u043E\u0442\u0430, \u043E\u0442\u043F\u0440\u0430\u0432\u044C\u0442\u0435 <code>/start \u041A\u041E\u0414</code> \u2014 \u043A\u043E\u0434 \u043F\u043E\u043A\u0430\u0437\u0430\u043D \u0432 \u043F\u0430\u043D\u0435\u043B\u0438 Telegram \u0432 OpenChamber.");
    return;
  }
  if (chatId !== state.ownerId || fromId && fromId !== state.ownerId && msg && msg.chat.type === "private") {
    if (msg) await reply(chatId, "\u042D\u0442\u043E \u043B\u0438\u0447\u043D\u044B\u0439 \u0431\u043E\u0442, \u043E\u043D \u043E\u0442\u0432\u0435\u0447\u0430\u0435\u0442 \u0442\u043E\u043B\u044C\u043A\u043E \u0441\u0432\u043E\u0435\u043C\u0443 \u0432\u043B\u0430\u0434\u0435\u043B\u044C\u0446\u0443.").catch(() => {
    });
    return;
  }
  if (q) return onCallback(q);
  if (msg && msg.text) return onText(chatId, msg);
  if (msg) return reply(chatId, "\u041F\u043E\u043A\u0430 \u043F\u043E\u043D\u0438\u043C\u0430\u044E \u0442\u043E\u043B\u044C\u043A\u043E \u0442\u0435\u043A\u0441\u0442.");
}
async function connectBot() {
  pollGen++;
  status.bot = null;
  status.lastError = "";
  if (!state.botToken) {
    await host.needsConfiguration("\u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u043F\u0430\u043D\u0435\u043B\u044C Telegram \u0438 \u0432\u0441\u0442\u0430\u0432\u044C\u0442\u0435 \u0442\u043E\u043A\u0435\u043D \u0431\u043E\u0442\u0430 \u043E\u0442 @BotFather.").catch(() => {
    });
    return;
  }
  try {
    const me = await tg("getMe");
    status.bot = { username: me.username, name: me.first_name };
    await tg("deleteWebhook", {}).catch(() => {
    });
    await tg("setMyCommands", {
      commands: [
        { command: "menu", description: "\u{1F3E0} \u0413\u043B\u0430\u0432\u043D\u043E\u0435 \u043C\u0435\u043D\u044E" },
        { command: "new", description: "\u{1F195} \u041D\u043E\u0432\u0430\u044F \u0437\u0430\u0434\u0430\u0447\u0430" },
        { command: "tasks", description: "\u{1F4CB} \u0417\u0430\u0434\u0430\u0447\u0438 \u043F\u0440\u043E\u0435\u043A\u0442\u0430" },
        { command: "limits", description: "\u{1F4CA} \u041B\u0438\u043C\u0438\u0442\u044B Claude \u0438 ChatGPT" },
        { command: "mute", description: "\u{1F515} \u041D\u0435 \u0431\u0435\u0441\u043F\u043E\u043A\u043E\u0438\u0442\u044C" },
        { command: "unmute", description: "\u{1F514} \u0412\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u0443\u0432\u0435\u0434\u043E\u043C\u043B\u0435\u043D\u0438\u044F" },
        { command: "help", description: "\u2754 \u041A\u0430\u043A \u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u044C\u0441\u044F" }
      ]
    }).catch(() => {
    });
    await host.needsConfiguration(state.ownerId ? null : `\u041E\u0442\u043F\u0440\u0430\u0432\u044C\u0442\u0435 \u0431\u043E\u0442\u0443 @${me.username}: /start ${state.pairCode}`).catch(() => {
    });
    void pollLoop(pollGen);
  } catch (e) {
    status.lastError = String(e.message || e);
    await host.needsConfiguration("\u041D\u0435 \u0443\u0434\u0430\u0451\u0442\u0441\u044F \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0438\u0442\u044C\u0441\u044F \u043A Telegram: " + status.lastError.slice(0, 120)).catch(() => {
    });
  }
}
function publicStatus() {
  return {
    configured: !!state.botToken,
    bot: status.bot,
    owner: state.ownerId ? state.ownerName || String(state.ownerId) : null,
    pairCode: state.ownerId ? null : state.pairCode,
    project: state.project ? state.project.name : null,
    error: status.lastError || null,
    polling: status.polling,
    opencode: !!OC,
    limits: limitsApi.snapshot(),
    useLocalLogins: !!(state.useLocalLogins ?? state.useClaudeCode),
    claudeCodePath: state.claudeCodePath || "",
    codexPath: state.codexPath || "",
    limitAlertsOn: !!state.limitAlertsOn
  };
}
var limitsApi = createLimits({
  label: "Telegram",
  settings: () => ({
    useLocal: state.useLocalLogins ?? state.useClaudeCode ?? false,
    claudePath: state.claudeCodePath || "",
    codexPath: state.codexPath || ""
  }),
  onUpdate: (snap) => void checkLimitAlerts(snap)
});
limitsApi.start();
async function checkLimitAlerts(snap) {
  if (!state.ownerId) return;
  const sent = state.limitAlerts2 = state.limitAlerts2 || {};
  delete state.limitAlerts;
  let changed = false;
  for (const p of PROVIDERS) {
    const s = snap[p.key];
    for (const [key, name] of [
      ["five", "5-\u0447\u0430\u0441\u043E\u0432\u043E\u0439 \u043B\u0438\u043C\u0438\u0442"],
      ["week", "\u043D\u0435\u0434\u0435\u043B\u044C\u043D\u044B\u0439 \u043B\u0438\u043C\u0438\u0442"]
    ]) {
      const w = s[key];
      if (!w || w.pct === null) continue;
      const id = `${p.key}:${key}`;
      if (w.pct < 80) {
        if (sent[id]) delete sent[id], changed = true;
        continue;
      }
      const level = w.pct >= 95 ? 95 : 80;
      if ((sent[id] || 0) >= level) continue;
      sent[id] = level;
      changed = true;
      if (!state.limitAlertsOn || muted()) continue;
      const when = w.resetAt ? `
\u0421\u0431\u0440\u043E\u0441: ${fmtResetLong(w.resetAt)}` : "";
      await reply(state.ownerId, `${level >= 95 ? "\u{1F534}" : "\u{1F7E0}"} <b>${p.name}: ${name} \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u043D \u043D\u0430 ${w.pct}%</b>${when}`).catch(() => {
      });
    }
  }
  if (changed) save();
}
function fmtResetLong(ms) {
  const s = fmtReset(ms);
  return /^\d/.test(s) ? `\u0441\u0435\u0433\u043E\u0434\u043D\u044F \u0432 ${s}` : s;
}
function limitsLines() {
  const snap = limitsApi.snapshot();
  const bar = (p) => {
    const n = Math.round((p || 0) / 10);
    return "\u25B0".repeat(n) + "\u25B1".repeat(10 - n);
  };
  const row = (name, w) => w && w.pct !== null ? `${name} ${bar(w.pct)} ${w.pct}%${w.resetAt ? ` \xB7 \u0434\u043E ${fmtReset(w.resetAt)}` : ""}` : null;
  const out = ["\u{1F4CA} <b>\u041B\u0438\u043C\u0438\u0442\u044B</b>"];
  for (const p of PROVIDERS) {
    const s = snap[p.key];
    const rows = [row("5 \u0447   ", s.five), row("\u043D\u0435\u0434\u0435\u043B\u044F", s.week)].filter(Boolean);
    out.push(`<b>${p.name}</b>`);
    if (rows.length) out.push(...rows);
    else out.push(`<i>${esc(s.error || "\u0437\u0430\u0433\u0440\u0443\u0436\u0430\u044E\u2026")}</i>`);
  }
  return out;
}
function onQuota(body) {
  return limitsApi.handleQuota(body);
}
var readBody = (req) => new Promise((resolve) => {
  let b = "";
  req.on("data", (c) => {
    b += c;
    if (b.length > 2e6) req.destroy();
  });
  req.on("end", () => resolve(b));
});
var server = import_node_http.default.createServer(async (req, res) => {
  const send = (code, obj) => {
    res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(obj));
  };
  if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(401, { error: "unauthorized" });
  const url = new URL(req.url, "http://127.0.0.1");
  try {
    if (url.pathname === "/health") return send(200, { ok: true });
    if (url.pathname === "/session-events" && req.method === "POST") {
      const ev = readSessionEventRequest(await readBody(req));
      if (!ev) return send(400, { ok: false, error: "bad event" });
      send(200, { ok: true });
      onSessionEvent(ev).catch((e) => log("\u0441\u043E\u0431\u044B\u0442\u0438\u0435", e));
      return;
    }
    if (url.pathname === "/quota" && req.method === "POST") {
      const result = await onQuota(await readBody(req));
      if (!result) return send(400, { ok: false, error: { message: "bad request" } });
      return send(200, result);
    }
    if (url.pathname === "/limits" && req.method === "POST") {
      const b = JSON.parse(await readBody(req) || "{}");
      state.useLocalLogins = !!b.useLocal;
      delete state.useClaudeCode;
      state.claudeCodePath = String(b.claudePath || "").trim().replace(/^"|"$/g, "");
      state.codexPath = String(b.codexPath || "").trim().replace(/^"|"$/g, "");
      if (typeof b.alerts === "boolean") state.limitAlertsOn = b.alerts;
      save();
      await limitsApi.refresh();
      return send(200, publicStatus());
    }
    if (url.pathname === "/status") return send(200, publicStatus());
    if (url.pathname === "/projects" && req.method === "POST") {
      const { projects: list } = JSON.parse(await readBody(req) || "{}");
      if (Array.isArray(list)) {
        state.ocProjects = list.filter((p) => p && typeof p.directory === "string" && p.directory).slice(0, 50).map((p) => ({ id: String(p.id || ""), name: String(p.name || baseName(p.directory)).slice(0, 60), directory: p.directory }));
        if (state.project) {
          const same = state.ocProjects.find((x) => sameDir(x.directory, state.project.directory));
          if (same) state.project = { ...state.project, name: same.name };
        }
        save();
      }
      return send(200, { ok: true });
    }
    if (url.pathname === "/token" && req.method === "POST") {
      const { token } = JSON.parse(await readBody(req) || "{}");
      const t = String(token || "").trim();
      if (!/^\d{5,}:[A-Za-z0-9_-]{20,}$/.test(t)) return send(400, { error: "\u042D\u0442\u043E \u043D\u0435 \u043F\u043E\u0445\u043E\u0436\u0435 \u043D\u0430 \u0442\u043E\u043A\u0435\u043D \u0431\u043E\u0442\u0430. \u041E\u043D \u0432\u044B\u0433\u043B\u044F\u0434\u0438\u0442 \u043A\u0430\u043A 123456789:AAE\u2026" });
      state.botToken = t;
      save();
      await connectBot();
      return send(200, publicStatus());
    }
    if (url.pathname === "/unlink" && req.method === "POST") {
      state.ownerId = null;
      state.ownerName = null;
      state.pairCode = newCode();
      state.pending = null;
      save();
      if (status.bot) await host.needsConfiguration(`\u041E\u0442\u043F\u0440\u0430\u0432\u044C\u0442\u0435 \u0431\u043E\u0442\u0443 @${status.bot.username}: /start ${state.pairCode}`).catch(() => {
      });
      return send(200, publicStatus());
    }
    return send(404, { error: "not-found" });
  } catch (e) {
    return send(500, { error: String(e.message || e) });
  }
});
server.listen(PORT, "127.0.0.1", () => {
  void connectBot();
});
