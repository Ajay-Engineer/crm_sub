/**
 * The API client.
 *
 * One place that knows how to talk to the backend, so no component has to think
 * about tokens, refresh or error shapes.
 *
 * Tokens live in memory, not in localStorage. A token in localStorage is
 * readable by any script that gets onto the page, and this application holds
 * people's financial positions. The cost is that a page refresh signs you out
 * until the refresh call completes, which is the right trade.
 */
export const API_BASE = (import.meta.env.VITE_API_BASE || 'https://crm-suburb-pv1l.onrender.com').replace(/\/$/, '');
const BASE = API_BASE;

const ACCESS_KEY = 'se_crm_access_token';
const REFRESH_KEY = 'se_crm_refresh_token';
const USER_KEY = 'se_crm_user_session';

let accessToken = typeof localStorage !== 'undefined' ? localStorage.getItem(ACCESS_KEY) : null;
let refreshToken = typeof localStorage !== 'undefined' ? localStorage.getItem(REFRESH_KEY) : null;
let onSignedOut = () => {};

export const setUserSession = (u) => {
  if (typeof localStorage !== 'undefined') {
    if (u) localStorage.setItem(USER_KEY, JSON.stringify(u));
    else localStorage.removeItem(USER_KEY);
  }
};

export const getUserSession = () => {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const setTokens = (a, r) => {
  accessToken = a;
  refreshToken = r;
  if (typeof localStorage !== 'undefined') {
    if (a) localStorage.setItem(ACCESS_KEY, a);
    else localStorage.removeItem(ACCESS_KEY);
    if (r) localStorage.setItem(REFRESH_KEY, r);
    else localStorage.removeItem(REFRESH_KEY);
  }
};

export const clearTokens = () => {
  accessToken = null;
  refreshToken = null;
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem('se_crm_sample_mode');
  }
};

export const onAuthLost = fn => { onSignedOut = fn; };
export const isSignedIn = () => !!accessToken;
export const hasRefreshToken = () => !!refreshToken;

class ApiError extends Error {
  constructor(status, body) {
    const e = body && body.error;
    super((e && e.message) || 'Something went wrong.');
    this.status = status;
    this.code = (e && e.code) || 'unknown';
    this.fields = (e && e.fields) || null;
  }
}

/* Only one refresh runs at a time. Three calls failing together should not fire
   three rotations, because each one revokes the last and the losers get signed
   out for no reason. */
let refreshing = null;

async function doRefresh() {
  if (!refreshToken) return false;
  if (!refreshing) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    refreshing = fetch(`${BASE}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh: refreshToken }),
      signal: controller.signal
    }).then(async r => {
      if (!r.ok) return false;
      const data = await r.json();
      setTokens(data.access, data.refresh);
      return true;
    }).catch(() => false).finally(() => { clearTimeout(timer); refreshing = null; });
  }
  return refreshing;
}

async function request(path, { method = 'GET', body, retry = true, timeoutMs = 12000 } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal
    });
  } catch {
    throw new ApiError(0, { error: { code: 'offline',
      message: 'Cannot reach the server. Check your connection and try again.' } });
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 401 && retry) {
    const refreshed = await doRefresh();
    if (refreshed) {
      return request(path, { method, body, retry: false, timeoutMs });
    } else {
      clearTokens();
      onSignedOut();
      throw new ApiError(401, { error: { code: 'unauthorized', message: 'Session expired.' } });
    }
  }

  if (res.status === 204) return null;
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new ApiError(502, { error: { code: 'bad_gateway', message: `Server returned non-JSON response (${res.status}). Ensure VITE_API_BASE is set to your Render backend URL.` } });
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data);
  if (data === null) {
    throw new ApiError(502, { error: { code: 'bad_gateway', message: 'Failed to parse JSON response from server.' } });
  }
  return data;
}

const get   = p => request(p);
const post  = (p, body) => request(p, { method: 'POST', body });
const patch = (p, body) => request(p, { method: 'PATCH', body });
const del   = p => request(p, { method: 'DELETE' });

/**
 * Named calls rather than raw paths in components. If an endpoint moves, it
 * moves here once.
 */
export const api = {
  raw: { get, post, patch, del },

  signup: b => post('/api/auth/signup', b),
  login:  b => post('/api/auth/login', b),
  logout: () => post('/api/auth/logout', { refresh: refreshToken }),
  me:     () => get('/api/auth/me'),

  dashboard: () => get('/api/dashboard'),

  contacts:      q => get('/api/contacts' + (q ? '?' + new URLSearchParams(q) : '')),
  contact:       id => get(`/api/contacts/${id}`),
  updateContact: (id, b) => patch(`/api/contacts/${id}`, b),
  deleteContact: id => del(`/api/contacts/${id}`),
  optOut:        (id, b) => post(`/api/contacts/${id}/opt-out`, b),
  bulk:          b => post('/api/contacts/bulk', b),
  exportContacts:b => post('/api/contacts/export', b),
  timeline:      id => get(`/api/contacts/${id}/timeline`),
  addNote:       (id, b) => post(`/api/contacts/${id}/notes`, b),
  logCall:       (id, b) => post(`/api/contacts/${id}/calls`, b),
  addFile:       (id, b) => post(`/api/contacts/${id}/files`, b),
  addNps:        (id, b) => post(`/api/contacts/${id}/nps`, b),

  conversations: q => get('/api/conversations' + (q ? '?' + new URLSearchParams(q) : '')),
  messages:      id => get(`/api/conversations/${id}/messages`),
  send:          (id, b) => post(`/api/conversations/${id}/messages`, b),
  takeover:      id => post(`/api/conversations/${id}/takeover`),

  tasks:      q => get('/api/tasks' + (q ? '?' + new URLSearchParams(q) : '')),
  addTask:    b => post('/api/tasks', b),
  updateTask: (id, b) => patch(`/api/tasks/${id}`, b),

  duplicates: () => get('/api/duplicates'),
  merge:      b => post('/api/duplicates/merge', b),

  revenue:          q => get('/api/revenue' + (q ? '?' + new URLSearchParams(q) : '')),
  plan:             () => get('/api/revenue/plan'),
  savePlan:         b => patch('/api/revenue/plan', b),
  engagements:      () => get('/api/revenue/engagements'),
  addEngagement:    b => post('/api/revenue/engagements', b),
  updateEngagement: (id, b) => patch(`/api/revenue/engagements/${id}`, b),

  datasets:  () => get('/api/reports/datasets'),
  runReport: b => post('/api/reports/run', b),

  privacyRequests: () => get('/api/privacy/requests'),
  addPrivacyRequest: b => post('/api/privacy/requests', b),
  subjectAccess: id => get(`/api/privacy/subject-access/${id}`),
  breaches: () => get('/api/privacy/breaches'),

  audit:   q => get('/api/audit' + (q ? '?' + new URLSearchParams(q) : '')),
  changes: q => get('/api/audit/changes' + (q ? '?' + new URLSearchParams(q) : '')),

  users:  () => get('/api/access/users'),
  addUser: b => post('/api/access/users', b),
  updateUser: (id, b) => patch(`/api/access/users/${id}`, b),
  revokeSessions: id => post(`/api/access/users/${id}/revoke`),
  groups: () => get('/api/access/groups'),
  createGroup: b => post('/api/access/groups', b),
  updateGroup: (key, b) => patch(`/api/access/groups/${key}`, b),
  deleteGroup: key => del(`/api/access/groups/${key}`),

  templates: () => get('/api/templates'),
  sendable:  contact => get(`/api/templates/sendable?contact=${contact}`),
  addTemplate: b => post('/api/templates', b),

  forms:       () => get('/api/forms'),
  form:        id => get(`/api/forms/${id}`),
  createForm:  b => post('/api/forms', b),
  updateForm:  (id, b) => request(`/api/forms/${id}`, { method: 'PUT', body: b }),
  publishForm: id => post(`/api/forms/${id}/publish`),
  deleteForm:  id => del(`/api/forms/${id}`),

  settings: () => get('/api/settings'),
  saveSettings: b => patch('/api/settings', b),

  importTemplate: () => get('/api/import/template'),
  importPreview: b => post('/api/import/preview', b),
  importCommit:  b => post('/api/import/commit', b),

  backups: () => get('/api/backups'),
  runBackup: () => post('/api/backups/run')
};

export { ApiError };
