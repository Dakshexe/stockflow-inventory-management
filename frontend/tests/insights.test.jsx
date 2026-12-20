import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import Dashboard from '../src/pages/Dashboard.jsx';
import Reports from '../src/pages/Reports.jsx';
import Administration from '../src/pages/Administration.jsx';
import { AdminOnly, Shell } from '../src/pages/Shell.jsx';
import { client, invalidate, keys } from '../src/hooks/data.js';
import * as service from '../src/api/insights.js';
import * as http from '../src/api/client.js';
const state = vi.hoisted(() => ({
  user: { id: 'actor', name: 'Admin', role: 'ADMIN' },
  canWrite: true,
}));
vi.mock('../src/context/session.jsx', () => ({ useAuth: () => state }));
vi.mock('recharts', async (importActual) => ({
  ...(await importActual()),
  ResponsiveContainer: () => null,
}));
const current = {
  products: 12,
  units: 432,
  valuation: '95.42',
  low: 2,
  healthy: 9,
  unavailable: 1,
  categories: 1,
  suppliers: 2,
};
const meta = { page: 1, pageSize: 25, total: 0, totalPages: 0 };
const account = {
  id: 'target',
  name: 'Lee',
  email: 'lee@example.test',
  role: 'VIEWER',
  active: true,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
};
function show(element, path = '/', route = '/') {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={route} element={element} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  client.clear();
  state.user.role = 'ADMIN';
});
afterEach(() => vi.restoreAllMocks());
it('renders database metrics, accessible empty trend and requests the selected period', async () => {
  const read = vi.spyOn(service, 'readInsights').mockResolvedValue({
    data: { current, trend: [], recent: [], distribution: [] },
  });
  show(<Dashboard />);
  expect(await screen.findByText('432')).toBeVisible();
  expect(screen.getByText('No movements in this date range')).toBeVisible();
  fireEvent.change(screen.getByLabelText('Movement period'), {
    target: { value: '7' },
  });
  await waitFor(() =>
    expect(read).toHaveBeenCalledWith(
      'dashboard/stats',
      { range: '7' },
      expect.anything(),
    ),
  );
});
it('handles dashboard loading and errors', async () => {
  let reject;
  vi.spyOn(service, 'readInsights').mockImplementation(
    () =>
      new Promise((_, r) => {
        reject = r;
      }),
  );
  show(<Dashboard />);
  expect(screen.getByLabelText('Loading')).toBeVisible();
  reject(Error('Dashboard unavailable'));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Dashboard unavailable',
  );
});
it('marks dashboard, reports, audit and user queries stale after writes', async () => {
  for (const kind of ['dashboard', 'reports', 'audit-logs', 'users'])
    client.setQueryData(keys.list(kind, {}), {});
  await invalidate();
  for (const kind of ['dashboard', 'reports', 'audit-logs', 'users'])
    expect(client.getQueryState(keys.list(kind, {})).isInvalidated).toBe(true);
});
it('exports selected report filters and shows a download error', async () => {
  vi.spyOn(service, 'readInsights').mockResolvedValue({
    data: [],
    meta,
    summary: { total: 0, valuation: '0.00' },
  });
  const dl = vi
    .spyOn(service, 'downloadReport')
    .mockRejectedValue(Error('Narrow your filters'));
  show(<Reports />);
  fireEvent.change(screen.getByLabelText('Report'), {
    target: { value: 'movements' },
  });
  fireEvent.change(screen.getByLabelText('Movement type'), {
    target: { value: 'OUT' },
  });
  await waitFor(() => expect(screen.getByText('Download CSV')).toBeEnabled());
  fireEvent.click(screen.getByText('Download CSV'));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Narrow your filters',
  );
  expect(dl).toHaveBeenCalledWith('movements', { type: 'OUT' });
});
it('downloads a Blob with the session client and releases the URL', async () => {
  const fetch = vi.spyOn(http, 'api').mockResolvedValue(new Blob(['CSV']));
  const create = vi
    .spyOn(URL, 'createObjectURL')
    .mockReturnValue('blob:fixture');
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => {});
  await service.downloadReport('valuation', { q: 'sample' });
  expect(fetch.mock.calls[0][0]).toBe(
    '/reports/export?q=sample&kind=valuation',
  );
  expect(create).toHaveBeenCalled();
  expect(click).toHaveBeenCalled();
  await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:fixture'), {
    timeout: 2000,
  });
});
it.each(['VIEWER', 'MANAGER'])(
  'hides admin links and denies a direct admin route for %s',
  (role) => {
    state.user.role = role;
    show(<Shell />);
    expect(screen.queryByRole('link', { name: 'User management' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Audit logs' })).toBeNull();
    show(<AdminOnly>private</AdminOnly>);
    expect(screen.getByText('Access restricted')).toBeVisible();
  },
);
it('applies the audit action filter on the server', async () => {
  const read = vi
    .spyOn(service, 'readInsights')
    .mockResolvedValue({ data: [], meta });
  show(<Administration />);
  fireEvent.change(screen.getByLabelText('Action'), {
    target: { value: 'LOGIN' },
  });
  await waitFor(() =>
    expect(read).toHaveBeenCalledWith(
      'audit-logs',
      { action: 'LOGIN' },
      expect.anything(),
    ),
  );
});
it.each([
  ['Change role', 'role', 'MANAGER'],
  ['Deactivate account', 'active', false],
])(
  'requires confirmation for %s and surfaces conflicts',
  async (label, field, value) => {
    vi.spyOn(service, 'readInsights').mockResolvedValue({ data: account });
    const edit = vi
      .spyOn(service, 'editUser')
      .mockRejectedValue(
        Error('At least one active administrator is required.'),
      );
    show(<Administration users />, '/users/target', '/users/:id');
    fireEvent.click(await screen.findByText(label));
    const modal = within(screen.getByRole('dialog'));
    if (field === 'role')
      fireEvent.change(modal.getByLabelText('New role'), { target: { value } });
    expect(edit).not.toHaveBeenCalled();
    fireEvent.click(modal.getByText('Confirm change'));
    expect(await modal.findByRole('alert')).toHaveTextContent(
      'active administrator',
    );
    expect(edit).toHaveBeenCalledWith('target', field, value);
  },
);
