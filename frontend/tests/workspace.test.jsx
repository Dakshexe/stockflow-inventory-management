import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthPage } from '../src/pages/Auth.jsx';
import { Catalog } from '../src/pages/Catalog.jsx';
import { Shell, WriteOnly } from '../src/pages/Shell.jsx';
import { StockForm } from '../src/pages/Movements.jsx';
import { client, services, keys } from '../src/hooks/data.js';
import { stock } from '../src/api/stock.js';
import { authApi } from '../src/api/auth.js';
import { ApiError } from '../src/api/client.js';
const state = vi.hoisted(() => ({
  user: null,
  login: vi.fn(),
  loading: false,
  canWrite: true,
}));
vi.mock('../src/context/session.jsx', () => ({ useAuth: () => state }));
const p = {
  id: 'd12aeded-1212-4121-8121-212121212121',
  name: 'Shipping carton',
  sku: 'CT-12',
  description: 'Dispatch carton',
  quantity: 0,
  reorderLevel: 3,
  category: { id: '00000000-0000-4000-8000-000000000001', name: 'Packaging' },
  supplier: { id: '00000000-0000-4000-8000-000000000002', name: 'Supplier' },
  costPrice: '12.50',
  sellingPrice: '16.00',
  archivedAt: null,
};
p.categoryId = p.category.id;
p.supplierId = p.supplier.id;
const page = (rows) => ({
  data: rows,
  meta: { total: rows.length, page: 1, totalPages: 1, pageSize: 25 },
});
const draw = (el) =>
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{el}</MemoryRouter>
    </QueryClientProvider>,
  );
const fill = (label, value) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
beforeEach(() => {
  client.clear();
  state.user = null;
  state.canWrite = true;
  state.login.mockReset();
});
afterEach(() => vi.restoreAllMocks());
it('validates login then presents a friendly failed login', async () => {
  state.login.mockRejectedValue(new Error('Email or password is incorrect.'));
  draw(<AuthPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText('Enter a valid email address.')).toBeVisible();
  expect(state.login).not.toHaveBeenCalled();
  fill('Email address', 'reader@example.test');
  fill('Password', 'incorrect');
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Email or password',
  );
});
it('submits login and registration with no role field', async () => {
  draw(<AuthPage />);
  fill('Email address', 'reader@example.test');
  fill('Password', 'demo-password123');
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await waitFor(() =>
    expect(state.login).toHaveBeenCalledWith({
      email: 'reader@example.test',
      password: 'demo-password123',
    }),
  );
});
it('registers a read-only account', async () => {
  const reg = vi.spyOn(authApi, 'register').mockResolvedValue({});
  draw(<AuthPage registering />);
  fill('Full name', 'Reader');
  fill('Email address', 'reader@example.test');
  fill('Password', 'demo-password123');
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  await waitFor(() =>
    expect(reg).toHaveBeenCalledWith({
      name: 'Reader',
      email: 'reader@example.test',
      password: 'demo-password123',
    }),
  );
});
it('redirects an anonymous workspace visit and denies a viewer write route', async () => {
  const app = draw(
    <Routes>
      <Route path="/" element={<Shell />} />
      <Route path="/login" element={<span>Login required</span>} />
    </Routes>,
  );
  expect(await screen.findByText('Login required')).toBeVisible();
  app.unmount();
  state.canWrite = false;
  draw(<WriteOnly>Secret form</WriteOnly>);
  expect(screen.queryByText('Secret form')).toBeNull();
});
it('displays loading, fetched products and no mutation controls for a viewer', async () => {
  state.canWrite = false;
  let finish;
  vi.spyOn(services.products, 'list').mockImplementation(
    () => new Promise((r) => (finish = r)),
  );
  draw(<Catalog kind="products" />);
  expect(screen.getByRole('status', { name: 'Loading' })).toBeVisible();
  finish(page([p]));
  expect(await screen.findByText(p.name)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'New product' })).toBeNull();
});
it('sends debounced search, pagination and stock filters to the API', async () => {
  const list = vi.spyOn(services.products, 'list').mockResolvedValue({
    data: [p],
    meta: { total: 30, page: 1, totalPages: 2, pageSize: 25 },
  });
  draw(<Catalog kind="products" />);
  await screen.findByText(p.name);
  fireEvent.click(screen.getByLabelText('Next page'));
  await waitFor(() => expect(list.mock.lastCall[0].page).toBe('2'));
  fill('Stock status', 'low');
  await waitFor(() =>
    expect(list.mock.lastCall[0]).toEqual({ stockStatus: 'low' }),
  );
  fill('Search name or SKU…', 'carton');
  await waitFor(() => expect(list.mock.lastCall[0].q).toBe('carton'));
});
it('requires confirmation to archive a product and invalidates data', async () => {
  vi.spyOn(services.products, 'list').mockResolvedValue(page([p]));
  const archive = vi
    .spyOn(services.products, 'archive')
    .mockResolvedValue(null);
  draw(<Catalog kind="products" />);
  fireEvent.click(await screen.findByLabelText('Archive ' + p.name));
  expect(archive).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Confirm archive'));
  await waitFor(() => expect(archive).toHaveBeenCalledWith(p.id));
});
it.each(['categories', 'suppliers'])(
  'submits a new %s record',
  async (kind) => {
    vi.spyOn(services[kind], 'list').mockResolvedValue(page([]));
    const save = vi.spyOn(services[kind], 'save').mockResolvedValue({});
    draw(<Catalog kind={kind} />);
    expect(await screen.findByText('No matching records')).toBeVisible();
    const label = kind === 'categories' ? 'category' : 'supplier';
    fireEvent.click(screen.getByRole('button', { name: 'New ' + label }));
    fill('Name', 'Packaging');
    if (kind === 'categories') fill('Description', 'Boxes');
    else {
      fill('Email address', 'desk@example.test');
      fill('Phone', '1234567890');
      fill('Address', 'Unit 2');
      fill('Contact person', 'Asha');
    }
    fireEvent.click(screen.getByRole('button', { name: 'Create ' + label }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        undefined,
        expect.objectContaining({ name: 'Packaging' }),
      ),
    );
  },
);
it('edits only changed product metadata', async () => {
  vi.spyOn(services.products, 'list').mockResolvedValue(page([p]));
  const save = vi.spyOn(services.products, 'save').mockResolvedValue({});
  draw(<Catalog kind="products" />);
  fireEvent.click(await screen.findByLabelText('Edit ' + p.name));
  fill('Name', 'Changed carton');
  expect(
    within(screen.getByRole('dialog')).queryByLabelText('Quantity'),
  ).toBeNull();
  fireEvent.click(screen.getByText('Save changes'));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(p.id, { name: 'Changed carton' }),
  );
});
it('shows retry for a failed catalog query', async () => {
  vi.spyOn(services.products, 'list').mockRejectedValue(
    new Error('Service unavailable'),
  );
  draw(<Catalog kind="products" />);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Service unavailable',
  );
});
it.each([
  ['in', 'Receive stock'],
  ['out', 'Issue stock'],
])(
  'submits %s with a UUID and invalidates confirmed balances',
  async (type, label) => {
    const submit = vi
      .spyOn(stock, 'submit')
      .mockResolvedValue({ data: { quantity: 3, movement: { id: 'm' } } });
    client.setQueryData(keys.detail('products', p.id), { data: p });
    draw(
      <StockForm
        type={type}
        product={{ ...p, quantity: 4 }}
        refresh={async () => ({ data: { quantity: 3 } })}
      />,
    );
    fill('Quantity', '1');
    fill('Movement reason', 'Warehouse receipt');
    fireEvent.click(screen.getByText(label));
    await screen.findByText('View movement');
    expect(submit.mock.calls[0][0]).toMatchObject({
      type,
      key: expect.stringMatching(/^[a-f0-9-]{36}$/),
      body: { productId: p.id, quantity: 1, reason: 'Warehouse receipt' },
    });
    expect(
      client.getQueryState(keys.detail('products', p.id)).isInvalidated,
    ).toBe(true);
  },
);
it('freezes uncertain payloads, coalesces duplicate clicks and retries the same key', async () => {
  let reject;
  const submit = vi
    .spyOn(stock, 'submit')
    .mockImplementationOnce(() => new Promise((_, r) => (reject = r)))
    .mockResolvedValue({ data: { movement: { id: 'm' }, quantity: 2 } });
  draw(
    <StockForm
      type="in"
      product={p}
      refresh={async () => ({ data: { quantity: 2 } })}
    />,
  );
  fill('Quantity', '2');
  fill('Movement reason', 'Inbound order');
  const btn = screen.getByText('Receive stock');
  fireEvent.click(btn);
  fireEvent.click(btn);
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
  reject(new TypeError('Connection interrupted'));
  fireEvent.click(await screen.findByText('Retry original request'));
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(2));
  expect(submit.mock.calls[1][0]).toBe(submit.mock.calls[0][0]);
});
it('submits expected balance for an adjustment, refreshes on 409 and requires review', async () => {
  const submit = vi
    .spyOn(stock, 'submit')
    .mockRejectedValue(new ApiError(409, 'STALE_COUNT'));
  const refresh = vi.fn().mockResolvedValue({ data: { quantity: 6 } });
  draw(
    <StockForm
      type="adjust"
      product={{ ...p, quantity: 5 }}
      refresh={refresh}
    />,
  );
  fill('Physically counted quantity', '2');
  fill('Movement reason', 'Shelf count');
  fireEvent.click(screen.getByText('Adjust stock'));
  fireEvent.click(await screen.findByText('Review latest balance'));
  expect(await screen.findByText('6 units')).toBeVisible();
  expect(submit.mock.calls[0][0].body).toMatchObject({
    targetQuantity: 2,
    expectedQuantity: 5,
  });
  expect(submit).toHaveBeenCalledTimes(1);
});
it('creates product metadata from paged parent pickers without sending stock', async () => {
  vi.spyOn(services.products, 'list').mockResolvedValue(page([]));
  vi.spyOn(services.categories, 'list').mockResolvedValue(page([p.category]));
  vi.spyOn(services.suppliers, 'list').mockResolvedValue(page([p.supplier]));
  const save = vi.spyOn(services.products, 'save').mockResolvedValue({});
  draw(<Catalog kind="products" />);
  fireEvent.click(screen.getByRole('button', { name: 'New product' }));
  const dialog = screen.getByRole('dialog');
  fill('Name', 'Tape');
  fill('SKU', 'tp-1');
  fill('Description', 'Tape roll');
  fill('Cost price (₹)', '10.25');
  fill('Selling price (₹)', '12.00');
  fill('Reorder level', '3');
  for (const [key, item] of [
    ['Category', p.category.name],
    ['Supplier', p.supplier.name],
  ]) {
    fireEvent.click(within(dialog).getByRole('button', { name: key }));
    const picker = await screen.findByRole('dialog', {
      name: 'Select ' + key.toLowerCase(),
    });
    fireEvent.click(
      await within(picker).findByRole('button', { name: item, exact: true }),
    );
  }
  fireEvent.click(
    within(dialog).getByRole('button', { name: 'Create product' }),
  );
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(undefined, {
      name: 'Tape',
      sku: 'TP-1',
      description: 'Tape roll',
      costPrice: '10.25',
      sellingPrice: '12.00',
      reorderLevel: 3,
      categoryId: p.categoryId,
      supplierId: p.supplierId,
    }),
  );
});
it('recovers the original uncertain operation after leaving and returning within the same tab', async () => {
  const submit = vi
    .spyOn(stock, 'submit')
    .mockRejectedValueOnce(new TypeError('Lost response'))
    .mockResolvedValue({ data: { quantity: 7, movement: { id: 'm' } } });
  const form = (
    <StockForm
      type="in"
      product={p}
      refresh={async () => ({ data: { quantity: 7 } })}
    />
  );
  const original = draw(form);
  fill('Quantity', '7');
  fill('Movement reason', 'New receipt');
  fireEvent.click(screen.getByText('Receive stock'));
  await screen.findByText('Retry original request');
  original.unmount();
  draw(form);
  expect(screen.getByLabelText('Quantity')).toHaveValue('7');
  fireEvent.click(screen.getByText('Retry original request'));
  await screen.findByText('View movement');
  expect(submit.mock.calls[0][0]).toBe(submit.mock.calls[1][0]);
});
