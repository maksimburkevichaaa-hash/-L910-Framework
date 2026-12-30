'use strict';

/**
 * L910-Framework — минималистичный веб-фреймворк для Node.js без сторонних зависимостей.
 *
 *   const createApp = require('./framework');
 *   const app = createApp();
 *   app.use(createApp.bodyParser());
 *   app.get('/hello/:name', (req, res) => res.json({ hi: req.params.name }));
 *   app.listen(3000, () => console.log('ok'));
 */
const { Application } = require('./application');
const { createRouter } = require('./router');
const { HttpError } = require('./errors');
const { bodyParser } = require('./middleware/bodyParser');
const { serveStatic } = require('./middleware/static');
const { logger } = require('./middleware/logger');
const { cors } = require('./middleware/cors');

function createApp() {
  return new Application();
}

createApp.Router = createRouter;
createApp.HttpError = HttpError;
createApp.bodyParser = bodyParser;
createApp.static = serveStatic;
createApp.logger = logger;
createApp.cors = cors;

module.exports = createApp;
