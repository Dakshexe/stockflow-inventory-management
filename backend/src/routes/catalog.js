import { Router } from 'express';
import { authenticate, authorize, validate } from '../middleware/auth.js';
import { createSchemas, patchSchemas } from '../validators/catalog.js';
import { catalogController } from '../controllers/catalog.js';
export function catalogRouter(kind) {
  const router = Router(),
    controller = catalogController(kind);
  router.use(authenticate);
  router.get('/', authorize('read'), controller.list);
  router.get('/:id', authorize('read'), controller.get);
  router.post(
    '/',
    authorize('catalog'),
    validate(createSchemas[kind]),
    controller.create,
  );
  router.patch(
    '/:id',
    authorize('catalog'),
    validate(patchSchemas[kind]),
    controller.update,
  );
  router.delete('/:id', authorize('catalog'), controller.archive);
  return router;
}
