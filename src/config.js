'use strict';

const path = require('path');

module.exports = {
  PORT: Number(process.env.PORT) || 3000,
  DATA_DIR: process.env.DATA_DIR || path.join(__dirname, 'data'),
  PUBLIC_DIR: path.join(__dirname, '..', 'public'),
  TOKEN_SECRET: process.env.TOKEN_SECRET || 'l910-cinema-dev-secret-change-me',
  TOKEN_TTL_HOURS: 24,
  TIMEZONE_OFFSET: '+03:00', // местное время
  MAX_SEATS_PER_BOOKING: 8,
  CANCEL_BEFORE_MIN: 60, // отмена брони не позднее чем за 60 минут до сеанса
  BONUS_PERCENT: 5, // начисление бонусов от суммы заказа
  BONUS_MAX_SHARE: 0.3, // бонусами можно оплатить не более 30 % заказа
  CURRENCY: 'BYN',
};
