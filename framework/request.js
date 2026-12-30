'use strict';

/**
 * Расширение объекта запроса Node.js (http.IncomingMessage).
 * Добавляет: req.path, req.query, req.params, req.body, req.cookies,
 * req.get(header), req.ip, req.is(type).
 */
function parseQuery(searchParams) {
  const query = {};
  for (const [key, value] of searchParams) {
    if (key in query) {
      query[key] = [].concat(query[key], value); // ?genre=a&genre=b -> ['a','b']
    } else {
      query[key] = value;
    }
  }
  return query;
}

function parseCookies(header = '') {
  const out = {};
  header.split(';').forEach((pair) => {
    const i = pair.indexOf('=');
    if (i < 0) return;
    const k = pair.slice(0, i).trim();
    const v = pair.slice(i + 1).trim();
    try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
  });
  return out;
}

function enhanceRequest(req, app) {
  const url = new URL(req.url, 'http://localhost');
  req.app = app;
  req.originalUrl = req.url;
  req.path = url.pathname.replace(/\/{2,}/g, '/');
  req.query = parseQuery(url.searchParams);
  req.params = {};
  req.body = undefined;
  req.baseUrl = '';
  req.cookies = parseCookies(req.headers.cookie);
  req.ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress;
  req.startedAt = Date.now();

  req.get = (name) => req.headers[String(name).toLowerCase()];
  req.is = (type) => {
    const ct = (req.headers['content-type'] || '').toLowerCase();
    return ct.includes(type.toLowerCase());
  };
  return req;
}

module.exports = { enhanceRequest, parseQuery, parseCookies };
