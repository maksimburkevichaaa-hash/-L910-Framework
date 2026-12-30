'use strict';

const { Layer } = require('./layer');
const { HttpError } = require('./errors');

const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'];

/**
 * Маршрутизатор. Хранит упорядоченный стек слоёв (middleware и маршрутов)
 * и проходит его по очереди функцией next().
 *
 * Router сам является middleware: его можно подключить через app.use('/api', router).
 * При подключении префикс пути «срезается», а затем восстанавливается.
 */
function createRouter() {
  function router(req, res, next) {
    router.handle(req, res, next);
  }
  Object.setPrototypeOf(router, Router.prototype);
  router.stack = [];
  router.params = {};
  return router;
}

function Router() {}
Router.prototype = Object.create(Function.prototype);

/**
 * Подключение middleware: router.use(fn), router.use('/prefix', fn1, fn2, router2)
 */
Router.prototype.use = function use(path, ...handlers) {
  if (typeof path === 'function') {
    handlers.unshift(path);
    path = '/';
  }
  if (!handlers.length) throw new TypeError('router.use() требует функцию-обработчик');
  for (const handler of handlers.flat()) {
    if (typeof handler !== 'function') throw new TypeError('Обработчик должен быть функцией');
    this.stack.push(new Layer({ path, handler, end: false }));
  }
  return this;
};

/**
 * Регистрация маршрута для конкретного метода: router.get(path, ...handlers)
 */
Router.prototype.route = function route(method, path, handlers) {
  if (typeof path !== 'string') throw new TypeError('Путь маршрута должен быть строкой');
  if (!handlers.length) throw new TypeError(`Маршрут ${method} ${path} без обработчика`);
  for (const handler of handlers.flat()) {
    if (typeof handler !== 'function') throw new TypeError('Обработчик должен быть функцией');
    this.stack.push(new Layer({ path, method: method.toUpperCase(), handler, end: true }));
  }
  return this;
};

for (const m of METHODS) {
  Router.prototype[m] = function (path, ...handlers) {
    return this.route(m, path, handlers);
  };
}
Router.prototype.del = Router.prototype.delete;
Router.prototype.all = function all(path, ...handlers) {
  return this.route('ALL', path, handlers);
};

/**
 * Обход стека. Ошибка, переданная в next(err), пропускает обычные обработчики
 * и ищет обработчик ошибок (функция с 4 аргументами: err, req, res, next).
 */
Router.prototype.handle = function handle(req, res, done) {
  const stack = this.stack;
  let index = 0;
  const originalUrl = req.url;
  const originalBase = req.baseUrl || '';
  const originalPath = req.path;
  let removed = '';
  let pathMatchedButMethod = new Set();

  const restore = () => {
    req.baseUrl = originalBase;
    req.path = originalPath;
    req.url = originalUrl;
  };

  const next = (err) => {
    // восстановление пути после выхода из вложенного роутера
    if (removed) {
      req.baseUrl = originalBase;
      req.path = originalPath;
      removed = '';
    }
    if (err === 'router') { restore(); return done(); }

    while (index < stack.length) {
      const layer = stack[index++];
      const match = layer.match(req.path);
      if (!match) continue;

      if (layer.method) {
        const methodOk =
          layer.method === 'ALL' ||
          layer.method === req.method ||
          (req.method === 'HEAD' && layer.method === 'GET');
        if (!methodOk) {
          pathMatchedButMethod.add(layer.method);
          continue;
        }
      }

      if (err && !layer.isErrorHandler) continue;
      if (!err && layer.isErrorHandler) continue;

      req.params = Object.assign({}, req.params, match.params);
      req.route = layer.method ? { path: layer.path, method: layer.method } : req.route;

      // для middleware с префиксом — срезаем префикс
      if (!layer.method && layer.path !== '/') {
        removed = match.matched;
        req.baseUrl = originalBase + removed;
        req.path = req.path.slice(removed.length) || '/';
      }

      return invoke(layer, err);
    }

    restore();
    if (!err && pathMatchedButMethod.size && !res.headersSent) {
      const allowed = [...pathMatchedButMethod].filter((m) => m !== 'ALL');
      return done(new HttpError(405, `Метод ${req.method} не поддерживается для ${(req.baseUrl || "") + req.path}`, { allowed }));
    }
    return done(err);
  };

  const invoke = (layer, err) => {
    let called = false;
    const guardedNext = (e) => {
      if (called) return; // защита от повторного вызова next()
      called = true;
      next(e);
    };
    try {
      const result = err
        ? layer.handler(err, req, res, guardedNext)
        : layer.handler(req, res, guardedNext);
      // поддержка async-обработчиков: отклонённый промис уходит в обработчик ошибок
      if (result && typeof result.then === 'function') {
        result.then(null, (e) => guardedNext(e || new Error('Promise rejected')));
      }
    } catch (e) {
      guardedNext(e);
    }
  };

  next();
};

module.exports = { createRouter, Router, METHODS };
