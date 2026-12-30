'use strict';

const { buildApp } = require('./app');
const { PORT } = require('./config');
const { ensureSchedule } = require('./services/schedule');

const app = buildApp();

// сервер не «ложится» при непредвиденных ошибках
process.on('uncaughtException', (err) => console.error('[uncaughtException]', err));
process.on('unhandledRejection', (err) => console.error('[unhandledRejection]', err));

app.on('error', (err) => console.error('[app error]', err.message));

ensureSchedule()
  .then((added) => added && console.log(`Расписание продлено: добавлено сеансов — ${added}`))
  .catch((e) => console.error('Не удалось продлить расписание:', e.message));

app.listen(PORT, (port) => {
  console.log(`\n🎬  Афиша кинотеатра запущена: http://localhost:${port}`);
  console.log(`    API: http://localhost:${port}/api/movies`);
  console.log('    Администратор: admin@kino.by / Admin123!');
  console.log('    Пользователь:  user@kino.by  / User123!\n');
});
