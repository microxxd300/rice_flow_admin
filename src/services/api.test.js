import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';

function jsonResponse(data, status = 200) {
  return { status, ok: status >= 200 && status < 300, json: async () => data };
}

beforeEach(() => {
  api.invalidate();
  vi.stubGlobal('localStorage', { getItem: () => 'test-token' });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api client', () => {
  it('sends the stored token as a Bearer header', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ users: 3 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.stats()).resolves.toEqual({ users: 3 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/auth\/admin-stats\/$/);
    expect(init.headers.Authorization).toBe('Bearer test-token');
  });

  it('shares one request between concurrent GETs and caches the result', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ users: 3 }));
    vi.stubGlobal('fetch', fetchMock);

    await Promise.all([api.stats(), api.stats()]);
    await api.stats();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(api.isWarm('auth/admin-stats/')).toBe(true);
  });

  it('explains a server crash that answers with an HTML page', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      status: 500, ok: false, json: async () => { throw new SyntaxError('Unexpected token <'); },
    })));

    await expect(api.stats()).rejects.toThrow('The server had a problem. Please try again.');
  });

  it('clears cached reads after a write', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ ok: true })));

    await api.stats();
    expect(api.isWarm('auth/admin-stats/')).toBe(true);

    await api.login('admin@example.com', 'secret');
    expect(api.isWarm('auth/admin-stats/')).toBe(false);
  });

  it('joins every DRF error string into one message', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(
      { email: ['Enter a valid email.'], password: ['This field is required.'] }, 400,
    )));

    await expect(api.login('bad', '')).rejects.toThrow(
      'Enter a valid email. · This field is required.',
    );
  });
});

describe('token refresh', () => {
  let store;
  let dispatchEvent;

  beforeEach(() => {
    store = { admin_token: 'old-access', admin_refresh: 'refresh-1' };
    vi.stubGlobal('localStorage', {
      getItem: (k) => store[k] ?? null,
      setItem: (k, v) => { store[k] = v; },
      removeItem: (k) => { delete store[k]; },
    });
    dispatchEvent = vi.fn();
    vi.stubGlobal('window', { dispatchEvent });
  });

  it('refreshes on 401, keeps the rotated refresh token, and retries', async () => {
    const fetchMock = vi.fn(async (url, init) => {
      if (url.endsWith('/token/refresh/')) return jsonResponse({ access: 'new-access', refresh: 'refresh-2' });
      return init.headers.Authorization === 'Bearer new-access'
        ? jsonResponse({ users: 3 })
        : jsonResponse({ detail: 'expired' }, 401);
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.stats()).resolves.toEqual({ users: 3 });
    expect(store).toMatchObject({ admin_token: 'new-access', admin_refresh: 'refresh-2' });
  });

  it('shares one refresh between parallel 401s', async () => {
    const fetchMock = vi.fn(async (url, init) => {
      if (url.endsWith('/token/refresh/')) return jsonResponse({ access: 'new-access', refresh: 'refresh-2' });
      return init.headers.Authorization === 'Bearer new-access'
        ? jsonResponse({ ok: true })
        : jsonResponse({ detail: 'expired' }, 401);
    });
    vi.stubGlobal('fetch', fetchMock);

    await Promise.all([api.stats(), api.users(), api.systemHealth()]);
    const refreshCalls = fetchMock.mock.calls.filter(([url]) => url.endsWith('/token/refresh/'));
    expect(refreshCalls).toHaveLength(1);
  });

  it('ends the session when the refresh token is rejected', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ detail: 'invalid' }, 401)));

    await expect(api.stats()).rejects.toThrow('invalid');
    expect(dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'auth:expired' }));
  });
});

describe('session without a refresh token', () => {
  it('ends the session on a 401 instead of leaving an empty dashboard', async () => {
    // Sessions saved before refresh support have only the access token
    const store = { admin_token: 'expired-access' };
    vi.stubGlobal('localStorage', {
      getItem: (k) => store[k] ?? null,
      setItem: (k, v) => { store[k] = v; },
      removeItem: (k) => { delete store[k]; },
    });
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', { dispatchEvent });
    const fetchMock = vi.fn(async () => jsonResponse({ detail: 'expired' }, 401));
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.stats()).rejects.toThrow('expired');
    expect(dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'auth:expired' }));
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/token/refresh/'))).toBe(false);
  });
});

describe('account gate and activity log', () => {
  it('announces a 403 that asks the account to change its password first', async () => {
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', { dispatchEvent });
    vi.stubGlobal('fetch', vi.fn(async () =>
      jsonResponse({ detail: 'Choose your own password first.', code: 'password_change_required' }, 403)));

    await expect(api.stats()).rejects.toThrow('Choose your own password first.');
    expect(dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'auth:gate', detail: 'password_change_required' }));
  });

  it('does not announce an ordinary 403', async () => {
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', { dispatchEvent });
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ detail: 'Admins only.' }, 403)));

    await expect(api.stats()).rejects.toThrow('Admins only.');
    expect(dispatchEvent).not.toHaveBeenCalled();
  });

  it('sends only the activity-log filters that are set', async () => {
    const fetchMock = vi.fn(async () => jsonResponse([]));
    vi.stubGlobal('fetch', fetchMock);

    await api.changes({ q: 'maria', role: 'farmer', module: '', status: 'failed', limit: 500 });

    const [url] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/activity\/changes\/\?q=maria&role=farmer&status=failed&limit=500$/);
  });
});
