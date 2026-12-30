'use strict';

/* Тесты собственного фреймворка: маршрутизация, middleware, req/res, ошибки */
const test = require('node:test');
const assert = require('node:assert');
const createApp = require('../framework');

async function withServer(app, fn) {
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://localhost:${server.address().port}`;
  try { await fn(base); } finally { server.close(); }
}

test('маршруты GET/POST/PUT/PATCH/DELETE и req.params / req.query', async () => {
  const app = createApp();
  app.use(createApp.bodyParser());
  for (const m of ['get', 'post', 'put', 'patch', 'delete']) {
    app[m]('/items/:id', (req, res) => res.json({ method: req.method, id: req.params.id, q: req.query, body: req.body }));
  }
  await withServer(app, async (base) => {
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      const r = await fetch(`${base}/items/42?tag=a&tag=b`, { method, headers: { 'content-type': 'application/json' }, body: ['GET', 'DELETE'].includes(method) ? undefined : '{"x":1}' });
      const d = await r.json();
      assert.strictEqual(r.status, 200);
      assert.strictEqual(d.method, method);
      assert.strictEqual(d.id, '42');
      assert.deepStrictEqual(d.q, { tag: ['a', 'b'] });
      if (!['GET', 'DELETE'].includes(method)) assert.deepStrictEqual(d.body, { x: 1 });
    }
  });
});

test('цепочка middleware и вложенный роутер с префиксом', async () => {
  const app = createApp();
  const order = [];
  app.use((req, res, next) => { order.push('global'); next(); });
  const api = createApp.Router();
  api.use((req, res, next) => { order.push('router'); req.user = 'demo'; next(); });
  api.get('/hello', (req, res, next) => { order.push('h1'); next(); }, (req, res) => res.send(`hi ${req.user} ${req.baseUrl}`));
  app.use('/api', api);
  await withServer(app, async (base) => {
    const r = await fetch(base + '/api/hello');
    assert.strictEqual(await r.text(), 'hi demo /api');
    assert.deepStrictEqual(order, ['global', 'router', 'h1']);
  });
});

test('res.status / res.json / res.send и заголовки', async () => {
  const app = createApp();
  app.get('/created', (req, res) => res.status(201).json({ ok: true }));
  app.get('/text', (req, res) => res.set('X-Test', '1').send('<b>html</b>'));
  await withServer(app, async (base) => {
    let r = await fetch(base + '/created');
    assert.strictEqual(r.status, 201);
    assert.match(r.headers.get('content-type'), /application\/json/);
    r = await fetch(base + '/text');
    assert.strictEqual(r.headers.get('x-test'), '1');
    assert.match(r.headers.get('content-type'), /text\/html/);
  });
});

test('обработчик ошибок: throw, async-reject, next(err), 404, 405, битый JSON', async () => {
  const app = createApp();
  app.use(createApp.bodyParser());
  app.get('/sync', () => { throw new createApp.HttpError(418, 'чайник'); });
  app.get('/async', async () => { throw new Error('упало'); });
  app.get('/next', (req, res, next) => next(new createApp.HttpError(409, 'конфликт')));
  app.post('/echo', (req, res) => res.json(req.body));
  app.use((err, req, res, next) => res.status(err.status || 500).json({ message: err.status ? err.message : 'internal' })); // eslint-disable-line no-unused-vars
  await withServer(app, async (base) => {
    assert.strictEqual((await fetch(base + '/sync')).status, 418);
    const a = await fetch(base + '/async');
    assert.strictEqual(a.status, 500);
    assert.strictEqual((await a.json()).message, 'internal');
    assert.strictEqual((await fetch(base + '/next')).status, 409);
    assert.strictEqual((await fetch(base + '/nope')).status, 404);
    assert.strictEqual((await fetch(base + '/sync', { method: 'PUT' })).status, 405);
    const bad = await fetch(base + '/echo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops' });
    assert.strictEqual(bad.status, 400);
    // сервер продолжает работать после ошибок
    assert.strictEqual((await fetch(base + '/next')).status, 409);
  });
});

test('ограничение размера тела запроса (413)', async () => {
  const app = createApp();
  app.use(createApp.bodyParser({ limit: 10 }));
  app.post('/', (req, res) => res.json(req.body));
  await withServer(app, async (base) => {
    const r = await fetch(base + '/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ long: 'x'.repeat(100) }) });
    assert.strictEqual(r.status, 413);
  });
});

test('приложение — EventEmitter: события request и listening', async () => {
  const app = createApp();
  let requests = 0;
  let port = null;
  app.on('request', () => requests++);
  app.on('listening', (p) => { port = p; });
  app.get('/', (req, res) => res.send('ok'));
  await withServer(app, async (base) => {
    await fetch(base + '/');
    assert.strictEqual(requests, 1);
    assert.ok(port > 0);
  });
});
