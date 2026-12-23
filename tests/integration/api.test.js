const { randomUUID } = require('node:crypto');
const { beforeAll, afterAll, test, expect } = require('@jest/globals');
const { createServer } = require('../../src/app');
const { createPool, initDb } = require('../../src/db');

const ORDERS = '/api/furniture-orders';
const client = 'Тест ' + randomUUID();
let pool;
let server;
let url;

beforeAll(async () => {
  if (process.env.DB_NAME !== 'testdb') {
    throw new Error('Для интеграционных тестов необходима отдельная база testdb');
  }
  pool = createPool();
  await initDb(pool);
  server = createServer(pool);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  url = 'http://127.0.0.1:' + server.address().port;
}, 15000);

afterAll(async () => {
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  if (pool) {
    try {
      await pool.query('DELETE FROM furniture_orders WHERE client = $1', [client]);
    } finally {
      await pool.end();
    }
  }
});

function createOrder(urgency) {
  return fetch(url + ORDERS, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client, item: 'Кухня', modules: 4, urgency, ready_hours: 1 })
  });
}

test('главная и health работают с PostgreSQL', async () => {
  expect(await (await fetch(url)).text()).toContain('МебельДом');
  const response = await fetch(url + '/health');
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok', db: 'up' });
});

test.each([
  ['standard', 720],
  ['urgent', 336],
  ['express', 168]
])('создаёт %s с собственным расчётом, читает и удаляет', async (urgency, hours) => {
  const response = await createOrder(urgency);
  expect(response.status).toBe(201);
  const order = await response.json();
  expect(order).toMatchObject({ client, item: 'Кухня', modules: 4, urgency, ready_hours: hours });
  const sql = await pool.query('SELECT ready_hours FROM furniture_orders WHERE id = $1', [order.id]);
  expect(sql.rows).toEqual([{ ready_hours: hours }]);
  const path = url + ORDERS + '/' + order.id;
  expect(await (await fetch(path)).json()).toEqual(order);
  expect(await (await fetch(url + ORDERS)).json()).toContainEqual(order);
  expect((await fetch(path, { method: 'DELETE' })).status).toBe(204);
  expect((await fetch(path)).status).toBe(404);
  expect((await fetch(path, { method: 'DELETE' })).status).toBe(404);
});

test('некорректный заказ возвращает 400 и не попадает в базу', async () => {
  const response = await createOrder('unknown');
  expect(response.status).toBe(400);
  expect((await response.json()).errors).toHaveLength(1);
  const sql = await pool.query('SELECT id FROM furniture_orders WHERE client = $1', [client]);
  expect(sql.rowCount).toBe(0);
});

test('экспортирует http-метрики, метрики процесса и счётчик заказов', async () => {
  expect((await createOrder('standard')).status).toBe(201);
  const metrics = await (await fetch(url + '/metrics')).text();
  expect(metrics).toContain('# TYPE http_requests_total counter');
  expect(metrics).toContain('# TYPE http_request_duration_seconds histogram');
  expect(metrics).toContain('process_resident_memory_bytes');
  expect(metrics).toMatch(/furniture_orders_created_total\{urgency="standard"\} [1-9]/);
});
