import { relTime } from './format.js';
import { EXTRA_CONTACTS, EXTRA_LEADS } from '../data/seed.js';


/* Contacts */
function buildContacts(convos) {
  if (convos === null || convos === undefined) {
    const fromLeads = EXTRA_LEADS.map(l=>({
      id:l.id, name:l.name, phone:'Not recorded', persona:l.persona, score:l.score, stage:l.stage,
      agent:l.agent, suburb:l.suburb, budget:l.budget, channel:l.channel,
      source:'Website widget', last:l.days+'d'
    }));
    const m = new Map();
    for (const r of [...EXTRA_CONTACTS, ...fromLeads]) m.set(r.id, r);
    return [...m.values()];
  }

  const list = Array.isArray(convos) ? convos : [];
  const fromConvos = list.map(c=>({
    id: c.id || c._id,
    contactId: c.contactId || c.id || c._id,
    name: c.name,
    phone: c.phone,
    persona: c.persona,
    score: c.score,
    stage: c.stage || 'new',
    agent: c.agent,
    suburb: c.suburb,
    budget: c.budget,
    channel: c.channel,
    source: c.source,
    last: (c.msgs && c.msgs.length > 0) ? relTime(c.msgs[c.msgs.length-1].at) : (c.last || 'Today')
  }));

  const m = new Map();
  for (const r of fromConvos) m.set(r.id, r);
  return [...m.values()];
}

export { buildContacts };
