'use strict';
/**
 * Telegram для OpenChamber: фоновая служба.
 *
 * Сначала выбираете проект, дальше пишете боту — сообщения уходят руководителю этого проекта
 * (его последней сессии; если сессии нет — начинается новая). Ответы агентов, вопросы, запросы
 * разрешений и ошибки приходят в Telegram; на вопросы и разрешения отвечаете кнопками.
 *
 * Бот отвечает только одному владельцу: тому, кто прислал /start с кодом из панели расширения.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { createServiceHost, readSessionEventRequest } from '@openchamber/sdk';
import { createLimits, fmtReset, PROVIDERS } from './limits.js';

const PORT = Number(process.env.OPENCHAMBER_SERVICE_PORT);
const TOKEN = process.env.OPENCHAMBER_SERVICE_TOKEN || '';
const OC = (process.env.OPENCHAMBER_OPENCODE_URL || '').replace(/\/+$/, '');
const DATA = process.env.OPENCHAMBER_SERVICE_DATA_DIR || process.cwd();
const TG = (process.env.TELEGRAM_API_BASE || 'https://api.telegram.org').replace(/\/+$/, '');
const host = createServiceHost({ env: process.env });

const TG_TEXT_MAX = 4000;
const MSG_MAP_MAX = 800;

const ROLE = {
  lead: 'Руководитель',
  developer: 'Разработчик',
  reviewer: 'Ревьюер',
  integrator: 'Интегратор',
  tester: 'Тестировщик',
  explore: 'Поиск',
  general: 'Помощник',
};

// ───────────────────────── состояние ─────────────────────────

const STATE_FILE = path.join(DATA, 'telegram.json');
/**
 * botToken, ownerId (chat id владельца), pairCode, project ({ id, directory, name }),
 * target (sessionId, в который пишем сейчас), msgSession ({ telegramMessageId: sessionId }),
 * pending (ожидаемый ввод: { kind: 'new' } | { kind: 'form', ... })
 */
let state = { botToken: '', ownerId: null, pairCode: '', project: null, target: null, msgSession: {}, pending: null };
try {
  state = { ...state, ...JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) };
} catch {
  /* первый запуск */
}
if (!state.pairCode) state.pairCode = newCode();
const save = () => {
  try {
    fs.mkdirSync(DATA, { recursive: true });
    fs.writeFileSync(STATE_FILE + '.tmp', JSON.stringify(state, null, 2));
    fs.renameSync(STATE_FILE + '.tmp', STATE_FILE);
  } catch (e) {
    log('не удалось сохранить состояние', e);
  }
};
function newCode() {
  return String(crypto.randomInt(100000, 999999));
}

const status = { bot: null, lastError: '', polling: false };
const log = (...a) => console.error('[telegram]', ...a);

// ───────────────────────── Telegram API ─────────────────────────

async function tg(method, body, { timeoutMs = 20000 } = {}) {
  if (!state.botToken) throw new Error('нет токена бота');
  const r = await fetch(`${TG}/bot${state.botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const j = await r.json().catch(() => ({ ok: false, description: `HTTP ${r.status}` }));
  if (!j.ok) {
    const err = new Error(j.description || `Telegram: ${method} не удался`);
    err.code = j.error_code;
    throw err;
  }
  return j.result;
}

const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

/** Делит длинный текст на части не длиннее лимита Telegram, по возможности по абзацам. */
function chunks(text, max = TG_TEXT_MAX) {
  const out = [];
  let rest = String(text || '');
  while (rest.length > max) {
    let cut = rest.lastIndexOf('\n\n', max);
    if (cut < max * 0.5) cut = rest.lastIndexOf('\n', max);
    if (cut < max * 0.5) cut = rest.lastIndexOf(' ', max);
    if (cut < max * 0.5) cut = max;
    let piece = rest.slice(0, cut);
    if ((piece.match(/```/g) || []).length % 2 === 1) {
      const fence = piece.lastIndexOf('```');
      if (fence > max * 0.3) cut = fence;
      piece = rest.slice(0, cut);
    }
    out.push(piece);
    rest = rest.slice(cut).replace(/^\s+/, '');
  }
  if (rest) out.push(rest);
  return out.length ? out : [''];
}

/** Отправить владельцу. html — уже экранированный заголовок, body — сырой текст. Возвращает id последнего сообщения. */
/**
 * Отправить владельцу. html — готовый заголовок, body — текст агента (markdown → оформление Telegram).
 * Длинный ответ сворачивается в раскрывающуюся цитату, очень длинный — делится на сообщения.
 */
// ── «Не беспокоить»: автоматические сообщения (ответы, вопросы, ошибки, лимиты) не приходят ──
const muted = () => state.muteUntil === -1 || (state.muteUntil || 0) > Date.now();
function muteLabel() {
  if (state.muteUntil === -1) return 'пока не включите';
  const d = new Date(state.muteUntil);
  const hh = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return d.toDateString() === new Date().toDateString() ? `до ${hh}` : `до завтра ${hh}`;
}
function countMissed() {
  state.missed = (state.missed || 0) + 1;
  save();
}
/** Автоматическое уведомление: при «Не беспокоить» не отправляется, только считается. */
async function notify(args) {
  if (muted()) return countMissed();
  return sendOwner(args);
}

async function sendOwner({ html = '', body = '', buttons = null, sessionId = null, markdown = false }) {
  if (!state.ownerId) return null;
  const parts = chunks(body, TG_TEXT_MAX - html.length - 400);
  let lastId = null;
  for (let i = 0; i < parts.length; i++) {
    const first = i === 0;
    const last = i === parts.length - 1;
    let b = markdown ? md(parts[i]) : esc(parts[i]);
    if (markdown && parts[i].length > 900) b = `<blockquote expandable>${b}</blockquote>`;
    const head = first && html ? html : !first ? '<i>…продолжение</i>' : '';
    const text = head + (b ? (head ? '\n\n' : '') + b : '');
    let msg;
    const payload = {
      chat_id: state.ownerId,
      text: text || '…',
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      ...(last && buttons ? { reply_markup: { inline_keyboard: buttons } } : {}),
    };
    try {
      msg = await tg('sendMessage', payload);
    } catch (e) {
      // оформление не прошло проверку Telegram — шлём простым текстом
      if (!/parse|entities|tag/i.test(String(e.message))) throw e;
      msg = await tg('sendMessage', { ...payload, text: (first && html ? html + '\n\n' : '') + esc(parts[i]) });
    }
    lastId = msg.message_id;
    if (sessionId) rememberMsg(msg.message_id, sessionId);
  }
  return lastId;
}

/** Markdown агента → HTML Telegram: заголовки, жирный, курсив, код, блоки кода, списки, ссылки. */
function md(src) {
  const blocks = [];
  let s = String(src || '').replace(/```[^\n]*\n([\s\S]*?)```/g, (_, code) => {
    blocks.push(`<pre>${esc(code.replace(/\n$/, ''))}</pre>`);
    return `\u0000${blocks.length - 1}\u0000`;
  });
  const inline = [];
  s = s.replace(/`([^`\n]+)`/g, (_, code) => {
    inline.push(`<code>${esc(code)}</code>`);
    return `\u0001${inline.length - 1}\u0001`;
  });
  s = esc(s)
    .replace(/^#{1,6}\s+(.+)$/gm, '<b>$1</b>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
    .replace(/__([^_\n]+)__/g, '<b>$1</b>')
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<i>$2</i>')
    .replace(/^(\s*)[-*]\s+/gm, '$1• ')
    .replace(/^\s*---+\s*$/gm, '──────────')
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\n{3,}/g, '\n\n');
  s = s.replace(/\u0001(\d+)\u0001/g, (_, i) => inline[Number(i)]);
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[Number(i)]).trim();
}

function rememberMsg(messageId, sessionId) {
  state.msgSession[messageId] = sessionId;
  const keys = Object.keys(state.msgSession);
  if (keys.length > MSG_MAP_MAX) for (const k of keys.slice(0, keys.length - MSG_MAP_MAX)) delete state.msgSession[k];
  save();
}

const reply = (chatId, text, extra = {}) =>
  tg('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra });

// ───────────────────────── OpenCode (только чтение) ─────────────────────────

async function ocGet(p) {
  if (!OC) throw new Error('нет доступа к OpenCode (разрешите чтение сессий в настройках расширения)');
  const r = await fetch(OC + p, { headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' } });
  if (!r.ok) throw new Error(`OpenCode ${r.status}`);
  return r.json();
}
const listOf = (j) => (Array.isArray(j) ? j : (j && (j.data || j.items)) || []);

const sessionCache = new Map(); // id -> { title, agent, parentId, projectId, directory, updated }

/** Время в мс: OpenCode пишет и миллисекунды, и секунды, и строки ISO. */
function toMs(v) {
  if (typeof v === 'string') {
    const n = Number(v);
    v = Number.isFinite(n) ? n : Date.parse(v);
  }
  if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
  return v < 1e11 ? v * 1000 : v;
}

function normSession(s) {
  if (!s || !s.id) return null;
  const directory = s.directory || (s.location && (s.location.directory || s.location.path)) || null;
  return {
    id: s.id,
    title: s.title || 'Сессия',
    agent: s.agent || null,
    parentId: s.parentID || s.parentId || null,
    projectId: s.projectID || s.projectId || null,
    directory,
    updated: toMs(s.time && (s.time.updated || s.time.created)),
    archived: !!(s.time && s.time.archived),
  };
}

async function recentSessions(limit = 60) {
  let raw;
  try {
    raw = await ocGet(`/api/session?limit=${limit}&order=desc`);
  } catch {
    raw = await ocGet('/api/session');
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

const baseName = (d) => String(d || '').split(/[\\/]/).filter(Boolean).pop() || String(d || '');

const normDir = (d) => String(d || '').replace(/[\\/]+/g, '/').replace(/\/+$/, '').toLowerCase();
const sameDir = (a, b) => !!a && !!b && normDir(a) === normDir(b);
const underDir = (child, parent) => !!child && !!parent && (normDir(child) + '/').startsWith(normDir(parent) + '/');

/** OpenCode project id → папка (чтобы понять, к какому проекту относится сессия) */
let worktreeById = new Map();
async function loadWorktrees() {
  try {
    const m = new Map();
    for (const p of listOf(await ocGet('/api/project'))) {
      const dir = p.worktree || p.directory || p.path;
      if (p.id && dir && dir !== '/') m.set(p.id, dir);
    }
    worktreeById = m;
  } catch (e) {
    log('проекты OpenCode:', e.message);
  }
  return worktreeById;
}
const sessionDir = (s) => s.directory || (s.projectId && worktreeById.get(s.projectId)) || null;

/**
 * Проекты как в OpenChamber (названия и список присылает панель расширения),
 * иначе — папки проектов OpenCode без повторов. Свежие — выше.
 */
async function projects() {
  await loadWorktrees();
  let list;
  if (Array.isArray(state.ocProjects) && state.ocProjects.length) {
    list = state.ocProjects.map((p) => ({ id: p.id, directory: p.directory, name: p.name || baseName(p.directory), updated: 0 }));
  } else {
    const seen = new Map();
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
    /* без сессий */
  }
  return list.sort((a, b) => b.updated - a.updated || a.name.localeCompare(b.name));
}

const inProject = (s, p) => !!p && underDir(sessionDir(s), p.directory);

/** Руководитель проекта: последняя корневая сессия (агент lead, если такая есть). */
async function leadSession(p) {
  await loadWorktrees();
  const roots = (await recentSessions()).filter((s) => !s.parentId && inProject(s, p));
  return roots.find((s) => s.agent === 'lead') || roots[0] || null;
}

// ───────────────────────── меню бота ─────────────────────────
//
// Всё управление — через одно «живое» сообщение-меню с кнопками, которое меняется на месте.
// Обычный текст всегда уходит туда, что указано в строке «Пишу» главного меню.

const KEYBOARD = {
  keyboard: [[{ text: '🏠 Меню' }, { text: '📋 Задачи' }, { text: '🆕 Новая задача' }]],
  resize_keyboard: true,
  is_persistent: true,
  input_field_placeholder: 'Сообщение руководителю…',
};
const KEY_CMD = { '🏠 Меню': 'menu', '📋 Задачи': 'tasks', '🆕 Новая задача': 'new' };

const HELP = [
  '<b>Как пользоваться</b>',
  '',
  '🏠 <b>Меню</b> — всё управление здесь: проект, кому пишу, задачи, остановка.',
  '💬 <b>Писать</b> — просто отправьте текст. Он уйдёт тому, кто указан в строке «Пишу».',
  '🆕 <b>Новая задача</b> — новый руководитель в текущем проекте.',
  '📋 <b>Задачи</b> — все задачи проекта; откройте любую, чтобы посмотреть её или писать туда.',
  '',
  'Ответы руководителя, вопросы и запросы разрешений приходят сами.',
  'Под каждым ответом есть кнопка «💬 Ответить» — следующий текст уйдёт в эту задачу.',
  '🔕 <b>Не беспокоить</b> — кнопка в меню или /mute: бот перестанет присылать сообщения сам (на час, до утра или пока не включите). /unmute — включить.',
  '📊 Напишите «лимит» — пришлю остаток лимитов Claude и ChatGPT.',
].join('\n');

const STATUS_RU = { busy: '⚙️ работает', idle: '☕ свободен', waiting: '❓ ждёт вашего ответа' };
const STATUS_ICON = { busy: '⚙️', idle: '☕', waiting: '❓' };

/** Короткие ключи для кнопок (у Telegram лимит 64 байта на кнопку). */
const keyOf = new Map();
const sidOf = new Map();
let keySeq = 0;
function k(sid) {
  if (!keyOf.has(sid)) {
    const key = (++keySeq).toString(36);
    keyOf.set(sid, key);
    sidOf.set(key, sid);
  }
  return keyOf.get(sid);
}

const statusCache = new Map(); // sid -> { at, status }
async function statusOf(sid) {
  const c = statusCache.get(sid);
  if (c && Date.now() - c.at < 3000) return c.status;
  let st = 'idle';
  try {
    st = (await host.sessions.status(sid)).status;
  } catch {
    st = 'idle';
  }
  statusCache.set(sid, { at: Date.now(), status: st });
  return st;
}

/** Помощники задачи, которые сейчас работают. */
async function busyHelpers(sid) {
  try {
    const kids = listOf(await ocGet('/api/session/active')).map(normSession).filter((x) => x && x.parentId === sid);
    const out = [];
    for (const kid of kids) if ((await statusOf(kid.id)) !== 'idle') out.push(kid);
    return out;
  } catch {
    return [];
  }
}

const ago = (ms) => {
  if (!ms || ms < 1e12) return '';
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (m < 1) return 'только что';
  if (m < 60) return `${m} мин назад`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ч назад`;
  return `${Math.round(h / 24)} д назад`;
};
const cut = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));
const helpersLine = (list) =>
  list.length ? `👥 Помощники: ${[...new Set(list.map((x) => `${ROLE_ICON[x.agent] || '🤖'} ${ROLE[x.agent] || x.agent || 'помощник'}`))].join(', ')}` : '';

async function currentTarget() {
  await loadWorktrees();
  if (state.target) {
    const s = await sessionInfo(state.target);
    if (s && !s.archived && (!state.project || inProject(s, state.project))) return s;
  }
  if (!state.project) return null;
  return leadSession(state.project);
}

const openAsks = () => {
  for (const [id, a] of asks) if (a.at && Date.now() - a.at > 24 * 3600 * 1000) asks.delete(id); // старше суток — уже не ждут
  return [...asks.entries()].filter(([, a]) => a.kind);
};

// ── экраны: каждый возвращает { text, rows } ──

async function screenHome() {
  if (!state.project) {
    return {
      text: '🏠 <b>Главное меню</b>\n\nСначала выберите проект — дальше всё общение идёт с его руководителем.' + (muted() ? `\n\n🔕 Уведомления выключены ${muteLabel()}` : ''),
      rows: [
        [{ text: '📁 Выбрать проект', callback_data: 'nav:proj' }],
        [muted() ? { text: '🔔 Включить уведомления', callback_data: 'act:unmute' } : { text: '🔕 Не беспокоить', callback_data: 'nav:mute' }],
        [{ text: '❔ Как пользоваться', callback_data: 'nav:help' }],
      ],
    };
  }
  const t = await currentTarget();
  const lines = ['🏠 <b>Главное меню</b>', '', `📁 Проект: <b>${esc(state.project.name)}</b>`];
  const rows = [];
  let st = null;
  if (t) {
    st = await statusOf(t.id);
    const helpers = await busyHelpers(t.id);
    lines.push(`💬 Пишу: <b>${esc(roleTitle(t))}</b>`);
    lines.push(`${STATUS_RU[st] || st}${helpers.length && st === 'idle' ? ' · ждёт помощников' : ''}`);
    if (helpers.length) lines.push(helpersLine(helpers));
  } else {
    lines.push('💬 Задач пока нет — напишите сообщение, и руководитель начнёт новую.');
  }
  lines.push('', ...limitsLines());
  if (muted()) lines.push('', `🔕 Уведомления выключены ${muteLabel()}${state.missed ? ` · пропущено: ${state.missed}` : ''}`);
  const pending = openAsks();
  if (pending.length) lines.push('', `❗ Ждут вашего ответа: <b>${pending.length}</b>`);
  lines.push('', '<i>Чтобы написать — просто отправьте сообщение.</i>');

  if (pending.length) rows.push([{ text: `❗ Ответить на вопросы (${pending.length})`, callback_data: 'nav:asks' }]);
  rows.push([{ text: '📋 Задачи · кому пишу', callback_data: 'nav:tasks' }, { text: '🆕 Новая задача', callback_data: 'act:new' }]);
  if (t && st === 'busy') rows.push([{ text: '⏹ Остановить', callback_data: `act:stop:${k(t.id)}` }]);
  rows.push([muted() ? { text: '🔔 Включить уведомления', callback_data: 'act:unmute' } : { text: '🔕 Не беспокоить', callback_data: 'nav:mute' }]);
  rows.push([{ text: '📁 Сменить проект', callback_data: 'nav:proj' }, { text: '🔄 Обновить', callback_data: 'nav:home' }]);
  return { text: lines.join('\n'), rows };
}

function screenMute() {
  return {
    text:
      '🔕 <b>Не беспокоить</b>\n\nБот перестанет сам присылать ответы руководителя, вопросы, запросы разрешений, ошибки и предупреждения о лимитах.\n' +
      'Меню и ответы на ваши сообщения работают как обычно; вопросы копятся в «Ждут ответа».\n\nНа сколько выключить?',
    rows: [
      [{ text: '1 час', callback_data: 'act:mute:60' }, { text: '3 часа', callback_data: 'act:mute:180' }],
      [{ text: 'До 9:00 утра', callback_data: 'act:mute:morning' }, { text: 'Пока не включу', callback_data: 'act:mute:forever' }],
      [{ text: '⬅ Назад', callback_data: 'nav:home' }],
    ],
  };
}

function setMute(arg) {
  if (arg === 'off') {
    state.muteUntil = 0;
  } else if (arg === 'forever') {
    state.muteUntil = -1;
  } else if (arg === 'morning') {
    const d = new Date();
    if (d.getHours() >= 9) d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    state.muteUntil = d.getTime();
  } else {
    state.muteUntil = Date.now() + (Number(arg) || 60) * 60000;
  }
  if (arg !== 'off') state.missed = 0;
  save();
}

function unmuteNote() {
  const n = state.missed || 0;
  state.missed = 0;
  save();
  return `🔔 Уведомления включены.${n ? `\nПока было тихо, пропущено: ${n}. Ответы — в «📋 Задачи», вопросы — в «❗ Ждут ответа».` : ''}`;
}

let projectChoices = [];
async function screenProjects() {
  projectChoices = await projects();
  if (!projectChoices.length) return { text: 'Не вижу проектов. Откройте проект в OpenChamber и нажмите «Обновить».', rows: [[{ text: '🔄 Обновить', callback_data: 'nav:proj' }]] };
  const rows = projectChoices
    .slice(0, 12)
    .map((p, i) => [{ text: `${state.project && sameDir(state.project.directory, p.directory) ? '✅' : '📁'} ${p.name}${p.updated ? ` · ${ago(p.updated)}` : ''}`, callback_data: `proj:${i}` }]);
  if (state.project) rows.push([{ text: '⬅ Назад', callback_data: 'nav:home' }]);
  return { text: '📁 <b>Выберите проект</b>\n\nСообщения будут уходить руководителю этого проекта.', rows };
}

async function screenTasks() {
  if (!state.project) return screenProjects();
  await loadWorktrees();
  const all = (await recentSessions()).filter((s) => !s.parentId && inProject(s, state.project)).slice(0, 10);
  const cur = await currentTarget();
  const rows = [];
  const lines = [`📋 <b>Задачи</b> · ${esc(state.project.name)}`, ''];
  if (!all.length) lines.push('Задач пока нет.');
  for (const s of all) {
    const st = await statusOf(s.id);
    const mark = cur && cur.id === s.id ? '👉 ' : '';
    lines.push(`${mark}${STATUS_ICON[st] || '•'} <b>${esc(cut(s.title, 40))}</b>${ago(s.updated) ? ` · ${ago(s.updated)}` : ''}`);
    rows.push([{ text: `${cur && cur.id === s.id ? '👉' : STATUS_ICON[st] || '•'} ${cut(s.title, 45)}`, callback_data: `task:${k(s.id)}` }]);
  }
  lines.push('', '<i>⚙️ работает · ☕ свободна · ❓ ждёт ответа · 👉 сюда сейчас пишу</i>');
  rows.push([{ text: '🆕 Новая задача', callback_data: 'act:new' }, { text: '⬅ Меню', callback_data: 'nav:home' }]);
  return { text: lines.join('\n'), rows };
}

async function screenTask(sid) {
  const s = await sessionInfo(sid);
  if (!s) return { text: 'Задача не найдена.', rows: [[{ text: '⬅ Задачи', callback_data: 'nav:tasks' }]] };
  const st = await statusOf(sid);
  const helpers = await busyHelpers(sid);
  const cur = await currentTarget();
  const isCur = cur && cur.id === sid;
  let last = null;
  try {
    last = await lastReplyText(sid);
  } catch {
    /* нет ответа */
  }
  const lines = [
    `${ROLE_ICON[s.agent] || '💬'} <b>${esc(s.title)}</b>`,
    `<i>📁 ${esc(projectName(sessionDir(s)) || '')}${ago(s.updated) ? ` · обновлено ${ago(s.updated)}` : ''}</i>`,
    '',
    `${STATUS_RU[st] || st}${helpers.length && st === 'idle' ? ' · ждёт помощников' : ''}`,
  ];
  if (helpers.length) lines.push(helpersLine(helpers));
  if (isCur) lines.push('👉 Сейчас сообщения уходят сюда');
  if (last) lines.push('', '<b>Последний ответ:</b>', `<blockquote>${esc(cut(last.text.replace(/\n{2,}/g, '\n'), 500))}</blockquote>`);
  const key = k(sid);
  const rows = [];
  if (!isCur) rows.push([{ text: '💬 Писать сюда', callback_data: `act:target:${key}` }]);
  if (last && last.text.length > 500) rows.push([{ text: '📜 Показать ответ полностью', callback_data: `act:full:${key}` }]);
  const ctl = [];
  if (st === 'busy') ctl.push({ text: '⏹ Остановить', callback_data: `act:stop:${key}` });
  ctl.push({ text: '🔁 Повторить', callback_data: `act:retry:${key}` });
  rows.push(ctl);
  rows.push([{ text: '⬅ Задачи', callback_data: 'nav:tasks' }, { text: '🏠 Меню', callback_data: 'nav:home' }]);
  return { text: lines.join('\n'), rows };
}

function screenAsks() {
  const list = openAsks();
  if (!list.length) return { text: '✅ Сейчас никто не ждёт вашего ответа.', rows: [[{ text: '⬅ Меню', callback_data: 'nav:home' }]] };
  const rows = list.slice(0, 10).map(([id, a]) => [{ text: `${a.kind === 'perm' ? '🔐' : a.kind === 'retry' ? '❌' : '❓'} ${cut(a.title || 'Запрос', 50)}`, callback_data: `ask:${id}` }]);
  rows.push([{ text: '⬅ Меню', callback_data: 'nav:home' }]);
  return { text: '❗ <b>Ждут вашего ответа</b>\n\nНажмите, чтобы ответить.', rows };
}

const screenHelp = () => ({ text: HELP, rows: [[{ text: '⬅ Меню', callback_data: 'nav:home' }]] });

/** Показать экран: правкой того же сообщения, либо новым сообщением-меню. */
async function show(chatId, screen, editId) {
  const markup = { inline_keyboard: screen.rows };
  if (editId) {
    try {
      await tg('editMessageText', { chat_id: chatId, message_id: editId, text: screen.text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: markup });
      return editId;
    } catch (e) {
      if (/not modified/i.test(String(e.message))) return editId;
    }
  }
  // старое меню убираем, чтобы в чате было одно живое
  if (state.menuMsgId && state.menuMsgId !== editId) {
    tg('editMessageReplyMarkup', { chat_id: chatId, message_id: state.menuMsgId, reply_markup: { inline_keyboard: [] } }).catch(() => {});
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
    await reply(chatId, `📨 Отправлено → <b>${esc(roleTitle(s))}</b>\n<i>Ответ придёт сюда.</i>`, {
      reply_markup: { inline_keyboard: [[{ text: '🏠 Меню', callback_data: 'nav:home' }]] },
    });
  } catch (e) {
    await reply(chatId, `⚠️ Не удалось отправить: ${esc(e.message)}`);
  }
}

async function startNew(chatId, text) {
  if (!state.project) return show(chatId, await screenProjects());
  try {
    const r = await host.sessions.start({ prompt: text, directory: state.project.directory });
    state.target = r.sessionId;
    void watch(r.sessionId);
    save();
    await reply(chatId, `🆕 Новая задача в <b>${esc(state.project.name)}</b> начата.\n💬 Дальше пишу сюда. Ответ руководителя придёт в этот чат.`, {
      reply_markup: { inline_keyboard: [[{ text: '🏠 Меню', callback_data: 'nav:home' }]] },
    });
  } catch (e) {
    await reply(chatId, `⚠️ Не удалось начать задачу: ${esc(e.message)}`);
  }
}

function projectName(dir) {
  if (!dir) return '';
  const p = (state.ocProjects || []).find((x) => underDir(dir, x.directory));
  return p ? p.name : baseName(dir);
}

function whereHtml(s, proj) {
  const icon = (s.agent && ROLE_ICON[s.agent]) || '🤖';
  const role = s.agent ? ROLE[s.agent] || s.agent : 'Агент';
  return `${icon} <b>${esc(role)}</b> · ${esc(s.title)}${proj ? `\n<i>📁 ${esc(proj)}</i>` : ''}`;
}

const ROLE_ICON = { lead: '🧑‍💼', developer: '👨‍💻', reviewer: '🔍', integrator: '🧩', tester: '🧪', explore: '🗺', general: '🤖' };

function roleTitle(s) {
  if (!s) return 'сессия';
  const role = s.agent ? ROLE[s.agent] || s.agent : '';
  return role ? `${role} · ${s.title}` : s.title;
}

const LIMITS_KB = { inline_keyboard: [[{ text: '🔄 Обновить', callback_data: 'act:limits' }, { text: '🏠 Меню', callback_data: 'nav:home' }]] };

async function onCommand(chatId, cmd, arg) {
  switch (cmd) {
    case 'start':
    case 'menu':
      return show(chatId, await screenHome());
    case 'help':
      return show(chatId, screenHelp());
    case 'mute':
      if (arg) {
        setMute(/^\d+$/.test(arg) ? String(Number(arg) * 60) : arg === 'утро' || arg === 'morning' ? 'morning' : 'forever');
        return reply(chatId, `🔕 Уведомления выключены ${muteLabel()}. Включить — /unmute или кнопкой в меню.`);
      }
      return show(chatId, screenMute());
    case 'unmute':
      setMute('off');
      return reply(chatId, unmuteNote());
    case 'limits':
    case 'limit': {
      await limitsApi.refresh();
      return reply(chatId, limitsLines().join('\n'), { reply_markup: LIMITS_KB });
    }
    case 'project':
    case 'projects':
      return show(chatId, await screenProjects());
    case 'tasks':
    case 'sessions':
      return show(chatId, await screenTasks());
    case 'new':
      if (arg) return startNew(chatId, arg);
      return askNewTask(chatId);
    case 'status':
      return show(chatId, await screenHome());
    case 'stop': {
      const t = await currentTarget();
      if (!t) return reply(chatId, 'Останавливать нечего.');
      return stopTask(chatId, t.id);
    }
    case 'cancel':
      state.pending = null;
      save();
      return show(chatId, await screenHome());
    default:
      return show(chatId, await screenHome());
  }
}

async function askNewTask(chatId, editId) {
  if (!state.project) return show(chatId, await screenProjects(), editId);
  state.pending = { kind: 'new' };
  save();
  return show(
    chatId,
    {
      text: `🆕 <b>Новая задача</b> · ${esc(state.project.name)}\n\nНапишите, что нужно сделать — следующим сообщением. Задачу получит новый руководитель.`,
      rows: [[{ text: '✖ Отмена', callback_data: 'act:cancel' }]],
    },
    editId,
  );
}

async function stopTask(chatId, sid) {
  try {
    const r = await host.sessions.stop(sid);
    statusCache.delete(sid);
    return reply(chatId, r.stopped ? '⏹ Остановил.' : 'Сейчас ничего не выполнялось.');
  } catch (e) {
    return reply(chatId, `⚠️ Не удалось остановить: ${esc(e.message)}`);
  }
}

async function onText(chatId, msg) {
  const text = String(msg.text || '').trim();
  if (!text) return;
  if (KEY_CMD[text]) return onCommand(chatId, KEY_CMD[text], '');
  // «лимит», «лимиты», «limits» — короткая сводка, агенту не уходит
  if (/^(лимит[аыов]*|limits?)[\s.!?]*$/i.test(text.trim())) return onCommand(chatId, 'limits', '');
  if (text.startsWith('/')) {
    const [c, ...rest] = text.slice(1).split(/\s+/);
    return onCommand(chatId, c.split('@')[0].toLowerCase(), rest.join(' ').trim());
  }
  // заполнение формы агента
  if (state.pending && state.pending.kind === 'form') return formText(chatId, text);
  if (state.pending && state.pending.kind === 'new') {
    state.pending = null;
    save();
    return startNew(chatId, text);
  }
  // ответ на сообщение бота — в ту задачу
  const replyTo = msg.reply_to_message && state.msgSession[msg.reply_to_message.message_id];
  if (replyTo) return sendToAgent(chatId, replyTo, text);
  if (!state.project) return show(chatId, await screenProjects());
  const t = await currentTarget();
  if (!t) return startNew(chatId, text);
  return sendToAgent(chatId, t.id, text);
}

// ───────────────────────── кнопки ─────────────────────────

/** Ожидающие ответа запросы: короткий id кнопки -> данные (callback_data ограничен 64 байтами). */
const asks = new Map();
const askId = () => crypto.randomBytes(4).toString('hex');

async function onCallback(q) {
  const chatId = q.message && q.message.chat.id;
  const msgId = q.message && q.message.message_id;
  const data = String(q.data || '');
  const done = (text) => tg('answerCallbackQuery', { callback_query_id: q.id, text: text || undefined }).catch(() => {});
  const clearButtons = (note) =>
    tg('editMessageReplyMarkup', { chat_id: chatId, message_id: msgId, reply_markup: { inline_keyboard: [] } })
      .then(() => (note ? reply(chatId, note) : null))
      .catch(() => {});
  try {
    const [kind, a, b] = data.split(':');
    // ── навигация по меню (правим то же сообщение) ──
    if (kind === 'nav') {
      await done();
      const screen =
        a === 'home' ? await screenHome() : a === 'proj' ? await screenProjects() : a === 'tasks' ? await screenTasks() : a === 'asks' ? screenAsks() : a === 'mute' ? screenMute() : screenHelp();
      return show(chatId, screen, msgId);
    }
    if (kind === 'proj') {
      const p = projectChoices[Number(a)];
      if (!p) return done('Список устарел');
      state.project = p;
      state.target = null;
      save();
      await done(p.name);
      return show(chatId, await screenHome(), msgId);
    }
    if (kind === 'task') {
      await done();
      return show(chatId, await screenTask(sidOf.get(a)), msgId);
    }
    if (kind === 'act') {
      const sid = b ? sidOf.get(b) : null;
      if (a === 'mute' || a === 'unmute') {
        await done(a === 'mute' ? 'Не беспокоить' : 'Уведомления включены');
        let note = '';
        if (a === 'mute') setMute(b);
        else {
          setMute('off');
          note = unmuteNote();
        }
        if (note) await reply(chatId, note);
        return show(chatId, await screenHome(), msgId);
      }
      if (a === 'limits') {
        await done();
        await limitsApi.refresh();
        return tg('editMessageText', { chat_id: chatId, message_id: msgId, text: limitsLines().join('\n'), parse_mode: 'HTML', reply_markup: LIMITS_KB }).catch(() => {});
      }
      if (a === 'new') {
        await done();
        return askNewTask(chatId, msgId);
      }
      if (a === 'cancel') {
        state.pending = null;
        save();
        await done('Отменено');
        return show(chatId, await screenHome(), msgId);
      }
      if (!sid) return done('Список устарел — откройте меню заново');
      if (a === 'target') {
        state.target = sid;
        save();
        await done('Теперь пишу сюда');
        return show(chatId, await screenHome(), msgId);
      }
      if (a === 'reply') {
        state.target = sid;
        save();
        const s = await sessionInfo(sid);
        await done('Пишите');
        return reply(chatId, `💬 Пишите — следующее сообщение уйдёт в <b>${esc(roleTitle(s))}</b>.`, {
          reply_markup: { force_reply: true, input_field_placeholder: `Ответ: ${cut((s && s.title) || '', 40)}` },
        });
      }
      if (a === 'stop') {
        await done();
        await stopTask(chatId, sid);
        return show(chatId, await screenTask(sid), msgId);
      }
      if (a === 'retry') {
        await host.sessions.retry(sid);
        await done('Повторяю');
        return reply(chatId, '🔁 Повторил последний запрос.');
      }
      if (a === 'full') {
        await done();
        const r = await lastReplyText(sid);
        const s = await sessionInfo(sid);
        if (r) await sendOwner({ html: whereHtml(s, projectName(sessionDir(s))), body: r.text, markdown: true, sessionId: sid, buttons: replyButtons(sid) });
        return;
      }
      return done();
    }
    // ── ответы на вопросы и разрешения ──
    if (kind === 'ask') {
      const ask = asks.get(a);
      await done();
      if (!ask) return show(chatId, screenAsks(), msgId);
      return resendAsk(a, ask);
    }
    const ask = asks.get(a);
    if (!ask) {
      await done('Уже не актуально');
      return clearButtons();
    }
    if (kind === 'perm') {
      const decision = b === 'y' ? 'allow' : 'deny';
      await host.sessions.answerPermission(ask.sessionId, ask.requestId, { decision });
      asks.delete(a);
      await done(decision === 'allow' ? 'Разрешено' : 'Отклонено');
      return clearButtons(decision === 'allow' ? '✅ Разрешено' : '🚫 Отклонено');
    }
    if (kind === 'retry') {
      await host.sessions.retry(ask.sessionId);
      asks.delete(a);
      await done('Повторяю');
      return clearButtons('🔁 Повторил последний запрос');
    }
    if (kind === 'opt') return formChoice(chatId, q, ask, a, b);
    return done();
  } catch (e) {
    const gone = /404|not found|settled/i.test(String(e.message));
    await done(gone ? 'Уже отвечено в приложении' : 'Ошибка');
    if (gone) {
      const [, id] = data.split(':');
      asks.delete(id);
      return clearButtons('Этот запрос уже закрыт в OpenChamber.');
    }
    return reply(chatId, `⚠️ Ошибка: ${esc(e.message)}`);
  }
}

/** Кнопки под сообщением агента. */
const replyButtons = (sid) => [[{ text: '💬 Ответить', callback_data: `act:reply:${k(sid)}` }, { text: '🏠 Меню', callback_data: 'nav:home' }]];

/** Повторно показать вопрос / разрешение из списка «Ждут ответа». */
async function resendAsk(id, a) {
  if (a.kind === 'perm') {
    return sendOwner({
      html: a.html,
      body: a.body,
      buttons: [[{ text: '✅ Разрешить', callback_data: `perm:${id}:y` }, { text: '🚫 Отклонить', callback_data: `perm:${id}:n` }]],
      sessionId: a.sessionId,
    });
  }
  if (a.kind === 'retry') {
    return sendOwner({ html: a.html, body: a.body, buttons: [[{ text: '🔁 Повторить', callback_data: `retry:${id}` }]], sessionId: a.sessionId });
  }
  if (a.kind === 'form') {
    if (!state.pending || state.pending.formId !== a.formId) {
      state.pending = { kind: 'form', sessionId: a.sessionId, formId: a.formId, fields: a.fields, i: 0, values: {} };
      save();
    }
    await sendOwner({ html: a.html, body: '', sessionId: a.sessionId });
    return askField(state.ownerId);
  }
  return null;
}

// ───────────── ответы руководителя, которые не приходят событием ─────────────
// OpenChamber шлёт «turn-finished» только когда вся работа закончена. Если руководитель ответил,
// а помощник ещё работает, события нет — поэтому за сессиями, куда вы писали (и за идущими),
// следим сами: как только руководитель свободен, присылаем его последний ответ, если он новый.

const watches = new Map(); // sessionId -> { until, baseline }
const WATCH_MS = 6 * 60 * 60 * 1000;
const hashText = (s) => crypto.createHash('sha1').update(String(s).trim()).digest('hex').slice(0, 16);

function wasDelivered(sid, text) {
  return ((state.delivered && state.delivered[sid]) || []).includes(hashText(text));
}
function markDelivered(sid, text) {
  state.delivered = state.delivered || {};
  const list = (state.delivered[sid] = (state.delivered[sid] || []).concat(hashText(text)).slice(-30));
  const sids = Object.keys(state.delivered);
  if (sids.length > 200) for (const k of sids.slice(0, sids.length - 200)) delete state.delivered[k];
  save();
  return list;
}

/**
 * Следить за сессией. Присылаем только ответ, которого не было в момент начала наблюдения
 * (baseline), — так старые, уже закрытые диалоги никогда не приходят.
 */
async function watch(sid) {
  const w = watches.get(sid);
  if (w) {
    w.until = Date.now() + WATCH_MS;
    return;
  }
  const entry = { until: Date.now() + WATCH_MS, baseline: undefined };
  watches.set(sid, entry);
  try {
    const r = await lastReplyText(sid);
    entry.baseline = r ? hashText(r.text) : '';
  } catch {
    entry.baseline = '';
  }
}

/** Последний законченный ответ агента в сессии: { text, at } или null. */
async function lastReplyText(sid) {
  let raw;
  try {
    raw = await ocGet(`/api/session/${encodeURIComponent(sid)}/message?limit=8&order=desc`);
  } catch {
    raw = await ocGet(`/api/session/${encodeURIComponent(sid)}/message`);
  }
  const list = listOf(raw);
  const msgs = list
    .map((m) => {
      if (m && m.info) {
        // старый формат { info, parts }
        if (m.info.role !== 'assistant') return { user: true, at: (m.info.time && m.info.time.created) || 0 };
        const text = (m.parts || []).filter((x) => x.type === 'text' && !x.synthetic).map((x) => x.text || '').join('\n').trim();
        return { text, at: (m.info.time && m.info.time.created) || 0, done: !!(m.info.time && m.info.time.completed) };
      }
      if (!m || !m.type) return null;
      if (m.type === 'user') return { user: true, at: (m.time && m.time.created) || 0 };
      if (m.type !== 'assistant') return null;
      const text = (m.content || []).filter((x) => x.type === 'text').map((x) => x.text || '').join('\n').trim();
      return { text, at: (m.time && m.time.created) || 0, done: !!(m.time && m.time.completed) };
    })
    .filter(Boolean)
    .sort((a, b) => a.at - b.at);
  // ответ за текущий ход: все тексты агента после последнего сообщения пользователя
  let i = msgs.length - 1;
  while (i >= 0 && !msgs[i].user) i--;
  const turn = msgs.slice(i + 1).filter((x) => !x.user);
  if (!turn.length || !turn[turn.length - 1].done) return null;
  const text = turn.map((x) => x.text).filter(Boolean).join('\n\n').trim();
  return text ? { text, at: turn[turn.length - 1].at } : null;
}

let lastActiveScan = 0;
async function watchTick() {
  if (!state.ownerId || !state.botToken || !OC) return;
  // идущие корневые сессии тоже под наблюдением (если писали из OpenChamber, а не из Telegram)
  if (Date.now() - lastActiveScan > 15000) {
    lastActiveScan = Date.now();
    try {
      for (const s of listOf(await ocGet('/api/session/active')).map(normSession).filter(Boolean)) {
        sessionCache.set(s.id, s);
        if (s.parentId || watches.has(s.id)) continue;
        // «активные» у OpenCode — не всегда работающие: берём только те, что сейчас реально заняты
        const st = await host.sessions.status(s.id).catch(() => null);
        if (st && st.status === 'busy') await watch(s.id);
      }
    } catch {
      /* старый OpenCode без /active */
    }
  }
  for (const [sid, w] of watches) {
    if (Date.now() > w.until) {
      watches.delete(sid);
      continue;
    }
    try {
      const st = (await host.sessions.status(sid)).status;
      if (st === 'busy') continue; // ещё отвечает
      const r = await lastReplyText(sid);
      if (w.baseline === undefined) continue; // ещё запоминаем, что было до
      if (!r || hashText(r.text) === w.baseline || wasDelivered(sid, r.text)) continue;
      w.baseline = hashText(r.text);
      markDelivered(sid, r.text);
      const s = (await sessionInfo(sid)) || { id: sid, title: 'Сессия', agent: null };
      await notify({ html: whereHtml(s, projectName(sessionDir(s))), body: r.text, markdown: true, sessionId: sid, buttons: replyButtons(sid) });
    } catch (e) {
      if (/404|not found/i.test(String(e.message))) watches.delete(sid);
    }
  }
}
setInterval(() => void watchTick().catch((e) => log('наблюдение', e)), 4000);

// ───────────────────────── формы (вопросы агента) ─────────────────────────

function fieldVisible(f, values) {
  return !f.when || f.when.every((c) => (c.op === 'eq' ? values[c.key] === c.value : values[c.key] !== c.value));
}

async function askField(chatId) {
  const p = state.pending;
  if (!p || p.kind !== 'form') return;
  while (p.i < p.fields.length && (!fieldVisible(p.fields[p.i], p.values) || p.fields[p.i].type === 'external')) p.i++;
  if (p.i >= p.fields.length) return finishForm(chatId);
  save();
  const f = p.fields[p.i];
  const head = `❓ <b>${esc(f.title)}</b>${f.description ? `\n${esc(f.description)}` : ''}`;
  const id = askId();
  asks.set(id, { sessionId: p.sessionId, formId: p.formId, field: f.key });
  if (f.type === 'boolean') {
    return reply(chatId, head, { reply_markup: { inline_keyboard: [[{ text: 'Да', callback_data: `opt:${id}:1` }, { text: 'Нет', callback_data: `opt:${id}:0` }]] } });
  }
  if (f.options && f.options.length) {
    const rows = f.options.slice(0, 20).map((o, i) => [{ text: o.label.slice(0, 60), callback_data: `opt:${id}:${i}` }]);
    if (f.type === 'multiselect') rows.push([{ text: '✔ Готово', callback_data: `opt:${id}:done` }]);
    const hint = f.type === 'multiselect' ? '\n<i>Можно выбрать несколько, затем «Готово».</i>' : f.custom ? '\n<i>Или напишите свой вариант.</i>' : '';
    asks.get(id).options = f.options;
    return reply(chatId, head + hint, { reply_markup: { inline_keyboard: rows } });
  }
  return reply(chatId, head + '\n<i>Ответьте сообщением. /cancel — не отвечать.</i>', { reply_markup: { force_reply: true } });
}

async function formChoice(chatId, q, ask, id, b) {
  const p = state.pending;
  const done = (t) => tg('answerCallbackQuery', { callback_query_id: q.id, text: t }).catch(() => {});
  if (!p || p.kind !== 'form' || p.formId !== ask.formId) {
    await done('Уже не актуально');
    return;
  }
  const f = p.fields[p.i];
  if (f.type === 'boolean') {
    p.values[f.key] = b === '1';
  } else if (f.type === 'multiselect') {
    const cur = Array.isArray(p.values[f.key]) ? p.values[f.key] : [];
    if (b !== 'done') {
      const v = ask.options[Number(b)].value;
      p.values[f.key] = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
      save();
      return done(`Выбрано: ${p.values[f.key].length}`);
    }
  } else {
    p.values[f.key] = ask.options[Number(b)].value;
  }
  asks.delete(id);
  await done('Принято');
  await tg('editMessageReplyMarkup', { chat_id: chatId, message_id: q.message.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => {});
  p.i++;
  return askField(chatId);
}

async function formText(chatId, text) {
  const p = state.pending;
  const f = p.fields[p.i];
  if (!f) return finishForm(chatId);
  let v = text;
  if (f.type === 'number' || f.type === 'integer') {
    v = Number(text.replace(',', '.'));
    if (!Number.isFinite(v) || (f.type === 'integer' && !Number.isInteger(v))) return reply(chatId, 'Нужно число. Попробуйте ещё раз:');
  } else if (f.type === 'boolean') {
    v = /^(да|yes|y|1|true|ок|ok)$/i.test(text);
  } else if (f.type === 'multiselect') {
    v = text.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
  }
  p.values[f.key] = v;
  p.i++;
  return askField(chatId);
}

async function finishForm(chatId) {
  const p = state.pending;
  for (const [id, a] of asks) if (a.kind === 'form' && a.formId === p.formId) asks.delete(id);
  state.pending = null;
  save();
  try {
    await host.sessions.answerForm(p.sessionId, p.formId, p.values);
    return reply(chatId, '✅ Ответ отправлен агенту.');
  } catch (e) {
    return reply(chatId, /404|not found/i.test(e.message) ? 'Вопрос уже закрыт в OpenChamber.' : `Не удалось ответить: ${esc(e.message)}`);
  }
}

// ───────────────────────── события сессий → Telegram ─────────────────────────

async function onSessionEvent(req) {
  if (!state.ownerId || !state.botToken) return;
  const ev = req.event;
  const c = req.content || {};
  const s = (await sessionInfo(ev.session.id)) || { id: ev.session.id, title: c.sessionTitle || 'Сессия', agent: null, parentId: ev.session.parentId };
  if (c.sessionTitle) s.title = c.sessionTitle;
  const proj = projectName(ev.project && ev.project.directory);
  const where = whereHtml(s, proj);
  const isHelper = !!ev.session.parentId;

  switch (ev.type) {
    case 'turn-finished': {
      if (isHelper) return; // ответы помощников не присылаем — их итог пришлёт руководитель
      const body = (c.reply || '').trim() || '(без текста)';
      if (wasDelivered(ev.session.id, body)) return; // уже прислали, пока помощники работали
      markDelivered(ev.session.id, body);
      await notify({ html: where, body: c.replyTruncated ? body + '\n…' : body, markdown: true, sessionId: ev.session.id, buttons: replyButtons(ev.session.id) });
      return;
    }
    case 'turn-failed': {
      const id = askId();
      const html = `❌ ${where}\n<b>Ошибка</b>`;
      const body = c.error ? `${c.error.message || c.error.type}` : '';
      asks.set(id, { at: Date.now(), kind: 'retry', sessionId: ev.session.id, title: `Ошибка: ${s.title}`, html, body });
      await notify({
        html,
        body,
        buttons: [[{ text: '🔁 Повторить', callback_data: `retry:${id}` }]],
        sessionId: ev.session.id,
      });
      return;
    }
    case 'permission-asked': {
      const id = askId();
      const detail = [c.action && `Действие: ${c.action}`, c.resources && c.resources.length && `Что: ${c.resources.slice(0, 6).join(', ')}`, c.message]
        .filter(Boolean)
        .join('\n');
      const html = `🔐 ${where}\n<b>Просит разрешение</b>`;
      asks.set(id, { at: Date.now(), kind: 'perm', sessionId: ev.session.id, requestId: ev.permission && ev.permission.requestId, title: `${ROLE[s.agent] || 'Агент'}: ${c.action || 'разрешение'}`, html, body: detail });
      await notify({
        html,
        body: detail,
        buttons: [[{ text: '✅ Разрешить', callback_data: `perm:${id}:y` }, { text: '🚫 Отклонить', callback_data: `perm:${id}:n` }]],
        sessionId: ev.session.id,
      });
      return;
    }
    case 'question-asked': {
      const ask = c.ask;
      if (ask && ask.kind === 'form') {
        const html = `❓ ${where}\n<b>${esc(ask.title || 'Агент задаёт вопрос')}</b>`;
        asks.set('f' + ask.id.slice(-7), { at: Date.now(), kind: 'form', sessionId: ev.session.id, formId: ask.id, fields: ask.fields || [], title: ask.title || 'Вопрос агента', html });
        if (muted()) return countMissed(); // ответить можно позже из «Ждут ответа»
        await sendOwner({ html, body: '', sessionId: ev.session.id });
        state.pending = { kind: 'form', sessionId: ev.session.id, formId: ask.id, fields: ask.fields || [], i: 0, values: {} };
        save();
        return askField(state.ownerId);
      }
      await notify({
        html: `❓ ${where}\n<b>${esc((ask && ask.title) || 'Агент ждёт ответа')}</b>`,
        body: 'Нажмите «💬 Ответить» и напишите ответ — он уйдёт агенту.',
        sessionId: ev.session.id,
        buttons: replyButtons(ev.session.id),
      });
      return;
    }
    default:
      return;
  }
}

// ───────────────────────── опрос Telegram ─────────────────────────

let offset = 0;
let pollGen = 0;

async function pollLoop(gen) {
  status.polling = true;
  while (gen === pollGen && state.botToken) {
    try {
      const updates = await tg('getUpdates', { offset, timeout: 50, allowed_updates: ['message', 'callback_query'] }, { timeoutMs: 60000 });
      status.lastError = '';
      for (const u of updates) {
        offset = u.update_id + 1;
        try {
          await handleUpdate(u);
        } catch (e) {
          log('обработка', e);
        }
      }
    } catch (e) {
      status.lastError = String(e.message || e);
      if (e.code === 401 || e.code === 404) {
        status.bot = null;
        await host.needsConfiguration('Telegram не принял токен бота. Откройте панель Telegram и вставьте новый.').catch(() => {});
        break;
      }
      await new Promise((r) => setTimeout(r, 5000));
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

  // привязка владельца
  if (!state.ownerId) {
    const text = msg && String(msg.text || '');
    const m = text && text.match(/^\/start(?:@\w+)?\s+(\d{6})$/);
    if (m && m[1] === state.pairCode) {
      state.ownerId = chatId;
      state.ownerName = (msg.from && (msg.from.username ? '@' + msg.from.username : msg.from.first_name)) || String(chatId);
      state.pairCode = newCode();
      save();
      await host.needsConfiguration(null).catch(() => {});
      await host.emit('status', publicStatus()).catch(() => {});
      await reply(chatId, '🔗 <b>Готово!</b> Бот привязан к вам — больше никто им пользоваться не сможет.\n\n' + HELP, { reply_markup: KEYBOARD });
      return show(chatId, await screenProjects());
    }
    if (msg) await reply(chatId, 'Чтобы привязать бота, отправьте <code>/start КОД</code> — код показан в панели Telegram в OpenChamber.');
    return;
  }
  if (chatId !== state.ownerId || (fromId && fromId !== state.ownerId && msg && msg.chat.type === 'private')) {
    if (msg) await reply(chatId, 'Это личный бот, он отвечает только своему владельцу.').catch(() => {});
    return;
  }
  if (q) return onCallback(q);
  if (msg && msg.text) return onText(chatId, msg);
  if (msg) return reply(chatId, 'Пока понимаю только текст.');
}

async function connectBot() {
  pollGen++;
  status.bot = null;
  status.lastError = '';
  if (!state.botToken) {
    await host.needsConfiguration('Откройте панель Telegram и вставьте токен бота от @BotFather.').catch(() => {});
    return;
  }
  try {
    const me = await tg('getMe');
    status.bot = { username: me.username, name: me.first_name };
    await tg('deleteWebhook', {}).catch(() => {});
    await tg('setMyCommands', {
      commands: [
        { command: 'menu', description: '🏠 Главное меню' },
        { command: 'new', description: '🆕 Новая задача' },
        { command: 'tasks', description: '📋 Задачи проекта' },
        { command: 'limits', description: '📊 Лимиты Claude и ChatGPT' },
        { command: 'mute', description: '🔕 Не беспокоить' },
        { command: 'unmute', description: '🔔 Включить уведомления' },
        { command: 'help', description: '❔ Как пользоваться' },
      ],
    }).catch(() => {});
    await host.needsConfiguration(state.ownerId ? null : `Отправьте боту @${me.username}: /start ${state.pairCode}`).catch(() => {});
    void pollLoop(pollGen);
  } catch (e) {
    status.lastError = String(e.message || e);
    await host.needsConfiguration('Не удаётся подключиться к Telegram: ' + status.lastError.slice(0, 120)).catch(() => {});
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
    claudeCodePath: state.claudeCodePath || '',
    codexPath: state.codexPath || '',
    limitAlertsOn: !!state.limitAlertsOn,
  };
}

// ───────────────────────── лимиты Claude и ChatGPT ─────────────────────────
// Вся работа — в src/limits.js (общий модуль с «Офисом агентов»).

const limitsApi = createLimits({
  label: 'Telegram',
  settings: () => ({
    useLocal: state.useLocalLogins ?? state.useClaudeCode ?? false,
    claudePath: state.claudeCodePath || '',
    codexPath: state.codexPath || '',
  }),
  onUpdate: (snap) => void checkLimitAlerts(snap),
});
limitsApi.start();

/**
 * Предупреждения в Telegram — только если включены в панели (по умолчанию выключены).
 * На каждый лимит — одно сообщение на уровень (80%, затем 95%); снова — только после сброса лимита
 * (когда процент упал ниже 80%). Время сброса в ключ не входит: оно у сервера «плавает».
 */
async function checkLimitAlerts(snap) {
  if (!state.ownerId) return;
  const sent = (state.limitAlerts2 = state.limitAlerts2 || {});
  delete state.limitAlerts;
  let changed = false;
  for (const p of PROVIDERS) {
    const s = snap[p.key];
    for (const [key, name] of [
      ['five', '5-часовой лимит'],
      ['week', 'недельный лимит'],
    ]) {
      const w = s[key];
      if (!w || w.pct === null) continue;
      const id = `${p.key}:${key}`;
      if (w.pct < 80) {
        if (sent[id]) (delete sent[id], (changed = true));
        continue;
      }
      const level = w.pct >= 95 ? 95 : 80;
      if ((sent[id] || 0) >= level) continue;
      sent[id] = level;
      changed = true;
      if (!state.limitAlertsOn || muted()) continue; // выключено — только запоминаем, чтобы не прислать задним числом
      const when = w.resetAt ? `\nСброс: ${fmtResetLong(w.resetAt)}` : '';
      await reply(state.ownerId, `${level >= 95 ? '🔴' : '🟠'} <b>${p.name}: ${name} использован на ${w.pct}%</b>${when}`).catch(() => {});
    }
  }
  if (changed) save();
}

function fmtResetLong(ms) {
  const s = fmtReset(ms);
  return /^\d/.test(s) ? `сегодня в ${s}` : s;
}

function limitsLines() {
  const snap = limitsApi.snapshot();
  const bar = (p) => {
    const n = Math.round((p || 0) / 10);
    return '▰'.repeat(n) + '▱'.repeat(10 - n);
  };
  const row = (name, w) => (w && w.pct !== null ? `${name} ${bar(w.pct)} ${w.pct}%${w.resetAt ? ` · до ${fmtReset(w.resetAt)}` : ''}` : null);
  const out = ['📊 <b>Лимиты</b>'];
  for (const p of PROVIDERS) {
    const s = snap[p.key];
    const rows = [row('5 ч   ', s.five), row('неделя', s.week)].filter(Boolean);
    out.push(`<b>${p.name}</b>`);
    if (rows.length) out.push(...rows);
    else out.push(`<i>${esc(s.error || 'загружаю…')}</i>`);
  }
  return out;
}

function onQuota(body) {
  return limitsApi.handleQuota(body);
}

// ───────────────────────── HTTP для OpenChamber и панели ─────────────────────────

const readBody = (req) =>
  new Promise((resolve) => {
    let b = '';
    req.on('data', (c) => {
      b += c;
      if (b.length > 2_000_000) req.destroy();
    });
    req.on('end', () => resolve(b));
  });

const server = http.createServer(async (req, res) => {
  const send = (code, obj) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(obj));
  };
  if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(401, { error: 'unauthorized' });
  const url = new URL(req.url, 'http://127.0.0.1');
  try {
    if (url.pathname === '/health') return send(200, { ok: true });
    if (url.pathname === '/session-events' && req.method === 'POST') {
      const ev = readSessionEventRequest(await readBody(req));
      if (!ev) return send(400, { ok: false, error: 'bad event' });
      send(200, { ok: true }); // отвечаем сразу, Telegram может быть медленным
      onSessionEvent(ev).catch((e) => log('событие', e));
      return;
    }
    if (url.pathname === '/quota' && req.method === 'POST') {
      const result = await onQuota(await readBody(req));
      if (!result) return send(400, { ok: false, error: { message: 'bad request' } });
      return send(200, result);
    }
    if (url.pathname === '/limits' && req.method === 'POST') {
      const b = JSON.parse((await readBody(req)) || '{}');
      state.useLocalLogins = !!b.useLocal;
      delete state.useClaudeCode;
      state.claudeCodePath = String(b.claudePath || '').trim().replace(/^"|"$/g, '');
      state.codexPath = String(b.codexPath || '').trim().replace(/^"|"$/g, '');
      if (typeof b.alerts === 'boolean') state.limitAlertsOn = b.alerts;
      save();
      await limitsApi.refresh();
      return send(200, publicStatus());
    }
    if (url.pathname === '/status') return send(200, publicStatus());
    if (url.pathname === '/projects' && req.method === 'POST') {
      const { projects: list } = JSON.parse((await readBody(req)) || '{}');
      if (Array.isArray(list)) {
        state.ocProjects = list
          .filter((p) => p && typeof p.directory === 'string' && p.directory)
          .slice(0, 50)
          .map((p) => ({ id: String(p.id || ''), name: String(p.name || baseName(p.directory)).slice(0, 60), directory: p.directory }));
        if (state.project) {
          const same = state.ocProjects.find((x) => sameDir(x.directory, state.project.directory));
          if (same) state.project = { ...state.project, name: same.name };
        }
        save();
      }
      return send(200, { ok: true });
    }
    if (url.pathname === '/token' && req.method === 'POST') {
      const { token } = JSON.parse((await readBody(req)) || '{}');
      const t = String(token || '').trim();
      if (!/^\d{5,}:[A-Za-z0-9_-]{20,}$/.test(t)) return send(400, { error: 'Это не похоже на токен бота. Он выглядит как 123456789:AAE…' });
      state.botToken = t;
      save();
      await connectBot();
      return send(200, publicStatus());
    }
    if (url.pathname === '/unlink' && req.method === 'POST') {
      state.ownerId = null;
      state.ownerName = null;
      state.pairCode = newCode();
      state.pending = null;
      save();
      if (status.bot) await host.needsConfiguration(`Отправьте боту @${status.bot.username}: /start ${state.pairCode}`).catch(() => {});
      return send(200, publicStatus());
    }
    return send(404, { error: 'not-found' });
  } catch (e) {
    return send(500, { error: String(e.message || e) });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  void connectBot();
});
