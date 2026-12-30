'use strict';

/**
 * Общая обработка списков: поиск (q), сортировка (sort=field | -field),
 * пагинация (page, limit). Возвращает { items, total, page, limit, pages }.
 */
function paginate(list, query, { searchFields = [], defaultSort, maxLimit = 200 } = {}) {
  let items = list.slice();

  if (query.q && searchFields.length) {
    const q = String(query.q).toLowerCase();
    items = items.filter((x) => searchFields.some((f) => {
      const v = x[f];
      return Array.isArray(v) ? v.some((s) => String(s).toLowerCase().includes(q)) : String(v ?? '').toLowerCase().includes(q);
    }));
  }

  const sort = query.sort || defaultSort;
  if (sort) {
    const desc = sort.startsWith('-');
    const field = desc ? sort.slice(1) : sort;
    items.sort((a, b) => {
      const x = a[field]; const y = b[field];
      const cmp = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'ru');
      return desc ? -cmp : cmp;
    });
  }

  const total = items.length;
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || total || 1, 1), maxLimit);
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const pages = Math.max(Math.ceil(total / limit), 1);
  items = items.slice((page - 1) * limit, page * limit);
  return { items, total, page, limit, pages };
}

module.exports = { paginate };
