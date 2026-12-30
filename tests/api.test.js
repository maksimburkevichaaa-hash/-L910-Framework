'use strict';

/* Интеграционные тесты API «Афиши кинотеатра» на копии данных */
const fs = require('fs');
const os = require('os');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kino-'));
process.env.DATA_DIR = tmp;
require('child_process').execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'seed.js')], { env: { ...process.env, DATA_DIR: tmp } });

const { buildApp } = require('../src/app');

let base; let server; let admin; let user;
const call = async (method, url, body, token) => {
  const r = await fetch(base + '/api' + url, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, data: await r.json() };
};
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(tmp, name), 'utf8'));

test.before(async () => {
  server = buildApp({ silent: true }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
  admin = (await call('POST', '/auth/login', { email: 'admin@kino.by', password: 'Admin123!' })).data.token;
  user = (await call('POST', '/auth/login', { email: 'user@kino.by', password: 'User123!' })).data.token;
});
test.after(() => { server.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('GET /movies и GET /movies/:id', async () => {
  const list = await call('GET', '/movies');
  assert.strictEqual(list.status, 200);
  assert.strictEqual(list.data.total, 6);
  const one = await call('GET', '/movies/1');
  assert.strictEqual(one.data.title, 'Полярная звезда');
  assert.strictEqual((await call('GET', '/movies/999')).status, 404);
  assert.strictEqual((await call('GET', '/movies/abc')).status, 400);
});

test('CRUD фильма: POST, PUT, PATCH (неидемпотентный), DELETE и изменение movies.json', async () => {
  const body = {
    title: 'Тестовый фильм', description: 'Описание тестового фильма', genres: ['драма'], director: 'Тест',
    durationMin: 100, ageRating: '12+', releaseDate: '2026-12-01', isPremiere: false, cast: ['А', 'Б'],
  };
  const created = await call('POST', '/movies', body, admin);
  assert.strictEqual(created.status, 201);
  const id = created.data.id;
  assert.ok(readJson('movies.json').some((m) => m.id === id));

  const put = await call('PUT', `/movies/${id}`, { ...body, title: 'Новое название' }, admin);
  assert.strictEqual(put.data.title, 'Новое название');

  const p1 = await call('PATCH', `/movies/${id}`, { rating: 9 }, admin);
  const p2 = await call('PATCH', `/movies/${id}`, { rating: 9 }, admin);
  assert.strictEqual(p2.data.editCount, p1.data.editCount + 1, 'PATCH меняет состояние при каждом вызове');

  const del = await call('DELETE', `/movies/${id}`, undefined, admin);
  assert.strictEqual(del.status, 200);
  assert.ok(!readJson('movies.json').some((m) => m.id === id));
});

test('POST без тела создаёт случайную запись (рандомайзер)', async () => {
  const r = await call('POST', '/movies', undefined, admin);
  assert.strictEqual(r.status, 201);
  assert.ok(r.data.title);
  const s = await call('POST', '/sessions', undefined, admin);
  assert.strictEqual(s.status, 201);
});

test('валидация: 422 с перечнем ошибок', async () => {
  const r = await call('POST', '/movies', { title: '', durationMin: 'долго' }, admin);
  assert.strictEqual(r.status, 422);
  assert.ok(r.data.error.details.length >= 3);
});

test('права: гость и пользователь не могут изменять каталог', async () => {
  assert.strictEqual((await call('DELETE', '/movies/1')).status, 401);
  assert.strictEqual((await call('DELETE', '/movies/1', undefined, user)).status, 403);
  assert.strictEqual((await call('GET', '/admin/stats', undefined, user)).status, 403);
});

test('сеансы: пересечение по времени в одном зале запрещено', async () => {
  const a = await call('POST', '/sessions', { movieId: 1, hallId: 3, startsAt: '2027-03-01T18:00:00+03:00', format: 'IMAX', basePrice: 14 }, admin);
  assert.strictEqual(a.status, 201);
  const b = await call('POST', '/sessions', { movieId: 2, hallId: 3, startsAt: '2027-03-01T19:30:00+03:00', format: 'IMAX', basePrice: 14 }, admin);
  assert.strictEqual(b.status, 409);
  const c = await call('POST', '/sessions', { movieId: 2, hallId: 3, startsAt: '2027-03-01T19:30:00+03:00', format: '3D', basePrice: 14 }, admin);
  assert.strictEqual(c.status, 422, 'формат 3D не поддерживается залом IMAX');
});

test('покупка: места разной цены, бар, промокод, бонусы, отмена', async () => {
  const sessions = await call('GET', '/sessions?hallId=1&limit=50');
  const s = sessions.data.items.find((x) => Date.parse(x.startsAt) - Date.now() > 2 * 3600e3);
  const seats = await call('GET', `/sessions/${s.id}/seats`);
  assert.ok(seats.data.zones.sofa.price > seats.data.zones.standard.price);

  const order = { sessionId: s.id, seats: ['1-1', '9-1'], snacks: [{ snackId: 1, qty: 2 }], promoCode: 'NEWYEAR2027', useBonus: true };
  const q = await call('POST', '/bookings/quote', order, user);
  assert.strictEqual(q.status, 200);
  assert.ok(q.data.discount > 0 && q.data.bonusUsed > 0);

  const b = await call('POST', '/bookings', order, user);
  assert.strictEqual(b.status, 201);
  assert.match(b.data.code, /^KB-/);
  assert.ok(readJson('sessions.json').find((x) => x.id === s.id).bookedSeats.includes('9-1'));

  const dup = await call('POST', '/bookings', { sessionId: s.id, seats: ['1-1'] }, user);
  assert.strictEqual(dup.status, 409, 'занятое место повторно не продаётся');

  const cancel = await call('POST', `/bookings/${b.data.id}/cancel`, undefined, user);
  assert.strictEqual(cancel.data.status, 'cancelled');
  assert.ok(!readJson('sessions.json').find((x) => x.id === s.id).bookedSeats.includes('1-1'));
});

test('регистрация, избранное, отзыв', async () => {
  const reg = await call('POST', '/auth/register', { name: 'Тестер', email: 'tester@kino.by', password: 'secret1' });
  assert.strictEqual(reg.status, 201);
  const t = reg.data.token;
  assert.strictEqual((await call('POST', '/auth/register', { name: 'Тестер', email: 'tester@kino.by', password: 'secret1' })).status, 409);
  const fav = await call('POST', '/auth/me/favorites/2', undefined, t);
  assert.strictEqual(fav.data.isFavorite, true);
  const rev = await call('POST', '/movies/2/reviews', { rating: 8, text: 'Отличный фильм' }, t);
  assert.strictEqual(rev.status, 201);
  assert.strictEqual((await call('POST', '/movies/2/reviews', { rating: 8, text: 'Ещё раз' }, t)).status, 409);
});
