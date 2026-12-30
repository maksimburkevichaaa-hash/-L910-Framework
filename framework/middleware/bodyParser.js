'use strict';

const { HttpError } = require('../errors');

/**
 * Аналог body-parser. Читает тело запроса из потока (req — Readable stream)
 * по событиям 'data' / 'end', ограничивает размер и разбирает:
 *   application/json                    -> объект
 *   application/x-www-form-urlencoded   -> объект
 *   text/plain                          -> строка
 * Результат кладётся в req.body.
 */
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let aborted = false;

    req.on('data', (chunk) => {
      if (aborted) return;
      size += chunk.length;
      if (size > limit) {
        aborted = true;
        reject(new HttpError(413, `Тело запроса больше ${limit} байт`));
        req.resume(); // дочитываем поток, чтобы соединение не зависло
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => { if (!aborted) resolve(Buffer.concat(chunks).toString('utf8')); });
    req.on('error', (err) => { if (!aborted) reject(err); });
  });
}

function bodyParser({ limit = 1024 * 1024 } = {}) {
  return async function bodyParserMiddleware(req, res, next) {
    req.body = {};
    if (['GET', 'HEAD', 'DELETE', 'OPTIONS'].includes(req.method)) return next();

    const type = (req.headers['content-type'] || '').toLowerCase();
    const raw = await readBody(req, limit);
    if (!raw.trim()) return next();

    if (type.includes('application/json') || (!type && /^[\s]*[{[]/.test(raw))) {
      try {
        req.body = JSON.parse(raw);
      } catch (e) {
        throw new HttpError(400, 'Некорректный JSON в теле запроса', { reason: e.message });
      }
    } else if (type.includes('application/x-www-form-urlencoded')) {
      req.body = Object.fromEntries(new URLSearchParams(raw));
    } else if (type.includes('text/plain')) {
      req.body = raw;
    } else {
      throw new HttpError(415, `Тип содержимого ${type || '(не указан)'} не поддерживается`);
    }
    next();
  };
}

module.exports = { bodyParser, readBody };
