const http = require('node:http');
const { calcReadyHours, validateOrder } = require('./rules');
const { createMetrics } = require('./metrics');
const { log } = require('./log');

const ORDERS = '/api/furniture-orders';
const MAX_BODY_BYTES = 16 * 1024;
const METHODS = new Set(['GET', 'POST', 'DELETE', 'HEAD', 'OPTIONS']);

function sendJson(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      req.resume();
      throw new RangeError('Тело запроса превышает 16 КБ');
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function createServer(pool) {
  const { register, requests, duration, created } = createMetrics();

  return http.createServer(async (req, res) => {
    const stopTimer = duration.startTimer();
    const method = METHODS.has(req.method) ? req.method : 'OTHER';
    let route = 'unmatched';

    res.once('finish', () => {
      const labels = { method, route, status: String(res.statusCode) };
      requests.inc(labels);
      stopTimer(labels);
    });

    try {
      const path = new URL(req.url, 'http://localhost').pathname;
      if (req.method === 'GET' && path === '/') {
        route = '/';
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('МебельДом — DevOps Final Project');
      }

      if (req.method === 'GET' && path === '/health') {
        route = '/health';
        try {
          await pool.query('SELECT 1');
          return sendJson(res, 200, { status: 'ok', db: 'up' });
        } catch {
          return sendJson(res, 503, { status: 'error', db: 'down' });
        }
      }

      if (req.method === 'GET' && path === '/metrics') {
        route = '/metrics';
        const body = await register.metrics();
        res.writeHead(200, { 'Content-Type': register.contentType });
        return res.end(body);
      }

      if (req.method === 'GET' && path === ORDERS) {
        route = ORDERS;
        const { rows } = await pool.query('SELECT * FROM furniture_orders ORDER BY id DESC');
        return sendJson(res, 200, rows);
      }

      if (req.method === 'POST' && path === ORDERS) {
        route = ORDERS;
        let body;
        try {
          body = await readJson(req);
        } catch (error) {
          if (error instanceof RangeError) return sendJson(res, 413, { errors: [error.message] });
          if (error instanceof SyntaxError) return sendJson(res, 400, { errors: ['Некорректный JSON'] });
          throw error;
        }
        const errors = validateOrder(body);
        if (errors.length) return sendJson(res, 400, { errors });
        const { client, item, modules, urgency } = body;
        const { rows: [order] } = await pool.query(
          'INSERT INTO furniture_orders (client, item, modules, urgency, ready_hours) VALUES ($1, $2, $3, $4, $5) RETURNING *',
          [client.trim(), item.trim(), modules, urgency, calcReadyHours(urgency)]
        );
        created.inc({ urgency });
        log('info', 'Создан заказ', { id: order.id, urgency, ready_hours: order.ready_hours });
        return sendJson(res, 201, order);
      }

      const orderPath = /^\/api\/furniture-orders\/(\d+)$/.exec(path);
      if (orderPath && (req.method === 'GET' || req.method === 'DELETE')) {
        route = ORDERS + '/:id';
        const id = Number(orderPath[1]);
        if (id > 0 && id <= 2147483647) {
          if (req.method === 'DELETE') {
            const result = await pool.query('DELETE FROM furniture_orders WHERE id = $1', [id]);
            if (result.rowCount) return res.writeHead(204).end();
          } else {
            const { rows: [order] } = await pool.query('SELECT * FROM furniture_orders WHERE id = $1', [id]);
            if (order) return sendJson(res, 200, order);
          }
        }
      }
      return sendJson(res, 404, { error: 'Не найдено' });
    } catch (error) {
      log('error', 'Ошибка обработки запроса', { route, code: error.code ?? error.name });
      if (!res.headersSent) sendJson(res, 500, { error: 'Внутренняя ошибка' });
    }
  });
}

module.exports = { createServer };
