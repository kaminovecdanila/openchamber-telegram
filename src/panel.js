/** Панель «Telegram»: подключение бота и статус. */
import { connectHost } from '@openchamber/sdk';
import { applyHostReady } from '@openchamber/sdk/ui';

const host = connectHost();
host.onReady((ctx) => applyHostReady(ctx, document.documentElement));

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

async function call(method, path, body) {
  const r = await host.serviceRequest({ method, path, ...(body ? { body: JSON.stringify(body) } : {}) });
  let data = {};
  try {
    data = JSON.parse(r.body || '{}');
  } catch {
    /* пусто */
  }
  if (r.status >= 400) throw new Error(data.error || `ошибка ${r.status}`);
  return data;
}

function render(s) {
  const steps = [];
  const ok = (t) => `<li class="ok">✔ ${t}</li>`;
  const todo = (t) => `<li class="todo">${t}</li>`;
  steps.push(
    s.bot
      ? ok(`Бот подключён: <b>@${esc(s.bot.username)}</b>`)
      : todo(
          `Создайте бота у <b>@BotFather</b> в Telegram (<code>/newbot</code>) и вставьте токен:` +
            `<div class="row"><input id="tok" type="password" placeholder="123456789:AAE…" autocomplete="off"><button id="saveTok">Подключить</button></div>`,
        ),
  );
  if (s.bot) {
    steps.push(
      s.owner
        ? ok(`Привязан к вам: <b>${esc(s.owner)}</b> <button class="link" id="unlink">отвязать</button>`)
        : todo(
            `Откройте <b>@${esc(s.bot.username)}</b> в Telegram и отправьте:<div class="code">/start ${esc(s.pairCode)}</div>` +
              `<span class="hint">Код одноразовый: бот будет отвечать только тому, кто его прислал.</span>`,
          ),
    );
  }
  if (s.owner) steps.push(s.project ? ok(`Проект: <b>${esc(s.project)}</b> (сменить — /project в боте)`) : todo('В боте выберите проект: /project'));
  $('steps').innerHTML = steps.join('');
  renderLimits(s);
  $('err').textContent = s.error ? `Telegram: ${s.error}` : s.opencode ? '' : 'Нет доступа к сессиям OpenCode — подтвердите разрешения расширения.';
  if (s.bot) $('change').hidden = false;
  const save = $('saveTok');
  if (save)
    save.onclick = async () => {
      save.disabled = true;
      $('err').textContent = 'Подключаю…';
      try {
        render(await call('POST', '/token', { token: $('tok').value }));
      } catch (e) {
        $('err').textContent = e.message;
      } finally {
        save.disabled = false;
      }
    };
  const unlink = $('unlink');
  if (unlink) unlink.onclick = async () => render(await call('POST', '/unlink'));
}

function renderLimits(s) {
  const box = $('limits');
  if (!box || box.contains(document.activeElement)) return;
  const L = s.limits || {};
  const when = (ms) => {
    if (!ms) return '';
    const d = new Date(ms);
    return ` · до ${d.toLocaleString('ru-RU', { weekday: d.toDateString() === new Date().toDateString() ? undefined : 'short', hour: '2-digit', minute: '2-digit' })}`;
  };
  const prov = (p) => {
    if (!p) return '';
    const w = (n, x) => (x && x.pct !== null ? `${n} <b>${x.pct}%</b><span class="hint">${when(x.resetAt)}</span>` : '');
    const nums = [w('5 ч', p.five), w('неделя', p.week)].filter(Boolean).join(', ');
    return nums
      ? `<div class="ok">✔ <b>${esc(p.name)}</b>: ${nums}${p.source ? ` <span class="hint">· ${esc(p.source)}</span>` : ''}</div>`
      : `<div class="warn"><b>${esc(p.name)}</b>: ${esc(p.error || 'загружаю…')}</div>`;
  };
  box.innerHTML =
    `<h2>Лимиты</h2>` +
    prov(L.claude) +
    prov(L.chatgpt) +
    `<label class="chk"><input type="checkbox" id="alerts" ${s.limitAlertsOn ? 'checked' : ''}> Присылать в Telegram предупреждение при 80% и 95% (один раз до сброса)</label>` +
    `<label class="chk"><input type="checkbox" id="useLocal" ${s.useLocalLogins ? 'checked' : ''}> Брать вход из Claude Code и Codex на этом компьютере</label>` +
    `<div class="hint">Расширение прочитает <code>.claude\\.credentials.json</code> и <code>.codex\\auth.json</code> и спросит у Anthropic и OpenAI только остаток лимитов. Вход никуда больше не отправляется, в Telegram уходят одни проценты.</div>` +
    `<div class="row"><input id="ccPath" placeholder="Папка .claude, если не нашлась сама (например D:\\.claude)" value="${esc(s.claudeCodePath)}"></div>` +
    `<div class="row"><input id="cxPath" placeholder="Папка .codex, если не нашлась сама" value="${esc(s.codexPath)}"><button id="saveCC">Применить</button></div>` +
    (L.received && !(L.claude && L.claude.five) ? `<details><summary class="hint">Что передал OpenChamber</summary><div class="hint">${L.received.map(esc).join('<br>') || 'ничего'}</div></details>` : '');
  $('saveCC').onclick = async () => {
    $('saveCC').disabled = true;
    $('saveCC').textContent = 'Проверяю…';
    try {
      const r = await call('POST', '/limits', { alerts: $('alerts').checked, useLocal: $('useLocal').checked, claudePath: $('ccPath').value, codexPath: $('cxPath').value });
      document.activeElement?.blur?.();
      render(r);
    } catch (e) {
      $('err').textContent = e.message;
    }
  };
  $('useLocal').onchange = () => $('saveCC').click();
  $('alerts').onchange = () => $('saveCC').click();
}

$('change').onclick = () => {
  $('change').hidden = true;
  $('steps').insertAdjacentHTML(
    'beforeend',
    `<li class="todo">Новый токен:<div class="row"><input id="tok" type="password" placeholder="123456789:AAE…"><button id="saveTok">Подключить</button></div></li>`,
  );
  $('saveTok').onclick = async () => {
    try {
      render(await call('POST', '/token', { token: $('tok').value }));
    } catch (e) {
      $('err').textContent = e.message;
    }
  };
};

async function refresh() {
  try {
    render(await call('GET', '/status'));
  } catch (e) {
    $('err').textContent =
      /NO_SERVICE|not granted|grant/i.test(String(e.message) + String(e.code || ''))
        ? 'Разрешите расширению работу в фоне: Настройки → Расширения → Telegram.'
        : `Служба недоступна: ${e.message}`;
  }
}

host.onServiceEvent?.((e) => {
  if (e.topic === 'status' && e.data) render(e.data);
});
// названия проектов — как в OpenChamber (служба их сама не видит)
host
  .onProjects((snap) => {
    const list = (snap && (snap.projects || snap)) || [];
    if (Array.isArray(list) && list.length)
      void call('POST', '/projects', { projects: list.map((p) => ({ id: p.id, name: p.name, directory: p.directory })) }).catch(() => {});
  })
  .catch(() => {});
void refresh();
setInterval(() => {
  if (!document.querySelector('#tok:focus, #ccPath:focus, #cxPath:focus')) void refresh();
}, 5000);
