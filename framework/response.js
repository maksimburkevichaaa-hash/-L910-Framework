'use strict';

const fs = require('fs');
const path = require('path');
const { lookup } = require('./mime');

/**
 * Расширение объекта ответа (http.ServerResponse).
 * res.status(code) — устанавливает код и возвращает res (цепочка вызовов)
 * res.set(name, value) / res.get(name)
 * res.send(body) — строка, Buffer, объект (-> JSON), число (-> статус)
 * res.json(obj)
 * res.redirect([status], url)
 * res.sendFile(absPath) — отдача файла потоком (Streams)
 * res.cookie(name, value, options) / res.clearCookie(name)
 */
function enhanceResponse(res, req) {
  res.locals = {};

  res.status = (code) => {
    const n = Number(code);
    if (!Number.isInteger(n) || n < 100 || n > 999) {
      throw new RangeError(`Некорректный HTTP-статус: ${code}`);
    }
    res.statusCode = n;
    return res;
  };

  res.set = (name, value) => {
    if (typeof name === 'object') {
      for (const [k, v] of Object.entries(name)) res.setHeader(k, v);
    } else {
      res.setHeader(name, value);
    }
    return res;
  };
  res.get = (name) => res.getHeader(name);

  res.send = (body) => {
    if (res.headersSent || res.writableEnded) return res;

    if (typeof body === 'number') {
      res.statusCode = body;
      body = String(body);
    }

    let chunk = body;
    if (body === undefined || body === null) {
      chunk = '';
    } else if (Buffer.isBuffer(body)) {
      if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/octet-stream');
    } else if (typeof body === 'object') {
      return res.json(body);
    } else {
      chunk = String(body);
      if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'text/html; charset=utf-8');
    }

    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf8');
    res.setHeader('Content-Length', buf.length);

    if (res.statusCode === 204 || res.statusCode === 304) {
      res.removeHeader('Content-Type');
      res.removeHeader('Content-Length');
      return res.end(), res;
    }
    if (req.method === 'HEAD') return res.end(), res;
    res.end(buf);
    return res;
  };

  res.json = (obj) => {
    if (res.headersSent) return res;
    const body = JSON.stringify(obj === undefined ? null : obj);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
  };

  res.sendStatus = (code) => res.status(code).send(String(code));

  res.redirect = (status, url) => {
    if (url === undefined) { url = status; status = 302; }
    res.statusCode = status;
    res.setHeader('Location', url);
    return res.send(`Redirect to ${url}`);
  };

  res.cookie = (name, value, opts = {}) => {
    const parts = [`${name}=${encodeURIComponent(value)}`];
    parts.push(`Path=${opts.path || '/'}`);
    if (opts.maxAge !== undefined) parts.push(`Max-Age=${Math.floor(opts.maxAge / 1000)}`);
    if (opts.httpOnly !== false) parts.push('HttpOnly');
    parts.push(`SameSite=${opts.sameSite || 'Lax'}`);
    if (opts.secure) parts.push('Secure');
    const prev = res.getHeader('Set-Cookie');
    res.setHeader('Set-Cookie', [].concat(prev || [], parts.join('; ')));
    return res;
  };
  res.clearCookie = (name) => res.cookie(name, '', { maxAge: 0 });

  /** Отдача файла через поток fs.createReadStream -> res (pipe). */
  res.sendFile = (absPath, onError) => {
    const fail = (err) => {
      if (onError) return onError(err);
      if (!res.headersSent) res.status(err.code === 'ENOENT' ? 404 : 500).json({ error: { status: 404, message: 'Файл не найден' } });
    };
    fs.stat(absPath, (err, stat) => {
      if (err || !stat.isFile()) return fail(err || Object.assign(new Error('not a file'), { code: 'ENOENT' }));
      res.setHeader('Content-Type', lookup(path.extname(absPath)));
      res.setHeader('Content-Length', stat.size);
      res.setHeader('Last-Modified', stat.mtime.toUTCString());
      if (req.method === 'HEAD') return res.end();
      const stream = fs.createReadStream(absPath);
      stream.on('error', fail);
      stream.pipe(res);
    });
    return res;
  };

  return res;
}

module.exports = { enhanceResponse };
