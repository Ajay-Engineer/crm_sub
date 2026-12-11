/**
 * WhatsApp message templates.
 *
 * Meta has three template categories: Utility, Marketing and Authentication.
 * Service is a message type, not a category. A QA review once flagged a fourth
 * category; it does not exist, and the note is kept in the specification so the
 * next reviewer does not repeat it.
 *
 * Templates here are a local cache of what Meta holds. Approval happens at Meta.
 */
const router = require('express').Router();
const { z } = require('zod');
const { Template } = require('../models');
const { can } = require('../middleware/auth');
const { audit } = require('../middleware/audit');

router.get('/', can('templates'), async (req, res, next) => {
  try {
    const rows = await Template.find().sort('name');
    res.json({ rows,
      counts: {
        approved: rows.filter(r => r.status === 'Approved').length,
        pending:  rows.filter(r => r.status === 'Pending').length,
        rejected: rows.filter(r => r.status === 'Rejected').length
      } });
  } catch (e) { next(e); }
});

/**
 * Sendable templates for a given contact. The inbox picker uses this so an agent
 * is never shown a template they are not allowed to send. Filtering here rather
 * than in the interface means the rule holds even if the interface changes.
 */
router.get('/sendable', can('inbox'), async (req, res, next) => {
  try {
    const { Contact } = require('../models');
    const contact = req.query.contact ? await Contact.findById(req.query.contact) : null;
    const rows = await Template.find({ status: 'Approved' }).sort('name');
    const optedIn = contact?.consent?.marketing === 'on';
    res.json({
      rows: rows.map(t => ({
        name: t.name, category: t.category, body: t.body, language: t.language, hasFlow: t.hasFlow,
        allowed: t.category !== 'Marketing' || optedIn,
        blockedReason: t.category === 'Marketing' && !optedIn
          ? (contact?.consent?.marketing === 'out'
              ? 'This contact has opted out of marketing.'
              : 'This contact has not opted in to marketing.')
          : null
      }))
    });
  } catch (e) { next(e); }
});

router.post('/', can('templates', 'edit'), async (req, res, next) => {
  try {
    const body = z.object({
      name: z.string().regex(/^[a-z0-9_]+$/, 'Use lower case letters, numbers and underscores only.'),
      category: z.enum(['Utility','Marketing','Authentication']),
      language: z.string().default('en_AU'),
      body: z.string().min(10), hasFlow: z.boolean().optional()
    }).parse(req.body);
    if (await Template.findOne({ name: body.name }))
      return res.status(409).json({ error: { code: 'exists', message: 'A template with that name already exists.' } });
    const t = await Template.create({ ...body, status: 'Pending' });
    await audit(req, 'Admin', 'Created template', `${t.name} | ${t.category} | submitted to Meta for approval`);
    res.status(201).json(t);
  } catch (e) { next(e); }
});

router.patch('/:id', can('templates', 'edit'), async (req, res, next) => {
  try {
    const t = await Template.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!t) return res.status(404).json({ error: { code: 'not_found', message: 'Template not found.' } });
    await audit(req, 'Admin', 'Updated template', `${t.name} | ${t.status}`);
    res.json(t);
  } catch (e) { next(e); }
});

module.exports = router;
