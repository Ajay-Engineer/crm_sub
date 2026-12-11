/**
 * The report builder.
 *
 * Fixed reports meant every new question needed a developer, so this exposes
 * four prepared datasets and lets a user filter, group and sort them.
 *
 * One rule learned the hard way: an unknown operator must exclude a row, never
 * include it. A filter that silently matches everything is worse than an error,
 * because the number looks plausible.
 */
const router = require('express').Router();
const { Contact, Engagement, Message, Task, User } = require('../models');
const { can } = require('../middleware/auth');
const { audit } = require('../middleware/audit');

const DATASETS = {
  leads:       { label: 'Leads and contacts', fields: ['name','stage','score','agentName','suburb','budget','persona','channel','source','consent','createdAt'] },
  engagements: { label: 'Engagements',        fields: ['contactName','fee','discount','tier','hoursLogged','directCosts','margin','signedAt','settledAt'] },
  messages:    { label: 'Messages',           fields: ['contactName','direction','category','templateName','status','createdAt'] },
  tasks:       { label: 'Tasks',              fields: ['title','contactName','assigneeName','dueAt','done'] }
};

async function load(name, costPerHour) {
  if (name === 'leads') {
    const rows = await Contact.find({ deletedAt: null }).populate('agent', 'name').lean();
    return rows.map(r => ({ ...r, agentName: r.agent?.name || 'Unassigned', consent: r.consent?.marketing || 'off' }));
  }
  if (name === 'engagements') {
    const rows = await Engagement.find().populate('contact', 'name').lean();
    return rows.map(r => {
      const net = r.fee - (r.discount || 0);
      const cost = (r.hoursLogged || 0) * costPerHour + (r.directCosts || 0);
      return { ...r, contactName: r.contact?.name || '', margin: net ? Math.round(((net - cost) / net) * 100) : 0 };
    });
  }
  if (name === 'messages') {
    const rows = await Message.find().populate('contact', 'name').limit(2000).lean();
    return rows.map(r => ({ ...r, contactName: r.contact?.name || '' }));
  }
  const rows = await Task.find().populate('contact', 'name').populate('assignee', 'name').lean();
  return rows.map(r => ({ ...r, contactName: r.contact?.name || '', assigneeName: r.assignee?.name || '' }));
}

function match(row, f) {
  const v = row[f.field];
  const target = f.value;
  const s = x => String(x ?? '').toLowerCase();
  switch (f.op) {
    case 'is':        return s(v) === s(target);
    case 'is not':    return s(v) !== s(target);
    case 'contains':  return s(v).includes(s(target));
    case 'is empty':  return v === null || v === undefined || v === '';
    case 'more than': return Number(v) > Number(target);
    case 'less than': return Number(v) < Number(target);
    case 'before':    return new Date(v) < new Date(target);
    case 'after':     return new Date(v) > new Date(target);
    default:          return false;   // unknown operator excludes, never includes
  }
}

router.get('/datasets', can('builder'), (req, res) => res.json({ datasets: DATASETS }));

router.post('/run', can('builder'), async (req, res, next) => {
  try {
    const { dataset = 'leads', filters = [], groupBy, sort, columns } = req.body || {};
    if (!DATASETS[dataset])
      return res.status(400).json({ error: { code: 'bad_dataset', message: 'Unknown dataset.' } });

    const costPerHour = Number(process.env.AGENT_COST_PER_HOUR || 95);
    let rows = await load(dataset, costPerHour);
    const total = rows.length;

    for (const f of filters) {
      if (!f || !f.field) continue;
      rows = rows.filter(r => match(r, f));
    }

    let grouped = null;
    if (groupBy) {
      const map = {};
      for (const r of rows) {
        const k = String(r[groupBy] ?? 'Not set');
        map[k] = (map[k] || 0) + 1;
      }
      grouped = Object.entries(map).map(([k, count]) => ({ key: k, count })).sort((a, b) => b.count - a.count);
    }

    if (sort) {
      const desc = sort.startsWith('-'); const key = desc ? sort.slice(1) : sort;
      rows.sort((a, b) => {
        const x = a[key], y = b[key];
        const c = (x > y ? 1 : x < y ? -1 : 0);
        return desc ? -c : c;
      });
    }

    const cols = Array.isArray(columns) && columns.length ? columns : DATASETS[dataset].fields;
    const out = rows.map(r => Object.fromEntries(cols.map(c => [c, r[c]])));

    await audit(req, 'Read', 'Ran report', `${dataset} | ${out.length} of ${total} rows`);
    res.json({ rows: out, columns: cols, matched: out.length, total, grouped });
  } catch (e) { next(e); }
});

module.exports = router;
