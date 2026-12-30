'use strict';

const db = require('../db');
const schemas = require('../schemas');
const { crudRouter } = require('./crud');
const { HttpError } = require('../../framework/errors');
const { ZONES } = require('../services/pricing');

function checkLayout(data) {
  const errors = [];
  const rows = new Set();
  data.layout.forEach((r, i) => {
    if (!Number.isInteger(r.row) || r.row < 1) errors.push({ field: `layout[${i}].row`, message: 'Номер ряда — целое число ≥ 1' });
    if (rows.has(r.row)) errors.push({ field: `layout[${i}].row`, message: 'Ряд повторяется' });
    rows.add(r.row);
    if (!Number.isInteger(r.seats) || r.seats < 1 || r.seats > 40) errors.push({ field: `layout[${i}].seats`, message: 'Мест в ряду: 1–40' });
    if (!ZONES[r.zone]) errors.push({ field: `layout[${i}].zone`, message: `Зона: ${Object.keys(ZONES).join(', ')}` });
  });
  const badFormat = data.formats.find((f) => !['2D', '3D', 'IMAX'].includes(f));
  if (badFormat) errors.push({ field: 'formats', message: `Неизвестный формат ${badFormat}` });
  if (errors.length) throw HttpError.validation(errors);
}

module.exports = crudRouter({
  store: db.halls,
  schema: schemas.hall,
  name: 'Зал',
  searchFields: ['name', 'description', 'features'],
  defaultSort: 'id',
  hooks: {
    check: checkLayout,
    onCreate: (data) => ({ capacity: data.layout.reduce((s, r) => s + r.seats, 0) }),
    keepOnReplace: () => ({}),
    expand: (h) => ({ ...h, capacity: h.layout.reduce((s, r) => s + r.seats, 0) }),
    async beforeDelete(hall) {
      const used = db.sessions.filter((s) => s.hallId === hall.id && Date.parse(s.startsAt) > Date.now());
      if (used.length) throw HttpError.conflict(`В зале запланировано ${used.length} сеанс(ов). Сначала удалите или перенесите их.`);
    },
  },
});
