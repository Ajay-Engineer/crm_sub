/**
 * Privacy Act 1988 obligations.
 *
 * Access and correction requests have a 30 day clock (APP 12 and 13). Notifiable
 * data breaches have a 30 day assessment clock. Both clocks are set here rather
 * than tracked in someone's inbox, because a missed clock is the breach.
 */
const router = require('express').Router();
const { z } = require('zod');
const { PrivacyRequest, Breach, Contact, Message, Note, Call, Task, ChangeLog, Audit } = require('../models');
const { can, adminOnly } = require('../middleware/auth');
const { audit } = require('../middleware/audit');

const addDays = (d, n) => new Date(d.getTime() + n * 86400000);

router.get('/requests', can('privacy'), async (req, res, next) => {
  try {
    const rows = await PrivacyRequest.find().sort('-openedAt').populate('contact', 'name email');
    const now = new Date();
    for (const r of rows) if (r.status !== 'Completed' && r.dueAt && r.dueAt < now) r.status = 'Overdue';
    res.json({ rows, overdue: rows.filter(r => r.status === 'Overdue').length });
  } catch (e) { next(e); }
});

router.post('/requests', can('privacy', 'edit'), async (req, res, next) => {
  try {
    const body = z.object({
      contact: z.string().optional(),
      type: z.enum(['Access','Correction','Deletion','Opt-out','Complaint']),
      notes: z.string().optional()
    }).parse(req.body);
    const openedAt = new Date();
    const r = await PrivacyRequest.create({ ...body, openedAt, dueAt: addDays(openedAt, 30) });
    await audit(req, 'Write', 'Logged privacy request', `${body.type} | due ${r.dueAt.toDateString()}`);
    res.status(201).json(r);
  } catch (e) { next(e); }
});

router.patch('/requests/:id', can('privacy', 'edit'), async (req, res, next) => {
  try {
    const patch = { ...req.body };
    if (patch.status === 'Completed') patch.closedAt = new Date();
    const r = await PrivacyRequest.findByIdAndUpdate(req.params.id, patch, { new: true });
    if (!r) return res.status(404).json({ error: { code: 'not_found', message: 'Request not found.' } });
    await audit(req, 'Write', 'Updated privacy request', `${r.type} | ${r.status}`);
    res.json(r);
  } catch (e) { next(e); }
});

/* APP 12: give the person everything held about them, in a readable form. */
router.get('/subject-access/:contactId', can('privacy'), async (req, res, next) => {
  try {
    const id = req.params.contactId;
    const contact = await Contact.findById(id).lean();
    if (!contact) return res.status(404).json({ error: { code: 'not_found', message: 'That contact does not exist.' } });
    const [messages, notes, calls, tasks, changes] = await Promise.all([
      Message.find({ contact: id }).lean(), Note.find({ contact: id }).lean(),
      Call.find({ contact: id }).lean(),   Task.find({ contact: id }).lean(),
      ChangeLog.find({ contact: id }).lean()
    ]);
    await audit(req, 'Export', 'Produced subject access package', `${contact.name} | ${messages.length} messages`);
    res.json({ contact, messages, notes, calls, tasks, changes,
      generatedAt: new Date(),
      note: 'Provided under Australian Privacy Principle 12. Includes automated lead scoring and how it was calculated.' });
  } catch (e) { next(e); }
});

/* Breaches. Only an admin may open or close one. */
router.get('/breaches', adminOnly, async (req, res, next) => {
  try { res.json({ rows: await Breach.find().sort('-discoveredAt') }); } catch (e) { next(e); }
});

router.post('/breaches', adminOnly, async (req, res, next) => {
  try {
    const body = z.object({
      what: z.string().min(5), dataInvolved: z.string().optional(),
      peopleAffected: z.coerce.number().optional()
    }).parse(req.body);
    const discoveredAt = new Date();
    const b = await Breach.create({ ...body, discoveredAt, assessmentDueAt: addDays(discoveredAt, 30) });
    await audit(req, 'Admin', 'Opened breach assessment',
      `${body.what} | assessment due ${b.assessmentDueAt.toDateString()} under the NDB scheme`);
    res.status(201).json(b);
  } catch (e) { next(e); }
});

router.patch('/breaches/:id', adminOnly, async (req, res, next) => {
  try {
    const b = await Breach.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!b) return res.status(404).json({ error: { code: 'not_found', message: 'Breach record not found.' } });
    await audit(req, 'Admin', 'Updated breach assessment', `${b.what} | ${b.status}`);
    res.json(b);
  } catch (e) { next(e); }
});

module.exports = router;
