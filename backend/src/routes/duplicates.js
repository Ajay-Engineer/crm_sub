/**
 * Duplicate detection and merge.
 *
 * Multi-channel is how duplicates get made: the same person messages on WhatsApp,
 * fills the web form, then replies to an Instagram ad. Match on phone first
 * because it is the strongest signal, then email, then name plus suburb.
 *
 * We never merge automatically. A merge is irreversible, so a person decides.
 */
const router = require('express').Router();
const { Contact, Conversation, Message, Note, Task, Call, File, ChangeLog, Engagement } = require('../models');
const { can } = require('../middleware/auth');
const { audit } = require('../middleware/audit');

const digits = s => String(s || '').replace(/\D/g, '').slice(-9);

router.get('/', can('contacts'), async (req, res, next) => {
  try {
    const rows = await Contact.find({ deletedAt: null }).lean();
    const seen = new Map(), pairs = [];

    const push = (key, c, why, confidence) => {
      if (seen.has(key)) pairs.push({ why, confidence, a: seen.get(key), b: c });
      else seen.set(key, c);
    };
    for (const c of rows) {
      if (c.phone) push('p:' + digits(c.phone), c, 'Same phone number', 'High');
      else if (c.email) push('e:' + c.email.toLowerCase(), c, 'Same email address', 'High');
      else push('n:' + (c.name || '').toLowerCase() + '|' + (c.suburb || '').toLowerCase(), c, 'Same name and suburb', 'Medium');
    }
    // The older record is the one to keep. Work it out, do not assume the first row.
    const out = pairs.map(p => {
      const older = new Date(p.a.createdAt) <= new Date(p.b.createdAt) ? p.a : p.b;
      return { ...p, keepId: older._id };
    });
    res.json({ rows: out });
  } catch (e) { next(e); }
});

router.post('/merge', can('contacts', 'edit'), async (req, res, next) => {
  try {
    const { keepId, mergeId } = req.body || {};
    if (!keepId || !mergeId || String(keepId) === String(mergeId))
      return res.status(400).json({ error: { code: 'bad_ids', message: 'Choose two different records.' } });

    const [keep, drop] = await Promise.all([Contact.findById(keepId), Contact.findById(mergeId)]);
    if (!keep || !drop) return res.status(404).json({ error: { code: 'not_found', message: 'One of those records is gone.' } });

    // Fill blanks on the kept record rather than overwriting anything.
    for (const f of ['phone','email','suburb','budget','persona','timeline','finance','source','campaign'])
      if (!keep[f] && drop[f]) keep[f] = drop[f];
    if (drop.score != null && (keep.score == null || drop.score > keep.score)) keep.score = drop.score;
    // Opt-out always wins. Merging must never restore marketing consent.
    if (drop.consent?.marketing === 'out') {
      keep.consent.marketing = 'out';
      keep.consent.optedOutAt = drop.consent.optedOutAt || new Date();
    }
    await keep.save();

    const move = { contact: keep._id };
    await Promise.all([
      Conversation.updateMany({ contact: drop._id }, move),
      Message.updateMany({ contact: drop._id }, move),
      Note.updateMany({ contact: drop._id }, move),
      Task.updateMany({ contact: drop._id }, move),
      Call.updateMany({ contact: drop._id }, move),
      File.updateMany({ contact: drop._id }, move),
      ChangeLog.updateMany({ contact: drop._id }, move),
      Engagement.updateMany({ contact: drop._id }, move)
    ]);
    drop.deletedAt = new Date();
    await drop.save();

    await ChangeLog.create({ contact: keep._id, field: 'Merge', from: String(drop._id), to: String(keep._id),
      source: 'Merge', actor: req.user._id });
    await audit(req, 'Write', 'Merged duplicate contacts', `kept ${keep.name} (${keep._id}), merged ${drop._id}`);
    res.json(keep);
  } catch (e) { next(e); }
});

module.exports = router;
