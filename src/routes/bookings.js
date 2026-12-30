'use strict';

const { createRouter } = require('../../framework/router');
const { HttpError } = require('../../framework/errors');
const db = require('../db');
const schemas = require('../schemas');
const { validate, parseId } = require('../utils/validate');
const { requireAuth, requireRole } = require('../services/auth');
const { quote, createBooking, cancelBooking, presentBooking } = require('../services/booking');
const { paginate } = require('../utils/listQuery');

const router = createRouter();

function ownOr404(req) {
  const b = db.bookings.findById(parseId(req.params.id));
  if (!b) throw HttpError.notFound('Заказ не найден');
  if (b.userId !== req.user.id && req.user.role !== 'admin') throw HttpError.forbidden('Это не ваш заказ');
  return b;
}

/** Предварительный расчёт стоимости (ничего не сохраняет) */
router.post('/quote', requireAuth, (req, res) => {
  const data = validate(req.body, schemas.booking);
  const q = quote(req.user, data);
  const { session, hall, movie, ...rest } = q;
  res.json(rest);
});

/** Оформление заказа: места + бар + промокод + бонусы */
router.post('/', requireAuth, async (req, res) => {
  if (req.user.role !== 'user') throw HttpError.forbidden('Покупать билеты может только пользователь');
  const data = validate(req.body, schemas.booking);
  const booking = await createBooking(req.user, data);
  res.status(201).json(presentBooking(booking));
});

/** Список: пользователь видит свои заказы, администратор — все (фильтры status, sessionId, q) */
router.get('/', requireAuth, (req, res) => {
  let list = req.user.role === 'admin' ? db.bookings.all() : db.bookings.filter((b) => b.userId === req.user.id);
  if (req.query.status) list = list.filter((b) => b.status === req.query.status);
  if (req.query.sessionId) list = list.filter((b) => b.sessionId === Number(req.query.sessionId));
  const result = paginate(list.map((b) => {
    const user = db.users.findById(b.userId);
    return { ...presentBooking(b), userName: user ? user.name : '—', userEmail: user ? user.email : '—' };
  }), req.query, { searchFields: ['code', 'movieTitle', 'userName', 'userEmail'], defaultSort: '-createdAt' });
  res.json(result);
});

router.get('/:id', requireAuth, (req, res) => res.json(presentBooking(ownOr404(req))));

/** Поиск билета по коду (контролёр на входе) */
router.get('/code/:code', requireRole('admin'), (req, res) => {
  const b = db.bookings.find((x) => x.code === req.params.code.toUpperCase());
  if (!b) throw HttpError.notFound('Билет с таким кодом не найден');
  res.json(presentBooking(b));
});

router.post('/:id/cancel', requireAuth, async (req, res) => {
  const b = ownOr404(req);
  res.json(presentBooking(await cancelBooking(b, req.user.role === 'admin')));
});

/** Отметка о проходе в зал (администратор/контролёр) */
router.post('/:id/checkin', requireRole('admin'), async (req, res) => {
  const b = db.bookings.findById(parseId(req.params.id));
  if (!b) throw HttpError.notFound('Заказ не найден');
  if (b.status !== 'paid') throw HttpError.conflict('Заказ отменён');
  if (b.isCheckedIn) throw HttpError.conflict('Проход уже отмечен');
  res.json(presentBooking(await db.bookings.update(b.id, { isCheckedIn: true, checkedInAt: new Date().toISOString() })));
});

module.exports = router;
