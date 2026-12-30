'use strict';

/**
 * Слой (Layer) — одна запись в стеке маршрутизатора.
 * Хранит путь, скомпилированное регулярное выражение, имена параметров,
 * HTTP-метод (для маршрутов) и функцию-обработчик.
 *
 * Шаблоны путей:
 *   /movies            — точное совпадение
 *   /movies/:id        — именованный параметр (req.params.id)
 *   /files/:name?      — необязательный параметр
 *   /static/*          — «хвост» пути (req.params[0])
 */
function compilePath(path, { end }) {
  const keys = [];
  if (path === '/' && !end) return { regexp: /^(?=\/|$)/i, keys };

  let pattern = path
    .replace(/\/+$/, '') // убираем завершающий слэш
    .replace(/[.+^${}()|[\]\\]/g, '\\$&') // экранируем спецсимволы (кроме : * ?)
    .replace(/\/:(\w+)(\?)?/g, (_, key, optional) => {
      keys.push(key);
      return optional ? '(?:/([^/]+))?' : '/([^/]+)';
    })
    .replace(/\*/g, () => {
      keys.push(0);
      return '(.*)';
    });

  pattern = '^' + pattern + (end ? '/?$' : '(?=/|$)');
  return { regexp: new RegExp(pattern, 'i'), keys };
}

class Layer {
  constructor({ path = '/', method = null, handler, end = true }) {
    this.path = path;
    this.method = method; // null — middleware, иначе GET/POST/...
    this.handler = handler;
    this.end = end;
    const { regexp, keys } = compilePath(path, { end });
    this.regexp = regexp;
    this.keys = keys;
    this.isErrorHandler = handler.length === 4;
  }

  /** Проверяет путь; при совпадении возвращает { params, matched }. */
  match(pathname) {
    const m = this.regexp.exec(pathname);
    if (!m) return null;
    const params = {};
    this.keys.forEach((key, i) => {
      const raw = m[i + 1];
      if (raw === undefined) return;
      try {
        params[key] = decodeURIComponent(raw);
      } catch {
        params[key] = raw;
      }
    });
    return { params, matched: m[0] };
  }
}

module.exports = { Layer, compilePath };
