import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ApiError, sessionClient } from '../src/api/client.js';
const denied = () => new ApiError(401, 'INVALID_SESSION');
function mutex() {
  let tail = Promise.resolve();
  return {
    request(_name, fn) {
      const run = tail.then(fn);
      tail = run.catch(() => {});
      return run;
    },
  };
}
function deferred() {
  let resolve;
  const promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
}
beforeEach(() => localStorage.clear());
describe('session coordination', () => {
  it('restores from the cookie and obtains current user with the new memory token', async () => {
    const send = vi.fn(async (p) =>
      p === '/auth/refresh'
        ? { data: { accessToken: 'fresh' } }
        : { data: { id: 'user' } },
    );
    const c = sessionClient(send, mutex(), localStorage);
    expect(await c.restore()).toEqual({ data: { id: 'user' } });
    expect(send.mock.calls[1][1].token).toBe('fresh');
    expect(JSON.stringify(localStorage)).not.toContain('fresh');
  });
  it('shares one refresh among expired requests and retries each exactly once', async () => {
    const gate = deferred();
    const send = vi.fn(async (p, o) => {
      if (p === '/auth/refresh') {
        await gate.promise;
        return { data: { accessToken: 'new' } };
      }
      if (o.token !== 'new') throw denied();
      return p;
    });
    const c = sessionClient(send, mutex(), localStorage);
    const pending = Promise.all(['/a', '/b', '/c'].map((p) => c.request(p)));
    await vi.waitFor(() =>
      expect(
        send.mock.calls.filter(([p]) => p === '/auth/refresh'),
      ).toHaveLength(1),
    );
    gate.resolve();
    expect(await pending).toEqual(['/a', '/b', '/c']);
    expect(send).toHaveBeenCalledTimes(7);
  });
  it('does not refresh a forbidden response', async () => {
    const send = vi.fn().mockRejectedValue(new ApiError(403, 'FORBIDDEN'));
    await expect(
      sessionClient(send, mutex(), localStorage).request('/stock/in'),
    ).rejects.toMatchObject({ status: 403 });
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('clears the session when refresh fails without a recursive retry', async () => {
    const send = vi.fn().mockRejectedValue(denied()),
      clear = vi.fn();
    const c = sessionClient(send, mutex(), localStorage, clear);
    await expect(c.request('/x')).rejects.toThrow();
    expect(send).toHaveBeenCalledTimes(2);
    expect(clear).toHaveBeenCalledTimes(1);
  });
  it('ignores a late refresh after logout and serializes cookie clearing', async () => {
    const gate = deferred();
    const send = vi.fn(async (p) => {
      if (p === '/auth/refresh') {
        await gate.promise;
        return { data: { accessToken: 'late' } };
      }
    });
    const c = sessionClient(send, mutex(), localStorage);
    const pending = c.restore().catch((e) => e);
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    const out = c.logout();
    gate.resolve();
    expect(await pending).toMatchObject({ status: 401 });
    await out;
    expect(send.mock.calls.map(([p]) => p)).toEqual([
      '/auth/refresh',
      '/auth/logout',
    ]);
  });
  it('two tab clients acquire the same cookie lock before reading the rotating cookie', async () => {
    const locks = mutex(),
      seen = [];
    let cookie = 0;
    const gate = deferred();
    const send = async (p) => {
      if (p === '/auth/refresh') {
        seen.push(cookie);
        await gate.promise;
        return { data: { accessToken: String(++cookie) } };
      }
      return { data: {} };
    };
    const clients = [1, 2].map(() => sessionClient(send, locks, localStorage));
    const pending = Promise.all(clients.map((c) => c.restore()));
    await vi.waitFor(() => expect(seen).toEqual([0]));
    gate.resolve();
    await pending;
    expect(seen).toEqual([0, 1]);
  });
  it('fails closed for automatic refresh without Web Locks', async () => {
    const send = vi.fn();
    await expect(
      sessionClient(send, undefined, localStorage).restore(),
    ).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  });
});
