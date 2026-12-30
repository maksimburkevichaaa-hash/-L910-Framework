'use strict';

const path = require('path');
const { JsonStore } = require('./utils/JsonStore');
const { DATA_DIR } = require('./config');

/** Все коллекции приложения. Каждая хранится в своём *.json файле. */
const file = (name) => path.join(DATA_DIR, name);

const db = {
  movies: new JsonStore(file('movies.json')),
  sessions: new JsonStore(file('sessions.json')),
  halls: new JsonStore(file('halls.json')),
  snacks: new JsonStore(file('snacks.json')),
  users: new JsonStore(file('users.json')),
  bookings: new JsonStore(file('bookings.json')),
  promos: new JsonStore(file('promos.json')),
  reviews: new JsonStore(file('reviews.json')),
};

module.exports = db;
