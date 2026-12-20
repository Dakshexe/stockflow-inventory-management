const base = (import.meta.env.VITE_API_BASE || '/api/v1').replace(/\/$/, '');
const messages = {
  SELF_CHANGE: 'Another active administrator must change your account.',
  LAST_ADMIN: 'At least one active administrator is required.',
  EXPORT_LIMIT:
    'The export exceeds 5,000 rows. Narrow the filters and try again.',
  INVALID_CREDENTIALS: 'Email or password is incorrect.',
  EMAIL_IN_USE: 'This email is already registered.',
  INSUFFICIENT_STOCK: 'There is not enough stock available.',
  STALE_COUNT: 'The balance changed since you reviewed it.',
  UNCHANGED_COUNT: 'The counted quantity already matches the current balance.',
  PRODUCT_ARCHIVED: 'This product has been archived.',
  PRODUCT_HAS_STOCK: 'Issue or reconcile the remaining stock before archiving.',
  ACTIVE_PRODUCT_REFERENCE: 'Active products still reference this record.',
  DUPLICATE_SKU: 'This SKU is already in use.',
  DUPLICATE_NAME: 'This name is already in use.',
  IDEMPOTENCY_CONFLICT:
    'This operation key was used for different input. Inspect movement history.',
  FORBIDDEN: 'Your role does not have access to this action.',
  RATE_LIMITED: 'Too many requests. Please try again shortly.',
  INVALID_INPUT: 'Check the submitted values.',
  INVALID_SESSION: 'Your session has expired. Sign in again.',
};
export class ApiError extends Error {
  constructor(status, code) {
    super(
      messages[code] ??
        (code ?? 'Request failed').toLowerCase().replaceAll('_', ' '),
    );
    this.status = status;
    this.code = code;
  }
}
export async function transport(
  path,
  { body, token, headers, method = 'GET', signal } = {},
) {
  const res = await fetch(base + path, {
    method,
    signal: path.startsWith('/auth/')
      ? signal
      : AbortSignal.any([
          ...(signal ? [signal] : []),
          AbortSignal.timeout(30000),
        ]),
    credentials: 'include',
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(method !== 'GET' ? { 'X-StockFlow-Request': '1' } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  if (res.ok && res.headers.get('content-type')?.startsWith('text/csv'))
    return res.blob();
  let data;
  try {
    data = await res.json();
  } catch {
    if (!res.ok) throw new ApiError(res.status, 'REQUEST_FAILED');
    throw new Error('Unexpected response from StockFlow.');
  }
  if (!res.ok)
    throw new ApiError(
      res.status,
      typeof data?.error?.code === 'string'
        ? data.error.code
        : 'REQUEST_FAILED',
    );
  if (!data || !Object.hasOwn(data, 'data'))
    throw new Error('Unexpected response from StockFlow.');
  return data;
}
/** One flight per tab. The origin-wide lock surrounds the HTTP exchange, including cookie receipt. */
export function sessionClient(send, locks, store, notify = () => {}) {
  const marker = 'stockflow.session';
  let owner = null,
    token = null,
    epoch = 0,
    flight = null,
    disabled = false;
  const revision = () => store.getItem(marker);
  const lock = (fn) => (locks ? locks.request('stockflow.cookie', fn) : fn());
  function reset() {
    epoch++;
    token = null;
    flight = null;
    disabled = true;
    notify();
  }
  function publish(state) {
    store.setItem(marker, state + ':' + crypto.randomUUID());
  }
  async function refresh() {
    if (disabled || !locks || revision()?.startsWith('out:')) {
      if (!disabled) reset();
      throw new ApiError(401, 'INVALID_SESSION');
    }
    if (flight) return flight;
    const e = epoch,
      rev = revision();
    const valid = () => epoch === e && revision() === rev;
    const current = lock(async () => {
      if (!valid()) throw new ApiError(401, 'INVALID_SESSION');
      const r = await send('/auth/refresh', { method: 'POST' });
      if (!valid()) throw new ApiError(401, 'INVALID_SESSION');
      owner = revision();
      token = r.data.accessToken;
      return token;
    });
    flight = current;
    try {
      return await current;
    } catch (err) {
      if (valid()) reset();
      throw err;
    } finally {
      if (flight === current) flight = null;
    }
  }
  return {
    async login(body) {
      reset();
      disabled = false;
      const e = epoch,
        rev = revision();
      await lock(async () => {
        if (e !== epoch || revision() !== rev)
          throw new ApiError(401, 'INVALID_SESSION');
        const r = await send('/auth/login', { method: 'POST', body });
        if (e !== epoch || revision() !== rev)
          throw new ApiError(401, 'INVALID_SESSION');
        publish('in');
        owner = revision();
        token = r.data.accessToken;
      });
    },
    async logout() {
      reset();
      publish('out');
      await lock(async () => {
        await send('/auth/logout', { method: 'POST' });
        publish('out');
      });
    },
    external() {
      reset();
      disabled = revision()?.startsWith('out:') ?? false;
    },
    async restore() {
      await refresh();
      return this.request('/auth/me');
    },
    async request(path, options = {}) {
      if (token && owner !== revision()) {
        reset();
        throw new ApiError(401, 'INVALID_SESSION');
      }
      const old = token,
        e = epoch,
        rev = revision();
      const assertCurrent = () => {
        if (e !== epoch || rev !== revision())
          throw new ApiError(401, 'INVALID_SESSION');
      };
      try {
        const r = await send(path, { ...options, token: old });
        assertCurrent();
        return r;
      } catch (err) {
        assertCurrent();
        if (err.status !== 401 || disabled) throw err;
      }
      if (token === old) await refresh();
      assertCurrent();
      try {
        const r = await send(path, { ...options, token });
        assertCurrent();
        return r;
      } catch (err) {
        if (err.status === 401 && epoch === e) reset();
        throw err;
      }
    },
  };
}
const listeners = new Set();
export const onSessionReset = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const session = sessionClient(
  transport,
  navigator.locks,
  localStorage,
  () => listeners.forEach((fn) => fn()),
);
export const api = (...args) => session.request(...args);
