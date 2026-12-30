'use strict';

const { createRouter } = require('../../framework/router');
const { HttpError } = require('../../framework/errors');
const db = require('../db');
const schemas = require('../schemas');
const { validate, parseId } = require('../utils/validate');
const auth = require('../services/auth');
const { presentBooking } = require('../services/booking');

const router = createRouter();

/* ---------- регистрация и вход ---------- */
router.post('/register', async (req, res) => {
  const data = validate(req.body, schemas.register);
  const email = data.email.toLowerCase();
  if (db.users.find((u) => u.email === email)) throw HttpError.conflict('Пользователь с таким e-mail уже зарегистрирован');
  const user = await db.users.insert({
    name: data.name, email, phone: data.phone, passwordHash: auth.hashPassword(data.password),
    role: 'user', isBlocked: false, bonusPoints: 10, favorites: [], createdAt: new Date().toISOString(),
  });
  res.status(201).json({ token: auth.createToken(user), user: auth.publicUser(user) });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') throw HttpError.badRequest('Укажите e-mail и пароль');
  const user = db.users.find((u) => u.email === email.trim().toLowerCase());
  if (!user || !auth.verifyPassword(password, user.passwordHash)) throw HttpError.unauthorized('Неверный e-mail или пароль');
  if (user.isBlocked) throw HttpError.forbidden('Учётная запись заблокирована администратором');
  res.json({ token: auth.createToken(user), user: auth.publicUser(user) });
});

/* ---------- профиль ---------- */
router.get('/me', auth.requireAuth, (req, res) => res.json(auth.publicUser(req.user)));

router.patch('/me', auth.requireAuth, async (req, res) => {
  const data = validate(req.body, schemas.profile, 'patch');
  const patch = {};
  if (data.name) patch.name = data.name;
  if (data.phone !== undefined) patch.phone = data.phone;
  if (data.password) {
    if (!data.currentPassword || !auth.verifyPassword(data.currentPassword, req.user.passwordHash)) {
      throw HttpError.validation([{ field: 'currentPassword', message: 'Текущий пароль указан неверно' }]);
    }
    patch.passwordHash = auth.hashPassword(data.password);
  }
  const user = await db.users.update(req.user.id, patch);
  res.json(auth.publicUser(user));
});

/* ---------- избранное ---------- */
router.get('/me/favorites', auth.requireAuth, (req, res) => {
  res.json(req.user.favorites.map((id) => db.movies.findById(id)).filter(Boolean));
});

/** Переключатель: добавляет фильм в избранное или убирает из него */
router.post('/me/favorites/:movieId', auth.requireAuth, async (req, res) => {
  const id = parseId(req.params.movieId);
  if (!db.movies.findById(id)) throw HttpError.notFound('Фильм не найден');
  const fav = new Set(req.user.favorites);
  const added = !fav.has(id);
  added ? fav.add(id) : fav.delete(id);
  await db.users.update(req.user.id, { favorites: [...fav] });
  res.json({ movieId: id, isFavorite: added, favorites: [...fav] });
});

/* ---------- мои заказы ---------- */
router.get('/me/bookings', auth.requireAuth, (req, res) => {
  const list = db.bookings
    .filter((b) => b.userId === req.user.id)
    .map(presentBooking)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json(list);
});

module.exports = router;
