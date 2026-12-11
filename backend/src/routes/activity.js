/**
 * Everything that hangs off a contact record: tasks, notes, calls, files,
 * NPS responses and the merged activity timeline.
 *
 * The timeline is the answer to "what has happened with this lead?", which is
 * the first question an agent asks. Four sources merged into one ordered feed.
 */
const router = require('express').Router();
const { z } = require('zod');
const { Task, Note, Call, File, Message, ChangeLog, NpsResponse, Contact } = require('../models');
const { can } = require('../middleware/auth');
const { audit } = require('../middleware/audit');

/* ---------- Tasks ---------- */
router.get('/tasks', can('myday'), async (req, res, next) => {
  try {
    const { scope = 'mine', done } = req.query;
    const where = {};
    if (scope === 'mine') where.assignee = req.user._id;
    if (done !== undefined) where.done = done === 'true';
    const rows = await Task.find(where).sort('dueAt').limit(300)
      .populate('contact', 'name').populate('assignee', 'name');
    const now = new Date();
    res.json({
      rows,
      counts: {
        overdue: rows.filter(r => !r.done && r.dueAt && r.dueAt < now).length,
        today:   rows.filter(r => !r.done && r.dueAt && r.dueAt.toDateString() === now.toDateString()).length
      }
    });
  } catch (e) { next(e); }
});

router.post('/tasks', can('myday', 'edit'), async (req, res, next) => {
  try {
    const body = z.object({
      contact: z.string().optional(), title: z.string().min(2),
      dueAt: z.string().optional(), assignee: z.string().optional()
    }).parse(req.body);
    const t = await Task.create({ ...body, assignee: body.assignee || req.user._id });
    await audit(req, 'Write', 'Created task', t.title);
    res.status(201).json(t);
  } catch (e) { next(e); }
});

router.patch('/tasks/:id', can('myday', 'edit'), async (req, res, next) => {
  try {
    const t = await Task.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!t) return res.status(404).json({ error: { code: 'not_found', message: 'Task not found.' } });
    await audit(req, 'Write', req.body.done ? 'Completed task' : 'Updated task', t.title);
    res.json(t);
  } catch (e) { next(e); }
});

/* ---------- Notes ---------- */
router.post('/contacts/:id/notes', can('contacts', 'edit'), async (req, res, next) => {
  try {
    const body = z.object({ body: z.string().min(1) }).parse(req.body);
    const n = await Note.create({ contact: req.params.id, body: body.body, author: req.user._id });
    await audit(req, 'Write', 'Added note', `contact ${req.params.id}`);
    res.status(201).json(n);
  } catch (e) { next(e); }
});

/* ---------- Calls ---------- */
router.post('/contacts/:id/calls', can('contacts', 'edit'), async (req, res, next) => {
  try {
    const body = z.object({
      direction: z.enum(['Inbound', 'Outbound']),
      minutes: z.coerce.number().int().min(1).max(600),
      note: z.string().optional()
    }).parse(req.body);
    const c = await Call.create({ ...body, contact: req.params.id, loggedBy: req.user._id });
    await audit(req, 'Write', 'Logged call', `${body.direction} ${body.minutes} min`);
    res.status(201).json(c);
  } catch (e) { next(e); }
});

/* ---------- Files ---------- */
router.post('/contacts/:id/files', can('contacts', 'edit'), async (req, res, next) => {
  try {
    const body = z.object({
      name: z.string().min(1), kind: z.string().optional(),
      size: z.coerce.number().optional(), url: z.string().optional()
    }).parse(req.body);
    const f = await File.create({ ...body, contact: req.params.id, uploadedBy: req.user._id });
    await audit(req, 'Write', 'Attached file', body.name);
    res.status(201).json(f);
  } catch (e) { next(e); }
});

/* ---------- NPS ---------- */
router.post('/contacts/:id/nps', can('contacts', 'edit'), async (req, res, next) => {
  try {
    const body = z.object({
      score: z.coerce.number().int().min(0).max(10), comment: z.string().optional()
    }).parse(req.body);
    const n = await NpsResponse.create({ ...body, contact: req.params.id });
    await audit(req, 'Write', 'Recorded NPS response', `score ${body.score}`);
    res.status(201).json(n);
  } catch (e) { next(e); }
});

/* ---------- The merged timeline ---------- */
router.get('/contacts/:id/timeline', can('contacts'), async (req, res, next) => {
  try {
    const id = req.params.id;
    const contact = await Contact.findById(id);
    if (!contact) return res.status(404).json({ error: { code: 'not_found', message: 'That contact does not exist.' } });

    const [msgs, notes, calls, tasks, changes, files, nps] = await Promise.all([
      Message.find({ contact: id }).sort('-createdAt').limit(100),
      Note.find({ contact: id }).populate('author', 'name'),
      Call.find({ contact: id }).populate('loggedBy', 'name'),
      Task.find({ contact: id }).populate('assignee', 'name'),
      ChangeLog.find({ contact: id }).populate('actor', 'name'),
      File.find({ contact: id }),
      NpsResponse.find({ contact: id })
    ]);

    const items = [
      ...msgs.map(m => ({ kind: 'message', at: m.createdAt,
        text: `${m.direction === 'in' ? 'Received' : 'Sent'}: ${(m.body || '').slice(0, 160)}`, by: m.sentBy })),
      ...notes.map(n => ({ kind: 'note', at: n.createdAt, text: n.body, by: n.author?.name })),
      ...calls.map(c => ({ kind: 'call', at: c.createdAt,
        text: `${c.direction} call, ${c.minutes} min. ${c.note || ''}`.trim(), by: c.loggedBy?.name })),
      ...tasks.map(t => ({ kind: 'task', at: t.createdAt,
        text: `${t.done ? 'Completed' : 'Open'}: ${t.title}`, by: t.assignee?.name })),
      ...changes.map(c => ({ kind: 'change', at: c.createdAt,
        text: `${c.field}: ${c.from || 'empty'} to ${c.to}`, by: c.actor?.name || c.source })),
      ...files.map(f => ({ kind: 'file', at: f.createdAt, text: `Attached ${f.name}` })),
      ...nps.map(n => ({ kind: 'nps', at: n.respondedAt, text: `NPS ${n.score}. ${n.comment || ''}`.trim() }))
    ].sort((a, b) => new Date(b.at) - new Date(a.at));

    await audit(req, 'Read', 'Viewed activity timeline', contact.name);
    res.json({ rows: items });
  } catch (e) { next(e); }
});

module.exports = router;
