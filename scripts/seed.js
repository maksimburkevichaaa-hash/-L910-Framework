'use strict';

/**
 * Генерация начальных данных: npm run seed
 * Создаёт JSON-файлы в src/data. Расписание сеансов строится на 14 дней
 * начиная с текущей даты, поэтому афиша всегда актуальна.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA_DIR, TIMEZONE_OFFSET } = require('../src/config');

const now = new Date();
const iso = (d) => d.toISOString();
const write = (name, data) => {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(path.join(DATA_DIR, name), JSON.stringify(data, null, 2) + '\n');
  console.log(`  ${name}: ${data.length} записей`);
};
function hash(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}

// ---------- Залы ----------
const rows = (from, to, seats, zone) => Array.from({ length: to - from + 1 }, (_, i) => ({ row: from + i, seats, zone }));
const halls = [
  {
    id: 1, name: 'Зал 1 «Классика»', type: 'standard',
    description: 'Большой зал с креслами «Стандарт» и «Комфорт», последний ряд — диваны для двоих.',
    isOpen: true, features: ['Dolby Digital 7.1', '3D', 'Кресла с подстаканниками'],
    openedAt: '2019-09-01', formats: ['2D', '3D'], basePrice: 12,
    layout: [...rows(1, 3, 14, 'standard'), ...rows(4, 7, 14, 'comfort'), ...rows(8, 8, 12, 'vip'), ...rows(9, 9, 6, 'sofa')],
  },
  {
    id: 2, name: 'Зал 2 «VIP Lounge»', type: 'vip',
    description: 'Камерный зал с электрическими креслами-реклайнерами, пледами и обслуживанием у места.',
    isOpen: true, features: ['Реклайнеры', 'Пледы', 'Обслуживание у места', 'Dolby Atmos'],
    openedAt: '2022-03-15', formats: ['2D'], basePrice: 16,
    layout: [...rows(1, 2, 8, 'comfort'), ...rows(3, 5, 8, 'vip'), ...rows(6, 6, 4, 'sofa')],
  },
  {
    id: 3, name: 'Зал 3 «IMAX»', type: 'imax',
    description: 'Экран 22 метра, лазерная проекция и звук IMAX 12.0.',
    isOpen: true, features: ['IMAX Laser', 'Экран 22 м', 'Звук 12.0'],
    openedAt: '2023-12-01', formats: ['IMAX'], basePrice: 14,
    layout: [...rows(1, 3, 16, 'standard'), ...rows(4, 8, 16, 'comfort'), ...rows(9, 9, 14, 'vip'), ...rows(10, 10, 6, 'sofa')],
  },
];
halls.forEach((h) => { h.capacity = h.layout.reduce((s, r) => s + r.seats, 0); });

// ---------- Фильмы ----------
const movies = [
  {
    title: 'Полярная звезда', originalTitle: 'Polaris', genres: ['фантастика', 'драма'],
    description: 'Экипаж исследовательской станции на ледяной планете ловит сигнал, который приходит с Земли — из будущего. Чтобы вернуться домой, им придётся довериться звезде, которой нет ни на одной карте.',
    director: 'Анна Воронцова', cast: ['Илья Громов', 'Мария Светлова', 'Даниил Орлов'], country: 'Беларусь, Россия',
    durationMin: 138, ageRating: '12+', rating: 8.4, releaseDate: '2026-12-18', isPremiere: true, poster: '/img/movie-polar-star.jpg',
  },
  {
    title: 'Последний поезд', originalTitle: 'The Last Train', genres: ['триллер', 'детектив'],
    description: 'Ночной экспресс, семь пассажиров и одно исчезновение. Следователь в отпуске должен найти преступника до конечной станции.',
    director: 'Марк Лебедев', cast: ['Олег Тихонов', 'Вера Ланская', 'Артём Белов'], country: 'Россия',
    durationMin: 112, ageRating: '16+', rating: 7.6, releaseDate: '2026-11-27', isPremiere: false, poster: '/img/movie-last-train.jpg',
  },
  {
    title: 'Тайна старого маяка', originalTitle: 'The Lighthouse Secret', genres: ['приключения', 'семейный'],
    description: 'Трое друзей проводят каникулы у моря и находят в заброшенном маяке карту, нарисованную сто лет назад. Начинается лето, которое они не забудут.',
    director: 'Сергей Ковалёв', cast: ['Алиса Миронова', 'Тимур Еськов', 'Глеб Рудин'], country: 'Беларусь',
    durationMin: 98, ageRating: '6+', rating: 7.9, releaseDate: '2026-12-25', isPremiere: true, poster: '/img/movie-lighthouse.jpg',
  },
  {
    title: 'Лесные хранители', originalTitle: 'Forest Keepers', genres: ['мультфильм', 'семейный', 'комедия'],
    description: 'Лис Фил, сова Ума и ёжик Пик защищают волшебный лес от жадного застройщика. Анимационная комедия для всей семьи.',
    director: 'Ольга Карпович', cast: ['Иван Ургант (голос)', 'Полина Гагарина (голос)'], country: 'Россия',
    durationMin: 86, ageRating: '0+', rating: 8.1, releaseDate: '2026-12-20', isPremiere: false, poster: '/img/movie-forest-guardians.jpg',
  },
  {
    title: 'Код «Феникс»', originalTitle: 'Phoenix Code', genres: ['боевик', 'фантастика'],
    description: 'Бывший агент спецслужб получает доступ к программе, способной отключить энергосистему мегаполиса. У неё есть одна ночь, чтобы остановить запуск.',
    director: 'Дмитрий Стрельцов', cast: ['Екатерина Рай', 'Никита Волков', 'Игорь Ланин'], country: 'США, Россия',
    durationMin: 126, ageRating: '16+', rating: 7.2, releaseDate: '2026-12-11', isPremiere: false, poster: '/img/movie-phoenix-code.jpg',
  },
  {
    title: 'Осенний вальс', originalTitle: 'Autumn Waltz', genres: ['мелодрама', 'драма'],
    description: 'Пианистка возвращается в родной город, чтобы продать дом бабушки, и встречает человека, с которым двадцать лет назад танцевала на выпускном.',
    director: 'Елена Озёрная', cast: ['Дарья Зорина', 'Андрей Кольцов'], country: 'Беларусь',
    durationMin: 104, ageRating: '12+', rating: 7.8, releaseDate: '2026-10-30', isPremiere: false, poster: '/img/movie-autumn-waltz.jpg',
  },
].map((m, i) => ({ id: i + 1, ...m, trailerUrl: '', editCount: 0, createdAt: iso(now), updatedAt: iso(now) }));

// ---------- Сеансы на 14 дней ----------
const schedule = {
  1: ['10:00', '13:00', '16:00', '19:00', '22:00'],
  2: ['12:30', '15:40', '18:50', '21:50'],
  3: ['11:00', '14:30', '18:00', '21:30'],
};
const pad = (n) => String(n).padStart(2, '0');
const sessions = [];
let sid = 1;
const minsk = new Date(now.getTime() + 3 * 3600 * 1000); // дата по местному времени (UTC+3)
for (let day = 0; day < 14; day++) {
  const d = new Date(Date.UTC(minsk.getUTCFullYear(), minsk.getUTCMonth(), minsk.getUTCDate() + day));
  const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  for (const hall of halls) {
    schedule[hall.id].forEach((time, k) => {
      const movie = movies[(day + k + hall.id * 2) % movies.length];
      const hour = Number(time.slice(0, 2));
      const format = hall.id === 3 ? 'IMAX' : hall.id === 1 && k % 2 === 1 ? '3D' : '2D';
      const tags = [];
      if (hour < 12) tags.push('Утренний');
      if (hour >= 21) tags.push('Поздний');
      if (movie.isPremiere) tags.push('Премьера');
      if (movie.ageRating === '0+' || movie.ageRating === '6+') tags.push('Детский');
      sessions.push({
        id: sid++,
        movieId: movie.id,
        hallId: hall.id,
        startsAt: `${date}T${time}:00${TIMEZONE_OFFSET}`,
        format,
        language: 'русский',
        hasSubtitles: false,
        basePrice: hall.basePrice,
        isActive: true,
        bookedSeats: [],
        tags,
        editCount: 0,
        createdAt: iso(now),
        updatedAt: iso(now),
      });
    });
  }
}

// ---------- Бар ----------
const snacks = [
  ['Попкорн солёный, M', 'popcorn', 'Классический воздушный попкорн с морской солью.', 6.5, '2,5 л', 420, '/img/snack-popcorn-salt.jpg', ['хит']],
  ['Попкорн солёный, L', 'popcorn', 'Большое ведро солёного попкорна — хватит на двоих.', 8.9, '4,5 л', 760, '/img/snack-popcorn-salt.jpg', ['на двоих']],
  ['Попкорн карамельный, M', 'popcorn', 'Хрустящий попкорн в сливочной карамели.', 7.5, '2,5 л', 540, '/img/snack-popcorn-caramel.jpg', ['сладкое', 'хит']],
  ['Начос с сырным соусом', 'food', 'Кукурузные чипсы, горячий сырный соус и халапеньо.', 7.9, '150 г', 480, '/img/snack-nachos.jpg', ['острое']],
  ['Хот-дог классический', 'food', 'Сосиска гриль в мягкой булочке, горчица и кетчуп.', 6.9, '180 г', 390, '/img/snack-hotdog.jpg', []],
  ['Кола со льдом', 'drinks', 'Освежающая газированная кола.', 4.2, '0,5 л', 210, '/img/snack-cola.jpg', []],
  ['Молочный коктейль клубничный', 'drinks', 'Коктейль на пломбире с клубникой и взбитыми сливками.', 6.8, '0,4 л', 350, '/img/snack-milkshake.jpg', ['сладкое', 'новинка']],
  ['Комбо «Киновечер»', 'combo', 'Попкорн L и две колы 0,5 л — выгоднее на 3,50 BYN.', 13.9, 'набор', 1180, '/img/snack-popcorn-salt.jpg', ['выгодно', 'на двоих']],
].map(([name, category, description, price, size, calories, photo, tags], i) => ({
  id: i + 1, name, category, description, price, size, calories, inStock: true, photo, tags, addedAt: iso(now), editCount: 0,
}));

// ---------- Пользователи ----------
const users = [
  { name: 'Администратор', email: 'admin@kino.by', password: 'Admin123!', role: 'admin', phone: '+375291111111' },
  { name: 'Иван Петров', email: 'user@kino.by', password: 'User123!', role: 'user', phone: '+375292222222' },
  { name: 'Мария Сидорова', email: 'maria@kino.by', password: 'Maria123!', role: 'user', phone: '+375293333333' },
].map((u, i) => ({
  id: i + 1, name: u.name, email: u.email, phone: u.phone, passwordHash: hash(u.password), role: u.role,
  isBlocked: false, bonusPoints: u.role === 'user' ? 15 : 0, favorites: i === 1 ? [1, 3] : [], createdAt: iso(now),
}));

// ---------- Промокоды ----------
const promos = [
  { id: 1, code: 'STUDENT', description: 'Скидка 15 % на билеты для студентов', discountPercent: 15, appliesTo: 'tickets', isActive: true, validUntil: '2027-06-30', usageCount: 0, maxUses: 1000 },
  { id: 2, code: 'NEWYEAR2027', description: 'Новогодняя скидка 10 % на весь заказ', discountPercent: 10, appliesTo: 'all', isActive: true, validUntil: '2027-01-15', usageCount: 0, maxUses: 500 },
  { id: 3, code: 'POPCORN20', description: 'Скидка 20 % на бар', discountPercent: 20, appliesTo: 'snacks', isActive: true, validUntil: '2027-03-01', usageCount: 0, maxUses: 300 },
];

// ---------- Отзывы ----------
const reviews = [
  { id: 1, movieId: 1, userId: 2, userName: 'Иван Петров', rating: 9, text: 'Красиво, масштабно, финал до мурашек. Смотреть в IMAX!', createdAt: iso(now) },
  { id: 2, movieId: 1, userId: 3, userName: 'Мария Сидорова', rating: 8, text: 'Немного затянуто в середине, но визуально — шедевр.', createdAt: iso(now) },
  { id: 3, movieId: 4, userId: 3, userName: 'Мария Сидорова', rating: 10, text: 'Ходили с детьми, смеялись все. Ёжик Пик — лучший.', createdAt: iso(now) },
  { id: 4, movieId: 2, userId: 2, userName: 'Иван Петров', rating: 7, text: 'Хороший детектив, развязку не угадал.', createdAt: iso(now) },
];

console.log('Генерация данных в', DATA_DIR);
write('halls.json', halls);
write('movies.json', movies);
write('sessions.json', sessions);
write('snacks.json', snacks);
write('users.json', users);
write('promos.json', promos);
write('reviews.json', reviews);
write('bookings.json', []);
console.log('Готово. Админ: admin@kino.by / Admin123!, пользователь: user@kino.by / User123!');
