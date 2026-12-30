'use strict';

const db = require('../db');
const schemas = require('../schemas');
const { crudRouter } = require('./crud');
const { HttpError } = require('../../framework/errors');
const { validate, parseId } = require('../utils/validate');
const { requireAuth } = require('../services/auth');
const { randomMovie } = require('../utils/random');
const { localDate } = require('../utils/time');

const now = () => Date.now();

function reviewStats(movieId) {
  const list = db.reviews.filter((r) => r.movieId === movieId);
  const avg = list.length ? list.reduce((s, r) => s + r.rating, 0) / list.length : null;
  return { reviewsCount: list.length, userRating: avg === null ? null : Math.round(avg * 10) / 10 };
}

function expand(movie, req) {
  const upcoming = db.sessions.filter((s) => s.movieId === movie.id && s.isActive && Date.parse(s.startsAt) > now());
  return {
    ...movie,
    ...reviewStats(movie.id),
    upcomingSessions: upcoming.length,
    nextSessionAt: upcoming.map((s) => s.startsAt).sort()[0] || null,
    isFavorite: !!(req && req.user && req.user.favorites.includes(movie.id)),
  };
}

module.exports = crudRouter({
  store: db.movies,
  schema: schemas.movie,
  name: 'Фильм',
  searchFields: ['title', 'originalTitle', 'director', 'cast', 'genres'],
  defaultSort: 'title',
  hooks: {
    expand,
    random: randomMovie,
    /** ?genre=драма&premiere=true&age=12+&date=2027-01-02&onlyWithSessions=true */
    filter(list, q) {
      let out = list;
      if (q.genre) {
        const g = [].concat(q.genre).map((x) => x.toLowerCase());
        out = out.filter((m) => m.genres.some((x) => g.includes(x.toLowerCase())));
      }
      if (q.premiere === 'true') out = out.filter((m) => m.isPremiere);
      if (q.age) out = out.filter((m) => m.ageRating === q.age);
      if (q.minRating) out = out.filter((m) => m.rating >= Number(q.minRating));
      if (q.date) {
        const ids = new Set(db.sessions.filter((s) => s.isActive && localDate(s.startsAt) === q.date && Date.parse(s.startsAt) > now()).map((s) => s.movieId));
        out = out.filter((m) => ids.has(m.id));
      }
      if (q.onlyWithSessions === 'true') {
        const ids = new Set(db.sessions.filter((s) => s.isActive && Date.parse(s.startsAt) > now()).map((s) => s.movieId));
        out = out.filter((m) => ids.has(m.id));
      }
      return out;
    },
    async beforeDelete(movie) {
      const sessionIds = db.sessions.filter((s) => s.movieId === movie.id).map((s) => s.id);
      const active = db.bookings.filter((b) => sessionIds.includes(b.sessionId) && b.status === 'paid' && Date.parse(db.sessions.findById(b.sessionId).startsAt) > now());
      if (active.length) throw HttpError.conflict(`Нельзя удалить фильм: на его сеансы продано ${active.length} заказ(ов). Сначала отмените их или деактивируйте сеансы.`);
      for (const id of sessionIds) await db.sessions.remove(id);
      for (const r of db.reviews.filter((x) => x.movieId === movie.id)) await db.reviews.remove(r.id);
    },
    extend(router, { getOr404 }) {
      // все жанры для фильтра
      router.get('/genres', (req, res) => {
        const set = new Set(db.movies.all().flatMap((m) => m.genres));
        res.json([...set].sort((a, b) => a.localeCompare(b, 'ru')));
      });

      // сеансы фильма
      router.get('/:id/sessions', (req, res) => {
        const movie = getOr404(req.params.id);
        const list = db.sessions
          .filter((s) => s.movieId === movie.id && s.isActive && (req.query.all === 'true' || Date.parse(s.startsAt) > now()))
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
          .map((s) => ({ ...s, hall: db.halls.findById(s.hallId)?.name }));
        res.json(list);
      });

      // отзывы
      router.get('/:id/reviews', (req, res) => {
        const movie = getOr404(req.params.id);
        res.json(db.reviews.filter((r) => r.movieId === movie.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      });

      router.post('/:id/reviews', requireAuth, async (req, res) => {
        const movie = getOr404(req.params.id);
        const data = validate(req.body, schemas.review);
        if (db.reviews.find((r) => r.movieId === movie.id && r.userId === req.user.id)) {
          throw HttpError.conflict('Вы уже оставили отзыв на этот фильм');
        }
        const review = await db.reviews.insert({
          movieId: movie.id, userId: req.user.id, userName: req.user.name, ...data, createdAt: new Date().toISOString(),
        });
        res.status(201).json(review);
      });

      router.delete('/:id/reviews/:reviewId', requireAuth, async (req, res) => {
        const review = db.reviews.findById(parseId(req.params.reviewId));
        if (!review) throw HttpError.notFound('Отзыв не найден');
        if (review.userId !== req.user.id && req.user.role !== 'admin') throw HttpError.forbidden('Можно удалить только свой отзыв');
        await db.reviews.remove(review.id);
        res.json({ deleted: true, id: review.id });
      });
    },
  },
});
