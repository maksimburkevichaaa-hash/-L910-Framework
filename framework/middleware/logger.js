'use strict';

/** Логирование запросов: метод, путь, статус, время обработки. */
function logger({ silent = false } = {}) {
  return function loggerMiddleware(req, res, next) {
    if (silent) return next();
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      const color = res.statusCode >= 500 ? 31 : res.statusCode >= 400 ? 33 : 32;
      console.log(`\x1b[${color}m${res.statusCode}\x1b[0m ${req.method} ${req.originalUrl} ${ms.toFixed(1)}ms`);
    });
    next();
  };
}

module.exports = { logger };
