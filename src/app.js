'use strict';

const path = require('path');
const createApp = require('../framework');
const { HttpError } = require('../framework/errors');
const config = require('./config');
const { authenticate } = require('./services/auth');
const { ZONES, FORMATS } = require('./services/pricing');

/**
 * Сборка приложения «Афиша кинотеатра» на собственном фреймворке.
 * Возвращает app — его запускает src/index.js, а тесты поднимают на случайном порту.
 */
function buildApp({ silent = false } = {}) {
  const app = createApp();

  // ---------- глобальные middleware (цепочка) ----------
  app.use(createApp.logger({ silent }));
  app.use(createApp.cors());
  app.use('/api', createApp.bodyParser({ limit: 512 * 1024 }));
  app.use('/api', authenticate);

  // ---------- API ----------
  const api = createApp.Router();
  api.get('/health', (req, res) => res.json({ status: 'ok', uptimeSec: Math.round(process.uptime()), time: new Date().toISOString() }));
  api.get('/meta', (req, res) => res.json({
    zones: ZONES,
    formats: FORMATS,
    currency: config.CURRENCY,
    maxSeatsPerBooking: config.MAX_SEATS_PER_BOOKING,
    cancelBeforeMin: config.CANCEL_BEFORE_MIN,
    bonusPercent: config.BONUS_PERCENT,
    bonusMaxShare: config.BONUS_MAX_SHARE,
  }));

  api.use('/auth', require('./routes/auth'));
  api.use('/movies', require('./routes/movies'));
  api.use('/sessions', require('./routes/sessions'));
  api.use('/halls', require('./routes/halls'));
  api.use('/snacks', require('./routes/snacks'));
  api.use('/promos', require('./routes/promos'));
  api.use('/bookings', require('./routes/bookings'));
  api.use('/admin', require('./routes/admin'));

  // неизвестный маршрут API -> 404 в JSON
  api.all('*', (req, res) => {
    throw HttpError.notFound(`Маршрут ${req.method} ${req.originalUrl} не найден`);
  });
  app.use('/api', api);

  // ---------- клиентская часть ----------
  app.use(createApp.static(config.PUBLIC_DIR, { maxAge: 0 }));
  // SPA: любые другие GET-запросы отдают index.html
  app.get('*', (req, res) => res.sendFile(path.join(config.PUBLIC_DIR, 'index.html')));

  // ---------- обработчик ошибок (4 аргумента) ----------
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status >= 500) console.error('[500]', req.method, req.originalUrl, err);
    res.status(status).json({
      error: {
        status,
        message: status < 500 ? err.message : 'Внутренняя ошибка сервера. Запрос не выполнен, данные не изменены.',
        details: status < 500 ? err.details : undefined,
      },
    });
  });

  return app;
}

module.exports = { buildApp };
