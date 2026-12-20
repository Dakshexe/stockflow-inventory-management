import { api } from './client.js';
export const readInsights = (path, params, signal) =>
  api('/' + path + '?' + new URLSearchParams(params), { signal });
export async function downloadReport(kind, params) {
  const blob = await readInsights('reports/export', { ...params, kind });
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'stockflow-' + kind + '.csv';
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
export const editUser = (id, field, value) =>
  api('/users/' + id + '/' + (field === 'active' ? 'status' : 'role'), {
    method: 'PATCH',
    body: { [field]: value },
  });
