import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { auth } from './config/auth.js';
import { authRouter } from './routes/auth.js';
import { catalogRouter } from './routes/catalog.js';
import { stockRouter } from './routes/stock.js';
import { insights } from './routes/insights.js';
import { db } from './config/database.js';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
const spec = JSON.parse(
  readFileSync(new URL('../openapi.json', import.meta.url), 'utf8'),
);
export function createApp(limit) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use((req, res, next) => {
    const requestId = randomUUID();
    const start = process.hrtime.bigint();
    res.set({ 'X-Request-ID': requestId, 'Cache-Control': 'no-store' });
    res.on('finish', () => {
      const entry = {
        event: 'http_request',
        requestId,
        method: req.method,
        route: req.route?.path ?? 'unmatched',
        status: res.statusCode,
        durationMs: Number(process.hrtime.bigint() - start) / 1e6,
      };
      if (res.statusCode >= 500)
        console.error(
          JSON.stringify({
            ...entry,
            event: 'request_failed',
            code: res.locals.errorCode ?? 'UNAVAILABLE',
          }),
        );
      else console.info(JSON.stringify(entry));
    });
    next();
  });
  app.use(
    cors({
      origin: auth.origin,
      credentials: true,
      exposedHeaders: ['X-Request-ID'],
      allowedHeaders: [
        'Authorization',
        'Content-Type',
        'X-StockFlow-Request',
        'Idempotency-Key',
      ],
    }),
  );
  app.use(
    (req, res, next) => {
      if (
        ['POST', 'PATCH', 'PUT'].includes(req.method) &&
        (Number(req.get('content-length')) > 0 ||
          req.get('transfer-encoding')) &&
        !req.is('application/json')
      )
        return res.status(415).json({ error: { code: 'JSON_REQUIRED' } });
      next();
    },
    express.json({ limit: '16kb' }),
    cookieParser(),
  );
  app.get('/api/v1/live', (req, res) => res.json({ data: { live: true } }));
  app.get('/api/v1/health', async (req, res) => {
    try {
      await db.$queryRaw`SELECT 1`;
      res.json({ data: { ready: true } });
    } catch {
      res.status(503).json({ data: { ready: false } });
    }
  });
  app.get('/api/v1/openapi.json', (req, res) => res.json(spec));
  app.use('/api/v1/auth', authRouter(limit));
  app.use('/api/v1/products', catalogRouter('product'));
  app.use('/api/v1/stock', stockRouter());
  app.use('/api/v1/categories', catalogRouter('category'));
  app.use('/api/v1/suppliers', catalogRouter('supplier'));
  app.use('/api/v1', insights);
  app.use((req, res) => res.status(404).json({ error: { code: 'NOT_FOUND' } }));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const known =
      typeof error.code === 'string' &&
      /^[A-Z_]+$/.test(error.code) &&
      [400, 401, 403, 404, 409].includes(error.status);
    const status = known
      ? error.status
      : error.type === 'entity.too.large'
        ? 413
        : error.type === 'entity.parse.failed'
          ? 400
          : 500;
    res.locals.errorCode =
      status === 500 ? 'INTERNAL_ERROR' : 'REQUEST_REJECTED';
    res.status(status).json({
      error: {
        code: known
          ? error.code
          : status === 500
            ? 'INTERNAL_ERROR'
            : 'INVALID_BODY',
      },
    });
  });
  return app;
}
