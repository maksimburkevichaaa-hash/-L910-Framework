'use strict';

const { HttpError } = require('../../framework/errors');

/**
 * Простой валидатор по схеме.
 * Типы: string, number, integer, boolean, date (ISO-строка), array, object.
 * Параметры: required, min, max (для строк — длина), enum, items (тип элементов массива),
 * pattern, maxItems.
 *
 * mode = 'create' | 'replace' — обязательные поля должны быть;
 * mode = 'patch'               — проверяются только переданные поля.
 */
function checkType(value, rule) {
  switch (rule.type) {
    case 'string': return typeof value === 'string';
    case 'number': return typeof value === 'number' && Number.isFinite(value);
    case 'integer': return Number.isInteger(value);
    case 'boolean': return typeof value === 'boolean';
    case 'date': return typeof value === 'string' && !Number.isNaN(Date.parse(value)) && /^\d{4}-\d{2}-\d{2}/.test(value);
    case 'array': return Array.isArray(value);
    case 'object': return value !== null && typeof value === 'object' && !Array.isArray(value);
    default: return true;
  }
}

const TYPE_NAMES = {
  string: 'строкой', number: 'числом', integer: 'целым числом', boolean: 'логическим значением (true/false)',
  date: 'датой в формате ISO (YYYY-MM-DD или YYYY-MM-DDTHH:mm)', array: 'массивом', object: 'объектом',
};

function validate(body, schema, mode = 'create') {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw HttpError.badRequest('Тело запроса должно быть JSON-объектом');
  }
  const errors = [];
  const clean = {};

  for (const key of Object.keys(body)) {
    if (!schema[key] && key !== 'id') errors.push({ field: key, message: 'Неизвестное поле' });
  }

  for (const [field, rule] of Object.entries(schema)) {
    let value = body[field];
    if (value === undefined || value === null || value === '') {
      if (mode !== 'patch' && rule.required) errors.push({ field, message: 'Обязательное поле' });
      else if (mode !== 'patch' && rule.default !== undefined) clean[field] = typeof rule.default === 'function' ? rule.default() : rule.default;
      continue;
    }
    if (typeof value === 'string' && rule.type === 'string') value = value.trim();
    if (!checkType(value, rule)) {
      errors.push({ field, message: `Должно быть ${TYPE_NAMES[rule.type]}` });
      continue;
    }
    const len = rule.type === 'string' || rule.type === 'array' ? value.length : value;
    if (rule.min !== undefined && len < rule.min) errors.push({ field, message: `Минимум ${rule.min}` });
    if (rule.max !== undefined && len > rule.max) errors.push({ field, message: `Максимум ${rule.max}` });
    if (rule.enum && !rule.enum.includes(value)) errors.push({ field, message: `Допустимо: ${rule.enum.join(', ')}` });
    if (rule.pattern && !rule.pattern.test(value)) errors.push({ field, message: rule.patternMessage || 'Неверный формат' });
    if (rule.type === 'array' && rule.items) {
      value.forEach((v, i) => {
        if (!checkType(v, { type: rule.items })) errors.push({ field: `${field}[${i}]`, message: `Должно быть ${TYPE_NAMES[rule.items]}` });
      });
    }
    clean[field] = value;
  }

  if (errors.length) throw HttpError.validation(errors);
  return clean;
}

/** Числовой id из параметра маршрута */
function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw HttpError.badRequest(`Некорректный id: ${raw}`);
  return id;
}

module.exports = { validate, parseId };
