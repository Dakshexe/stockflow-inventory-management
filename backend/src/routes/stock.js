import { Router } from 'express';
import { authenticate, authorize, validate } from '../middleware/auth.js';
import { changeSchema, adjustSchema } from '../validators/stock.js';
import * as controller from '../controllers/stock.js';
export function stockRouter() {
  const router = Router();
  router.use(authenticate);
  router.post(
    '/in',
    authorize('stock'),
    validate(changeSchema),
    controller.change('IN'),
  );
  router.post(
    '/out',
    authorize('stock'),
    validate(changeSchema),
    controller.change('OUT'),
  );
  router.post(
    '/adjust',
    authorize('stock'),
    validate(adjustSchema),
    controller.change('ADJUSTMENT'),
  );
  router.get('/movements', authorize('read'), controller.list);
  router.get('/movements/:id', authorize('read'), controller.get);
  return router;
}
