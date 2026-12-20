import * as service from '../services/catalog.js';
import { listSchemas, idSchema } from '../validators/catalog.js';
import { fault } from '../utils/security.js';
function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) throw fault(400, 'INVALID_INPUT');
  return result.data;
}
export function catalogController(kind) {
  return {
    list: async (req, res) =>
      res.json(await service.list(kind, parse(listSchemas[kind], req.query))),
    get: async (req, res) =>
      res.json({
        data: await service.get(kind, parse(idSchema, req.params.id)),
      }),
    create: async (req, res) =>
      res.status(201).json({
        data: await service.mutate(kind, null, req.body, req.user.id, 'CREATE'),
      }),
    update: async (req, res) =>
      res.json({
        data: await service.mutate(
          kind,
          parse(idSchema, req.params.id),
          req.body,
          req.user.id,
          'UPDATE',
        ),
      }),
    archive: async (req, res) => {
      await service.mutate(
        kind,
        parse(idSchema, req.params.id),
        {},
        req.user.id,
        'ARCHIVE',
      );
      res.sendStatus(204);
    },
  };
}
