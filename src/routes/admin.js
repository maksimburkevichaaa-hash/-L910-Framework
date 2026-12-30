'use strict';

const { createRouter } = require('../../framework/router');
const { HttpError } = require('../../framework/errors');
const db = require('../db');
const { parseId, validate } = require('../utils/validate');
const { requireRole, publicUser } = require('../services/auth');
const { paginate } = require('../utils/listQuery');
const { localDate } = require('../utils/time');
const { round2 } = require('../services/pricing');

const router = createRouter();
router.use(requireRole('admin')); // все маршруты ниже — только для администратора

/** Сводка для панели администратора */
router.get('/stats', (req, res) => {
  const paid = db.bookings.filter((b) => b.status === 'paid');
  const revenue = round2(paid.reduce((s, b) => s + b.total, 0));
  const tickets = paid.reduce((s, b) => s + b.seats.length, 0);
  const snacksSold = paid.reduce((s, b) => s + b.snacks.reduce((x, i) => x + i.qty, 0), 0);

  const byMovie = {};
  for (const b of paid) {
    byMovie[b.movieTitle] = byMovie[b.movieTitle] || { title: b.movieTitle, tickets: 0, revenue: 0 };
    byMovie[b.movieTitle].tickets += b.seats.length;
    byMovie[b.movieTitle].revenue = round2(byMovie[b.movieTitle].revenue + b.ticketsSum);
  }
  const bySnack = {};
  for (const b of paid) for (const i of b.snacks) {
    bySnack[i.name] = bySnack[i.name] || { name: i.name, qty: 0, revenue: 0 };
    bySnack[i.name].qty += i.qty;
    bySnack[i.name].revenue = round2(bySnack[i.name].revenue + i.sum);
  }
  const byDay = {};
  for (const b of paid) {
    const d = localDate(b.createdAt);
    byDay[d] = round2((byDay[d] || 0) + b.total);
  }

  const upcoming = db.sessions.filter((s) => s.isActive && Date.parse(s.startsAt) > Date.now());
  const seatsTotal = upcoming.reduce((s, x) => {
    const h = db.halls.findById(x.hallId);
    return s + (h ? h.layout.reduce((a, r) => a + r.seats, 0) : 0);
  }, 0);
  const seatsTaken = upcoming.reduce((s, x) => s + x.bookedSeats.length, 0);

  res.json({
    revenue, tickets, snacksSold,
    orders: paid.length,
    cancelled: db.bookings.filter((b) => b.status === 'cancelled').length,
    users: db.users.filter((u) => u.role === 'user').length,
    movies: db.movies.all().length,
    upcomingSessions: upcoming.length,
    occupancyPercent: seatsTotal ? round2((seatsTaken / seatsTotal) * 100) : 0,
    topMovies: Object.values(byMovie).sort((a, b) => b.tickets - a.tickets).slice(0, 5),
    topSnacks: Object.values(bySnack).sort((a, b) => b.qty - a.qty).slice(0, 5),
    revenueByDay: Object.entries(byDay).sort().map(([date, sum]) => ({ date, sum })),
  });
});

/** Пользователи */
router.get('/users', (req, res) => {
  const list = db.users.all().map((u) => ({
    ...publicUser(u),
    ordersCount: db.bookings.filter((b) => b.userId === u.id && b.status === 'paid').length,
  }));
  res.json(paginate(list, req.query, { searchFields: ['name', 'email', 'phone'], defaultSort: 'id' }));
});

/** Изменение роли, блокировка, начисление бонусов */
router.patch('/users/:id', async (req, res) => {
  const user = db.users.findById(parseId(req.params.id));
  if (!user) throw HttpError.notFound('Пользователь не найден');
  const data = validate(req.body, {
    role: { type: 'string', enum: ['user', 'admin'] },
    isBlocked: { type: 'boolean' },
    bonusPoints: { type: 'number', min: 0, max: 100000 },
  }, 'patch');
  if (user.id === req.user.id && (data.role === 'user' || data.isBlocked)) {
    throw HttpError.conflict('Нельзя снять права или заблокировать самого себя');
  }
  res.json(publicUser(await db.users.update(user.id, data)));
});

router.delete('/users/:id', async (req, res) => {
  const user = db.users.findById(parseId(req.params.id));
  if (!user) throw HttpError.notFound('Пользователь не найден');
  if (user.id === req.user.id) throw HttpError.conflict('Нельзя удалить самого себя');
  const active = db.bookings.filter((b) => b.userId === user.id && b.status === 'paid' && Date.parse(b.startsAt) > Date.now());
  if (active.length) throw HttpError.conflict(`У пользователя ${active.length} активных заказ(ов)`);
  await db.users.remove(user.id);
  res.json({ deleted: true, id: user.id });
});

module.exports = router;
