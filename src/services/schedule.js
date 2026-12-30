'use strict';

/**
 * Автоматическое продление расписания: при запуске сервера для каждого из
 * ближайших DAYS дней, на который нет ни одного сеанса, создаются сеансы по шаблону.
 * Так афиша не «пустеет», даже если проект запускают через месяц после npm run seed.
 */
const db = require('../db');
const { localDate } = require('../utils/time');
const { TIMEZONE_OFFSET } = require('../config');

const DAYS = 14;
const TEMPLATE = {
  1: ['10:00', '13:00', '16:00', '19:00', '22:00'],
  2: ['12:30', '15:40', '18:50', '21:50'],
  3: ['11:00', '14:30', '18:00', '21:30'],
};
const pad = (n) => String(n).padStart(2, '0');

async function ensureSchedule() {
  const movies = db.movies.all();
  const halls = db.halls.filter((h) => h.isOpen && TEMPLATE[h.id]);
  if (!movies.length || !halls.length) return 0;

  const existing = new Set(db.sessions.all().map((s) => localDate(s.startsAt)));
  const now = new Date(Date.now() + 3 * 3600e3);
  let added = 0;
  for (let day = 0; day < DAYS; day++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + day));
    const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    if (existing.has(date)) continue;
    for (const hall of halls) {
      TEMPLATE[hall.id].forEach((time, k) => {
        const movie = movies[(d.getUTCDate() + k + hall.id * 2) % movies.length];
        const hour = Number(time.slice(0, 2));
        const tags = [];
        if (hour < 12) tags.push('Утренний');
        if (hour >= 21) tags.push('Поздний');
        if (movie.isPremiere) tags.push('Премьера');
        if (['0+', '6+'].includes(movie.ageRating)) tags.push('Детский');
        const iso = new Date().toISOString();
        db.sessions.items.push({
          id: db.sessions.nextId(), movieId: movie.id, hallId: hall.id,
          startsAt: `${date}T${time}:00${TIMEZONE_OFFSET}`,
          format: hall.formats.includes('IMAX') ? 'IMAX' : hall.formats.includes('3D') && k % 2 ? '3D' : '2D',
          language: 'русский', hasSubtitles: false, basePrice: hall.basePrice, isActive: true,
          bookedSeats: [], tags, editCount: 0, createdAt: iso, updatedAt: iso,
        });
        added++;
      });
    }
  }
  if (added) await db.sessions.save();
  return added;
}

module.exports = { ensureSchedule };
