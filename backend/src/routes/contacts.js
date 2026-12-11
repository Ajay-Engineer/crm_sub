const router = require('express').Router();
const { z } = require('zod');
const { Contact, User, ChangeLog } = require('../models');
const { can } = require('../middleware/auth');
const { audit, auditMany } = require('../middleware/audit');
const { recordOptOut } = require('../services/consent');
const { syncMetaLeads } = require('../jobs/worker');

const bandFilter = { hot: { $gte: 65 }, warm: { $gte: 35, $lt: 65 }, cold: { $lt: 35 } };

/* GET /api/contacts  - list with the filters the front end offers */
router.get('/', can('contacts'), async (req, res, next) => {
  try {
    // Proactively check for new Meta leads on list fetch
    await syncMetaLeads().catch(e => console.error('[contacts] sync error:', e.message));

    const { q, stage, agent, score, channel, consent, sort = '-score', limit = 100, cursor } = req.query;
    const where = { deletedAt: null };

    if (q)       where.$or = ['name','suburb','persona','phone','email','budget']
                              .map(f => ({ [f]: new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'), 'i') }));
    if (stage)   where.stage = stage;
    if (agent)   where.agent = agent === 'none' ? null : agent;
    if (score && bandFilter[score]) where.score = bandFilter[score];
    if (channel) where.channel = channel;
    if (consent) where['consent.marketing'] = consent;
    if (cursor)  where._id = { $lt: cursor };

    const rows = await Contact.find(where)
      .sort(sort).limit(Math.min(Number(limit), 200))
      .populate('agent', 'name');

    await audit(req, 'Read', 'Listed contacts', `${rows.length} rows`);
    res.json({ rows, nextCursor: rows.length ? rows[rows.length - 1]._id : null });
  } catch (e) { next(e); }
});

/* GET /api/contacts/:id */
router.get('/:id', can('contacts'), async (req, res, next) => {
  try {
    const c = await Contact.findOne({ _id: req.params.id, deletedAt: null }).populate('agent', 'name');
    if (!c) return res.status(404).json({ error: { code: 'not_found', message: 'That contact does not exist.' } });
    await audit(req, 'Read', 'Viewed contact record', c.name);
    res.json(c);
  } catch (e) { next(e); }
});

const patchSchema = z.object({
  name: z.string().min(2).optional(),
  phone: z.string().optional(), email: z.string().email().optional(),
  stage: z.string().optional(), agent: z.string().nullable().optional(),
  suburb: z.string().optional(), budget: z.string().optional(),
  persona: z.string().optional(),
  referral: z.object({ source: z.string().optional(), referredBy: z.string().optional() }).optional(),
  lostReason: z.string().optional()
});

/* PATCH /api/contacts/:id  - every change is logged with old and new values */
router.patch('/:id', can('contacts', 'edit'), async (req, res, next) => {
  try {
    const body = patchSchema.parse(req.body);
    const before = await Contact.findOne({ _id: req.params.id, deletedAt: null });
    if (!before) return res.status(404).json({ error: { code: 'not_found', message: 'That contact does not exist.' } });

    // Moving to Lost requires a reason. The reason is the only useful part of a lost lead.
    if (body.stage === 'lost' && !body.lostReason) {
      return res.status(400).json({
        error: { code: 'reason_required', message: 'Give a reason when marking a lead Lost.' } });
    }

    const changes = [];
    for (const [k, v] of Object.entries(body)) {
      if (k === 'lostReason') continue;
      const oldV = before[k];
      if (String(oldV ?? '') !== String(v ?? '')) {
        changes.push({ contact: before._id, field: k, from: String(oldV ?? ''), to: String(v ?? ''),
                       source: 'Manual', actor: req.user._id });
        before[k] = v;
      }
    }
    if (body.lostReason) {
      changes.push({ contact: before._id, field: 'Lost reason', from: '', to: body.lostReason,
                     source: 'Manual', actor: req.user._id });
    }
    await before.save();
    if (changes.length) await ChangeLog.insertMany(changes);
    await audit(req, 'Write', 'Updated contact',
      `${before.name} | ${changes.map(c => c.field).join(', ') || 'no change'}`);
    res.json(before);
  } catch (e) { next(e); }
});

/* POST /api/contacts/:id/opt-out */
router.post('/:id/opt-out', can('contacts', 'edit'), async (req, res, next) => {
  try {
    const c = await recordOptOut(req.params.id, {
      message: req.body?.message, source: 'Recorded by an agent',
      actorId: req.user._id, ip: req.ip });
    if (!c) return res.status(404).json({ error: { code: 'not_found', message: 'That contact does not exist.' } });
    res.json(c);
  } catch (e) { next(e); }
});

/* POST /api/contacts/bulk  - one audit row per record, not one per batch */
router.post('/bulk', can('contacts', 'edit'), async (req, res, next) => {
  try {
    const { ids = [], action, value } = req.body || {};
    if (!Array.isArray(ids) || !ids.length)
      return res.status(400).json({ error: { code: 'no_ids', message: 'Select at least one contact.' } });

    let update = null;
    if (action === 'assign') update = { agent: value || null };
    else if (action === 'stage') update = { stage: value };
    else if (action === 'opt-out') {
      /**
       * A bulk opt-out has to leave the same evidence as a single one.
       *
       * It previously wrote only the flag and the date. If ACMA asks why a person
       * stopped receiving marketing, "the flag was set" is not an answer. The
       * source, who did it and a change log row are what a Spam Act defence rests
       * on, and a bulk action is exactly when a record is least likely to be
       * checked by hand afterwards.
       */
      update = {
        'consent.marketing': 'out',
        'consent.optedOutAt': new Date(),
        'consent.source': 'Recorded by an agent, bulk action',
        'consent.optOutMessage': String(req.body?.reason || '').slice(0, 300)
      };
    }
    else return res.status(400).json({ error: { code: 'bad_action', message: 'Unknown bulk action.' } });

    const before = await Contact.find({ _id: { $in: ids }, deletedAt: null }, 'name stage agent consent').lean();
    await Contact.updateMany({ _id: { $in: ids }, deletedAt: null }, { $set: update });

    const field = action === 'assign' ? 'agent' : action === 'stage' ? 'stage' : 'consent.marketing';
    const to = action === 'opt-out' ? 'out' : String(value ?? '');
    await ChangeLog.insertMany(before.map(c => ({
      contact: c._id, field,
      from: action === 'assign' ? String(c.agent || '')
          : action === 'stage'  ? String(c.stage || '')
          :                       String(c.consent?.marketing || ''),
      to, source: `Manual, bulk ${action}`, actor: req.user._id
    })));

    await auditMany(req, 'Write', `Bulk ${action}`, before.map(c => c._id),
      id => { const c = before.find(x => String(x._id) === String(id));
              return `${c ? c.name : id} -> ${to}`; });
    res.json({ ok: true, updated: before.length, requested: ids.length });
  } catch (e) { next(e); }
});

/* POST /api/contacts/export  - logged with row count, this is the likeliest breach vector */
router.post('/export', can('contacts'), async (req, res, next) => {
  try {
    const { ids = [], filter = 'all' } = req.body || {};
    const where = ids.length ? { _id: { $in: ids }, deletedAt: null } : { deletedAt: null };
    const rows = await Contact.find(where).populate('agent', 'name').lean();
    await audit(req, 'Export', 'Exported contacts CSV', `${rows.length} rows | filter: ${filter}`);
    res.json({ rows, count: rows.length });
  } catch (e) { next(e); }
});

/* DELETE /api/contacts/:id  - soft delete. Never a hard delete from a request. */
router.delete('/:id', can('contacts', 'edit'), async (req, res, next) => {
  try {
    const c = await Contact.findByIdAndUpdate(req.params.id, { deletedAt: new Date() }, { new: true });
    if (!c) return res.status(404).json({ error: { code: 'not_found', message: 'That contact does not exist.' } });
    await audit(req, 'Write', 'Soft deleted contact', `${c.name} | hard delete after the hold period`);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = router;
