'use strict';

/**
 * Ошибка с HTTP-статусом. Бросается из обработчиков и превращается
 * обработчиком ошибок в JSON-ответ { error: { status, message, details } }.
 */
class HttpError extends Error {
  constructor(status, message, details) {
    super(message || HttpError.defaultMessage(status));
    this.name = 'HttpError';
    this.status = status;
    this.details = details;
    this.expose = status < 500;
  }

  static defaultMessage(status) {
    const map = {
      400: 'Некорректный запрос',
      401: 'Требуется авторизация',
      403: 'Доступ запрещён',
      404: 'Не найдено',
      405: 'Метод не поддерживается',
      409: 'Конфликт данных',
      413: 'Слишком большое тело запроса',
      415: 'Неподдерживаемый тип данных',
      422: 'Ошибка валидации',
      500: 'Внутренняя ошибка сервера',
    };
    return map[status] || 'Ошибка';
  }

  static badRequest(msg, details) { return new HttpError(400, msg, details); }
  static unauthorized(msg) { return new HttpError(401, msg); }
  static forbidden(msg) { return new HttpError(403, msg); }
  static notFound(msg) { return new HttpError(404, msg); }
  static conflict(msg, details) { return new HttpError(409, msg, details); }
  static validation(details) { return new HttpError(422, 'Ошибка валидации', details); }
}

module.exports = { HttpError };
