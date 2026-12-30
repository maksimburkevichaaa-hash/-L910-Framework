'use strict';

/* ======================= Панель администратора ======================= */
const AdminTabs = [
  ['stats', 'Обзор'], ['movies', 'Фильмы'], ['sessions', 'Сеансы'], ['halls', 'Залы'],
  ['snacks', 'Кинобар'], ['promos', 'Промокоды'], ['bookings', 'Заказы'], ['users', 'Пользователи'],
];

const MOVIE_FIELDS = [
  { name: 'title', label: 'Название', required: true },
  { name: 'originalTitle', label: 'Оригинальное название' },
  { name: 'description', label: 'Описание', type: 'textarea', required: true, wide: true },
  { name: 'genres', label: 'Жанры', type: 'list', required: true },
  { name: 'director', label: 'Режиссёр', required: true },
  { name: 'cast', label: 'В ролях', type: 'list', wide: true },
  { name: 'country', label: 'Страна' },
  { name: 'durationMin', label: 'Длительность, мин', type: 'number', cast: 'int', required: true },
  { name: 'ageRating', label: 'Возраст', type: 'select', options: AGE_LIST, required: true },
  { name: 'rating', label: 'Рейтинг (0–10)', type: 'number', step: '0.1' },
  { name: 'releaseDate', label: 'Дата выхода', type: 'date', required: true },
  { name: 'poster', label: 'Постер (URL)', hint: 'например /img/movie-polar-star.jpg', wide: true },
  { name: 'isPremiere', label: 'Премьера', type: 'checkbox' },
];
const SNACK_FIELDS = [
  { name: 'name', label: 'Название', required: true },
  { name: 'category', label: 'Категория', type: 'select', options: SNACK_CATS.slice(1), required: true },
  { name: 'description', label: 'Описание', type: 'textarea', wide: true },
  { name: 'price', label: 'Цена, BYN', type: 'number', step: '0.01', required: true },
  { name: 'size', label: 'Объём / вес' },
  { name: 'calories', label: 'Калорийность', type: 'number', cast: 'int' },
  { name: 'photo', label: 'Фото (URL)', wide: true, hint: 'например /img/snack-nachos.jpg' },
  { name: 'tags', label: 'Метки', type: 'list' },
  { name: 'inStock', label: 'В наличии', type: 'checkbox' },
];
const PROMO_FIELDS = [
  { name: 'code', label: 'Код', required: true, hint: 'латиница в верхнем регистре' },
  { name: 'description', label: 'Описание' },
  { name: 'discountPercent', label: 'Скидка, %', type: 'number', cast: 'int', required: true },
  { name: 'appliesTo', label: 'Применяется к', type: 'select', options: [['tickets', 'Билетам'], ['snacks', 'Бару'], ['all', 'Всему заказу']], required: true },
  { name: 'validUntil', label: 'Действует до', type: 'date', required: true },
  { name: 'maxUses', label: 'Лимит использований', type: 'number', cast: 'int' },
  { name: 'isActive', label: 'Активен', type: 'checkbox' },
];
const HALL_FIELDS = [
  { name: 'name', label: 'Название', required: true },
  { name: 'type', label: 'Тип', type: 'select', options: [['standard', 'Стандарт'], ['vip', 'VIP'], ['imax', 'IMAX']], required: true },
  { name: 'description', label: 'Описание', type: 'textarea', wide: true },
  { name: 'basePrice', label: 'Базовая цена, BYN', type: 'number', step: '0.5', required: true },
  { name: 'openedAt', label: 'Дата открытия', type: 'date', required: true },
  { name: 'formats', label: 'Форматы (2D, 3D, IMAX)', type: 'list', required: true },
  { name: 'features', label: 'Особенности', type: 'list', wide: true },
  { name: 'layout', label: 'Схема рядов (JSON)', type: 'json', wide: true, rows: 8, hint: '[{"row":1,"seats":12,"zone":"standard"}] — зоны: standard, comfort, vip, sofa', default: [{ row: 1, seats: 10, zone: 'standard' }] },
  { name: 'isOpen', label: 'Зал открыт', type: 'checkbox' },
];

Views.admin = async (view, { tab = 'stats' }, query) => {
  if (!API.isAdmin()) { view.innerHTML = emptyState('Раздел доступен только администратору', '<a class="btn" href="#/login">Войти</a>'); return; }
  view.innerHTML = `<h1>Администрирование</h1>
    <div class="admin-tabs">${AdminTabs.map(([k, l]) => `<a class="${k === tab ? 'active' : ''}" href="#/admin/${k}">${l}</a>`).join('')}</div>
    <div id="admin-body"><div class="loader"></div></div>`;
  const body = $('#admin-body', view);
  await (Admin[tab] || Admin.stats)(body, query);
};

const Admin = {};
const reload = () => App.render();
const act = async (fn, msg) => { try { await fn(); if (msg) toast(msg); reload(); } catch (e) { toastError(e); } };

/* ---------- Обзор ---------- */
Admin.stats = async (el) => {
  const s = await API.get('/admin/stats');
  const maxDay = Math.max(1, ...s.revenueByDay.map((d) => d.sum));
  el.innerHTML = `<div class="kpis">
      <div class="kpi"><small>Выручка</small><b>${money(s.revenue)}</b></div>
      <div class="kpi"><small>Продано билетов</small><b>${s.tickets}</b></div>
      <div class="kpi"><small>Заказов / отмен</small><b>${s.orders} / ${s.cancelled}</b></div>
      <div class="kpi"><small>Позиций бара</small><b>${s.snacksSold}</b></div>
      <div class="kpi"><small>Заполняемость</small><b>${s.occupancyPercent} %</b></div>
      <div class="kpi"><small>Сеансов впереди</small><b>${s.upcomingSessions}</b></div>
      <div class="kpi"><small>Фильмов</small><b>${s.movies}</b></div>
      <div class="kpi"><small>Покупателей</small><b>${s.users}</b></div>
    </div>
    <div class="two-col">
      <div class="panel"><h3>Топ фильмов по билетам</h3>${s.topMovies.map((m) => `<div class="row-between"><span>${esc(m.title)}</span><b>${m.tickets} · ${money(m.revenue)}</b></div>`).join('') || '<p class="muted">Продаж пока нет</p>'}</div>
      <div class="panel"><h3>Топ кинобара</h3>${s.topSnacks.map((m) => `<div class="row-between"><span>${esc(m.name)}</span><b>${m.qty} шт · ${money(m.revenue)}</b></div>`).join('') || '<p class="muted">Продаж пока нет</p>'}</div>
    </div>
    <div class="panel"><h3>Выручка по дням</h3><div class="bars">${s.revenueByDay.map((d) => `<div class="bar" style="--h:${(d.sum / maxDay) * 100}%"><span>${money(d.sum)}</span><small>${d.date.slice(5)}</small></div>`).join('') || '<p class="muted">Нет данных</p>'}</div></div>`;
};

/* ---------- Фильмы ---------- */
Admin.movies = async (el, query) => {
  const list = await API.get('/movies?limit=200&sort=title' + (query.q ? '&q=' + encodeURIComponent(query.q) : ''));
  el.innerHTML = `<div class="toolbar"><button class="btn" id="add">+ Фильм</button><button class="btn btn-ghost" id="rand" title="POST без тела — рандомайзер">🎲 Случайный фильм</button></div>
    <div class="table-wrap"><table class="table"><thead><tr><th></th><th>Название</th><th>Жанры</th><th>Возраст</th><th>Рейтинг</th><th>Сеансов</th><th>Правок</th><th></th></tr></thead>
    <tbody>${list.items.map((m) => `<tr><td><img class="thumb" src="${esc(m.poster)}" onerror="this.src='/img/poster-placeholder.svg'"></td>
      <td><b>${esc(m.title)}</b>${m.isPremiere ? ' <span class="tag">премьера</span>' : ''}<div class="muted small">${m.durationMin} мин · ${esc(m.director)}</div></td>
      <td class="small">${esc(m.genres.join(', '))}</td><td>${m.ageRating}</td><td>${m.rating}</td><td>${m.upcomingSessions}</td><td>${m.editCount}</td>
      <td class="actions"><button class="link" data-edit="${m.id}">Изменить</button><button class="link" data-prem="${m.id}">${m.isPremiere ? 'Снять «премьеру»' : 'Сделать премьерой'}</button><button class="link danger" data-del="${m.id}">Удалить</button></td></tr>`).join('')}</tbody></table></div>`;
  $('#add', el).onclick = () => modalForm({ title: 'Новый фильм', fields: MOVIE_FIELDS, values: { ageRating: '12+', rating: 7 },
    onSubmit: async (d) => { await API.post('/movies', d); toast('Фильм добавлен'); reload(); } });
  $('#rand', el).onclick = () => act(() => API.post('/movies'), 'Создан случайный фильм');
  $$('[data-edit]', el).forEach((b) => (b.onclick = () => {
    const m = list.items.find((x) => x.id === Number(b.dataset.edit));
    modalForm({ title: 'Редактирование: ' + m.title, fields: MOVIE_FIELDS, values: m,
      onSubmit: async (d) => { await API.put('/movies/' + m.id, { ...d, trailerUrl: m.trailerUrl }); toast('Сохранено (PUT)'); reload(); } });
  }));
  $$('[data-prem]', el).forEach((b) => (b.onclick = () => {
    const m = list.items.find((x) => x.id === Number(b.dataset.prem));
    act(() => API.patch('/movies/' + m.id, { isPremiere: !m.isPremiere }), 'Изменено (PATCH)');
  }));
  $$('[data-del]', el).forEach((b) => (b.onclick = async () => {
    if (await confirmDialog('Удалить фильм вместе с сеансами и отзывами?')) act(() => API.del('/movies/' + b.dataset.del), 'Фильм удалён');
  }));
};

/* ---------- Сеансы ---------- */
Admin.sessions = async (el, query) => {
  const date = query.date || minskDate(0);
  const [list, movies, halls] = await Promise.all([
    API.get(`/sessions?date=${date}&limit=500&includeInactive=true&upcoming=false`), API.get('/movies?limit=200'), API.get('/halls'),
  ]);
  const fields = [
    { name: 'movieId', label: 'Фильм', type: 'select', options: movies.items.map((m) => [m.id, m.title]), cast: 'int', required: true },
    { name: 'hallId', label: 'Зал', type: 'select', options: halls.items.map((h) => [h.id, h.name]), cast: 'int', required: true },
    { name: 'startsAt', label: 'Начало (местное время, UTC+3)', type: 'datetime', required: true },
    { name: 'format', label: 'Формат', type: 'select', options: ['2D', '3D', 'IMAX'], required: true },
    { name: 'basePrice', label: 'Базовая цена, BYN', type: 'number', step: '0.5', required: true },
    { name: 'language', label: 'Язык' },
    { name: 'tags', label: 'Метки', type: 'list' },
    { name: 'hasSubtitles', label: 'Субтитры', type: 'checkbox' },
    { name: 'isActive', label: 'В продаже', type: 'checkbox' },
  ];
  el.innerHTML = `<div class="toolbar">
      <input type="date" id="d" value="${date}"><button class="btn" id="add">+ Сеанс</button><button class="btn btn-ghost" id="rand">🎲 Случайный сеанс</button></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Время</th><th>Фильм</th><th>Зал</th><th>Формат</th><th>Цена</th><th>Продано</th><th>Статус</th><th></th></tr></thead>
    <tbody>${list.items.map((s) => `<tr class="${s.isActive ? '' : 'dim'}"><td><b>${s.time}</b></td><td>${esc(s.movie?.title || '—')}</td><td>${esc(s.hall?.name || '—')}</td><td>${s.format}</td>
      <td>${money(s.basePrice)}</td><td>${s.capacity - s.freeSeats} / ${s.capacity}</td><td>${s.isPast ? 'прошёл' : s.isActive ? 'в продаже' : 'снят'}</td>
      <td class="actions"><button class="link" data-edit="${s.id}">Изменить</button><button class="link" data-toggle="${s.id}">${s.isActive ? 'Снять с продажи' : 'Вернуть в продажу'}</button><button class="link danger" data-del="${s.id}">Удалить</button></td></tr>`).join('')
      || '<tr><td colspan="8" class="muted">Сеансов на эту дату нет</td></tr>'}</tbody></table></div>`;
  $('#d', el).onchange = (e) => (location.hash = '#/admin/sessions?date=' + e.target.value);
  $('#add', el).onclick = () => modalForm({ title: 'Новый сеанс', fields, values: { format: '2D', basePrice: 12, language: 'русский', isActive: true, startsAt: `${date}T20:00:00+03:00` },
    onSubmit: async (d) => { await API.post('/sessions', d); toast('Сеанс создан'); reload(); } });
  $('#rand', el).onclick = () => act(() => API.post('/sessions'), 'Создан случайный сеанс (за пределами двух недель)');
  $$('[data-edit]', el).forEach((b) => (b.onclick = () => {
    const s = list.items.find((x) => x.id === Number(b.dataset.edit));
    modalForm({ title: 'Сеанс #' + s.id, fields, values: s,
      onSubmit: async (d) => { await API.put('/sessions/' + s.id, d); toast('Сохранено'); reload(); } });
  }));
  $$('[data-toggle]', el).forEach((b) => (b.onclick = () => {
    const s = list.items.find((x) => x.id === Number(b.dataset.toggle));
    act(() => API.patch('/sessions/' + s.id, { isActive: !s.isActive }), 'Статус изменён');
  }));
  $$('[data-del]', el).forEach((b) => (b.onclick = async () => {
    if (!(await confirmDialog('Удалить сеанс?'))) return;
    try { await API.del('/sessions/' + b.dataset.del); toast('Удалено'); reload(); } catch (e) {
      if (e.status === 409 && await confirmDialog(e.message + ' Отменить заказы и удалить?')) act(() => API.del(`/sessions/${b.dataset.del}?force=true`), 'Сеанс удалён, заказы отменены');
      else if (e.status !== 409) toastError(e);
    }
  }));
};

/* ---------- Залы ---------- */
Admin.halls = async (el) => {
  const [list, meta] = [await API.get('/halls'), API.meta];
  el.innerHTML = `<div class="toolbar"><button class="btn" id="add">+ Зал</button></div>
    <div class="hall-cards">${list.items.map((h) => `<div class="panel">
      <div class="row-between"><h3>${esc(h.name)}</h3><span class="tag ${h.isOpen ? '' : 'tag-red'}">${h.isOpen ? 'открыт' : 'закрыт'}</span></div>
      <p class="muted small">${esc(h.description)}</p>
      <div class="small">Мест: <b>${h.capacity}</b> · Базовая цена: <b>${money(h.basePrice)}</b> · Форматы: ${h.formats.join(', ')}</div>
      <div class="mini-hall">${h.layout.map((r) => `<div>${('<i style="background:' + meta.zones[r.zone].color + '"></i>').repeat(r.seats)}</div>`).join('')}</div>
      <div class="tags">${h.features.map((f) => `<span class="tag">${esc(f)}</span>`).join('')}</div>
      <div class="actions"><button class="link" data-edit="${h.id}">Изменить</button><button class="link" data-toggle="${h.id}">${h.isOpen ? 'Закрыть' : 'Открыть'}</button><button class="link danger" data-del="${h.id}">Удалить</button></div>
    </div>`).join('')}</div>`;
  $('#add', el).onclick = () => modalForm({ title: 'Новый зал', fields: HALL_FIELDS, values: { type: 'standard', basePrice: 12, formats: ['2D'], openedAt: minskDate(0), isOpen: true },
    onSubmit: async (d) => { await API.post('/halls', d); toast('Зал создан'); reload(); } });
  $$('[data-edit]', el).forEach((b) => (b.onclick = () => {
    const h = list.items.find((x) => x.id === Number(b.dataset.edit));
    modalForm({ title: h.name, fields: HALL_FIELDS, values: h, onSubmit: async (d) => { await API.put('/halls/' + h.id, d); toast('Сохранено'); reload(); } });
  }));
  $$('[data-toggle]', el).forEach((b) => (b.onclick = () => {
    const h = list.items.find((x) => x.id === Number(b.dataset.toggle));
    act(() => API.patch('/halls/' + h.id, { isOpen: !h.isOpen }), 'Статус зала изменён');
  }));
  $$('[data-del]', el).forEach((b) => (b.onclick = async () => {
    if (await confirmDialog('Удалить зал?')) act(() => API.del('/halls/' + b.dataset.del), 'Зал удалён');
  }));
};

/* ---------- Кинобар ---------- */
Admin.snacks = async (el) => {
  const list = await API.get('/snacks');
  el.innerHTML = `<div class="toolbar"><button class="btn" id="add">+ Товар</button></div>
    <div class="table-wrap"><table class="table"><thead><tr><th></th><th>Название</th><th>Категория</th><th>Цена</th><th>Наличие</th><th></th></tr></thead>
    <tbody>${list.items.map((s) => `<tr class="${s.inStock ? '' : 'dim'}"><td><img class="thumb sq" src="${esc(s.photo)}" onerror="this.src='/img/snack-placeholder.svg'"></td>
      <td><b>${esc(s.name)}</b><div class="muted small">${esc(s.size)}</div></td><td>${esc(s.categoryTitle)}</td><td>${money(s.price)}</td>
      <td>${s.inStock ? 'есть' : 'нет'}</td>
      <td class="actions"><button class="link" data-edit="${s.id}">Изменить</button><button class="link" data-toggle="${s.id}">${s.inStock ? 'Закончился' : 'Появился'}</button><button class="link danger" data-del="${s.id}">Удалить</button></td></tr>`).join('')}</tbody></table></div>`;
  $('#add', el).onclick = () => modalForm({ title: 'Новый товар', fields: SNACK_FIELDS, values: { category: 'popcorn', inStock: true },
    onSubmit: async (d) => { await API.post('/snacks', d); toast('Товар добавлен'); reload(); } });
  $$('[data-edit]', el).forEach((b) => (b.onclick = () => {
    const s = list.items.find((x) => x.id === Number(b.dataset.edit));
    modalForm({ title: s.name, fields: SNACK_FIELDS, values: s, onSubmit: async (d) => { await API.put('/snacks/' + s.id, d); toast('Сохранено'); reload(); } });
  }));
  $$('[data-toggle]', el).forEach((b) => (b.onclick = () => {
    const s = list.items.find((x) => x.id === Number(b.dataset.toggle));
    act(() => API.patch('/snacks/' + s.id, { inStock: !s.inStock }), 'Наличие изменено');
  }));
  $$('[data-del]', el).forEach((b) => (b.onclick = async () => {
    if (await confirmDialog('Удалить товар?')) act(() => API.del('/snacks/' + b.dataset.del), 'Удалено');
  }));
};

/* ---------- Промокоды ---------- */
Admin.promos = async (el) => {
  const list = await API.get('/promos');
  el.innerHTML = `<div class="toolbar"><button class="btn" id="add">+ Промокод</button></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Код</th><th>Описание</th><th>Скидка</th><th>Действует до</th><th>Использован</th><th>Статус</th><th></th></tr></thead>
    <tbody>${list.items.map((p) => `<tr class="${p.isActive ? '' : 'dim'}"><td><b class="mono">${esc(p.code)}</b></td><td class="small">${esc(p.description)}</td>
      <td>${p.discountPercent} % · ${{ tickets: 'билеты', snacks: 'бар', all: 'всё' }[p.appliesTo]}</td><td>${p.validUntil}</td><td>${p.usageCount} / ${p.maxUses}</td><td>${p.isActive ? 'активен' : 'выключен'}</td>
      <td class="actions"><button class="link" data-edit="${p.id}">Изменить</button><button class="link" data-toggle="${p.id}">${p.isActive ? 'Выключить' : 'Включить'}</button><button class="link danger" data-del="${p.id}">Удалить</button></td></tr>`).join('')}</tbody></table></div>`;
  $('#add', el).onclick = () => modalForm({ title: 'Новый промокод', fields: PROMO_FIELDS, values: { appliesTo: 'tickets', isActive: true, maxUses: 100, discountPercent: 10 },
    onSubmit: async (d) => { await API.post('/promos', { ...d, code: (d.code || '').toUpperCase() }); toast('Промокод создан'); reload(); } });
  $$('[data-edit]', el).forEach((b) => (b.onclick = () => {
    const p = list.items.find((x) => x.id === Number(b.dataset.edit));
    modalForm({ title: p.code, fields: PROMO_FIELDS, values: p, onSubmit: async (d) => { await API.put('/promos/' + p.id, d); toast('Сохранено'); reload(); } });
  }));
  $$('[data-toggle]', el).forEach((b) => (b.onclick = () => {
    const p = list.items.find((x) => x.id === Number(b.dataset.toggle));
    act(() => API.patch('/promos/' + p.id, { isActive: !p.isActive }), 'Статус изменён');
  }));
  $$('[data-del]', el).forEach((b) => (b.onclick = async () => {
    if (await confirmDialog('Удалить промокод?')) act(() => API.del('/promos/' + b.dataset.del), 'Удалено');
  }));
};

/* ---------- Заказы ---------- */
Admin.bookings = async (el, query) => {
  const qs = new URLSearchParams({ limit: 100 });
  if (query.q) qs.set('q', query.q);
  if (query.status) qs.set('status', query.status);
  const list = await API.get('/bookings?' + qs);
  el.innerHTML = `<form class="toolbar" id="f"><input name="q" placeholder="Код билета, фильм, покупатель" value="${esc(query.q || '')}">
      <select name="status"><option value="">Все</option><option value="paid" ${query.status === 'paid' ? 'selected' : ''}>Оплачены</option><option value="cancelled" ${query.status === 'cancelled' ? 'selected' : ''}>Отменены</option></select>
      <button class="btn">Найти</button></form>
    <div class="table-wrap"><table class="table"><thead><tr><th>Код</th><th>Покупатель</th><th>Фильм / сеанс</th><th>Места</th><th>Сумма</th><th>Статус</th><th></th></tr></thead>
    <tbody>${list.items.map((b) => `<tr class="${b.status === 'cancelled' ? 'dim' : ''}"><td class="mono"><b>${b.code}</b></td>
      <td>${esc(b.userName)}<div class="muted small">${esc(b.userEmail)}</div></td>
      <td>${esc(b.movieTitle)}<div class="muted small">${b.date} ${b.time} · ${esc(b.hallName)}</div></td>
      <td class="small">${b.seats.map((x) => `${x.row}-${x.number}`).join(', ')}</td><td>${money(b.total)}</td>
      <td>${b.status === 'cancelled' ? 'отменён' : b.isCheckedIn ? 'проход отмечен' : 'оплачен'}</td>
      <td class="actions">${b.status === 'paid' && !b.isCheckedIn ? `<button class="link" data-in="${b.id}">Отметить проход</button><button class="link danger" data-cancel="${b.id}">Отменить</button>` : ''}</td></tr>`).join('')
      || '<tr><td colspan="7" class="muted">Заказов нет</td></tr>'}</tbody></table></div>`;
  $('#f', el).onsubmit = (e) => { e.preventDefault(); const f = e.target; location.hash = '#/admin/bookings?' + new URLSearchParams({ q: f.q.value, status: f.status.value }); };
  $$('[data-in]', el).forEach((b) => (b.onclick = () => act(() => API.post(`/bookings/${b.dataset.in}/checkin`), 'Проход отмечен')));
  $$('[data-cancel]', el).forEach((b) => (b.onclick = async () => {
    if (await confirmDialog('Отменить заказ с возвратом денег?')) act(() => API.post(`/bookings/${b.dataset.cancel}/cancel`), 'Заказ отменён');
  }));
};

/* ---------- Пользователи ---------- */
Admin.users = async (el) => {
  const list = await API.get('/admin/users');
  el.innerHTML = `<div class="table-wrap"><table class="table"><thead><tr><th>ID</th><th>Имя</th><th>E-mail</th><th>Роль</th><th>Бонусы</th><th>Заказов</th><th>Статус</th><th></th></tr></thead>
    <tbody>${list.items.map((u) => `<tr class="${u.isBlocked ? 'dim' : ''}"><td>${u.id}</td><td>${esc(u.name)}</td><td>${esc(u.email)}</td>
      <td>${u.role === 'admin' ? '<span class="tag">администратор</span>' : 'пользователь'}</td><td>${u.bonusPoints}</td><td>${u.ordersCount}</td><td>${u.isBlocked ? 'заблокирован' : 'активен'}</td>
      <td class="actions">${u.id === API.user.id ? '<span class="muted small">это вы</span>' : `
        <button class="link" data-role="${u.id}">${u.role === 'admin' ? 'Сделать пользователем' : 'Сделать админом'}</button>
        <button class="link" data-block="${u.id}">${u.isBlocked ? 'Разблокировать' : 'Заблокировать'}</button>
        <button class="link" data-bonus="${u.id}">Бонусы</button>
        <button class="link danger" data-del="${u.id}">Удалить</button>`}</td></tr>`).join('')}</tbody></table></div>`;
  const find = (id) => list.items.find((x) => x.id === Number(id));
  $$('[data-role]', el).forEach((b) => (b.onclick = () => { const u = find(b.dataset.role); act(() => API.patch('/admin/users/' + u.id, { role: u.role === 'admin' ? 'user' : 'admin' }), 'Роль изменена'); }));
  $$('[data-block]', el).forEach((b) => (b.onclick = () => { const u = find(b.dataset.block); act(() => API.patch('/admin/users/' + u.id, { isBlocked: !u.isBlocked }), u.isBlocked ? 'Разблокирован' : 'Заблокирован'); }));
  $$('[data-bonus]', el).forEach((b) => (b.onclick = () => {
    const u = find(b.dataset.bonus);
    modalForm({ title: 'Бонусы: ' + u.name, fields: [{ name: 'bonusPoints', label: 'Баланс бонусов', type: 'number', step: '0.01', required: true }], values: u,
      onSubmit: async (d) => { await API.patch('/admin/users/' + u.id, d); toast('Баланс обновлён'); reload(); } });
  }));
  $$('[data-del]', el).forEach((b) => (b.onclick = async () => {
    if (await confirmDialog('Удалить пользователя?')) act(() => API.del('/admin/users/' + b.dataset.del), 'Пользователь удалён');
  }));
};
