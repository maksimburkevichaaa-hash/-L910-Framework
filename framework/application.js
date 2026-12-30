'use strict';

const http = require('http');
const { EventEmitter } = require('events');
const { createRouter, METHODS } = require('./router');
const { enhanceRequest } = require('./request');
const { enhanceResponse } = require('./response');
const { HttpError } = require('./errors');

/**
 * Приложение — аналог express(). Наследует EventEmitter и генерирует события:
 *   'request'   (req, res)       — поступил запрос
 *   'response'  (req, res, ms)   — ответ отправлен
 *   'error'     (err, req)       — ошибка в обработчике (5xx)
 *   'listening' (port)           — сервер запущен
 */
class Application extends EventEmitter {
  constructor() {
    super();
    this.router = createRouter();
    this.settings = { 'x-powered-by': 'L910-Framework' };
    this.server = null;
    this.handler = this.handle.bind(this);
  }

  set(key, value) { this.settings[key] = value; return this; }
  getSetting(key) { return this.settings[key]; }

  use(...args) { this.router.use(...args); return this; }

  all(path, ...handlers) { this.router.all(path, ...handlers); return this; }

  /** Основной обработчик запросов, передаётся в http.createServer */
  handle(req, res) {
    enhanceRequest(req, this);
    enhanceResponse(res, req);
    res.setHeader('X-Powered-By', this.settings['x-powered-by']);
    this.emit('request', req, res);
    res.on('finish', () => this.emit('response', req, res, Date.now() - req.startedAt));

    this.router.handle(req, res, (err) => {
      if (err) return this.finalErrorHandler(err, req, res);
      // ни один маршрут не подошёл
      if (!res.headersSent) {
        res.status(404).json({ error: { status: 404, message: `Маршрут ${req.method} ${req.path} не найден` } });
      }
    });
  }

  /** Обработчик ошибок «по умолчанию» — сервер не падает, клиент получает JSON */
  finalErrorHandler(err, req, res) {
    const status = err instanceof HttpError || err.status ? err.status || 500 : 500;
    if (status >= 500) {
      // без подписчика событие 'error' у EventEmitter бросило бы исключение
      if (this.listenerCount('error') > 0) this.emit('error', err, req);
      else console.error('[error]', err);
    }
    if (res.headersSent) return res.end();
    res.status(status).json({
      error: {
        status,
        message: status < 500 ? err.message : 'Внутренняя ошибка сервера',
        details: status < 500 ? err.details : undefined,
      },
    });
  }

  /** Запуск сервера: app.listen(PORT, handler) */
  listen(port, callback) {
    this.server = http.createServer(this.handler);
    // некорректные HTTP-запросы не роняют процесс
    this.server.on('clientError', (err, socket) => {
      if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    });
    this.server.listen(port, () => {
      this.emit('listening', this.server.address().port);
      if (typeof callback === 'function') callback(this.server.address().port);
    });
    return this.server;
  }

  close(cb) {
    if (this.server) this.server.close(cb);
  }
}

for (const m of METHODS) {
  Application.prototype[m] = function (path, ...handlers) {
    this.router[m](path, ...handlers);
    return this;
  };
}

module.exports = { Application };
