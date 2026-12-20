import { it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import { RenderBoundary } from '../src/components/RenderBoundary.jsx';
import { transport, session } from '../src/api/client.js';
import { SessionProvider, useAuth } from '../src/context/session.jsx';
import { client } from '../src/hooks/data.js';
import { authApi } from '../src/api/auth.js';
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  client.clear();
});
it('contains a rendering failure and offers a navigation recovery', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  function Broken() {
    throw Error('render failure');
  }
  render(
    <RenderBoundary>
      <Broken />
    </RenderBoundary>,
  );
  expect(screen.getByRole('alert')).toBeVisible();
  expect(screen.getByRole('link')).toHaveAttribute('href', '/');
});
it('rejects invalid JSON and a malformed success envelope without displaying the body', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response('unexpected html'))
    .mockResolvedValueOnce(Response.json({}));
  vi.stubGlobal('fetch', fetch);
  for (let i = 0; i < 2; i++)
    await expect(transport('/products')).rejects.toThrow('Unexpected response');
});
it('combines the query cancellation signal with the request deadline', async () => {
  const controller = new AbortController();
  const timeout = new AbortController();
  vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeout.signal);
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (_, options) =>
        new Promise((resolve, reject) =>
          options.signal.addEventListener('abort', () =>
            reject(options.signal.reason),
          ),
        ),
    ),
  );
  const waiting = transport('/reports/valuation', {
    signal: controller.signal,
  });
  timeout.abort(new Error('Deadline reached'));
  await expect(waiting).rejects.toThrow('Deadline reached');
});
it('clears cached account data on cross-tab logout and ignores a late restoration', async () => {
  let finish;
  vi.spyOn(authApi, 'restore')
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce({ data: { name: 'Second account' } });
  function Identity() {
    const { user, loading } = useAuth();
    return <p>{loading ? 'Restoring' : user?.name || 'Signed out'}</p>;
  }
  render(
    <SessionProvider>
      <Identity />
    </SessionProvider>,
  );
  expect(screen.getByText('Restoring')).toBeVisible();
  client.setQueryData(['users'], ['private']);
  function publish(value) {
    localStorage.setItem('stockflow.session', value);
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'stockflow.session',
        newValue: value,
      }),
    );
  }
  await act(async () => {
    publish('out:fixture');
    finish({ data: { name: 'Old account' } });
  });
  expect(screen.getByText('Signed out')).toBeVisible();
  expect(client.getQueryData(['users'])).toBeUndefined();
  await act(async () => publish('in:second'));
  await waitFor(() => expect(screen.getByText('Second account')).toBeVisible());
  expect(typeof session.restore).toBe('function');
});
