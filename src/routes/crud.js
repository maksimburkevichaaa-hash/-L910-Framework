'use strict';

const { createRouter } = require('../../framework/router');
const { HttpError } = require('../../framework/errors');
const { validate, parseId } = require('../utils/validate');
const { paginate } = require('../utils/listQuery');
const { requireRole } = require('../services/auth');

/**
 * Фабрика CRUD-маршрутов для коллекции:
 *   GET    /       — список (поиск q, фильтры, sort, page, limit)
 *   GET    /:id    — одна запись
 *   POST   /       — создание (admin); пустое тело или ?random=true -> рандомайзер
 *   PUT    /:id    — полная замена (admin), все обязательные поля
 *   PATCH  /:id    — частичное изменение (admin). НЕ идемпотентен: каждый вызов
 *                    увеличивает счётчик editCount и обновляет updatedAt
 *   DELETE /:id    — удаление (admin)
 *
 * hooks: privateRead, filter(list, query), expand(item, req), check(data, {id, old}), random(),
 *        beforeDelete(item, req), extend(router)
 */
function crudRouter({ store, schema, name, searchFields = [], defaultSort, hooks = {} }) {
  const router = createRouter();
  const admin = requireRole('admin');
  const expand = (item, req) => (hooks.expand ? hooks.expand(item, req) : item);
  const getOr404 = (id) => {
    const item = store.findById(parseId(id));
    if (!item) throw HttpError.notFound(`${name} с id=${id} не найден(а)`);
    return item;
  };

  if (hooks.extend) hooks.extend(router, { getOr404, admin });

  // закрытые коллекции (например, промокоды) читает только администратор
  const readGuard = hooks.privateRead ? [admin] : [];

  router.get('/', ...readGuard, (req, res) => {
    let list = store.all();
    if (hooks.filter) list = hooks.filter(list, req.query, req);
    const result = paginate(list, req.query, { searchFields, defaultSort });
    result.items = result.items.map((x) => expand(x, req));
    res.json(result);
  });

  router.get('/:id', ...readGuard, (req, res) => {
    res.json(expand(getOr404(req.params.id), req));
  });

  router.post('/', admin, async (req, res) => {
    const empty = !req.body || (typeof req.body === 'object' && !Object.keys(req.body).length);
    const useRandom = req.query.random === 'true' || empty;
    if (useRandom && !hooks.random) throw HttpError.badRequest('Пустое тело запроса');
    const source = useRandom ? hooks.random() : req.body;
    const data = validate(source, schema, 'create');
    if (hooks.check) hooks.check(data, { id: null, old: null });
    const now = new Date().toISOString();
    const created = await store.insert({ ...data, ...(hooks.onCreate ? hooks.onCreate(data) : {}), editCount: 0, createdAt: now, updatedAt: now });
    res.status(201).json(expand(created, req));
  });

  router.put('/:id', admin, async (req, res) => {
    const old = getOr404(req.params.id);
    const data = validate(req.body, schema, 'replace');
    if (hooks.check) hooks.check(data, { id: old.id, old });
    const keep = hooks.keepOnReplace ? hooks.keepOnReplace(old) : {};
    const replaced = await store.replace(old.id, {
      ...data, ...keep, editCount: old.editCount || 0, createdAt: old.createdAt, updatedAt: new Date().toISOString(),
    });
    res.json(expand(replaced, req));
  });

  router.patch('/:id', admin, async (req, res) => {
    const old = getOr404(req.params.id);
    const data = validate(req.body, schema, 'patch');
    if (!Object.keys(data).length) throw HttpError.badRequest('Нет полей для изменения');
    if (hooks.check) hooks.check({ ...old, ...data }, { id: old.id, old });
    const updated = await store.update(old.id, {
      ...data,
      editCount: (old.editCount || 0) + 1, // делает PATCH неидемпотентным
      updatedAt: new Date().toISOString(),
    });
    res.json(expand(updated, req));
  });

  router.delete('/:id', admin, async (req, res) => {
    const item = getOr404(req.params.id);
    if (hooks.beforeDelete) await hooks.beforeDelete(item, req);
    await store.remove(item.id);
    res.json({ deleted: true, id: item.id });
  });

  return router;
}

module.exports = { crudRouter };
