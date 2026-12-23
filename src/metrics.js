const { Registry, Counter, Histogram, collectDefaultMetrics } = require('prom-client');

function createMetrics() {
  const register = new Registry();
  collectDefaultMetrics({ register });
  const dimensions = ['method', 'route', 'status'];
  const requests = new Counter({
    name: 'http_requests_total',
    help: 'Completed HTTP requests',
    labelNames: dimensions,
    registers: [register]
  });
  const duration = new Histogram({
    name: 'http_request_duration_seconds',
    help: 'HTTP response time in seconds',
    labelNames: dimensions,
    buckets: [0.01, 0.05, 0.1, 0.3, 1, 3],
    registers: [register]
  });
  const created = new Counter({
    name: 'furniture_orders_created_total',
    help: 'Furniture orders created since process start',
    labelNames: ['urgency'],
    registers: [register]
  });
  return { register, requests, duration, created };
}

module.exports = { createMetrics };
