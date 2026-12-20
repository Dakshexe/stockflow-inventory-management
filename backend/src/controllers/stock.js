import { historySchema, stockId } from '../validators/stock.js';
import { fault } from '../utils/security.js';
import { changeStock } from '../services/stock.js';
import { detail, history } from '../repositories/stock.js';

function parse(schema, value) {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw fault(400, 'INVALID_INPUT');
  return parsed.data;
}
export const change = (type) => async (req, res) => {
  const key = parse(stockId.optional(), req.get('Idempotency-Key'));
  const { movement, replayed } = await changeStock(
    type,
    req.body,
    req.user.id,
    key,
  );
  res
    .status(replayed ? 200 : 201)
    .json({ data: { movement, quantity: movement.updatedQuantity } });
};
export async function list(req, res) {
  const query = parse(historySchema, req.query);
  const [data, total] = await history(query);
  const { page, pageSize } = query;
  res.json({
    data,
    meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  });
}
export async function get(req, res) {
  const data = await detail(parse(stockId, req.params.id));
  if (!data) throw fault(404, 'NOT_FOUND');
  res.json({ data });
}
