/**
 * Reading the audit trail and the change log.
 *
 * The trail is append only. There is no route that edits or deletes an entry,
 * deliberately. Retention is enforced by a TTL index on the model, not here.
 */
const router = require('express').Router();
const { Audit, ChangeLog } = require('../models');
const { can } = require('../middleware/auth');
const { audit } = require('../middleware/audit');

router.get('/', can('audit'), async (req, res, next) => {
  try {
    const { type, actor, q, from, to, limit = 200 } = req.query;
    const where = {};
    if (type)  where.type = type;
    if (actor) where.actor = actor;
    if (from || to) where.at = { ...(from && { $gte: new Date(from) }), ...(to && { $lte: new Date(to) }) };
    if (q) where.$or = [{ action: new RegExp(q, 'i') }, { detail: new RegExp(q, 'i') }];

    const rows = await Audit.find(where).sort('-at').limit(Math.min(Number(limit), 500)).populate('actor', 'name email');
    await audit(req, 'Read', 'Viewed audit trail', `${rows.length} rows`);
    res.json({ rows });
  } catch (e) { next(e); }
});

router.get('/changes', can('audit'), async (req, res, next) => {
  try {
    const where = req.query.contact ? { contact: req.query.contact } : {};
    const rows = await ChangeLog.find(where).sort('-createdAt').limit(300)
      .populate('actor', 'name').populate('contact', 'name');
    res.json({ rows });
  } catch (e) { next(e); }
});

module.exports = router;
