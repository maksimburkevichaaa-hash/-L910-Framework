'use strict';

const db = require('../db');
const schemas = require('../schemas');
const { crudRouter } = require('./crud');

const CATEGORY = { popcorn: 'Попкорн', drinks: 'Напитки', food: 'Закуски', combo: 'Комбо' };

module.exports = crudRouter({
  store: db.snacks,
  schema: schemas.snack,
  name: 'Товар бара',
  searchFields: ['name', 'description', 'tags'],
  defaultSort: 'id',
  hooks: {
    expand: (s) => ({ ...s, categoryTitle: CATEGORY[s.category] }),
    /** ?category=popcorn&inStock=true&maxPrice=7 */
    filter(list, q) {
      let out = list;
      if (q.category) out = out.filter((s) => s.category === q.category);
      if (q.inStock === 'true') out = out.filter((s) => s.inStock);
      if (q.maxPrice) out = out.filter((s) => s.price <= Number(q.maxPrice));
      return out;
    },
  },
});
