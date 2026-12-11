const router = require('express').Router();
const { Contact, Conversation, Message, Audit, User, Settings } = require('../models');
const { scoreLead } = require('../services/scoring');
const wa = require('../services/whatsapp');

function normalizePhone(p) {
  if (!p) return '';
  let raw = String(p).replace(/\D/g, '');
  if (raw.startsWith('0') && raw.length === 10) {
    raw = '61' + raw.slice(1);
  }
  return raw;
}

/* Round robin helper, skipping away agents */
async function nextAgent() {
  const s = await Settings.findOne({ key: 'default' });
  const where = { groups: 'g2' };
  if (s?.assignment?.skipAway !== false) where.away = false;
  const agents = await User.find(where).sort('_id');
  if (!agents.length) return s?.assignment?.fallbackAgent || null;
  const counts = await Contact.aggregate([
    { $match: { agent: { $in: agents.map(a => a._id) }, deletedAt: null } },
    { $group: { _id: '$agent', n: { $sum: 1 } } }
  ]);
  const byId = Object.fromEntries(counts.map(c => [String(c._id), c.n]));
  return agents.sort((a, b) => (byId[a._id] || 0) - (byId[b._id] || 0))[0]._id;
}

/* POST /api/public/leads - Ingest website chatbot submissions */
router.post('/', async (req, res, next) => {
  try {
    const {
      form_type = 'enquiry',
      full_name,
      phone_number,
      phone,
      email,
      suburb,
      area,
      budget,
      timeline,
      intent,
      finance,
      notes,
      source,
      campaign,
      consent = true
    } = req.body || {};

    const name = full_name?.trim() || 'Website Lead';
    const contactPhone = (phone_number || phone || '').trim();
    const contactEmail = (email || '').trim().toLowerCase();
    const targetArea = (area || suburb || 'Not set').trim();
    const targetBudget = budget || 'Not set';
    const targetTimeline = timeline || 'Not set';

    if (!contactPhone && !contactEmail) {
      return res.status(400).json({
        error: { code: 'validation', message: 'Full name and phone number or email are required.' }
      });
    }

    const normPhone = normalizePhone(contactPhone);
    let contact = null;

    if (normPhone) {
      const candidates = [contactPhone, normPhone, '+' + normPhone].filter(Boolean);
      if (normPhone.startsWith('61') && normPhone.length === 11) {
        candidates.push('0' + normPhone.slice(2));
      }
      contact = await Contact.findOne({
        $or: [
          { phone: { $in: candidates } },
          { phone: new RegExp(normPhone.slice(-9) + '$') }
        ],
        deletedAt: null
      });
    }
    if (!contact && contactEmail) {
      contact = await Contact.findOne({ email: contactEmail, deletedAt: null });
    }

    const isPreQual = form_type === 'prequalification' || Boolean(intent || finance);

    if (isPreQual) {
      const answers = {
        intent: intent || 'Just researching for now',
        budget: targetBudget,
        area: targetArea,
        timeline: targetTimeline,
        finance: finance || 'Not started yet',
        notes: notes || '',
        consent: consent ? 'yes' : 'no'
      };
      const s = scoreLead(answers);

      if (!contact) {
        const agentId = await nextAgent();
        contact = await Contact.create({
          name,
          phone: normPhone || contactPhone,
          email: contactEmail,
          channel: normPhone ? 'whatsapp' : 'web',
          source: source || 'Website Chatbot (Prequalification Form)',
          campaign: campaign || 'Website Prequalification Form',
          agent: agentId,
          suburb: targetArea,
          budget: targetBudget,
          timeline: targetTimeline,
          finance: finance || 'Not started yet',
          score: s.score,
          scoreBreakdown: s.breakdown,
          persona: s.persona,
          qualification: answers,
          stage: 'qualified',
          consent: {
            marketing: consent ? 'on' : 'off',
            service: true,
            source: 'Website Chatbot (Prequalification)',
            givenAt: new Date(),
            policyVersion: 'v3'
          }
        });
      } else {
        contact.score = s.score;
        contact.scoreBreakdown = s.breakdown;
        contact.persona = s.persona;
        if (targetArea !== 'Not set') contact.suburb = targetArea;
        if (targetBudget !== 'Not set') contact.budget = targetBudget;
        if (targetTimeline !== 'Not set') contact.timeline = targetTimeline;
        if (finance) contact.finance = finance;
        contact.qualification = answers;
        if (contact.stage === 'new') contact.stage = 'qualified';
        await contact.save();
      }

      // Ensure conversation & open 24h window
      let convo = await Conversation.findOne({ contact: contact._id });
      if (!convo) {
        convo = await Conversation.create({
          contact: contact._id,
          channel: normPhone ? 'whatsapp' : 'web',
          status: 'open',
          unread: 1,
          lastInboundAt: new Date(),
          windowExpiresAt: new Date(Date.now() + 24 * 3600 * 1000)
        });
      } else {
        if (normPhone) convo.channel = 'whatsapp';
        convo.unread += 1;
        convo.windowExpiresAt = new Date(Date.now() + 24 * 3600 * 1000);
        await convo.save();
      }

      await Message.create({
        conversation: convo._id,
        contact: contact._id,
        direction: 'system',
        body: `Lead qualified via Website Chatbot (Prequalification Form) - Quality Score: ${s.score}/100, Persona: ${s.persona}`,
        formAnswers: Object.entries(answers).map(([k, v]) => ({ k, v: String(v) })),
        status: 'delivered'
      });

      if (notes && notes.trim()) {
        await Message.create({
          conversation: convo._id,
          contact: contact._id,
          direction: 'in',
          body: `User note: ${notes.trim()}`,
          status: 'delivered'
        });
      }

      // Automatically dispatch WhatsApp confirmation to the lead
      if (normPhone) {
        try {
          const firstName = (contact.name || '').split(' ')[0] || 'there';
          const autoReply = `Hi ${firstName}, thank you for your enquiry with Suburb Experts! Our Sydney buyer's agent team has received your details and is preparing your suburb report now.`;
          const sent = await wa.sendText(normPhone, autoReply);
          await Message.create({
            conversation: convo._id,
            contact: contact._id,
            direction: 'out',
            body: autoReply,
            wamid: sent?.messages?.[0]?.id,
            status: 'sent'
          });
        } catch (err) {
          console.error('[publicLeads] Auto WhatsApp failed:', err.message);
        }
      }

      await Audit.create({
        type: 'Write',
        action: 'Captured Website Prequalification Lead',
        detail: `${contact.name} | Score: ${s.score} | Persona: ${s.persona}`
      });

    } else {
      // Enquiry Form
      if (!contact) {
        const agentId = await nextAgent();
        contact = await Contact.create({
          name,
          phone: normPhone || contactPhone,
          email: contactEmail,
          channel: normPhone ? 'whatsapp' : 'web',
          source: source || 'Website Enquiry Form',
          campaign: campaign || 'Website Instant Form',
          agent: agentId,
          suburb: targetArea,
          budget: targetBudget,
          timeline: targetTimeline,
          stage: 'new',
          consent: {
            marketing: consent ? 'on' : 'off',
            service: true,
            source: 'Website Chatbot (Enquiry Form)',
            givenAt: new Date(),
            policyVersion: 'v3'
          }
        });
      } else {
        if (targetArea !== 'Not set') contact.suburb = targetArea;
        if (targetBudget !== 'Not set') contact.budget = targetBudget;
        if (targetTimeline !== 'Not set') contact.timeline = targetTimeline;
        await contact.save();
      }

      let convo = await Conversation.findOne({ contact: contact._id });
      if (!convo) {
        convo = await Conversation.create({
          contact: contact._id,
          channel: normPhone ? 'whatsapp' : 'web',
          status: 'open',
          unread: 1,
          lastInboundAt: new Date(),
          windowExpiresAt: new Date(Date.now() + 24 * 3600 * 1000)
        });
      } else {
        if (normPhone) convo.channel = 'whatsapp';
        convo.unread += 1;
        convo.windowExpiresAt = new Date(Date.now() + 24 * 3600 * 1000);
        await convo.save();
      }

      await Message.create({
        conversation: convo._id,
        contact: contact._id,
        direction: 'system',
        body: `Lead captured via Website Form - Suburb: ${targetArea}, Budget: ${targetBudget}, Timeline: ${targetTimeline}`,
        status: 'delivered'
      });

      if (notes && notes.trim()) {
        await Message.create({
          conversation: convo._id,
          contact: contact._id,
          direction: 'in',
          body: `User note: ${notes.trim()}`,
          status: 'delivered'
        });
      }

      // Automatically dispatch WhatsApp confirmation to the lead
      if (normPhone) {
        try {
          const firstName = (contact.name || '').split(' ')[0] || 'there';
          const autoReply = `Hi ${firstName}, thank you for reaching out to Suburb Experts! We have received your request for ${targetArea} and our team will get back to you shortly.`;
          const sent = await wa.sendText(normPhone, autoReply);
          await Message.create({
            conversation: convo._id,
            contact: contact._id,
            direction: 'out',
            body: autoReply,
            wamid: sent?.messages?.[0]?.id,
            status: 'sent'
          });
        } catch (err) {
          console.error('[publicLeads] Auto WhatsApp failed:', err.message);
        }
      }

      await Audit.create({
        type: 'Write',
        action: 'Captured Website Instant Lead',
        detail: `${contact.name} | ${contact.phone || contact.email} | Suburb: ${targetArea}`
      });
    }

    return res.status(201).json({
      success: true,
      message: 'Lead record processed successfully.',
      contact: {
        id: contact._id,
        name: contact.name,
        stage: contact.stage,
        score: contact.score,
        persona: contact.persona
      }
    });

  } catch (err) {
    next(err);
  }
});

module.exports = router;
