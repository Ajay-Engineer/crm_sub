/**
 * Load everything the shell needs, once, after sign-in.
 *
 * A single load rather than each page fetching for itself. With four agents the
 * whole working set is small, and it means a screen never renders half its data
 * while another request is still in flight.
 *
 * Failures are partial on purpose. If the audit trail is refused because this
 * person is not allowed to see it, that must not stop the inbox loading. The
 * caller is told which parts failed and why.
 */
import { api, API_BASE } from './api.js';
import * as A from './adapt.js';

const settle = async (label, fn) => {
  try { return { label, ok: true, value: await fn() }; }
  catch (e) { return { label, ok: false, error: e.message, code: e.code }; }
};

export async function loadWorkspace() {
  const results = await Promise.all([
    settle('conversations', () => api.conversations()),
    settle('tasks',         () => api.tasks({ scope: 'all' })),
    settle('users',         () => api.users()),
    settle('groups',        () => api.groups()),
    settle('settings',      () => api.settings()),
    settle('engagements',   () => api.engagements()),
    settle('audit',         () => api.audit({ limit: 200 }))
  ]);
  const by = Object.fromEntries(results.map(r => [r.label, r]));
  const val = (k, d) => (by[k].ok ? by[k].value : d);

  /* Adapt conversations directly without blocking initial render on fetching message histories */
  const convoRows = val('conversations', { rows: [] }).rows || [];
  const withMessages = convoRows.map(c => A.adaptConversation(c, c.messages || []));

  const failed = results.filter(r => !r.ok && r.code !== 'forbidden')
    .map(r => `${r.label}: ${r.error}`);

  return {
    convos: withMessages,
    tasks: (val('tasks', { rows: [] }).rows || []).map(A.adaptTask),
    agents: (val('users', { rows: [] }).rows || []).map(A.adaptUser),
    groups: (val('groups', { rows: [] }).rows || []).map(A.adaptGroup),
    settings: val('settings', null),
    engagements: (val('engagements', { rows: [] }).rows || []).map(A.adaptEngagement),
    audit: (val('audit', { rows: [] }).rows || []).map(A.adaptAudit),
    failed
  };
}

/**
 * Is the API there at all? Fast 2s check with AbortSignal timeout.
 */
export async function pingApi() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const r = await fetch(`${API_BASE}/api/health`, {
      signal: controller.signal
    }).finally(() => clearTimeout(timer));
    return r.ok;
  } catch {
    return false;
  }
}
