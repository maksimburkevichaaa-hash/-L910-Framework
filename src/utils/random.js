'use strict';

/**
 * Рандомайзер: генерирует случайную запись, если POST пришёл с пустым телом
 * (или с параметром ?random=true). Альтернатива body-parser по ТЗ.
 */
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const int = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pad = (n) => String(n).padStart(2, '0');

const WORDS1 = ['Тень', 'Звезда', 'Город', 'Сердце', 'Путь', 'Код', 'Остров', 'Тайна'];
const WORDS2 = ['севера', 'дракона', 'времени', 'океана', 'героя', 'полуночи', 'ветра'];
const GENRES = ['драма', 'комедия', 'боевик', 'фантастика', 'триллер', 'приключения', 'мелодрама', 'семейный'];
const NAMES = ['Анна Белова', 'Игорь Сомов', 'Пётр Лунин', 'Ольга Мирная', 'Кирилл Дронов', 'Яна Светова'];
const POSTERS = ['movie-polar-star', 'movie-last-train', 'movie-lighthouse', 'movie-forest-guardians', 'movie-phoenix-code', 'movie-autumn-waltz'];

function randomMovie() {
  const genres = [...new Set([pick(GENRES), pick(GENRES)])];
  return {
    title: `${pick(WORDS1)} ${pick(WORDS2)}`,
    originalTitle: '',
    description: 'Случайно сгенерированный фильм для проверки маршрута POST без тела запроса.',
    genres,
    director: pick(NAMES),
    cast: [pick(NAMES), pick(NAMES)],
    country: pick(['Беларусь', 'Россия', 'США', 'Франция']),
    durationMin: int(80, 160),
    ageRating: pick(['0+', '6+', '12+', '16+', '18+']),
    rating: Math.round((5 + Math.random() * 5) * 10) / 10,
    releaseDate: `2026-${pad(int(1, 12))}-${pad(int(1, 28))}`,
    isPremiere: Math.random() < 0.3,
    poster: `/img/${pick(POSTERS)}.jpg`,
    trailerUrl: '',
  };
}

function randomSession(movies, halls) {
  const hall = pick(halls);
  const d = new Date(Date.now() + int(15, 45) * 86400e3); // за пределами основного расписания
  const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  return {
    movieId: pick(movies).id,
    hallId: hall.id,
    startsAt: `${date}T${pad(int(9, 23))}:${pick(['00', '15', '30', '45'])}:00+03:00`,
    format: pick(hall.formats),
    language: 'русский',
    hasSubtitles: Math.random() < 0.2,
    basePrice: hall.basePrice,
    isActive: true,
    tags: ['Сгенерирован'],
  };
}

module.exports = { randomMovie, randomSession, pick, int };
