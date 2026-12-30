'use strict';

/** Дата и время по Минску (UTC+3) из ISO-строки */
function local(iso) {
  return new Date(Date.parse(iso) + 3 * 3600e3);
}
const pad = (n) => String(n).padStart(2, '0');
function localDate(iso) {
  const d = local(iso);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
function localTime(iso) {
  const d = local(iso);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

module.exports = { localDate, localTime };
