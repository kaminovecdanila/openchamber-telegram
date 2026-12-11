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
  const nums = s.limits ? `5 ч — <b>${s.limits.five ?? '—'}%</b>, неделя — <b>${s.limits.week ?? '—'}%</b>` : '';
  box.innerHTML =
    `<h2>Лимиты Claude</h2>` +
    (nums ? `<div class="ok">✔ ${nums}${s.claudeCodeFile ? ` <span class="hint">из ${esc(s.claudeCodeFile)}</span>` : ''}</div>` : '') +
    (s.limitsError ? `<div class="warn">${esc(s.limitsError)}</div>` : '') +
    `<label class="chk"><input type="checkbox" id="useCC" ${s.useClaudeCode ? 'checked' : ''}> Брать вход из Claude Code на этом компьютере</label>` +
    `<div class="hint">Расширение прочитает файл <code>.credentials.json</code> в папке <code>.claude</code> и спросит у Anthropic только остаток лимитов. Вход никуда больше не отправляется, в Telegram уходят одни проценты.</div>` +
    `<div class="row"><input id="ccPath" placeholder="Папка .claude, если не нашлась сама (например D:\\.claude)" value="${esc(s.claudeCodePath)}"><button id="saveCC">Применить</button></div>` +
    (s.quotaReceived && !s.limits ? `<details><summary class="hint">Что передал OpenChamber</summary><div class="hint">${s.quotaReceived.map(esc).join('<br>') || 'ничего'}</div></details>` : '');
  $('saveCC').onclick = async () => {
    $('saveCC').disabled = true;
    try {
      const r = await call('POST', '/limits', { useClaudeCode: $('useCC').checked, path: $('ccPath').value });
      box.blur?.();
      document.activeElement?.blur?.();
      render(r);
    } catch (e) {
      $('err').textContent = e.message;
    }
  };
  $('useCC').onchange = () => $('saveCC').click();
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
  if (!document.querySelector('#tok:focus, #ccPath:focus')) void refresh();
}, 5000);
