'use strict';

/* ======================= Публичные страницы ======================= */
const Views = {};
const AGE_LIST = ['0+', '6+', '12+', '16+', '18+'];

function movieCard(m, sessions = []) {
  const chips = sessions.slice(0, 8).map((s) => `
    <a class="chip-session" href="#/session/${s.id}" title="${esc(s.hall.name)} · ${esc(s.tariff)}">
      <b>${s.time}</b><span>${s.format} · от ${money(s.minPrice).replace(' BYN', '')}</span></a>`).join('');
  return `<article class="movie-card">
    <a href="#/movie/${m.id}" class="poster-wrap">
      <img src="${esc(m.poster)}" alt="${esc(m.title)}" loading="lazy" onerror="this.src='/img/poster-placeholder.svg'">
      <span class="age">${esc(m.ageRating)}</span>
      ${m.isPremiere ? '<span class="badge-premiere">Премьера</span>' : ''}
    </a>
    <div class="movie-card-body">
      <a href="#/movie/${m.id}" class="movie-title">${esc(m.title)}</a>
      <div class="muted small">${esc(m.genres.join(', '))} · ${m.durationMin} мин</div>
      <div class="rating-line">★ ${m.rating.toFixed(1)}${m.userRating ? ` <span class="muted">· зрители ${m.userRating}</span>` : ''}</div>
      ${sessions.length ? `<div class="chips">${chips}</div>` : ''}
    </div>
  </article>`;
}

/* ---------- Афиша ---------- */
Views.home = async (view, params, query) => {
  const date = query.date || minskDate(0);
  const days = Array.from({ length: 7 }, (_, i) => minskDate(i));
  const qs = new URLSearchParams({ date, limit: 100, sort: query.sort || '-rating' });
  if (query.genre) qs.set('genre', query.genre);
  if (query.age) qs.set('age', query.age);
  if (query.q) qs.set('q', query.q);
  if (query.premiere) qs.set('premiere', 'true');

  const [movies, sessions, genres, premieres] = await Promise.all([
    API.get('/movies?' + qs),
    API.get(`/sessions?date=${date}&limit=500`),
    API.get('/movies/genres'),
    API.get('/movies?premiere=true&onlyWithSessions=true&limit=5'),
  ]);
  const byMovie = {};
  sessions.items.forEach((s) => (byMovie[s.movieId] = byMovie[s.movieId] || []).push(s));
  const hero = premieres.items[0];
  const setQ = (patch) => {
    const next = { ...query, ...patch };
    Object.keys(next).forEach((k) => !next[k] && delete next[k]);
    location.hash = '#/?' + new URLSearchParams(next);
  };

  view.innerHTML = `
    ${hero ? `<section class="hero" style="--hero:url('${esc(hero.poster)}')">
      <div class="hero-inner">
        <span class="badge-premiere">Премьера</span>
        <h1>${esc(hero.title)}</h1>
        <p>${esc(hero.description)}</p>
        <div class="row"><a class="btn" href="#/movie/${hero.id}">Купить билет</a><span class="muted">${esc(hero.genres.join(', '))} · ${hero.ageRating} · ★ ${hero.rating}</span></div>
      </div></section>` : ''}
    <section>
      <div class="date-tabs">${days.map((d) => `<button class="date-tab ${d === date ? 'active' : ''}" data-date="${d}">${dateLabel(d)}</button>`).join('')}</div>
      <form class="filters" id="filters">
        <input name="q" placeholder="Поиск: фильм, режиссёр, актёр" value="${esc(query.q || '')}">
        <select name="genre"><option value="">Все жанры</option>${genres.map((g) => `<option ${g === query.genre ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
        <select name="age"><option value="">Любой возраст</option>${AGE_LIST.map((a) => `<option ${a === query.age ? 'selected' : ''}>${a}</option>`).join('')}</select>
        <select name="sort">
          <option value="-rating" ${query.sort === '-rating' ? 'selected' : ''}>По рейтингу</option>
          <option value="title" ${query.sort === 'title' ? 'selected' : ''}>По названию</option>
          <option value="-releaseDate" ${query.sort === '-releaseDate' ? 'selected' : ''}>Сначала новые</option>
          <option value="durationMin" ${query.sort === 'durationMin' ? 'selected' : ''}>Короче</option>
        </select>
        <label class="check"><input type="checkbox" name="premiere" ${query.premiere ? 'checked' : ''}> Премьеры</label>
        <button class="btn btn-ghost" type="button" id="reset">Сбросить</button>
      </form>
      <h2 class="section-title">${dateLabel(date, { full: true })} <span class="muted">· ${movies.total} фильм(ов)</span></h2>
      <div class="movie-grid">${movies.items.length ? movies.items.map((m) => movieCard(m, byMovie[m.id] || [])).join('')
        : emptyState('На эту дату ничего не найдено. Попробуйте другой день или сбросьте фильтры.')}</div>
    </section>`;

  $$('.date-tab', view).forEach((b) => (b.onclick = () => setQ({ date: b.dataset.date })));
  const form = $('#filters', view);
  form.onsubmit = (e) => e.preventDefault();
  let t;
  form.oninput = () => {
    clearTimeout(t);
    t = setTimeout(() => setQ({
      q: form.q.value.trim(), genre: form.genre.value, age: form.age.value, sort: form.sort.value, premiere: form.premiere.checked ? '1' : '',
    }), 350);
  };
  $('#reset', view).onclick = () => (location.hash = '#/?date=' + date);
};

/* ---------- Карточка фильма ---------- */
Views.movie = async (view, { id }) => {
  const [m, sessions, reviews] = await Promise.all([
    API.get('/movies/' + id), API.get(`/movies/${id}/sessions`), API.get(`/movies/${id}/reviews`),
  ]);
  const byDate = {};
  sessions.forEach((s) => {
    const d = new Date(Date.parse(s.startsAt) + 3 * 3600e3).toISOString().slice(0, 10);
    (byDate[d] = byDate[d] || []).push(s);
  });
  const mine = API.user && reviews.find((r) => r.userId === API.user.id);

  view.innerHTML = `
    <a href="#/" class="back">← Афиша</a>
    <section class="movie-page">
      <img class="movie-poster" src="${esc(m.poster)}" alt="${esc(m.title)}" onerror="this.src='/img/poster-placeholder.svg'">
      <div>
        <div class="row">${m.isPremiere ? '<span class="badge-premiere">Премьера</span>' : ''}<span class="age static">${m.ageRating}</span></div>
        <h1>${esc(m.title)}</h1>
        ${m.originalTitle ? `<div class="muted">${esc(m.originalTitle)}</div>` : ''}
        <div class="stats-line">
          <span>★ <b>${m.rating.toFixed(1)}</b> критики</span>
          ${m.userRating ? `<span>👥 <b>${m.userRating}</b> зрители (${m.reviewsCount})</span>` : ''}
          <span>⏱ ${Math.floor(m.durationMin / 60)} ч ${m.durationMin % 60} мин</span>
        </div>
        <p class="lead">${esc(m.description)}</p>
        <dl class="info">
          <dt>Жанр</dt><dd>${esc(m.genres.join(', '))}</dd>
          <dt>Режиссёр</dt><dd>${esc(m.director)}</dd>
          <dt>В ролях</dt><dd>${esc(m.cast.join(', ') || '—')}</dd>
          <dt>Страна</dt><dd>${esc(m.country || '—')}</dd>
          <dt>В прокате с</dt><dd>${new Date(m.releaseDate).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}</dd>
        </dl>
        ${API.user && !API.isAdmin() ? `<button class="btn btn-ghost" id="fav">${m.isFavorite ? '♥ В избранном' : '♡ В избранное'}</button>` : ''}
      </div>
    </section>

    <section>
      <h2 class="section-title">Сеансы</h2>
      ${Object.keys(byDate).length ? '<div class="days-grid">' + Object.entries(byDate).map(([d, list]) => `
        <div class="day-block"><div class="day-name">${dateLabel(d, { full: true })}</div>
          <div class="chips">${list.map((s) => `<a class="chip-session" href="#/session/${s.id}">
            <b>${new Date(Date.parse(s.startsAt) + 3 * 3600e3).toISOString().slice(11, 16)}</b>
            <span>${s.format} · ${esc(s.hall)}</span></a>`).join('')}</div></div>`).join('') + '</div>'
        : emptyState('Ближайших сеансов нет')}
    </section>

    <section>
      <h2 class="section-title">Отзывы зрителей <span class="muted">· ${reviews.length}</span></h2>
      ${API.user && !mine && !API.isAdmin() ? `<form id="review" class="review-form">
        <label>Оценка <select name="rating">${[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => `<option>${n}</option>`).join('')}</select></label>
        <textarea name="text" rows="3" placeholder="Поделитесь впечатлением" required minlength="3"></textarea>
        <button class="btn">Опубликовать</button></form>` : ''}
      ${!API.user ? '<p class="muted"><a href="#/login">Войдите</a>, чтобы оставить отзыв.</p>' : ''}
      <div class="reviews">${reviews.map((r) => `<div class="review">
        <div class="row-between"><b>${esc(r.userName)}</b><span class="score">${r.rating}/10</span></div>
        <p>${esc(r.text)}</p><div class="row-between"><small class="muted">${dateTime(r.createdAt)}</small>
        ${API.user && (API.user.id === r.userId || API.isAdmin()) ? `<button class="link danger" data-del-review="${r.id}">Удалить</button>` : ''}</div></div>`).join('') || '<p class="muted">Пока нет отзывов.</p>'}</div>
    </section>`;

  const fav = $('#fav', view);
  if (fav) fav.onclick = async () => {
    try {
      const r = await API.post(`/auth/me/favorites/${m.id}`);
      fav.textContent = r.isFavorite ? '♥ В избранном' : '♡ В избранное';
      toast(r.isFavorite ? 'Добавлено в избранное' : 'Удалено из избранного');
    } catch (e) { toastError(e); }
  };
  const rf = $('#review', view);
  if (rf) rf.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await API.post(`/movies/${m.id}/reviews`, { rating: Number(rf.rating.value), text: rf.text.value });
      toast('Спасибо за отзыв!'); App.render();
    } catch (x) { toastError(x); }
  };
  $$('[data-del-review]', view).forEach((b) => (b.onclick = async () => {
    if (!(await confirmDialog('Удалить отзыв?'))) return;
    try { await API.del(`/movies/${m.id}/reviews/${b.dataset.delReview}`); App.render(); } catch (e) { toastError(e); }
  }));
};

/* ---------- Расписание ---------- */
Views.schedule = async (view, params, query) => {
  const date = query.date || minskDate(0);
  const [sessions, halls] = await Promise.all([
    API.get(`/sessions?date=${date}&limit=500${query.hall ? '&hallId=' + query.hall : ''}${query.format ? '&format=' + query.format : ''}`),
    API.get('/halls'),
  ]);
  view.innerHTML = `
    <h1>Расписание</h1>
    <div class="date-tabs">${Array.from({ length: 7 }, (_, i) => minskDate(i)).map((d) => `<button class="date-tab ${d === date ? 'active' : ''}" data-date="${d}">${dateLabel(d)}</button>`).join('')}</div>
    <div class="filters">
      <select id="hall"><option value="">Все залы</option>${halls.items.map((h) => `<option value="${h.id}" ${String(h.id) === query.hall ? 'selected' : ''}>${esc(h.name)}</option>`).join('')}</select>
      <select id="format"><option value="">Любой формат</option>${['2D', '3D', 'IMAX'].map((f) => `<option ${f === query.format ? 'selected' : ''}>${f}</option>`).join('')}</select>
    </div>
    ${sessions.items.length ? `<div class="table-wrap"><table class="table">
      <thead><tr><th>Время</th><th>Фильм</th><th>Зал</th><th>Формат</th><th>Тариф</th><th>Цена</th><th>Свободно</th><th></th></tr></thead>
      <tbody>${sessions.items.map((s) => `<tr>
        <td><b>${s.time}</b></td>
        <td><a href="#/movie/${s.movieId}">${esc(s.movie.title)}</a> <span class="age static sm">${s.movie.ageRating}</span></td>
        <td>${esc(s.hall.name)}</td><td>${s.format}</td><td class="small muted">${esc(s.tariff)}</td>
        <td>от ${money(s.minPrice)}</td>
        <td>${s.freeSeats} из ${s.capacity}</td>
        <td><a class="btn btn-sm" href="#/session/${s.id}">Выбрать места</a></td></tr>`).join('')}</tbody></table></div>`
      : emptyState('На выбранную дату сеансов нет')}`;
  const go = (patch) => { location.hash = '#/schedule?' + new URLSearchParams(Object.fromEntries(Object.entries({ date, hall: query.hall, format: query.format, ...patch }).filter(([, v]) => v))); };
  $$('.date-tab', view).forEach((b) => (b.onclick = () => go({ date: b.dataset.date })));
  $('#hall', view).onchange = (e) => go({ hall: e.target.value });
  $('#format', view).onchange = (e) => go({ format: e.target.value });
};

/* ---------- Бар ---------- */
const SNACK_CATS = [['', 'Всё меню'], ['popcorn', 'Попкорн'], ['drinks', 'Напитки'], ['food', 'Закуски'], ['combo', 'Комбо']];
function snackCard(s, qty = null) {
  return `<div class="snack-card ${s.inStock ? '' : 'out'}">
    <img src="${esc(s.photo)}" alt="${esc(s.name)}" loading="lazy" onerror="this.src='/img/snack-placeholder.svg'">
    <div class="snack-body">
      <div class="row-between"><b>${esc(s.name)}</b><span class="price">${money(s.price)}</span></div>
      <div class="muted small">${esc(s.size)} · ${s.calories} ккал</div>
      <p class="small">${esc(s.description)}</p>
      <div class="tags">${s.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}${s.inStock ? '' : '<span class="tag tag-red">нет в наличии</span>'}</div>
      ${qty !== null && s.inStock ? `<div class="qty" data-snack="${s.id}"><button type="button" data-minus>−</button><span>${qty}</span><button type="button" data-plus>+</button></div>` : ''}
    </div></div>`;
}

Views.bar = async (view, params, query) => {
  const cat = query.cat || '';
  const snacks = await API.get('/snacks' + (cat ? '?category=' + cat : ''));
  view.innerHTML = `<h1>Кинобар</h1>
    <p class="muted">Закуски и напитки можно добавить к билету при покупке — заказ будет ждать вас на стойке без очереди.</p>
    <div class="date-tabs">${SNACK_CATS.map(([v, l]) => `<a class="date-tab ${v === cat ? 'active' : ''}" href="#/bar${v ? '?cat=' + v : ''}">${l}</a>`).join('')}</div>
    <div class="snack-grid">${snacks.items.map((s) => snackCard(s)).join('')}</div>`;
};

/* ---------- Выбор мест и оформление заказа ---------- */
Views.session = async (view, { id }) => {
  const [data, snacks] = await Promise.all([API.get(`/sessions/${id}/seats`), API.get('/snacks?inStock=true')]);
  const s = data.session;
  const maxSeats = (API.meta && API.meta.maxSeatsPerBooking) || 8;
  const state = { seats: [], snacks: {}, promo: '', useBonus: false, step: 1, quote: null };
  const zoneOf = Object.fromEntries(data.rows.flatMap((r) => r.seats.map((x) => [x.id, { zone: r.zone, price: r.price, row: r.row, seat: x.seat }])));

  view.innerHTML = `
    <a href="#/movie/${s.movieId}" class="back">← ${esc(s.movie.title)}</a>
    <div class="session-head">
      <img src="${esc(s.movie.poster)}" alt="" class="mini-poster">
      <div><h1>${esc(s.movie.title)} <span class="age static">${s.movie.ageRating}</span></h1>
        <div class="muted">${dateTime(s.startsAt)} · ${esc(data.hall.name)} · ${s.format} · ${esc(s.tariff)}</div></div>
    </div>
    ${s.isPast ? '<div class="alert">Сеанс уже начался, продажа билетов закрыта.</div>' : ''}
    <div class="steps"><span data-s="1" class="active">1. Места</span><span data-s="2">2. Кинобар</span><span data-s="3">3. Оплата</span></div>
    <div class="booking-layout">
      <div id="stage"></div>
      <aside class="summary" id="summary"></aside>
    </div>`;

  const stage = $('#stage', view);
  const summary = $('#summary', view);

  function drawSeats() {
    stage.innerHTML = `
      <div class="legend">${Object.entries(data.zones).map(([k, z]) => `<span><i class="seat-dot" style="background:${z.color}"></i>${z.title} — ${money(z.price)}</span>`).join('')}
        <span><i class="seat-dot taken"></i>Занято</span><span><i class="seat-dot chosen"></i>Ваш выбор</span></div>
      <div class="hall-scroll"><div class="hall">
        <div class="screen">ЭКРАН</div>
        ${data.rows.map((r) => `<div class="seat-row"><span class="row-num">${r.row}</span>
          <div class="seats">${r.seats.map((x) => `<button type="button" class="seat zone-${r.zone} ${x.taken ? 'taken' : ''} ${state.seats.includes(x.id) ? 'chosen' : ''}"
             style="--c:${data.zones[r.zone].color}" data-seat="${x.id}" ${x.taken || s.isPast ? 'disabled' : ''}
             title="Ряд ${r.row}, место ${x.seat} · ${data.zones[r.zone].title} · ${money(r.price)}">${x.seat}</button>`).join('')}</div>
          <span class="row-num">${r.row}</span></div>`).join('')}
      </div></div>
      <p class="muted small center">Нажмите на место, чтобы выбрать его. Не более ${maxSeats} мест в заказе. Диван рассчитан на двоих.</p>`;
    $$('[data-seat]', stage).forEach((b) => (b.onclick = () => {
      const sid = b.dataset.seat;
      if (state.seats.includes(sid)) state.seats = state.seats.filter((x) => x !== sid);
      else if (state.seats.length >= maxSeats) return toast(`Не более ${maxSeats} мест в одном заказе`, 'error');
      else state.seats.push(sid);
      b.classList.toggle('chosen');
      refresh();
    }));
  }

  function drawSnacks() {
    stage.innerHTML = `<h2 class="section-title">Добавьте вкусное к сеансу</h2>
      <div class="snack-grid compact">${snacks.items.map((x) => snackCard(x, state.snacks[x.id] || 0)).join('')}</div>`;
    $$('.qty', stage).forEach((q) => {
      const sid = q.dataset.snack;
      const set = (n) => { state.snacks[sid] = Math.max(0, Math.min(20, n)); if (!state.snacks[sid]) delete state.snacks[sid]; $('span', q).textContent = state.snacks[sid] || 0; refresh(); };
      $('[data-plus]', q).onclick = () => set((state.snacks[sid] || 0) + 1);
      $('[data-minus]', q).onclick = () => set((state.snacks[sid] || 0) - 1);
    });
  }

  function drawPay() {
    stage.innerHTML = `<h2 class="section-title">Оплата</h2>
      <div class="pay-box">
        <label class="field"><span>Промокод</span><div class="row"><input id="promo" value="${esc(state.promo)}" placeholder="например, STUDENT"><button class="btn btn-ghost" id="applyPromo" type="button">Применить</button></div></label>
        ${API.user ? `<label class="check"><input type="checkbox" id="bonus" ${state.useBonus ? 'checked' : ''}> Списать бонусы (на счёте ${API.user.bonusPoints}, до ${Math.round((API.meta?.bonusMaxShare || 0.3) * 100)} % заказа)</label>` : ''}
        <div class="card-demo">
          <div class="muted small">Демонстрационная оплата: реальные данные карты не запрашиваются и не сохраняются.</div>
          <div class="fake-card"><span>•••• •••• •••• 4242</span><span>12/29</span></div>
        </div>
        <p class="muted small">Отменить заказ можно в личном кабинете не позднее чем за ${API.meta?.cancelBeforeMin || 60} минут до начала сеанса. Начислим ${API.meta?.bonusPercent || 5} % бонусами.</p>
      </div>`;
    $('#applyPromo', stage).onclick = () => { state.promo = $('#promo', stage).value.trim().toUpperCase(); refresh(); };
    const bonus = $('#bonus', stage);
    if (bonus) bonus.onchange = () => { state.useBonus = bonus.checked; refresh(); };
  }

  function body() {
    return {
      sessionId: s.id,
      seats: state.seats,
      snacks: Object.entries(state.snacks).map(([snackId, qty]) => ({ snackId: Number(snackId), qty })),
      promoCode: state.promo,
      useBonus: state.useBonus,
    };
  }

  let quoteSeq = 0;
  async function refresh() {
    // локальный расчёт для гостя, серверный — для авторизованного пользователя
    let q = null; let promoError = '';
    if (API.user && state.seats.length) {
      const seq = ++quoteSeq;
      try { q = await API.post('/bookings/quote', body()); } catch (e) {
        if (/промокод/i.test(e.message)) { promoError = e.message; state.promo = ''; try { q = await API.post('/bookings/quote', body()); } catch { q = null; } } else toastError(e);
      }
      if (seq !== quoteSeq) return;
      if (promoError) toast(promoError, 'error');
    }
    state.quote = q;
    const seatLines = state.seats.map((id) => {
      const z = zoneOf[id];
      return `<li><span>Ряд ${z.row}, место ${z.seat} <small class="muted">${data.zones[z.zone].title}</small></span><b>${money(z.price)}</b>
        <button class="x" data-unseat="${id}" title="Убрать">✕</button></li>`;
    }).join('');
    const snackLines = Object.entries(state.snacks).map(([sid, qty]) => {
      const x = snacks.items.find((i) => i.id === Number(sid));
      return `<li><span>${esc(x.name)} × ${qty}</span><b>${money(x.price * qty)}</b></li>`;
    }).join('');
    const localTotal = state.seats.reduce((sum, id) => sum + zoneOf[id].price, 0)
      + Object.entries(state.snacks).reduce((sum, [sid, qty]) => sum + snacks.items.find((i) => i.id === Number(sid)).price * qty, 0);

    summary.innerHTML = `<h3>Ваш заказ</h3>
      ${state.seats.length ? `<ul class="lines">${seatLines}</ul>` : '<p class="muted">Места не выбраны</p>'}
      ${snackLines ? `<div class="muted small">Кинобар</div><ul class="lines">${snackLines}</ul>` : ''}
      ${q && q.discount ? `<div class="row-between"><span>Промокод ${esc(q.promo.code)} (−${q.promo.discountPercent} %)</span><b class="ok">−${money(q.discount)}</b></div>` : ''}
      ${q && q.bonusUsed ? `<div class="row-between"><span>Бонусы</span><b class="ok">−${money(q.bonusUsed)}</b></div>` : ''}
      <div class="total row-between"><span>Итого</span><b>${money(q ? q.total : localTotal)}</b></div>
      ${q ? `<div class="muted small">+${q.bonusEarned} бонусов после оплаты</div>` : ''}
      <div class="summary-actions">
        ${state.step > 1 ? '<button class="btn btn-ghost" id="prev">Назад</button>' : ''}
        ${state.step < 3 ? `<button class="btn" id="next" ${state.seats.length ? '' : 'disabled'}>Далее</button>`
          : `<button class="btn" id="pay" ${state.seats.length ? '' : 'disabled'}>Оплатить ${money(q ? q.total : localTotal)}</button>`}
      </div>`;
    $$('[data-unseat]', summary).forEach((b) => (b.onclick = () => {
      state.seats = state.seats.filter((x) => x !== b.dataset.unseat);
      if (state.step === 1) drawSeats();
      refresh();
    }));
    const next = $('#next', summary);
    if (next) next.onclick = () => go(state.step + 1);
    const prev = $('#prev', summary);
    if (prev) prev.onclick = () => go(state.step - 1);
    const pay = $('#pay', summary);
    if (pay) pay.onclick = submit;
  }

  function go(step) {
    if (step === 3 && !API.user) {
      sessionStorage.setItem('afterLogin', location.hash);
      toast('Войдите или зарегистрируйтесь, чтобы оплатить заказ');
      location.hash = '#/login';
      return;
    }
    if (step === 3 && API.isAdmin()) return toast('Администратор не может покупать билеты — войдите как пользователь', 'error');
    state.step = step;
    $$('.steps span', view).forEach((x) => x.classList.toggle('active', Number(x.dataset.s) === step));
    if (step === 1) drawSeats();
    if (step === 2) drawSnacks();
    if (step === 3) drawPay();
    refresh();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function submit() {
    const btn = $('#pay', summary);
    btn.disabled = true; btn.textContent = 'Оплата…';
    try {
      const booking = await API.post('/bookings', body());
      await API.loadUser();
      App.renderNav();
      toast('Оплата прошла успешно!');
      location.hash = '#/ticket/' + booking.id;
    } catch (e) {
      toastError(e);
      if (e.status === 409) { // место заняли — обновляем схему
        const fresh = await API.get(`/sessions/${id}/seats`);
        data.rows = fresh.rows;
        const taken = new Set(fresh.rows.flatMap((r) => r.seats.filter((x) => x.taken).map((x) => x.id)));
        state.seats = state.seats.filter((x) => !taken.has(x));
        go(1);
      } else { btn.disabled = false; refresh(); }
    }
  }

  drawSeats();
  refresh();
};

/* ---------- Электронный билет ---------- */
function ticketHtml(b) {
  return `<div class="ticket ${b.status === 'cancelled' ? 'cancelled' : ''}">
    <div class="ticket-main">
      <div class="muted small">Кинотеатр «Голубой шампур» · электронный билет</div>
      <h2>${esc(b.movieTitle)}</h2>
      <div class="ticket-grid">
        <div><small>Дата</small><b>${dateLabel(b.date, { full: true })}</b></div>
        <div><small>Начало</small><b>${b.time}</b></div>
        <div><small>Зал</small><b>${esc(b.hallName)}</b></div>
        <div><small>Формат</small><b>${b.format || '—'}</b></div>
      </div>
      <div class="ticket-seats">${b.seats.map((x) => `<span>Ряд ${x.row}, место ${x.number}<small>${esc(x.zoneTitle)} · ${money(x.price)}</small></span>`).join('')}</div>
      ${b.snacks.length ? `<div class="muted small">Кинобар: ${b.snacks.map((x) => `${esc(x.name)} × ${x.qty}`).join(', ')}</div>` : ''}
      <div class="row-between ticket-total"><span>${b.discount ? `Скидка ${money(b.discount)} · ` : ''}${b.bonusUsed ? `Бонусы ${money(b.bonusUsed)} · ` : ''}Оплачено</span><b>${money(b.total)}</b></div>
      ${b.status === 'cancelled' ? `<div class="alert">Заказ отменён. Возврат ${money(b.refund || b.total)}.</div>` : ''}
      ${b.isCheckedIn ? '<div class="ok small">Проход в зал отмечен</div>' : ''}
    </div>
    <div class="ticket-stub">${qrSvg(b.code)}<div class="code">${esc(b.code)}</div><small>Покажите код на входе</small></div>
  </div>`;
}

Views.ticket = async (view, { id }) => {
  if (!API.user) { location.hash = '#/login'; return; }
  const b = await API.get('/bookings/' + id);
  view.innerHTML = `<a href="#/profile" class="back">← Мои билеты</a>
    <h1>${b.status === 'paid' ? 'Билет оплачен 🎉' : 'Заказ'}</h1>
    ${ticketHtml(b)}
    <div class="row no-print">
      <button class="btn" onclick="window.print()">Распечатать / сохранить PDF</button>
      ${b.canCancel ? '<button class="btn btn-ghost danger" id="cancel">Отменить заказ</button>' : ''}
      <a class="btn btn-ghost" href="#/">На афишу</a>
    </div>`;
  const c = $('#cancel', view);
  if (c) c.onclick = async () => {
    if (!(await confirmDialog(`Отменить заказ ${b.code}? Деньги (${money(b.total)}) вернутся на карту.`))) return;
    try { await API.post(`/bookings/${b.id}/cancel`); await API.loadUser(); App.renderNav(); toast('Заказ отменён'); App.render(); } catch (e) { toastError(e); }
  };
};

/* ---------- Вход и регистрация ---------- */
function afterAuth(res) {
  API.token = res.token;
  API.user = res.user;
  App.renderNav();
  const back = sessionStorage.getItem('afterLogin');
  sessionStorage.removeItem('afterLogin');
  location.hash = back || (res.user.role === 'admin' ? '#/admin' : '#/');
}

Views.login = async (view) => {
  view.innerHTML = `<div class="auth-box"><h1>Вход</h1>
    <form id="f" class="stack">
      <label class="field"><span>E-mail</span><input name="email" type="email" required autocomplete="username"></label>
      <label class="field"><span>Пароль</span><input name="password" type="password" required autocomplete="current-password"></label>
      <div class="form-error" hidden></div>
      <button class="btn">Войти</button>
    </form>
    <p class="muted">Нет аккаунта? <a href="#/register">Зарегистрируйтесь</a> и получите 10 приветственных бонусов.</p>
    <div class="demo-accounts"><b>Демо-доступ</b>
      <button class="link" data-fill="admin@kino.by|Admin123!">Администратор: admin@kino.by / Admin123!</button>
      <button class="link" data-fill="user@kino.by|User123!">Пользователь: user@kino.by / User123!</button></div></div>`;
  const f = $('#f', view);
  $$('[data-fill]', view).forEach((b) => (b.onclick = () => { const [e, p] = b.dataset.fill.split('|'); f.email.value = e; f.password.value = p; }));
  f.onsubmit = async (e) => {
    e.preventDefault();
    try { afterAuth(await API.post('/auth/login', { email: f.email.value, password: f.password.value })); toast('Добро пожаловать!'); } catch (x) {
      const err = $('.form-error', f); err.textContent = x.message; err.hidden = false;
    }
  };
};

Views.register = async (view) => {
  view.innerHTML = `<div class="auth-box"><h1>Регистрация</h1>
    <form id="f" class="stack">
      <label class="field"><span>Имя</span><input name="name" required minlength="2"></label>
      <label class="field"><span>E-mail</span><input name="email" type="email" required></label>
      <label class="field"><span>Телефон</span><input name="phone" placeholder="+375 29 123-45-67"></label>
      <label class="field"><span>Пароль (не менее 6 символов)</span><input name="password" type="password" required minlength="6" autocomplete="new-password"></label>
      <label class="check"><input type="checkbox" name="agree" required> Согласен с правилами посещения кинотеатра</label>
      <div class="form-error" hidden></div>
      <button class="btn">Создать аккаунт</button>
    </form><p class="muted">Уже есть аккаунт? <a href="#/login">Войти</a></p></div>`;
  const f = $('#f', view);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const err = $('.form-error', f);
    if (!f.agree.checked) { err.textContent = 'Подтвердите согласие с правилами'; err.hidden = false; return; }
    try {
      const body = { name: f.name.value, email: f.email.value, password: f.password.value };
      if (f.phone.value.trim()) body.phone = f.phone.value.trim();
      afterAuth(await API.post('/auth/register', body));
      toast('Аккаунт создан, начислено 10 бонусов');
    } catch (x) { err.textContent = x.message; err.hidden = false; }
  };
};

/* ---------- Личный кабинет ---------- */
Views.profile = async (view, params, query) => {
  if (!API.user) { location.hash = '#/login'; return; }
  const tab = query.tab || 'upcoming';
  const [bookings, favorites] = await Promise.all([API.get('/auth/me/bookings'), API.get('/auth/me/favorites')]);
  const groups = {
    upcoming: bookings.filter((b) => b.status === 'paid' && !b.isPast),
    past: bookings.filter((b) => b.status === 'paid' && b.isPast),
    cancelled: bookings.filter((b) => b.status === 'cancelled'),
  };
  const u = API.user;
  view.innerHTML = `<h1>Личный кабинет</h1>
    <div class="profile-head">
      <div class="avatar">${esc(u.name[0])}</div>
      <div><b>${esc(u.name)}</b><div class="muted">${esc(u.email)} · ${esc(u.phone || 'телефон не указан')}</div></div>
      <div class="bonus-card"><small>Бонусный счёт</small><b>${u.bonusPoints}</b><small>1 бонус = 1 BYN</small></div>
      <button class="btn btn-ghost" id="edit">Изменить профиль</button>
    </div>
    <div class="date-tabs">
      <a class="date-tab ${tab === 'upcoming' ? 'active' : ''}" href="#/profile?tab=upcoming">Предстоящие (${groups.upcoming.length})</a>
      <a class="date-tab ${tab === 'past' ? 'active' : ''}" href="#/profile?tab=past">Прошедшие (${groups.past.length})</a>
      <a class="date-tab ${tab === 'cancelled' ? 'active' : ''}" href="#/profile?tab=cancelled">Отменённые (${groups.cancelled.length})</a>
      <a class="date-tab ${tab === 'fav' ? 'active' : ''}" href="#/profile?tab=fav">Избранное (${favorites.length})</a>
    </div>
    ${tab === 'fav'
      ? `<div class="movie-grid">${favorites.map((m) => movieCard(m)).join('') || emptyState('В избранном пока пусто', '<a class="btn" href="#/">К афише</a>')}</div>`
      : `<div class="orders">${groups[tab].map((b) => `<a class="order" href="#/ticket/${b.id}">
          <img src="${esc(b.poster || '/img/poster-placeholder.svg')}" alt="">
          <div><b>${esc(b.movieTitle)}</b><div class="muted small">${dateLabel(b.date, { full: true })}, ${b.time} · ${esc(b.hallName)}</div>
          <div class="small">${b.seats.map((x) => `р.${x.row} м.${x.number}`).join(', ')}${b.snacks.length ? ' · бар' : ''}</div></div>
          <div class="order-right"><b>${money(b.total)}</b><span class="code">${b.code}</span></div></a>`).join('') || emptyState('Здесь пока пусто', '<a class="btn" href="#/">Выбрать фильм</a>')}</div>`}`;
  $('#edit', view).onclick = () => modalForm({
    title: 'Профиль',
    fields: [
      { name: 'name', label: 'Имя', required: true },
      { name: 'phone', label: 'Телефон' },
      { name: 'currentPassword', label: 'Текущий пароль (для смены пароля)', type: 'password' },
      { name: 'password', label: 'Новый пароль', type: 'password' },
    ],
    values: { name: u.name, phone: u.phone },
    onSubmit: async (d) => { API.user = await API.patch('/auth/me', d); App.renderNav(); toast('Профиль сохранён'); App.render(); },
  });
};
