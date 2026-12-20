import { api } from './client.js';
export function resource(path) {
  return {
    list: (params, signal) =>
      api(path + '?' + new URLSearchParams(params), { signal }),
    get: (id, signal) => api(path + '/' + id, { signal }),
    save: (id, body) =>
      api(id ? path + '/' + id : path, { method: id ? 'PATCH' : 'POST', body }),
    archive: (id) => api(path + '/' + id, { method: 'DELETE' }),
  };
}
