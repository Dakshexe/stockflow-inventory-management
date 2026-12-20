import { QueryClient, useQuery } from '@tanstack/react-query';
import { products } from '../api/products.js';
import { categories } from '../api/categories.js';
import { suppliers } from '../api/suppliers.js';
import { stock } from '../api/stock.js';
import { readInsights } from '../api/insights.js';
export function useInsights(path, params = {}) {
  return useQuery({
    queryKey: keys.list(path.split('/')[0], { path, ...params }),
    queryFn: ({ signal }) => readInsights(path, params, signal),
  });
}
export const services = { products, categories, suppliers, movements: stock };
export const keys = {
  list: (kind, params) => [kind, 'list', params],
  detail: (kind, id) => [kind, 'detail', id],
};
export const client = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 20000, retry: false },
    mutations: { retry: false },
  },
});
export function useList(kind, params) {
  return useQuery({
    queryKey: keys.list(kind, params),
    queryFn: ({ signal }) => services[kind].list(params, signal),
  });
}
export function useDetail(kind, id) {
  return useQuery({
    queryKey: keys.detail(kind, id),
    enabled: !!id,
    queryFn: ({ signal }) => services[kind].get(id, signal),
    select: (r) => r.data,
  });
}
export function invalidate() {
  return Promise.all(
    [
      ...Object.keys(services),
      'dashboard',
      'reports',
      'audit-logs',
      'users',
    ].map((kind) => client.invalidateQueries({ queryKey: [kind] })),
  );
}
