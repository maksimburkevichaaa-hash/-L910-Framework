'use strict';

const path = require('path');
const fs = require('fs');

/**
 * Раздача статических файлов из папки root.
 * Защищает от выхода за пределы папки (../), для каталога отдаёт index.html.
 */
function serveStatic(root, { index = 'index.html', maxAge = 0 } = {}) {
  const base = path.resolve(root);
  return function staticMiddleware(req, res, next) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    let rel;
    try { rel = decodeURIComponent(req.path); } catch { return next(); }
    if (rel.includes('\0')) return next();
    let file = path.join(base, rel);
    if (!file.startsWith(base)) return next(); // попытка path traversal

    fs.stat(file, (err, stat) => {
      if (!err && stat.isDirectory()) file = path.join(file, index);
      else if (err) return next();
      if (maxAge) res.setHeader('Cache-Control', `public, max-age=${maxAge}`);
      res.sendFile(file, () => next());
    });
  };
}

module.exports = { serveStatic };
