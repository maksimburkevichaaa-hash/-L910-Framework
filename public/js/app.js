'use strict';

/* ======================= Маршрутизация клиента (hash-router) ======================= */
const Routes = [
  [/^\/$/, 'home'],
  [/^\/movie\/(\d+)$/, 'movie', ['id']],
  [/^\/schedule$/, 'schedule'],
  [/^\/bar$/, 'bar'],
  [/^\/session\/(\d+)$/, 'session', ['id']],
  [/^\/ticket\/(\d+)$/, 'ticket', ['id']],
  [/^\/login$/, 'login'],
  [/^\/register$/, 'register'],
  [/^\/profile$/, 'profile'],
  [/^\/admin(?:\/(\w+))?$/, 'admin', ['tab']],
];

const App = {
  async init() {
    $('#burger').onclick = () => $('#nav').classList.toggle('open');
    window.addEventListener('hashchange', () => { $('#nav').classList.remove('open'); closeModal(); App.render(); });
    try { API.meta = await API.get('/meta'); } catch (e) { toastError(e); }
    await API.loadUser();
    App.renderNav();
    App.render();
  },

  renderNav() {
    const u = API.user;
    const links = [['#/', 'Афиша'], ['#/schedule', 'Расписание'], ['#/bar', 'Кинобар']];
    if (u && u.role === 'admin') links.push(['#/admin', 'Админ-панель']);
    if (u && u.role === 'user') links.push(['#/profile', 'Мои билеты']);
    const current = location.hash.split('?')[0] || '#/';
    $('#nav').innerHTML = links.map(([h, l]) => `<a href="${h}" class="${current === h || (h !== '#/' && current.startsWith(h)) ? 'active' : ''}">${l}</a>`).join('')
      + (u ? `<span class="user-pill">${u.role === 'admin' ? '🛠' : '🎟'} ${esc(u.name)}${u.role === 'user' ? ` · <b>${u.bonusPoints}</b> б.` : ''}</span><button class="btn btn-sm btn-ghost" id="logout">Выйти</button>`
        : '<a class="btn btn-sm" href="#/login">Войти</a>');
    const lo = $('#logout');
    if (lo) lo.onclick = () => { API.token = null; API.user = null; App.renderNav(); location.hash = '#/'; toast('Вы вышли из аккаунта'); };
  },

  async render() {
    const [path, qs] = (location.hash.slice(1) || '/').split('?');
    const query = Object.fromEntries(new URLSearchParams(qs || ''));
    const view = $('#view');
    App.renderNav();
    for (const [re, name, keys = []] of Routes) {
      const m = re.exec(path);
      if (!m) continue;
      const params = Object.fromEntries(keys.map((k, i) => [k, m[i + 1]]).filter(([, v]) => v !== undefined));
      view.innerHTML = '<div class="loader"></div>';
      try {
        await Views[name](view, params, query);
      } catch (e) {
        view.innerHTML = emptyState(e.status === 404 ? 'Страница не найдена' : 'Не удалось загрузить данные: ' + e.message, '<a class="btn" href="#/">На афишу</a>');
      }
      return;
    }
    view.innerHTML = emptyState('Страница не найдена', '<a class="btn" href="#/">На афишу</a>');
  },
};

App.init();
