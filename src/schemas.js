'use strict';

/**
 * Схемы сущностей для валидации POST / PUT / PATCH.
 * В каждой основной сущности есть поля типов string, number, boolean, Date (строка) и Array.
 */
const AGE = ['0+', '6+', '12+', '16+', '18+'];

const movie = {
  title: { type: 'string', required: true, min: 1, max: 120 },
  originalTitle: { type: 'string', max: 120, default: '' },
  description: { type: 'string', required: true, min: 10, max: 2000 },
  genres: { type: 'array', items: 'string', required: true, min: 1, max: 6 },
  director: { type: 'string', required: true, max: 120 },
  cast: { type: 'array', items: 'string', default: () => [], max: 30 },
  country: { type: 'string', default: '', max: 80 },
  durationMin: { type: 'integer', required: true, min: 30, max: 300 },
  ageRating: { type: 'string', required: true, enum: AGE },
  rating: { type: 'number', min: 0, max: 10, default: 0 },
  releaseDate: { type: 'date', required: true },
  isPremiere: { type: 'boolean', default: false },
  poster: { type: 'string', default: '/img/poster-placeholder.svg', max: 500 },
  trailerUrl: { type: 'string', default: '', max: 500 },
};

const session = {
  movieId: { type: 'integer', required: true, min: 1 },
  hallId: { type: 'integer', required: true, min: 1 },
  startsAt: { type: 'date', required: true },
  format: { type: 'string', required: true, enum: ['2D', '3D', 'IMAX'] },
  language: { type: 'string', default: 'русский', max: 40 },
  hasSubtitles: { type: 'boolean', default: false },
  basePrice: { type: 'number', required: true, min: 1, max: 200 },
  isActive: { type: 'boolean', default: true },
  tags: { type: 'array', items: 'string', default: () => [], max: 10 },
};

const hall = {
  name: { type: 'string', required: true, min: 2, max: 80 },
  type: { type: 'string', required: true, enum: ['standard', 'vip', 'imax'] },
  description: { type: 'string', default: '', max: 500 },
  isOpen: { type: 'boolean', default: true },
  features: { type: 'array', items: 'string', default: () => [] },
  openedAt: { type: 'date', required: true },
  formats: { type: 'array', items: 'string', required: true, min: 1 },
  basePrice: { type: 'number', required: true, min: 1, max: 200 },
  layout: { type: 'array', items: 'object', required: true, min: 1, max: 30 },
};

const snack = {
  name: { type: 'string', required: true, min: 2, max: 80 },
  category: { type: 'string', required: true, enum: ['popcorn', 'drinks', 'food', 'combo'] },
  description: { type: 'string', default: '', max: 300 },
  price: { type: 'number', required: true, min: 0.1, max: 500 },
  size: { type: 'string', default: '', max: 30 },
  calories: { type: 'integer', default: 0, min: 0, max: 5000 },
  inStock: { type: 'boolean', default: true },
  photo: { type: 'string', default: '/img/snack-placeholder.svg', max: 500 },
  tags: { type: 'array', items: 'string', default: () => [] },
};

const promo = {
  code: { type: 'string', required: true, min: 3, max: 30, pattern: /^[A-Z0-9_-]+$/, patternMessage: 'Только латиница в верхнем регистре, цифры, _ и -' },
  description: { type: 'string', default: '', max: 200 },
  discountPercent: { type: 'integer', required: true, min: 1, max: 90 },
  appliesTo: { type: 'string', required: true, enum: ['tickets', 'snacks', 'all'] },
  isActive: { type: 'boolean', default: true },
  validUntil: { type: 'date', required: true },
  maxUses: { type: 'integer', default: 1000, min: 1 },
};

const register = {
  name: { type: 'string', required: true, min: 2, max: 60 },
  email: { type: 'string', required: true, max: 120, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, patternMessage: 'Некорректный e-mail' },
  password: { type: 'string', required: true, min: 6, max: 100 },
  phone: { type: 'string', default: '', max: 20, pattern: /^\+?[0-9 ()-]{7,20}$/, patternMessage: 'Некорректный телефон' },
};

const profile = {
  name: { type: 'string', min: 2, max: 60 },
  phone: { type: 'string', max: 20, pattern: /^\+?[0-9 ()-]{7,20}$/, patternMessage: 'Некорректный телефон' },
  password: { type: 'string', min: 6, max: 100 },
  currentPassword: { type: 'string' },
};

const booking = {
  sessionId: { type: 'integer', required: true, min: 1 },
  seats: { type: 'array', items: 'string', required: true, min: 1 },
  snacks: { type: 'array', items: 'object', default: () => [] },
  promoCode: { type: 'string', default: '', max: 30 },
  useBonus: { type: 'boolean', default: false },
};

const review = {
  rating: { type: 'integer', required: true, min: 1, max: 10 },
  text: { type: 'string', required: true, min: 3, max: 1000 },
};

module.exports = { movie, session, hall, snack, promo, register, profile, booking, review, AGE };
