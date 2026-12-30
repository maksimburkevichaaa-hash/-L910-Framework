'use strict';

/**
 * Ценообразование билетов.
 * Цена места = базовая цена сеанса × коэффициент зоны × коэффициент формата × коэффициент времени.
 */
const ZONES = {
  standard: { title: 'Стандарт', coef: 1.0, color: '#4f7cff' },
  comfort: { title: 'Комфорт', coef: 1.3, color: '#8b5cf6' },
  vip: { title: 'VIP-кресло', coef: 1.8, color: '#f59e0b' },
  sofa: { title: 'Диван для двоих', coef: 2.6, color: '#ec4899' },
};

const FORMATS = { '2D': 1.0, '3D': 1.15, IMAX: 1.25 };

const round2 = (n) => Math.round(n * 100) / 100;

/** Коэффициент времени: утро дешевле, вечер выходных дороже */
function timeCoef(startsAt) {
  const d = new Date(startsAt);
  // время по Минску (UTC+3)
  const local = new Date(d.getTime() + 3 * 3600e3);
  const hour = local.getUTCHours();
  const day = local.getUTCDay(); // 0 — вс, 6 — сб
  if (hour < 12) return { coef: 0.8, label: 'Утренний тариф −20 %' };
  if ((day === 0 || day === 5 || day === 6) && hour >= 18) return { coef: 1.15, label: 'Вечер выходного дня +15 %' };
  return { coef: 1.0, label: 'Обычный тариф' };
}

function seatPrice(session, zone) {
  const z = ZONES[zone] || ZONES.standard;
  const f = FORMATS[session.format] || 1;
  return round2(session.basePrice * z.coef * f * timeCoef(session.startsAt).coef);
}

/** Прайс по зонам для сеанса: { standard: 9.6, comfort: 12.48, ... } */
function priceList(session, hall) {
  const zones = [...new Set(hall.layout.map((r) => r.zone))];
  return Object.fromEntries(zones.map((z) => [z, seatPrice(session, z)]));
}

module.exports = { ZONES, FORMATS, timeCoef, seatPrice, priceList, round2 };
