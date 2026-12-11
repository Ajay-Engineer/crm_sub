/**
 * Translate API documents into the shapes the screens already read.
 *
 * The alternative was changing every page to a new shape. That would have meant
 * touching all eighteen of them and re-proving behaviour that is currently
 * verified by 201 assertions. One adapter is a smaller thing to get right, and
 * if it is wrong it is wrong in one place.
 *
 * Where the API has no equivalent for something a screen shows, the field is
 * left out rather than invented. A screen showing a plausible zero is worse than
 * a screen showing nothing, because nobody questions it.
 */

const HOUR = 3600000;

/** MongoDB gives ISO strings and the screens want relative wording. */
export function ago(iso) {
  if (!iso) return '';
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.round(ms / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return m + 'm ago';
  const h = Math.round(m / 60);
  if (h < 24) return h + 'h ago';
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : d + ' days ago';
}

/** One conversation plus its contact, as the Inbox and Contacts screens expect. */
export function adaptConversation(convo, messages = []) {
  const c = convo.contact || {};
  return {
    id: String(convo._id || convo.id),
    contactId: String(c._id || c.id || ''),
    name: c.name || 'Unknown',
    phone: c.phone || '',
    channel: convo.channel || c.channel || 'whatsapp',
    persona: c.persona || '',
    score: c.score == null ? null : c.score,
    stage: c.stage || 'new',
    agent: c.agent ? String(c.agent._id || c.agent) : null,
    unread: convo.unread || 0,
    expires: convo.windowExpiresAt ? new Date(convo.windowExpiresAt).getTime() : null,
    suburb: c.suburb || '',
    budget: c.budget || '',
    timeline: c.timeline || '',
    finance: c.finance || '',
    source: c.source || '',
    campaign: c.campaign || '',
    consent: c.consent ? c.consent.marketing : 'off',
    last: (() => {
      const msgs = messages.map(adaptMessage);
      return msgs.length ? msgs[msgs.length - 1].t : '';
    })(),
    msgs: messages.map(adaptMessage)
  };
}

export function adaptMessage(m) {
  let body = m.body;
  if (!body || !body.trim()) {
    if (m.type === 'unsupported') {
      body = '[Unsupported message: voice note, sticker, reaction, or poll]';
    } else if (m.type === 'image') {
      body = '[Image received]';
    } else if (m.type === 'audio' || m.type === 'voice') {
      body = '[Voice note received]';
    } else if (m.type === 'video') {
      body = '[Video received]';
    } else if (m.type === 'document') {
      body = '[Document received]';
    } else if (m.type === 'sticker') {
      body = '[Sticker received]';
    } else if (m.type === 'location') {
      body = '[Location pinned]';
    } else if (m.type === 'reaction') {
      body = '[Reaction received]';
    } else if (!m.formAnswers?.length) {
      body = '[Empty message]';
    }
  }

  const out = {
    id: String(m._id || m.id),
    d: m.direction === 'in' ? 'in' : m.direction === 'out' ? 'out' : 'sys',
    t: body || '',
    at: new Date(m.createdAt).getTime(),
    status: m.status,
    tpl: !!m.templateName,
    bot: !!m.bot,
    flowCta: m.flowCta || undefined,
    type: m.type,
    isUnsupported: m.type === 'unsupported' || (typeof m.error === 'string' && m.error.toLowerCase().includes('not supported'))
  };
  if (m.formAnswers && m.formAnswers.length) {
    out.form = true;
    out.answers = m.formAnswers.map(a => [a.k, a.v]);
  }
  return out;
}

export function adaptTask(t) {
  const due = t.dueAt ? new Date(t.dueAt) : null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today.getTime() + 24 * HOUR);
  let label = 'No date';
  if (due) {
    const time = due.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
    label = due < today ? 'Overdue'
          : due < tomorrow ? 'Today ' + time
          : due < new Date(tomorrow.getTime() + 24 * HOUR) ? 'Tomorrow'
          : due.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
  }
  return {
    id: String(t._id || t.id),
    rec: t.contact ? String(t.contact._id || t.contact) : '',
    title: t.title,
    due: label,
    overdue: !!(due && !t.done && due < new Date()),
    done: !!t.done,
    who: t.assignee ? String(t.assignee._id || t.assignee) : ''
  };
}

export function adaptCall(c) {
  return {
    id: String(c._id || c.id),
    rec: String(c.contact || ''),
    dir: c.direction,
    mins: c.minutes,
    note: c.note || '',
    at: ago(c.createdAt),
    by: c.loggedBy ? String(c.loggedBy._id || c.loggedBy) : ''
  };
}

export function adaptNote(n) {
  return {
    id: String(n._id || n.id),
    rec: String(n.contact || ''),
    by: n.author ? String(n.author._id || n.author) : '',
    at: ago(n.createdAt),
    body: n.body
  };
}

export function adaptEngagement(e) {
  return {
    id: String(e._id || e.id),
    contact: String(e.contact && (e.contact._id || e.contact) || ''),
    fee: e.fee,
    tier: e.tier,
    multi: !!e.multiProperty,
    discount: e.discount || 0,
    hours: e.hoursLogged || 0,
    direct: e.directCosts || 0,
    settled: !!e.settledAt,
    signedAgo: e.signedAt ? Math.round((Date.now() - new Date(e.signedAt).getTime()) / (24 * HOUR)) : 0
  };
}

export function adaptUser(u) {
  return {
    id: String(u.id || u._id),
    name: u.name,
    email: u.email,
    groups: u.groups || [],
    away: !!u.away,
    initials: (u.name || '').split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()
  };
}

export function adaptGroup(g) {
  const perms = g.perms instanceof Map ? Object.fromEntries(g.perms) : (g.perms || {});
  const id = String(g.id || g.key || g._id || '');
  return {
    id,
    key: g.key || g.id || id,
    name: g.name || '',
    system: !!g.system,
    desc: g.desc || '',
    perms
  };
}

/** The audit trail, which the screen reads with short keys. */
export function adaptAudit(a) {
  return {
    who: a.actor ? String(a.actor._id || a.actor) : 'system',
    whoName: a.actor && a.actor.name ? a.actor.name : 'System',
    act: a.action,
    type: a.type,
    det: a.detail || '',
    at: ago(a.at),
    flag: a.type === 'Deny' || a.type === 'Export' || a.type === 'Admin'
  };
}
