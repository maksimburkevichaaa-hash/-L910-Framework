'use strict';

/** Заголовки CORS и ответ на предварительный запрос OPTIONS. */
function cors({ origin = '*', methods = 'GET,POST,PUT,PATCH,DELETE,OPTIONS', headers = 'Content-Type,Authorization' } = {}) {
  return function corsMiddleware(req, res, next) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', methods);
    res.setHeader('Access-Control-Allow-Headers', headers);
    if (req.method === 'OPTIONS') return res.status(204).send();
    next();
  };
}

module.exports = { cors };
