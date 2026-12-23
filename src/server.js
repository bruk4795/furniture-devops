const { createServer } = require('./app');
const { createPool, initDb } = require('./db');
const { log } = require('./log');

async function main() {
  const pool = createPool();
  pool.on('error', error => log('error', 'Ошибка соединения с PostgreSQL', { code: error.code }));
  try {
    await initDb(pool);
  } catch (error) {
    log('error', 'Не удалось подготовить PostgreSQL', { code: error.code });
    await pool.end();
    process.exitCode = 1;
    return;
  }

  const server = createServer(pool);
  const port = Number(process.env.PORT || 3000);
  server.listen(port, '0.0.0.0', () => log('info', 'HTTP-сервер запущен', { port }));
  const stop = () => server.close(() => pool.end());
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
}

main();
