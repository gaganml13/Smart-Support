// Axios client for the SupportIQ API.
//
// Auth model: the short-lived access token (JWT) lives only in this module's memory, never
// in localStorage, so injected scripts can't read it from storage. The long-lived refresh
// token is an httpOnly cookie set by the backend; on page load and whenever a request gets
// a 401, POST /auth/refresh exchanges it for a new access token.
import axios from 'axios';

export const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');

let accessToken = null;
let onSessionExpired = () => {};

export const getAccessToken = () => accessToken;
export const setAccessToken = (token) => {
  accessToken = token || null;
};
/** Called when a refresh fails mid-session (cookie expired/revoked): the app logs out. */
export const setSessionExpiredHandler = (fn) => {
  onSessionExpired = fn;
};

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true, // send the refresh cookie when the API is on another origin
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

// One refresh at a time: parallel 401s (and React StrictMode's double mount) share it
let refreshing = null;

/** @returns {Promise<{user: object, token: string}>} */
export function refreshSession() {
  refreshing ??= axios
    .post(`${API_URL}/auth/refresh`, null, { withCredentials: true, timeout: 10000 })
    .then(({ data }) => {
      setAccessToken(data.token);
      return data;
    })
    .catch((err) => {
      setAccessToken(null);
      throw toApiError(err);
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

const isAuthEndpoint = (url = '') => /^\/?auth\//.test(url);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error;
    // Access token expired: refresh once, then replay the original request
    if (response?.status === 401 && config && !config._retried && !isAuthEndpoint(config.url)) {
      config._retried = true;
      try {
        await refreshSession();
        return api(config);
      } catch {
        onSessionExpired();
      }
    }
    return Promise.reject(toApiError(error));
  }
);

/**
 * Normalise axios errors: `message` is the API's message when there is one,
 * plus `status` (0 = network error) and `details` (field errors).
 */
export function toApiError(error) {
  if (error?.isApiError) return error;
  const data = error?.response?.data;
  const body = data?.error ?? data; // backend shape: { error: { message, details } }
  const err = new Error(
    body?.message ||
      (error?.code === 'ECONNABORTED' ? 'The server took too long to respond' : null) ||
      (!error?.response ? 'Cannot reach the server. Check your connection.' : error.message)
  );
  err.isApiError = true;
  err.status = error?.response?.status ?? 0;
  err.details = body?.details;
  err.cause = error;
  return err;
}

// ---------------------------------------------------------------- endpoints

export const authApi = {
  login: (email, password) => api.post('/auth/login', { email, password }).then((r) => r.data),
  register: (fields) => api.post('/auth/register', fields).then((r) => r.data),
  google: (credential) => api.post('/auth/google', { credential }).then((r) => r.data),
  setupStatus: () => api.get('/auth/setup-status').then((r) => r.data),
  logout: () => api.post('/auth/logout').then((r) => r.data),
};

// `opts.keepalive` lets a request finish while the page unloads (pending Undo actions)
const keepalive = (opts) => (opts?.keepalive ? { adapter: 'fetch', fetchOptions: { keepalive: true } } : {});

export const ticketsApi = {
  summary: () => api.get('/tickets/summary').then((r) => r.data),
  list: (params, config) => api.get('/tickets', { params, ...config }).then((r) => r.data),
  queueCounts: (params, config) => api.get('/tickets/queue-counts', { params, ...config }).then((r) => r.data),
  get: (id, config) => api.get(`/tickets/${id}`, config).then((r) => r.data),
  update: (id, fields, opts) => api.patch(`/tickets/${id}`, fields, keepalive(opts)).then((r) => r.data),
  correctCategory: (id, category, opts) =>
    api.post(`/tickets/${id}/correct-category`, { category }, keepalive(opts)).then((r) => r.data),
  approve: (id, body, opts) => api.post(`/tickets/${id}/approve`, body ? { body } : {}, keepalive(opts)).then((r) => r.data),
  reply: (id, body, resolve, opts) => api.post(`/tickets/${id}/reply`, { body, resolve }, keepalive(opts)).then((r) => r.data),
  reject: (id, reason, opts) => api.post(`/tickets/${id}/reject`, reason ? { reason } : {}, keepalive(opts)).then((r) => r.data),
  escalate: (id, reason, opts) => api.post(`/tickets/${id}/escalate`, reason ? { reason } : {}, keepalive(opts)).then((r) => r.data),
};

export const alertsApi = {
  list: (params, config) => api.get('/alerts', { params, ...config }).then((r) => r.data),
  get: (id, config) => api.get(`/alerts/${id}`, config).then((r) => r.data),
  timeline: (id, hours = 24, config) => api.get(`/alerts/${id}/timeline`, { params: { hours }, ...config }).then((r) => r.data),
  setStatus: (id, status, opts) => api.patch(`/alerts/${id}`, { status }, keepalive(opts)).then((r) => r.data),
  bulkReply: (id, body, resolve, opts) =>
    api.post(`/alerts/${id}/bulk-reply`, { body, resolve }, { timeout: 120000, ...keepalive(opts) }).then((r) => r.data),
};

/** Invites (users.manage). Sending one waits for the mail server, hence the longer timeout. */
export const invitesApi = {
  list: () => api.get('/invites').then((r) => r.data),
  create: (fields) => api.post('/invites', fields, { timeout: 60000 }).then((r) => r.data),
  revoke: (id, opts) => api.delete(`/invites/${id}`, keepalive(opts)).then((r) => r.data),
};

/** Your own profile (any signed-in user) */
export const meApi = {
  update: (fields) => api.patch('/me', fields).then((r) => r.data),
  changePassword: (fields) => api.post('/me/password', fields).then((r) => r.data),
};

export const usersApi = {
  list: () => api.get('/users').then((r) => r.data),
  update: (id, fields) => api.patch(`/users/${id}`, fields).then((r) => r.data),
};

export const teamsApi = {
  list: () => api.get('/teams').then((r) => r.data),
  create: (fields) => api.post('/teams', fields).then((r) => r.data),
  update: (id, fields) => api.patch(`/teams/${id}`, fields).then((r) => r.data),
};

export const rolesApi = {
  list: () => api.get('/roles').then((r) => r.data),
  create: (fields) => api.post('/roles', fields).then((r) => r.data),
  update: (id, fields) => api.patch(`/roles/${id}`, fields).then((r) => r.data),
  remove: (id) => api.delete(`/roles/${id}`).then((r) => r.data),
};

export const settingsApi = {
  get: () => api.get('/settings').then((r) => r.data),
  update: (fields) => api.patch('/settings', fields).then((r) => r.data),
  reset: () => api.post('/settings/reset').then((r) => r.data),
};

export const kbApi = {
  list: (params) => api.get('/kb', { params }).then((r) => r.data),
  create: (fields) => api.post('/kb', fields).then((r) => r.data),
  update: (id, fields) => api.patch(`/kb/${id}`, fields).then((r) => r.data),
  remove: (id) => api.delete(`/kb/${id}`).then((r) => r.data),
};

/** Public customer form (no login). */
export const feedbackApi = {
  submit: (fields) => api.post('/feedback', fields).then((r) => r.data),
};

export const analyticsApi = {
  get: (params, config) => api.get('/analytics', { params, ...config }).then((r) => r.data),
};

export const mlApi = {
  modelHistory: (config) => api.get('/ml/model-history', config).then((r) => r.data),
};

export const reportsApi = {
  list: (params, config) => api.get('/reports', { params, ...config }).then((r) => r.data),
  generate: (body) => api.post('/reports/generate', body, { timeout: 120000 }).then((r) => r.data),
  /** PDF as a Blob (the route needs the auth header, so a plain link won't do) */
  download: (id) => api.get(`/reports/${id}/download`, { responseType: 'blob', timeout: 60000 }).then((r) => r.data),
};

export const systemApi = {
  health: () => api.get('/health', { timeout: 5000 }).then((r) => r.data),
};

export default api;
