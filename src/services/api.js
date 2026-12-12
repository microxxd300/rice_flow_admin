// Docker/production builds use the same-origin /api path that nginx proxies to Django.
// Local `npm run dev` keeps calling the Django dev server directly.
const BASE = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:8000/api' : '/api');

function getToken() {
  return localStorage.getItem('admin_token');
}

/* ── Token refresh ────────────────────────────────────────────────────────
   Access tokens are short-lived. On a 401, trade the refresh token for a new
   pair and retry the request once. The server rotates refresh tokens and
   rejects a used one, so concurrent 401s share a single refresh. If there is
   no refresh token (sessions saved before refresh support) or the refresh
   fails, the session is over: AuthContext hears 'auth:expired' and shows the
   login page.                                                              */
let refreshing = null;

function refreshAccessToken() {
  if (!refreshing) {
    refreshing = (async () => {
      const refresh = localStorage.getItem('admin_refresh');
      if (!refresh) return null;
      const res = await fetch(`${BASE}/token/refresh/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      localStorage.setItem('admin_token', data.access);
      if (data.refresh) localStorage.setItem('admin_refresh', data.refresh);
      return data.access;
    })().catch(() => null).finally(() => { refreshing = null; });
  }
  return refreshing;
}

async function authorizedFetch(url, init) {
  const send = () => {
    const headers = { ...init.headers };
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return fetch(url, { ...init, headers });
  };
  let res = await send();
  if (res.status === 401 && getToken()) {
    if (await refreshAccessToken()) res = await send();
    else window.dispatchEvent(new Event('auth:expired'));
  }
  return res;
}

/* ── GET cache ────────────────────────────────────────────────────────────
   Every page refetched on mount, so navigating away and back meant another
   full round trip to the API (and on to the database) before the skeleton
   cleared. GETs are now cached briefly and served from memory on revisit,
   which is what makes page-to-page navigation feel instant.

   - Only GETs are cached, for TTL_MS.
   - Any write clears the cache, so a mutation is never followed by a stale
     read.
   - Concurrent GETs for the same path share one request instead of two.
   - api.invalidate() lets an explicit Refresh force real network I/O.        */
const TTL_MS = 60_000;
const cache = new Map();     // path -> { data, ts }
const inflight = new Map();  // path -> Promise
let warmed = false;

const CHANGES_PREVIEW = 'activity/changes/?limit=5';   // the Dashboard card

/* "?a=1&b=2" from the set values only ("" when none are set). */
function query(params) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== '')).toString();
  return qs ? `?${qs}` : '';
}

function cacheClear() {
  cache.clear();
  inflight.clear();
  warmed = false;
}

function fire(method, path, body) {
  return (async () => {
    const res = await authorizedFetch(`${BASE}/${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await handleResponse(res);
    if (method === 'GET') cache.set(path, { data, ts: Date.now() });
    else cacheClear();          // a write invalidates every cached read
    return data;
  })();
}

async function request(method, path, body = null, opts = {}) {
  const isGet = method === 'GET';
  if (!isGet) return fire(method, path, body);

  if (!opts.fresh) {
    const hit = cache.get(path);
    if (hit) {
      // Stale-while-revalidate: hand back what we have straight away so the
      // page never shows a skeleton on a revisit, and quietly refresh in the
      // background once the entry is older than TTL_MS.
      if (Date.now() - hit.ts >= TTL_MS && !inflight.has(path)) {
        const bg = fire('GET', path).catch(() => {});
        inflight.set(path, bg);
        bg.finally(() => inflight.delete(path));
      }
      return hit.data;
    }
    const pending = inflight.get(path);
    if (pending) return pending;
  }

  const run = fire('GET', path, body);
  inflight.set(path, run);
  // The caller handles errors on `run`; the catch only stops this cleanup chain
  // from reporting the same rejection again as unhandled
  run.finally(() => inflight.delete(path)).catch(() => {});
  return run;
}

/**
 * Upload a single file via multipart/form-data. Used by CSV import.
 * Does NOT set Content-Type — the browser adds the multipart boundary.
 */
async function uploadFile(method, path, file, fieldName = 'file') {
  const fd = new FormData();
  fd.append(fieldName, file);

  const res = await authorizedFetch(`${BASE}/${path}`, { method, headers: {}, body: fd });
  return handleResponse(res);
}

/* The server answers 403 with one of these codes while an account must first
   choose its own password (or confirm its email). AuthContext hears the event
   and shows the change-password screen. */
export const GATE_CODES = ['password_change_required', 'email_not_verified'];

async function handleResponse(res) {

  if (res.status === 204) return null;
  // A crashed server answers with an HTML page, which is not JSON
  const data = await res.json().catch(() => ({}));
  if (res.status === 403 && GATE_CODES.includes(data.code)) {
    window.dispatchEvent(new CustomEvent('auth:gate', { detail: data.code }));
  }
  if (!res.ok) {
    // DRF validation errors arrive as a dict of arrays-of-strings.
    // Collect every string in the response so the caller can show
    // a complete error message instead of just the first one.
    const collected = []
      .concat(data.detail ? [data.detail] : [])
      .concat(data.error  ? [data.error]  : [])
      .concat(Object.values(data).flat())
      .filter(v => typeof v === 'string');
    const msg = collected.length
      ? Array.from(new Set(collected)).join(' · ')
      : (res.status >= 500 ? 'The server had a problem. Please try again.' : 'Request failed');
    const err = new Error(msg);
    err.payload = data;
    throw err;
  }
  return data;
}

export const api = {
  /* Drop every cached GET. Call this before a manual Refresh so the button
     performs real network I/O instead of replaying the cache. */
  invalidate: () => cacheClear(),

  /* True if this path is already cached — lets a page skip its skeleton. */
  isWarm: (path) => cache.has(path),

  /* Pull the data every page needs into the cache once, shortly after login,
     so the first visit to each page is already warm. Errors are swallowed:
     this is opportunistic, and each page still fetches for itself. Admin-only
     lists are skipped for the validator: the server would refuse them. */
  warm(admin) {
    if (warmed) return;
    warmed = true;
    ['auth/admin-stats/', 'auth/admin-season/', 'farms/all/', 'varieties/?all=1',
     'progress/admin/cycles/', 'recommendations/rules/',
     ...(admin ? ['auth/users/', CHANGES_PREVIEW] : [])]
      .forEach(p => { request('GET', p).catch(() => {}); });
  },

  login:        (email, password) => request('POST', 'auth/login/', { email, password }),
  /* The signed-in user, straight from the server; used to check a saved session on startup. */
  profile:      ()                => request('GET', 'auth/profile/', null, { fresh: true }),
  /* Revoke the refresh token on the server. Plain fetch: no auth header or 401 retry needed. */
  logout:       (refresh)         => fetch(`${BASE}/auth/logout/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh }),
  }),
  stats:        ()                => request('GET',  'auth/admin-stats/'),
  // Crops per growth stage and the farms that need attention (both roles)
  seasonBoard:  ()                => request('GET',  'auth/admin-season/'),
  // Activity log (admin only): who did what, on this website and in the app.
  // Filters: q, role, module, status (success|failed), date_from, date_to, limit
  changes:      (params = {})    => request('GET', `activity/changes/${query(params)}`),
  changesPreview: ()              => request('GET', CHANGES_PREVIEW),
  activityModules: ()             => request('GET', 'activity/modules/'),

  // The bell: this account's notices. Always fresh — the bell asks every 15 seconds.
  notices:      ()                => request('GET',  'activity/notices/', null, { fresh: true }),
  unreadCount:  ()                => request('GET',  'activity/notices/unread-count/', null, { fresh: true }),
  markNotice:   (id, read)        => request('POST', `activity/notices/${id}/read/`, { read }),
  markAllNotices: ()              => request('POST', 'activity/notices/read-all/'),

  // Choose a new password; the answer carries new tokens (the old ones are revoked)
  changePassword: (current_password, new_password, new_password2) =>
    request('POST', 'auth/change-password/', { current_password, new_password, new_password2 }),
  systemHealth: ()                => request('GET',  'auth/system-health/'),

  users:        ()                => request('GET',    'auth/users/'),
  user:         (id)              => request('GET',    `auth/users/${id}/`),
  createUser:   (data)            => request('POST',   'auth/users/', data),
  updateUser:   (id, data)        => request('PATCH',  `auth/users/${id}/`, data),
  deleteUser:   (id)              => request('DELETE', `auth/users/${id}/`),
  toggleUser:   (id, is_active)   => request('PATCH',  'auth/users/', { id, is_active }),

  farms:        ()                => request('GET',  'farms/all/').then(d => Array.isArray(d) ? d : (d.results ?? [])),
  deleteFarm:   (id)             => request('DELETE', `farms/admin/${id}/`),
  cleanupFarms: ()               => request('POST',   'farms/cleanup/'),

  farmCycles:   ()               => request('GET',    'progress/admin/cycles/'),
  deleteCycle:  (id)             => request('DELETE', `progress/admin/cycles/${id}/`),

  varieties:        ()          => request('GET',    'varieties/?all=1'),
  variety:          (id)        => request('GET',    `varieties/${id}/`),
  createVariety:    (data)      => request('POST',   'varieties/', data),
  updateVariety:    (id, data)  => request('PATCH',  `varieties/${id}/`, data),
  deleteVariety:    (id)        => request('DELETE', `varieties/${id}/`),
  importVarietyCSV: (file)      => uploadFile('POST', 'varieties/import-csv/', file),

  models:      ()                => request('GET',  'predictions/models/'),
  trainModels: ()                => request('POST', 'predictions/train/'),

  rules:       ()                => request('GET',  'recommendations/rules/'),
  saveRules:   (payload)         => request('PUT',  'recommendations/rules/', { payload }),
};
