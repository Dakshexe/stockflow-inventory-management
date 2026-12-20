import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { auth } from '../config/auth.js';
import { fault } from '../utils/security.js';
import { authenticate, validate } from '../middleware/auth.js';
import { registerSchema, loginSchema } from '../validators/auth.js';
import * as controller from '../controllers/auth.js';
export function authRouter(limit = 60) {
  const router = Router();
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (
      req.method === 'POST' &&
      (req.get('Origin') !== auth.origin ||
        req.get('X-StockFlow-Request') !== '1')
    )
      throw fault(403, 'ORIGIN_DENIED');
    next();
  });
  router.use(
    rateLimit({
      windowMs: 60000,
      limit,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: { code: 'RATE_LIMITED' } },
    }),
  );
  router.post('/register', validate(registerSchema), controller.register);
  router.post('/login', validate(loginSchema), controller.login);
  router.post('/refresh', controller.refresh);
  router.post('/logout', controller.logout);
  router.get('/me', authenticate, controller.me);
  return router;
}
