'use strict';

const db = require('../db');
const schemas = require('../schemas');
const { crudRouter } = require('./crud');
const { HttpError } = require('../../framework/errors');
const { findPromo } = require('../services/booking');

const router = crudRouter({
  store: db.promos,
  schema: schemas.promo,
  name: 'Промокод',
  searchFields: ['code', 'description'],
  defaultSort: 'id',
  hooks: {
    privateRead: true,
    check(data, { id }) {
      const dup = db.promos.find((p) => p.code === data.code && p.id !== id);
      if (dup) throw HttpError.conflict(`Промокод ${data.code} уже существует`);
    },
    onCreate: () => ({ usageCount: 0 }),
    keepOnReplace: (old) => ({ usageCount: old.usageCount }),
    extend(r) {
      /** Проверка промокода покупателем: GET /api/promos/check/STUDENT */
      r.get('/check/:code', (req, res) => {
        const promo = findPromo(req.params.code);
        res.json({ valid: true, code: promo.code, discountPercent: promo.discountPercent, appliesTo: promo.appliesTo, description: promo.description });
      });
    },
  },
});

module.exports = router;
