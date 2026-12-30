# L910-Framework · «Афиша кинотеатра»

Минималистичный веб-фреймворк для Node.js (аналог Express), написанный **без сторонних библиотек**, и полноценное приложение
«Афиша кинотеатра» на нём: афиша и расписание, выбор зала, даты, времени и мест разной цены, кинобар с фото,
промокоды, бонусы, электронный билет, личный кабинет и панель администратора.

> В `package.json` нет ни одной зависимости. Используются только встроенные модули Node.js:
> `http`, `events` (EventEmitter), `stream` (потоки запроса и файлов), `fs`, `path`, `crypto`, `url`.

## Команда

| Участник | Роль | Зона ответственности |
|---|---|---|
| _ФИО_ (лид) | Тимлид, backend | Ядро фреймворка: Application, Router, Layer |
| _ФИО_ | Backend | Middleware: bodyParser, static, cors, logger; обработка ошибок |
| _ФИО_ | Backend | API «Афиши»: фильмы, сеансы, бронирование, валидация |
| _ФИО_ | Frontend / QA | Клиентская часть, тесты, README |

## Запуск

```bash
npm i        # зависимостей нет, команда просто создаст package-lock.json
npm start    # http://localhost:3000
```

| Команда | Что делает |
|---|---|
| `npm start` | запуск сервера (порт из `PORT`, по умолчанию 3000) |
| `npm run dev` | запуск с автоперезапуском (`node --watch`) |
| `npm test` | 14 автотестов фреймворка и API (`node:test`) |
| `npm run seed` | пересоздать начальные данные (расписание на 14 дней от сегодняшней даты) |

При каждом запуске сервер сам достраивает расписание на 14 дней вперёд, если на какие-то дни сеансов нет.

**Демо-доступ**

| Роль | E-mail | Пароль |
|---|---|---|
| Администратор | `admin@kino.by` | `Admin123!` |
| Пользователь | `user@kino.by` | `User123!` |
| Пользователь | `maria@kino.by` | `Maria123!` |

Требуется Node.js 18+.

## Структура проекта

```
framework/                 собственный фреймворк
  index.js                 createApp() + экспорт Router, HttpError, middleware
  application.js           класс Application (наследует EventEmitter), listen()
  router.js                маршрутизатор: стек слоёв, next(), вложенные роутеры, 405
  layer.js                 слой стека: шаблон пути -> RegExp, параметры :id, :id?, *
  request.js               req.query, req.params, req.path, req.cookies, req.get()
  response.js              res.status(), res.send(), res.json(), res.set(), res.sendFile() ...
  errors.js                HttpError (400/401/403/404/409/413/415/422/500)
  mime.js                  типы содержимого для статики
  middleware/
    bodyParser.js          аналог body-parser: JSON, urlencoded, text; лимит размера
    static.js              раздача файлов потоком, защита от ../
    cors.js, logger.js
src/
  index.js                 точка входа: app.listen(PORT, handler)
  app.js                   сборка приложения: middleware, маршруты, обработчик ошибок
  config.js                настройки
  db.js                    коллекции -> JSON-файлы
  schemas.js               схемы валидации сущностей
  data/*.json              данные (меняются при POST/PUT/PATCH/DELETE)
  routes/                  crud.js (фабрика CRUD), movies, sessions, halls, snacks, promos, auth, bookings, admin
  services/                auth (пароли, токены, роли), pricing, booking, schedule
  utils/                   JsonStore, validate, listQuery, random, time
public/                    клиентская часть (HTML + CSS + JS без библиотек), img/ — постеры и фото бара
scripts/seed.js            генератор начальных данных
tests/                     framework.test.js, api.test.js
```

## Как устроен фреймворк

```js
const createApp = require('./framework');
const app = createApp();

app.use(createApp.bodyParser());                       // middleware
app.get('/movies/:id', (req, res) => {                 // маршрут
  res.status(200).json({ id: req.params.id, q: req.query });
});
app.use((err, req, res, next) => {                     // обработчик ошибок (4 аргумента)
  res.status(err.status || 500).json({ error: err.message });
});
app.listen(3000, () => console.log('ok'));
```

**Маршрутизатор под капотом.** `Router` хранит массив `stack` из объектов `Layer`. Каждый `app.get/post/put/patch/delete(path, ...handlers)`
и `app.use([path], ...handlers)` добавляет слой: путь компилируется в регулярное выражение (`/movies/:id` → `^/movies/([^/]+)/?$`),
имена параметров сохраняются в `keys`. При запросе `router.handle()` проходит стек функцией `next()`:

1. слой пропускается, если путь не совпал или (для маршрута) не совпал HTTP-метод;
2. если в `next(err)` передана ошибка — пропускаются обычные обработчики и ищется обработчик с 4 аргументами;
3. для `app.use('/api', router)` префикс «срезается» из `req.path` (и попадает в `req.baseUrl`), а после выхода из вложенного роутера восстанавливается;
4. если путь совпал, а метод нет — возвращается **405** со списком допустимых методов; если ничего не совпало — **404**;
5. исключения в обработчиках и отклонённые промисы `async`-функций перехватываются и уходят в `next(err)`, поэтому сервер не падает.

**EventEmitter.** `Application` наследует `EventEmitter` и генерирует события `request`, `response`, `error`, `listening`.
**Streams.** Тело запроса читается из потока `req` (`data` / `end`) с ограничением размера (413), статические файлы отдаются через `fs.createReadStream().pipe(res)`.

## Данные

Данные хранятся в `src/data/*.json`. Файл перезаписывается атомарно (временный файл + `rename`), записи выстраиваются в очередь,
поэтому одновременные запросы не портят файл.

### Сущность 1 — фильм (`movies.json`)

| Поле | Тип | Описание |
|---|---|---|
| `id` | number | идентификатор |
| `title`, `originalTitle` | string | название |
| `description` | string | описание |
| `genres` | **Array** of string | жанры |
| `director` | string | режиссёр |
| `cast` | **Array** of string | актёры |
| `country` | string | страна |
| `durationMin` | **number** | длительность, мин |
| `ageRating` | string | `0+`, `6+`, `12+`, `16+`, `18+` |
| `rating` | **number** | рейтинг критиков 0–10 |
| `releaseDate` | **Date** (строка `YYYY-MM-DD`) | дата выхода |
| `isPremiere` | **boolean** | премьера |
| `poster` | string | путь к постеру |
| `editCount` | number | число PATCH-изменений |
| `createdAt`, `updatedAt` | Date (ISO-строка) | служебные даты |

### Сущность 2 — сеанс (`sessions.json`)

| Поле | Тип | Описание |
|---|---|---|
| `id` | number | идентификатор |
| `movieId`, `hallId` | **number** | фильм и зал |
| `startsAt` | **Date** (ISO-строка с часовым поясом) | начало сеанса |
| `format` | string | `2D`, `3D`, `IMAX` |
| `language` | string | язык |
| `hasSubtitles` | **boolean** | субтитры |
| `basePrice` | number | базовая цена, BYN |
| `isActive` | **boolean** | в продаже |
| `bookedSeats` | **Array** of string | занятые места `ряд-место` |
| `tags` | **Array** of string | «Утренний», «Премьера», «Детский»… |
| `editCount`, `createdAt`, `updatedAt` | number, Date | служебные поля |

### Дополнительные коллекции

| Файл | Что хранит |
|---|---|
| `halls.json` | залы: схема рядов `layout` (ряд, мест, зона), форматы, базовая цена, открыт ли зал |
| `snacks.json` | кинобар: название, категория, цена, объём, калории, фото, наличие, метки |
| `users.json` | пользователи: имя, e-mail, хэш пароля (scrypt + соль), роль, бонусы, избранное, блокировка |
| `bookings.json` | заказы: места с ценой, товары бара, промокод, скидка, бонусы, итог, статус, код билета |
| `promos.json` | промокоды: скидка %, на что действует, срок, лимит, число использований |
| `reviews.json` | отзывы зрителей с оценкой 1–10 |

## Роли и возможности

| Возможность | Гость | Пользователь | Администратор |
|---|:-:|:-:|:-:|
| Афиша по датам, поиск, фильтры (жанр, возраст, премьеры), сортировка | ✔ | ✔ | ✔ |
| Карточка фильма, сеансы, отзывы, расписание по залам и форматам | ✔ | ✔ | ✔ |
| Схема зала с ценами зон, меню кинобара с фото | ✔ | ✔ | ✔ |
| Регистрация / вход | ✔ | — | — |
| Покупка: места (до 8), кинобар, промокод, списание бонусов | — | ✔ | — |
| Электронный билет с кодом, печать / PDF | — | ✔ | ✔ |
| Отмена заказа (не позднее 60 мин до сеанса) с возвратом | — | ✔ | ✔ (в любое время) |
| Избранное, отзывы, профиль, смена пароля, бонусный счёт | — | ✔ | — |
| Фильмы, сеансы, залы, кинобар, промокоды: создание, изменение, удаление | — | — | ✔ |
| Заказы: поиск по коду, отметка прохода в зал, отмена | — | — | ✔ |
| Пользователи: роль, блокировка, бонусы, удаление | — | — | ✔ |
| Статистика: выручка, билеты, заполняемость, топ фильмов и бара | — | — | ✔ |

### Ценообразование

Цена места = базовая цена сеанса × коэффициент зоны × коэффициент формата × коэффициент времени.

| Зона | Коэф. | | Формат | Коэф. | | Время | Коэф. |
|---|---|---|---|---|---|---|---|
| Стандарт | 1,0 | | 2D | 1,0 | | до 12:00 | 0,8 |
| Комфорт | 1,3 | | 3D | 1,15 | | пт–вс после 18:00 | 1,15 |
| VIP-кресло | 1,8 | | IMAX | 1,25 | | остальное | 1,0 |
| Диван для двоих | 2,6 | | | | | | |

Промокоды: `STUDENT` (−15 % на билеты), `NEWYEAR2027` (−10 % на заказ), `POPCORN20` (−20 % на бар).
Бонусы: начисляется 5 % от оплаченной суммы, списать можно до 30 % заказа.

## Роутинг API

Все маршруты начинаются с `/api`. Тело запросов — JSON. Авторизация — заголовок `Authorization: Bearer <token>` (токен выдаёт `/api/auth/login`).

### Фильмы `/api/movies`

| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| GET | `/movies` | все | список; `?q=&genre=&age=&premiere=true&date=YYYY-MM-DD&sort=-rating&page=1&limit=10` |
| GET | `/movies/:id` | все | один фильм (+ рейтинг зрителей, ближайший сеанс) |
| POST | `/movies` | admin | создать (body-parser); **пустое тело или `?random=true` — случайный фильм** |
| PUT | `/movies/:id` | admin | полная замена (все обязательные поля) |
| PATCH | `/movies/:id` | admin | частичное изменение; **неидемпотентен**: каждый вызов увеличивает `editCount` |
| DELETE | `/movies/:id` | admin | удалить (вместе с сеансами и отзывами; 409, если есть проданные билеты) |
| GET | `/movies/genres` | все | список жанров |
| GET | `/movies/:id/sessions` | все | ближайшие сеансы фильма |
| GET / POST | `/movies/:id/reviews` | все / user | отзывы / добавить отзыв |
| DELETE | `/movies/:id/reviews/:reviewId` | автор, admin | удалить отзыв |

### Сеансы `/api/sessions`

| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| GET | `/sessions` | все | список; `?date=&movieId=&hallId=&format=&upcoming=false&includeInactive=true` |
| GET | `/sessions/:id` | все | сеанс с ценами зон, тарифом и числом свободных мест |
| GET | `/sessions/:id/seats` | все | схема зала: каждое место с зоной, ценой и занятостью |
| POST | `/sessions` | admin | создать; проверяются фильм, зал, формат и пересечение по времени (с уборкой 15 мин); пустое тело — случайный сеанс |
| PUT | `/sessions/:id` | admin | полная замена (проданные места сохраняются) |
| PATCH | `/sessions/:id` | admin | частичное изменение, неидемпотентен (`editCount`) |
| DELETE | `/sessions/:id` | admin | удалить; при проданных билетах — 409, с `?force=true` заказы отменяются |

### Залы, кинобар, промокоды

| Метод | Путь | Доступ |
|---|---|---|
| GET | `/halls`, `/halls/:id` | все |
| POST, PUT, PATCH, DELETE | `/halls`, `/halls/:id` | admin |
| GET | `/snacks?category=popcorn&inStock=true&maxPrice=7`, `/snacks/:id` | все |
| POST, PUT, PATCH, DELETE | `/snacks`, `/snacks/:id` | admin |
| GET | `/promos/check/:code` | все — проверка промокода |
| GET, POST, PUT, PATCH, DELETE | `/promos`, `/promos/:id` | admin |

### Аккаунт `/api/auth`

| Метод | Путь | Описание |
|---|---|---|
| POST | `/auth/register` | регистрация `{ name, email, password, phone? }` → `{ token, user }` |
| POST | `/auth/login` | вход `{ email, password }` → `{ token, user }` |
| GET / PATCH | `/auth/me` | профиль / изменить имя, телефон, пароль |
| GET | `/auth/me/favorites` | избранные фильмы |
| POST | `/auth/me/favorites/:movieId` | добавить / убрать из избранного |
| GET | `/auth/me/bookings` | мои заказы |

### Заказы `/api/bookings`

| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| POST | `/bookings/quote` | user | расчёт стоимости без сохранения |
| POST | `/bookings` | user | покупка `{ sessionId, seats: ["5-7"], snacks: [{ snackId, qty }], promoCode, useBonus }` |
| GET | `/bookings` | user / admin | свои / все заказы; `?status=paid&q=KB-...` |
| GET | `/bookings/:id` | владелец, admin | заказ |
| GET | `/bookings/code/:code` | admin | поиск билета по коду |
| POST | `/bookings/:id/cancel` | владелец, admin | отмена с возвратом мест и бонусов |
| POST | `/bookings/:id/checkin` | admin | отметка прохода в зал |

### Администрирование `/api/admin` (только admin)

| Метод | Путь | Описание |
|---|---|---|
| GET | `/admin/stats` | выручка, билеты, заполняемость, топ фильмов и бара, выручка по дням |
| GET | `/admin/users` | пользователи |
| PATCH | `/admin/users/:id` | роль, блокировка, бонусы |
| DELETE | `/admin/users/:id` | удаление |

### Служебные

`GET /api/health` — состояние сервера, `GET /api/meta` — зоны, форматы, правила.

### Примеры

```bash
# вход администратора
curl -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" \
     -d '{"email":"admin@kino.by","password":"Admin123!"}'

# создать фильм
curl -X POST http://localhost:3000/api/movies -H "Authorization: Bearer TOKEN" -H "Content-Type: application/json" \
     -d '{"title":"Дюна","description":"Фантастическая сага","genres":["фантастика"],"director":"Д. Вильнёв","durationMin":155,"ageRating":"12+","releaseDate":"2026-12-01","isPremiere":true}'

# случайный фильм (POST без тела)
curl -X POST http://localhost:3000/api/movies -H "Authorization: Bearer TOKEN"

# частичное изменение
curl -X PATCH http://localhost:3000/api/movies/1 -H "Authorization: Bearer TOKEN" -H "Content-Type: application/json" -d '{"rating":8.9}'
```

## Ошибки

Любая ошибка возвращается в одном формате, сервер при этом продолжает работать:

```json
{ "error": { "status": 422, "message": "Ошибка валидации", "details": [{ "field": "durationMin", "message": "Должно быть целым числом" }] } }
```

| Код | Когда |
|---|---|
| 400 | некорректный JSON, id, промокод, место |
| 401 / 403 | нет входа / не хватает прав, аккаунт заблокирован |
| 404 | нет записи или маршрута |
| 405 | метод не поддерживается для пути |
| 409 | место занято, сеансы пересекаются, удаление связанных данных |
| 413 / 415 | слишком большое тело / неподдерживаемый Content-Type |
| 422 | ошибка валидации полей |
| 500 | непредвиденная ошибка (подробности только в логе сервера) |

Дополнительно `process.on('uncaughtException' | 'unhandledRejection')` и `server.on('clientError')` не дают процессу завершиться.
