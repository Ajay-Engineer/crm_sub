const router = require('express').Router();
const { Conversation, Message, Contact, Template } = require('../models');
const { can } = require('../middleware/auth');
const { audit } = require('../middleware/audit');
const { assertCanSend } = require('../services/consent');
const wa = require('../services/whatsapp');

const HOURS_24 = 24 * 60 * 60 * 1000;

/**
 * Which channels have a 24 hour window.
 *
 * This was `c.channel !== 'whatsapp'`, which was wrong. Messenger and Instagram
 * carry the same 24 hour messaging window under Meta's platform policy, so the
 * app was happily offering agents a free-form reply that Meta would reject, on
 * two of its four channels. Email and the web widget genuinely have no window.
 */
const WINDOWED = ['whatsapp', 'messenger', 'instagram'];
const windowOpen = c => !WINDOWED.includes(c.channel)
  || (c.windowExpiresAt && c.windowExpiresAt > new Date());

/* GET /api/conversations */
router.get('/', can('inbox'), async (req, res, next) => {
  try {
    const { filter, channel } = req.query;
    const where = {};
    if (channel) where.channel = channel;
    if (filter === 'unread') where.unread = { $gt: 0 };
    if (filter === 'closing') where.windowExpiresAt = { $gt: new Date(), $lt: new Date(Date.now() + 4 * 3600 * 1000) };

    let rows = await Conversation.find(where).sort('-lastInboundAt').limit(100)
      .populate({ path: 'contact', select: 'name phone score stage agent consent suburb budget persona timeline finance source campaign qualification' });

    if (filter === 'mine')       rows = rows.filter(r => String(r.contact?.agent) === String(req.user._id));
    if (filter === 'unassigned') rows = rows.filter(r => !r.contact?.agent);

    const convoIds = rows.map(r => r._id);
    const allMessages = await Message.find({ conversation: { $in: convoIds } }).sort('createdAt');
    const messagesByConvo = {};
    for (const m of allMessages) {
      const cid = String(m.conversation);
      if (!messagesByConvo[cid]) messagesByConvo[cid] = [];
      messagesByConvo[cid].push(m);
    }

    res.json({
      rows: rows.map(r => ({
        ...r.toObject(),
        windowOpen: windowOpen(r),
        messages: messagesByConvo[String(r._id)] || []
      }))
    });
  } catch (e) { next(e); }
});

/* GET /api/conversations/:id/messages */
router.get('/:id/messages', can('inbox'), async (req, res, next) => {
  try {
    const rows = await Message.find({ conversation: req.params.id }).sort('createdAt').limit(200);
    res.json({ rows });
  } catch (e) { next(e); }
});

/**
 * POST /api/conversations/:id/messages
 *
 * Two rules enforced here, not in the interface:
 *  1. Outside the 24 hour window only an approved template may be sent.
 *  2. Marketing templates are blocked for contacts who have not opted in.
 */
router.post('/:id/messages', can('inbox', 'edit'), async (req, res, next) => {
  try {
    const { body, templateName, variables } = req.body || {};
    const convo = await Conversation.findById(req.params.id).populate('contact');
    if (!convo) return res.status(404).json({ error: { code: 'not_found', message: 'Conversation not found.' } });

    const open = windowOpen(convo);

    if (!open && !templateName) {
      const where = convo.channel === 'whatsapp' ? 'WhatsApp'
                  : convo.channel === 'messenger' ? 'Messenger' : 'Instagram';
      return res.status(422).json({ error: { code: 'window_closed',
        message: `The 24 hour window has closed. Free-form messages are rejected by ${where}. Send an approved template.` } });
    }

    let category = 'service', text = body, tpl = null;
    if (templateName) {
      tpl = await Template.findOne({ name: templateName });
      if (!tpl) return res.status(404).json({ error: { code: 'no_template', message: 'That template does not exist.' } });
      if (tpl.status !== 'Approved') {
        return res.status(422).json({ error: { code: 'template_not_approved',
          message: `That template is ${tpl.status} with Meta and cannot be sent.` } });
      }
      category = tpl.category;
      await assertCanSend({ contactId: convo.contact._id, category, actorId: req.user._id, ip: req.ip });
      text = (tpl.body || '').replace(/\{\{(\d)\}\}/g, (_, n) => (variables || [])[Number(n) - 1] ?? `{{${n}}}`);
    }

    if (!text || !String(text).trim())
      return res.status(400).json({ error: { code: 'empty', message: 'Write something first.' } });

    const msg = await Message.create({
      conversation: convo._id, contact: convo.contact._id, direction: 'out',
      body: text, templateName, category, status: 'queued', sentBy: req.user._id
    });

    try {
      const to = convo.contact.phone;
      let sent;
      if (templateName) {
        let vars = Array.isArray(variables) && variables.length > 0 ? variables : [];
        if (vars.length === 0 && tpl.body && /\{\{1\}\}/.test(tpl.body)) {
          const firstName = (convo.contact?.name || '').split(' ')[0] || 'there';
          vars = [firstName];
          if (/\{\{2\}\}/.test(tpl.body)) {
            vars.push(convo.contact?.suburb || 'your area');
          }
        }
        const components = vars.length > 0 ? [{
          type: 'body',
          parameters: vars.map(v => ({ type: 'text', text: String(v || '') }))
        }] : [];

        try {
          sent = await wa.sendTemplate(to, templateName, tpl.language || 'en', components);
        } catch (tplErr) {
          if (tplErr?.meta?.error?.code === 132001 && open) {
            console.warn(`Template "${templateName}" not found in Meta, falling back to text within open 24h window.`);
            sent = await wa.sendText(to, text);
          } else if (tplErr?.meta?.error?.code === 132001) {
            const e = new Error(`Template "${templateName}" is not registered in Meta WhatsApp Manager. Please create and approve it in Meta Business Suite.`);
            e.status = 422; e.code = 'template_not_in_meta';
            throw e;
          } else {
            throw tplErr;
          }
        }
      } else {
        sent = await wa.sendText(to, text);
      }
      msg.wamid = sent?.messages?.[0]?.id;
      msg.status = 'sent';
      await msg.save();
      if (tpl) { tpl.timesUsed += 1; tpl.lastUsedAt = new Date(); await tpl.save(); }
    } catch (err) {
      msg.status = 'failed'; msg.error = err.message; await msg.save();
      await audit(req, 'Write', 'Message failed to send', `${convo.contact.name} | ${err.message}`);
      return res.status(err.status || 502).json({ error: { code: err.code || 'send_failed', message: err.message }, message: msg });
    }

    await audit(req, 'Write', templateName ? 'Sent template' : 'Sent message',
      `${convo.contact.name} | ${templateName || 'free-form'}`);
    res.status(201).json(msg);
  } catch (e) { next(e); }
});

/* POST /api/conversations/:id/takeover  - stops the qualification bot permanently */
router.post('/:id/takeover', can('inbox', 'edit'), async (req, res, next) => {
  try {
    const c = await Conversation.findByIdAndUpdate(req.params.id,
      { formPending: false }, { new: true }).populate('contact', 'name');
    if (!c) return res.status(404).json({ error: { code: 'not_found', message: 'Conversation not found.' } });
    await Contact.findByIdAndUpdate(c.contact._id, { agent: req.user._id });
    await audit(req, 'Write', 'Took over from the form', c.contact.name);
    res.json(c);
  } catch (e) { next(e); }
});

module.exports = { router, HOURS_24 };
