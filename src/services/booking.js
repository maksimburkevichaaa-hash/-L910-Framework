'use strict';

const crypto = require('crypto');
const db = require('../db');
const { HttpError } = require('../../framework/errors');
const { seatPrice, ZONES, round2 } = require('./pricing');
const { MAX_SEATS_PER_BOOKING, CANCEL_BEFORE_MIN, BONUS_PERCENT, BONUS_MAX_SHARE } = require('../config');
const { localDate, localTime } = require('../utils/time');

function findPromo(code) {
  const promo = db.promos.find((p) => p.code === String(code || '').trim().toUpperCase());
  if (!promo) throw HttpError.badRequest('Промокод не найден');
  if (!promo.isActive) throw HttpError.badRequest('Промокод отключён');
  if (Date.parse(promo.validUntil + 'T23:59:59+03:00') < Date.now()) throw HttpError.badRequest('Срок действия промокода истёк');
  if (promo.usageCount >= promo.maxUses) throw HttpError.badRequest('Лимит использования промокода исчерпан');
  return promo;
}

/**
 * Расчёт заказа без сохранения (используется и для предпросмотра, и для оформления).
 * Возвращает строки билетов и бара, скидки, бонусы и итог.
 */
function quote(user, { sessionId, seats, snacks = [], promoCode = '', useBonus = false }) {
  const session = db.sessions.findById(sessionId);
  if (!session || !session.isActive) throw HttpError.notFound('Сеанс не найден');
  if (Date.parse(session.startsAt) <= Date.now()) throw HttpError.badRequest('Сеанс уже начался — продажа закрыта');
  const hall = db.halls.findById(session.hallId);
  const movie = db.movies.findById(session.movieId);

  // ---- места ----
  const unique = [...new Set(seats)];
  if (unique.length !== seats.length) throw HttpError.badRequest('Места в заказе повторяются');
  if (unique.length > MAX_SEATS_PER_BOOKING) throw HttpError.badRequest(`Не более ${MAX_SEATS_PER_BOOKING} мест в одном заказе`);
  const taken = new Set(session.bookedSeats);
  const tickets = unique.map((id) => {
    const m = /^(\d+)-(\d+)$/.exec(id);
    if (!m) throw HttpError.badRequest(`Некорректный номер места «${id}», ожидается «ряд-место», например 5-7`);
    const row = hall.layout.find((r) => r.row === Number(m[1]));
    if (!row || Number(m[2]) < 1 || Number(m[2]) > row.seats) throw HttpError.badRequest(`Места ${id} нет в зале`);
    if (taken.has(id)) throw HttpError.conflict(`Место ${m[1]} ряд, ${m[2]} место уже занято`, { seat: id });
    return { seat: id, row: row.row, number: Number(m[2]), zone: row.zone, zoneTitle: ZONES[row.zone].title, price: seatPrice(session, row.zone) };
  });

  // ---- бар ----
  const items = snacks.map((s, i) => {
    const snack = db.snacks.findById(s.snackId);
    const qty = Number(s.qty);
    if (!snack) throw HttpError.badRequest(`Товар бара ${s.snackId} не найден`, { index: i });
    if (!snack.inStock) throw HttpError.badRequest(`«${snack.name}» закончился`);
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) throw HttpError.badRequest(`Количество «${snack.name}»: от 1 до 20`);
    return { snackId: snack.id, name: snack.name, photo: snack.photo, qty, price: snack.price, sum: round2(snack.price * qty) };
  });

  const ticketsSum = round2(tickets.reduce((s, t) => s + t.price, 0));
  const snacksSum = round2(items.reduce((s, x) => s + x.sum, 0));

  // ---- промокод ----
  let discount = 0;
  let promo = null;
  if (promoCode) {
    promo = findPromo(promoCode);
    const base = promo.appliesTo === 'tickets' ? ticketsSum : promo.appliesTo === 'snacks' ? snacksSum : ticketsSum + snacksSum;
    discount = round2((base * promo.discountPercent) / 100);
  }

  // ---- бонусы ----
  let subtotal = round2(ticketsSum + snacksSum - discount);
  let bonusUsed = 0;
  if (useBonus && user && user.bonusPoints > 0) {
    bonusUsed = round2(Math.min(user.bonusPoints, subtotal * BONUS_MAX_SHARE));
  }
  const total = round2(subtotal - bonusUsed);
  const bonusEarned = round2((total * BONUS_PERCENT) / 100);

  return {
    session, hall, movie, tickets, items, ticketsSum, snacksSum,
    promo: promo ? { code: promo.code, discountPercent: promo.discountPercent, appliesTo: promo.appliesTo } : null,
    discount, bonusUsed, bonusEarned, total,
  };
}

function ticketCode() {
  return 'KB-' + crypto.randomBytes(4).toString('hex').toUpperCase();
}

async function createBooking(user, input) {
  const q = quote(user, input);
  if (!q.tickets.length) throw HttpError.badRequest('Выберите хотя бы одно место');

  // места бронируются синхронно до первой асинхронной операции —
  // два одновременных запроса на одно место не пройдут оба
  q.session.bookedSeats.push(...q.tickets.map((t) => t.seat));
  const userRec = db.users.findById(user.id);
  userRec.bonusPoints = round2(userRec.bonusPoints - q.bonusUsed + q.bonusEarned);
  if (q.promo) db.promos.find((p) => p.code === q.promo.code).usageCount += 1;

  const booking = await db.bookings.insert({
    code: ticketCode(),
    userId: user.id,
    sessionId: q.session.id,
    movieTitle: q.movie.title,
    hallName: q.hall.name,
    startsAt: q.session.startsAt,
    seats: q.tickets,
    snacks: q.items,
    ticketsSum: q.ticketsSum,
    snacksSum: q.snacksSum,
    promo: q.promo,
    discount: q.discount,
    bonusUsed: q.bonusUsed,
    bonusEarned: q.bonusEarned,
    total: q.total,
    status: 'paid',
    isCheckedIn: false,
    createdAt: new Date().toISOString(),
  });
  await Promise.all([db.sessions.save(), db.users.save(), db.promos.save()]);
  return booking;
}

async function cancelBooking(booking, byAdmin = false) {
  if (booking.status !== 'paid') throw HttpError.conflict('Заказ уже отменён');
  if (booking.isCheckedIn) throw HttpError.conflict('По билету уже был проход в зал');
  const session = db.sessions.findById(booking.sessionId);
  const minutesLeft = session ? (Date.parse(session.startsAt) - Date.now()) / 60e3 : Infinity;
  if (!byAdmin && minutesLeft < CANCEL_BEFORE_MIN) {
    throw HttpError.conflict(`Отмена возможна не позднее чем за ${CANCEL_BEFORE_MIN} минут до начала сеанса`);
  }
  if (session) {
    const seats = new Set(booking.seats.map((s) => s.seat));
    session.bookedSeats = session.bookedSeats.filter((s) => !seats.has(s));
  }
  const user = db.users.findById(booking.userId);
  if (user) user.bonusPoints = round2(Math.max(0, user.bonusPoints + booking.bonusUsed - booking.bonusEarned));
  const updated = await db.bookings.update(booking.id, {
    status: 'cancelled', cancelledAt: new Date().toISOString(), refund: booking.total,
    cancelReason: byAdmin ? 'Отменён администратором' : 'Отменён покупателем',
  });
  await Promise.all([db.sessions.save(), db.users.save()]);
  return updated;
}

function presentBooking(b) {
  const session = db.sessions.findById(b.sessionId);
  const movie = session && db.movies.findById(session.movieId);
  return {
    ...b,
    date: localDate(b.startsAt),
    time: localTime(b.startsAt),
    poster: movie ? movie.poster : null,
    format: session ? session.format : null,
    isPast: Date.parse(b.startsAt) <= Date.now(),
    canCancel: b.status === 'paid' && !b.isCheckedIn && (Date.parse(b.startsAt) - Date.now()) / 60e3 >= CANCEL_BEFORE_MIN,
  };
}

module.exports = { quote, createBooking, cancelBooking, presentBooking, findPromo };
