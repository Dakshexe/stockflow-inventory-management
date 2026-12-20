import { api } from './client.js';
import { resource } from './resource.js';
const ledger = resource('/stock/movements');
export const stock = {
  list: ledger.list,
  get: ledger.get,
  submit: ({ type, key, body }) =>
    api('/stock/' + type, {
      method: 'POST',
      headers: { 'Idempotency-Key': key },
      body,
    }),
};
