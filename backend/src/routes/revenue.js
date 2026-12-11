/**
 * The 6 Ways revenue dashboard, computed from CRM records only.
 *
 * The rule behind this file: if it is not in the CRM it is not done. Every lever
 * below reads real collections. Nothing is hard-coded, nothing is estimated in
 * the front end. If a number looks wrong the fix is a missing record, not a
 * different formula.
 *
 *   Lead generation   Contact documents created in the period
 *   Conversion        Contacts reaching stage 'client' / leads created
 *   Retention         Contacts with more than one engagement
 *   Transactions      Engagements per client in the period
 *   Average dollar    Mean fee less discount
 *   Margin            Contribution margin, not net profit. See the note below.
 *
 * Contribution margin = fee - discount - (hours x cost per hour) - direct costs.
 * It deliberately excludes overheads, so it is not the same as net profit and
 * must not be presented as such.
 *
 * Compounding: improving all six by 5 percent multiplies revenue by 1.05^6,
 * which is about 34 percent. That is the point of the framework.
 */
const router = require('express').Router();
const { Contact, Engagement, NpsResponse, Settings, Message } = require('../models');
const { can, adminOnly } = require('../middleware/auth');
const { audit } = require('../middleware/audit');
const { z } = require('zod');
const planSvc = require('../services/plan');

const DAYS = { '30': 30, '90': 90, '180': 180, '365': 365 };
const pct = (a, b) => (b ? (a / b) * 100 : 0);
const round1 = n => Math.round(n * 10) / 10;

router.get('/', can('revenue'), async (req, res, next) => {
  try {
    const days = DAYS[String(req.query.range)] || 90;
    const since = new Date(Date.now() - days * 86400000);
    const prevSince = new Date(Date.now() - days * 2 * 86400000);

    const settings = await Settings.findOne({ key: 'default' });
    const costPerHour = settings?.costPerHour ?? Number(process.env.AGENT_COST_PER_HOUR || 95);

    const period = async (from, to) => {
      const range = { $gte: from, $lt: to };
      const [leads, clients, engagements, nps] = await Promise.all([
        Contact.countDocuments({ createdAt: range, deletedAt: null }),
        Contact.countDocuments({ createdAt: range, stage: 'client', deletedAt: null }),
        Engagement.find({ signedAt: range }).lean(),
        NpsResponse.find({ respondedAt: range }).lean()
      ]);

      const revenue = engagements.reduce((s, e) => s + (e.fee - (e.discount || 0)), 0);
      const cost = engagements.reduce((s, e) =>
        s + (e.hoursLogged || 0) * costPerHour + (e.directCosts || 0), 0);

      // Retention: a client who signs a second engagement. Repeat business is
      // the cheapest revenue a buyers agency has, so it gets its own lever.
      const byContact = {};
      for (const e of engagements) byContact[e.contact] = (byContact[e.contact] || 0) + 1;
      const contacts = Object.keys(byContact).length;
      const repeat = Object.values(byContact).filter(n => n > 1).length;

      const promoters = nps.filter(n => n.score >= 9).length;
      const detractors = nps.filter(n => n.score <= 6).length;

      return {
        leads, clients, engagements: engagements.length, revenue, cost,
        conversion: round1(pct(clients, leads)),
        retention:  round1(pct(repeat, contacts)),
        transactions: contacts ? round1(engagements.length / contacts) : 0,
        avgDollar: engagements.length ? Math.round(revenue / engagements.length) : 0,
        margin: revenue ? round1(pct(revenue - cost, revenue)) : 0,
        nps: nps.length ? Math.round(pct(promoters, nps.length) - pct(detractors, nps.length)) : null,
        npsResponses: nps.length
      };
    };

    const now = new Date();
    const [cur, prev] = await Promise.all([period(since, now), period(prevSince, since)]);

    const delta = (a, b) => (b ? round1(((a - b) / b) * 100) : null);
    const levers = [
      { key: 'leads',        name: 'Lead generation',    value: cur.leads,        unit: 'leads',   change: delta(cur.leads, prev.leads),
        source: 'Contact records created in the period' },
      { key: 'conversion',   name: 'Conversion rate',    value: cur.conversion,   unit: '%',       change: delta(cur.conversion, prev.conversion),
        source: 'Contacts at stage Client divided by leads created' },
      { key: 'retention',    name: 'Retention rate',     value: cur.retention,    unit: '%',       change: delta(cur.retention, prev.retention),
        source: 'Clients with more than one engagement record' },
      { key: 'transactions', name: 'Transactions',       value: cur.transactions, unit: 'per client', change: delta(cur.transactions, prev.transactions),
        source: 'Engagement records per client' },
      { key: 'avgDollar',    name: 'Average dollar sale',value: cur.avgDollar,    unit: 'AUD',     change: delta(cur.avgDollar, prev.avgDollar),
        source: 'Engagement fee less discount' },
      { key: 'margin',       name: 'Contribution margin',value: cur.margin,       unit: '%',       change: delta(cur.margin, prev.margin),
        source: `Fee less discount, hours at $${costPerHour}/hr and direct costs` }
    ];

    // What a 5 percent lift on every lever is worth, using this period as the base.
    const uplift = Math.round(cur.revenue * (Math.pow(1.05, 6) - 1));

    // Data completeness. A lever computed from three records is not a measurement.
    const gaps = [];
    if (!cur.leads) gaps.push('No contacts were created in this period, so lead generation cannot be measured.');
    if (!cur.engagements) gaps.push('No engagement records were signed in this period, so revenue, average sale and margin are all zero.');
    if (cur.engagements && !cur.cost) gaps.push('No hours or direct costs are logged, so margin will read as 100 percent and is not trustworthy.');
    if (!cur.npsResponses) gaps.push('No NPS responses in this period, so client satisfaction is unmeasured.');

    // Actual against target. This is what turns a number into a judgement.
    const plan = settings?.plan || {};
    const cards = planSvc.buildPlanCards(plan, {
      revenue:    cur.revenue,
      agreements: cur.engagements,
      avgFee:     cur.avgDollar,
      conversion: cur.leads ? (cur.clients / cur.leads) * 100 : 0,
      retention:  cur.nps ?? 0,
      perClient:  Number(cur.transactions),
      margin:     cur.margin
    }, days);
    const worst = planSvc.worstLever(cards);
    const coherence = planSvc.checkPlan(plan);
    if (!coherence.coherent) gaps.push(coherence.note);

    await audit(req, 'Read', 'Viewed revenue dashboard', `${days} days`);
    res.json({ range: days, costPerHour, current: cur, previous: prev, levers, uplift, gaps,
      plan: { year: plan.year, setAt: plan.setAt, cards, worst, coherence },
      note: 'Contribution margin excludes overheads. It is not net profit.' });
  } catch (e) { next(e); }
});

/* Engagement records. Two levers depend on them, so they are created here. */
router.get('/engagements', can('revenue'), async (req, res, next) => {
  try {
    const rows = await Engagement.find().sort('-signedAt').limit(200).populate('contact', 'name suburb');
    res.json({ rows });
  } catch (e) { next(e); }
});

/**
 * An engagement is the money record. Two revenue levers are computed from it, so
 * a bad one does not fail loudly, it quietly moves the average fee and the margin
 * on the manager's dashboard. Validate it.
 *
 * The discount cap is deliberate: a discount larger than the fee would make the
 * contribution margin nonsense and there is no legitimate reason for one.
 */
const engagementSchema = z.object({
  contact:  z.string().min(1, 'An engagement must belong to a contact.'),
  fee:      z.coerce.number().min(0).max(500000),
  discount: z.coerce.number().min(0).max(500000).optional(),
  tier:     z.enum(['Standard', 'Premium']).optional(),
  multiProperty: z.boolean().optional(),
  hoursLogged:   z.coerce.number().min(0).max(2000).optional(),
  directCosts:   z.coerce.number().min(0).max(200000).optional(),
  signedAt:  z.coerce.date().optional(),
  settledAt: z.coerce.date().optional()
}).strict().refine(v => (v.discount || 0) <= v.fee,
  { message: 'The discount cannot be larger than the fee.', path: ['discount'] });

router.post('/engagements', can('revenue', 'edit'), async (req, res, next) => {
  try {
    const body = engagementSchema.parse(req.body || {});
    const e = await Engagement.create({ ...body, signedAt: body.signedAt || new Date() });
    await audit(req, 'Write', 'Created engagement',
      `contact ${e.contact} | fee ${e.fee} | discount ${e.discount || 0}`);
    res.status(201).json(e);
  } catch (err) { next(err); }
});

router.patch('/engagements/:id', can('revenue', 'edit'), async (req, res, next) => {
  try {
    const body = engagementSchema.partial().strict().parse(req.body || {});
    const before = await Engagement.findById(req.params.id);
    if (!before) return res.status(404).json({ error: { code: 'not_found', message: 'Engagement not found.' } });
    const fee = body.fee ?? before.fee;
    const discount = body.discount ?? before.discount ?? 0;
    if (discount > fee)
      return res.status(400).json({ error: { code: 'validation',
        message: 'The discount cannot be larger than the fee.' } });

    const changed = Object.entries(body)
      .filter(([k, v]) => String(before[k] ?? '') !== String(v ?? ''))
      .map(([k, v]) => `${k}: ${before[k] ?? 'not set'} -> ${v}`);
    Object.assign(before, body);
    await before.save();
    await audit(req, 'Write', 'Updated engagement',
      `${before._id} | ${changed.join('; ') || 'no change'}`);
    res.json(before);
  } catch (err) { next(err); }
});

/* ---------------- The plan ---------------- */

/* Anyone who can see the revenue page can see the plan. You cannot read a
   variance without knowing what it is measured against. */
router.get('/plan', can('revenue'), async (req, res, next) => {
  try {
    let s = await Settings.findOne({ key: 'default' });
    if (!s) s = await Settings.create({ key: 'default' });
    res.json({ plan: s.plan, coherence: planSvc.checkPlan(s.plan) });
  } catch (e) { next(e); }
});

const targetSchema = z.object(
  Object.fromEntries(planSvc.KEYS.map(k => [k, z.union([z.coerce.number().min(0), z.null()]).optional()]))
).extend({ year: z.string().optional() });

/**
 * PATCH /api/revenue/plan
 *
 * Administrators only. A target is the thing everyone else is measured against,
 * so changing one is a governance act, not a preference. Every change is written
 * to the audit trail with the old and the new value, because "who moved the
 * target and when" is the first question asked when a number suddenly looks good.
 */
router.patch('/plan', adminOnly, async (req, res, next) => {
  try {
    const body = targetSchema.parse(req.body);
    let s = await Settings.findOne({ key: 'default' });
    if (!s) s = await Settings.create({ key: 'default' });

    // A Settings document saved before the plan field existed has no plan at all.
    // Without this guard the first write to it throws a TypeError and the caller
    // is told the server broke.
    if (!s.plan) s.plan = {};
    const DEFAULTS = { revenue:['flow','Revenue'], agreements:['flow','Agreements signed'],
      avgFee:['rate','Average dollar sale'], conversion:['rate','Conversion'],
      retention:['rate','Retention'], perClient:['rate','Engagements per client'],
      margin:['rate','Profit margin'] };
    for (const k of planSvc.KEYS) {
      if (!s.plan[k]) s.plan[k] = { annual: null, kind: DEFAULTS[k][0], label: DEFAULTS[k][1] };
    }

    const changes = [];
    for (const k of planSvc.KEYS) {
      if (!(k in body)) continue;
      const from = s.plan[k]?.annual ?? null;
      const to = body[k] === undefined ? from : body[k];
      if (String(from) !== String(to)) {
        changes.push(`${s.plan[k]?.label || k}: ${from ?? 'not set'} -> ${to ?? 'not set'}`);
        s.plan[k].annual = to;
      }
    }
    if (body.year && body.year !== s.plan.year) {
      changes.push(`Plan year: ${s.plan.year} -> ${body.year}`);
      s.plan.year = body.year;
    }
    s.plan.setBy = req.user._id;
    s.plan.setAt = new Date();
    s.markModified('plan');
    await s.save();

    const coherence = planSvc.checkPlan(s.plan);
    await audit(req, 'Admin', 'Changed the revenue plan',
      changes.length ? changes.join('; ') : 'no change');

    res.json({ plan: s.plan, changed: changes, coherence });
  } catch (e) { next(e); }
});

module.exports = router;
