/**
 * Лимиты подписок Claude и ChatGPT (Codex) — общий модуль для расширений «Telegram» и «Офис агентов».
 *
 * Откуда берётся вход (всё — только на этом компьютере):
 *  1) OpenChamber передаёт вход, который хранит OpenCode, когда обновляет страницу «Использование» (POST /quota);
 *  2) если включено в настройках — файлы входа Claude Code (.claude/.credentials.json) и Codex (.codex/auth.json).
 * Файлы только читаются: обновляют вход сами Claude Code и Codex. Наружу уходит лишь запрос остатка
 * к Anthropic / OpenAI; дальше расширение передаёт только проценты и время сброса.
 *
 * Оба адреса неофициальные (ими пользуются сами Claude Code и Codex): если их поменяют — будет «нет данных».
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readQuotaProviderRequest } from '@openchamber/sdk';

export const CLAUDE_IDS = ['anthropic', 'claude-agent', 'claude-code'];
export const CHATGPT_IDS = ['openai', 'codex', 'chatgpt'];
export const QUOTA_PROVIDERS = [...CLAUDE_IDS, ...CHATGPT_IDS];

const ANTHROPIC_URL = process.env.ANTHROPIC_USAGE_URL || 'https://api.anthropic.com/api/oauth/usage';
const CHATGPT_URL = process.env.CHATGPT_USAGE_URL || 'https://chatgpt.com/backend-api/wham/usage';

export const PROVIDERS = [
  { key: 'claude', name: 'Claude' },
  { key: 'chatgpt', name: 'ChatGPT' },
];

const toMs = (v) => {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return v < 1e12 ? v * 1000 : v;
  const n = Number(v);
  if (Number.isFinite(n)) return n < 1e12 ? n * 1000 : n;
  const d = Date.parse(v);
  return Number.isFinite(d) ? d : 0;
};

const jwtExp = (token) => {
  try {
    const p = JSON.parse(Buffer.from(String(token).split('.')[1], 'base64url').toString('utf8'));
    return p.exp ? p.exp * 1000 : 0;
  } catch {
    return 0;
  }
};

function driveDirs(name) {
  return process.platform === 'win32' ? [...'CDEFGH'].map((d) => `${d}:\\${name}`) : [];
}

function readJsonFirst(files) {
  for (const f of files) {
    try {
      return { file: f, json: JSON.parse(fs.readFileSync(f, 'utf8')) };
    } catch {
      /* нет файла или он битый — следующий */
    }
  }
  return null;
}

const asFile = (p, file) => (/\.json$/i.test(p) ? p : path.join(p, file));
const clean = (p) => String(p || '').trim().replace(/^"|"$/g, '');

function claudeLocal(dir) {
  const dirs = [clean(dir), process.env.CLAUDE_CONFIG_DIR, path.join(os.homedir(), '.claude'), ...driveDirs('.claude')].filter(Boolean);
  const r = readJsonFirst([...new Set(dirs)].map((d) => asFile(d, '.credentials.json')));
  const o = r && r.json && r.json.claudeAiOauth;
  if (!o || !o.accessToken) return null;
  return { file: r.file, access: o.accessToken, expires: toMs(o.expiresAt), plan: o.subscriptionType || null };
}

function codexLocal(dir) {
  const dirs = [clean(dir), process.env.CODEX_HOME, path.join(os.homedir(), '.codex'), ...driveDirs('.codex')].filter(Boolean);
  const r = readJsonFirst([...new Set(dirs)].map((d) => asFile(d, 'auth.json')));
  const t = r && r.json && r.json.tokens;
  if (!t || !t.access_token) return null;
  return { file: r.file, access: t.access_token, accountId: t.account_id || null, expires: jwtExp(t.access_token), plan: null };
}

async function getJson(url, headers) {
  const r = await fetch(url, { headers: { Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(15000) });
  if (r.status === 401 || r.status === 403) {
    const e = new Error('вход устарел');
    e.auth = true;
    throw e;
  }
  if (!r.ok) throw new Error(`сервер ответил ${r.status}`);
  return r.json();
}

async function fetchClaude(cred) {
  const j = await getJson(ANTHROPIC_URL, { Authorization: `Bearer ${cred.access}`, 'anthropic-beta': 'oauth-2025-04-20' });
  const w = (x) => (x && typeof x.utilization === 'number' ? { pct: Math.round(x.utilization), resetAt: toMs(x.resets_at) || null } : null);
  return { five: w(j.five_hour), week: w(j.seven_day) };
}

async function fetchChatGPT(cred) {
  const h = { Authorization: `Bearer ${cred.access}`, 'User-Agent': 'codex-cli' };
  if (cred.accountId) h['ChatGPT-Account-Id'] = cred.accountId;
  const j = await getJson(CHATGPT_URL, h);
  const rl = j.rate_limit || j.rateLimit || {};
  const now = Date.now();
  const w = (x) => {
    if (!x || typeof x.used_percent !== 'number') return null;
    const resetAt = x.reset_at ? toMs(x.reset_at) : x.reset_after_seconds ? now + x.reset_after_seconds * 1000 : null;
    return { pct: Math.round(x.used_percent), resetAt, seconds: x.limit_window_seconds || null };
  };
  const wins = [w(rl.primary_window), w(rl.secondary_window)].filter(Boolean);
  // короткое окно (≤ суток) — «5 ч», длинное — «неделя»
  const five = wins.find((x) => x.seconds && x.seconds <= 86400) || wins[0] || null;
  const week = wins.find((x) => x !== five) || null;
  return { five, week, plan: j.plan_type || null };
}

const HOW = {
  claude: 'нет входа в Claude по подписке: включите «Брать вход из Claude Code и Codex» в настройках или укажите папку .claude',
  chatgpt: 'нет входа в ChatGPT: войдите в Codex (или в ChatGPT в OpenCode) и включите «Брать вход из Claude Code и Codex»',
};
const EXPIRED = {
  claude: 'вход Claude Code истёк — обновится, когда агент Claude снова поработает',
  chatgpt: 'вход Codex истёк — обновится, когда Codex снова поработает',
};

/**
 * @param {{ settings: () => { useLocal?: boolean, claudePath?: string, codexPath?: string }, onUpdate?: (snap) => void, label?: string }} opts
 */
export function createLimits({ settings, onUpdate, label = 'расширение' }) {
  const data = { claude: null, chatgpt: null };
  for (const p of PROVIDERS) data[p.key] = { five: null, week: null, at: 0, error: null, source: null, plan: null };
  const fromOC = { claude: null, chatgpt: null };
  let received = null;
  let running = null;

  function credFor(key) {
    const s = settings() || {};
    if (s.useLocal) {
      const c = key === 'claude' ? claudeLocal(s.claudePath) : codexLocal(s.codexPath);
      if (c) return { ...c, source: c.file };
    }
    return fromOC[key] ? { ...fromOC[key], source: 'OpenCode' } : null;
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
    if (cred.expires && cred.expires < Date.now() + 30000) {
      d.error = cred.source === 'OpenCode' ? 'вход устарел — откройте «Использование» в OpenChamber' : EXPIRED[key];
      return;
    }
    try {
      const r = key === 'claude' ? await fetchClaude(cred) : await fetchChatGPT(cred);
      Object.assign(d, { five: r.five, week: r.week, plan: r.plan || cred.plan || null, at: Date.now(), error: null });
    } catch (e) {
      d.error = e.auth ? (cred.source === 'OpenCode' ? 'вход устарел — откройте «Использование» в OpenChamber' : EXPIRED[key]) : `нет данных (${e.message})`;
    }
  }

  async function refresh() {
    if (running) return running;
    running = (async () => {
      await Promise.all(PROVIDERS.map((p) => refreshOne(p.key)));
      try {
        onUpdate && onUpdate(snapshot());
      } catch {
        /* ничего */
      }
    })().finally(() => (running = null));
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
    const creds = (req.input && req.input.credentials) || {};
    received = Object.entries(creds).map(([id, c]) => `${id}: ${c && c.type ? c.type : '?'} [${Object.keys(c || {}).filter((k) => k !== 'type').join(', ')}]`);
    const pick = (ids) => ids.map((i) => creds[i]).find((c) => c && c.type === 'oauth' && c.access);
    const cl = pick(CLAUDE_IDS);
    const gp = pick(CHATGPT_IDS);
    fromOC.claude = cl ? { access: cl.access, expires: cl.expires || 0 } : null;
    fromOC.chatgpt = gp ? { access: gp.access, expires: gp.expires || 0, accountId: gp.accountId || null } : null;
    await refresh();
    const windows = {};
    const put = (k, w, sec) => {
      if (w && w.pct !== null && w.pct !== undefined) windows[k] = { usedPercent: w.pct, windowSeconds: sec, resetAt: w.resetAt || null };
    };
    put('5h', data.claude.five, 18000);
    put('weekly', data.claude.week, 604800);
    put('chatgpt-5h', data.chatgpt.five, 18000);
    put('chatgpt-weekly', data.chatgpt.week, 604800);
    const errs = PROVIDERS.filter((p) => data[p.key].error && !data[p.key].five).map((p) => `${p.name}: ${data[p.key].error}`);
    if (!Object.keys(windows).length) return { ok: true, data: { ok: false, configured: true, error: errs.join('; ') || 'нет данных', usage: null } };
    return {
      ok: true,
      data: { ok: true, configured: true, planLabel: `Claude + ChatGPT (${label})`, ...(errs.length ? { error: errs.join('; ') } : {}), usage: { windows } },
    };
  }

  function start() {
    setTimeout(() => void refresh(), 3000);
    setInterval(() => void refresh(), 5 * 60 * 1000);
  }

  return { refresh, snapshot, handleQuota, start };
}

/** «сегодня в 19:10» / «пт 15:00» */
export function fmtReset(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const hh = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (d.toDateString() === new Date().toDateString()) return hh;
  return `${['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][d.getDay()]} ${hh}`;
}
