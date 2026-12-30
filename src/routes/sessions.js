'use strict';

const db = require('../db');
const schemas = require('../schemas');
const { crudRouter } = require('./crud');
const { HttpError } = require('../../framework/errors');
const { randomSession } = require('../utils/random');
const { localDate, localTime } = require('../utils/time');
const { ZONES, priceList, timeCoef, seatPrice } = require('../services/pricing');

const CLEANING_MIN = 15; // уборка зала между сеансами

function endsAt(session) {
  const movie = db.movies.findById(session.movieId);
  return Date.parse(session.startsAt) + ((movie ? movie.durationMin : 120) + CLEANING_MIN) * 60e3;
}

function expand(s) {
  const movie = db.movies.findById(s.movieId);
  const hall = db.halls.findById(s.hallId);
  const capacity = hall ? hall.layout.reduce((sum, r) => sum + r.seats, 0) : 0;
  return {
    ...s,
    date: localDate(s.startsAt),
    time: localTime(s.startsAt),
    movie: movie ? { id: movie.id, title: movie.title, poster: movie.poster, durationMin: movie.durationMin, ageRating: movie.ageRating, genres: movie.genres } : null,
    hall: hall ? { id: hall.id, name: hall.name, type: hall.type } : null,
    freeSeats: capacity - s.bookedSeats.length,
    capacity,
    prices: hall ? priceList(s, hall) : {},
    minPrice: hall ? Math.min(...Object.values(priceList(s, hall))) : s.basePrice,
    tariff: timeCoef(s.startsAt).label,
    isPast: Date.parse(s.startsAt) <= Date.now(),
  };
}

/** Проверка ссылок и пересечений по времени в одном зале */
function check(data, { id }) {
  const movie = db.movies.findById(data.movieId);
  if (!movie) throw HttpError.validation([{ field: 'movieId', message: `Фильм ${data.movieId} не существует` }]);
  const hall = db.halls.findById(data.hallId);
  if (!hall) throw HttpError.validation([{ field: 'hallId', message: `Зал ${data.hallId} не существует` }]);
  if (!hall.isOpen) throw HttpError.validation([{ field: 'hallId', message: 'Зал закрыт' }]);
  if (!hall.formats.includes(data.format)) {
    throw HttpError.validation([{ field: 'format', message: `Зал поддерживает только: ${hall.formats.join(', ')}` }]);
  }
  const start = Date.parse(data.startsAt);
  const end = endsAt(data);
  const clash = db.sessions.find((s) => s.id !== id && s.hallId === data.hallId && s.isActive
    && start < endsAt(s) && Date.parse(s.startsAt) < end);
  if (clash) {
    throw HttpError.conflict(`Зал занят: пересечение с сеансом #${clash.id} (${localDate(clash.startsAt)} ${localTime(clash.startsAt)}) с учётом уборки ${CLEANING_MIN} мин`);
  }
}

module.exports = crudRouter({
  store: db.sessions,
  schema: schemas.session,
  name: 'Сеанс',
  defaultSort: 'startsAt',
  hooks: {
    expand,
    check,
    onCreate: () => ({ bookedSeats: [] }),
    keepOnReplace: (old) => ({ bookedSeats: old.bookedSeats }),
    random() {
      // подбираем случайный сеанс без пересечений
      for (let i = 0; i < 30; i++) {
        const s = randomSession(db.movies.all(), db.halls.filter((h) => h.isOpen));
        try { check({ ...s, bookedSeats: [] }, { id: null }); return s; } catch { /* пробуем снова */ }
      }
      throw HttpError.conflict('Не удалось подобрать свободное время для случайного сеанса');
    },
    /** ?date=2027-01-02&movieId=1&hallId=3&format=IMAX&upcoming=true&includeInactive=true */
    filter(list, q) {
      let out = list;
      if (q.includeInactive !== 'true') out = out.filter((s) => s.isActive);
      if (q.upcoming !== 'false') out = out.filter((s) => Date.parse(s.startsAt) > Date.now());
      if (q.date) out = out.filter((s) => localDate(s.startsAt) === q.date);
      if (q.movieId) out = out.filter((s) => s.movieId === Number(q.movieId));
      if (q.hallId) out = out.filter((s) => s.hallId === Number(q.hallId));
      if (q.format) out = out.filter((s) => s.format === q.format);
      return out;
    },
    async beforeDelete(session, req) {
      const paid = db.bookings.filter((b) => b.sessionId === session.id && b.status === 'paid');
      if (paid.length && req.query.force !== 'true') {
        throw HttpError.conflict(`На сеанс продано ${paid.length} заказ(ов). Повторите с ?force=true — заказы будут отменены с возвратом.`);
      }
      for (const b of paid) {
        await db.bookings.update(b.id, { status: 'cancelled', cancelledAt: new Date().toISOString(), cancelReason: 'Сеанс отменён кинотеатром' });
      }
    },
    extend(router, { getOr404 }) {
      /** Схема зала с занятостью и ценой каждого места */
      router.get('/:id/seats', (req, res) => {
        const session = getOr404(req.params.id);
        const hall = db.halls.findById(session.hallId);
        if (!hall) throw HttpError.notFound('Зал сеанса не найден');
        const booked = new Set(session.bookedSeats);
        const rows = hall.layout.map((r) => ({
          row: r.row,
          zone: r.zone,
          price: seatPrice(session, r.zone),
          seats: Array.from({ length: r.seats }, (_, i) => {
            const id = `${r.row}-${i + 1}`;
            return { id, seat: i + 1, taken: booked.has(id) };
          }),
        }));
        const zones = Object.fromEntries(
          [...new Set(hall.layout.map((r) => r.zone))].map((z) => [z, { ...ZONES[z], price: seatPrice(session, z) }]),
        );
        res.json({ session: expand(session), hall: { id: hall.id, name: hall.name, type: hall.type, features: hall.features }, zones, rows });
      });
    },
  },
});
