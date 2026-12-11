const { Contact, Audit } = require('../models');

/**
 * The single most important control in this system.
 *
 * Under the Spam Act 2003 every message sent to someone who has unsubscribed is a
 * separate contravention. ACMA has penalised businesses for exactly this over
 * WhatsApp. Four agents cannot remember opt-outs across thousands of contacts, so
 * it is enforced here, server side, and it has no override.
 *
 * Opting out of marketing does NOT stop service messages about an active enquiry.
 * Someone mid-settlement who unsubscribes from market updates still needs to hear
 * about their settlement.
 */
async function assertCanSend({ contactId, category, actorId, ip }) {
  const contact = await Contact.findById(contactId);
  if (!contact) { const e = new Error('Contact not found.'); e.status = 404; throw e; }

  const isMarketing = String(category).toLowerCase() === 'marketing';
  if (isMarketing && contact.consent.marketing !== 'on') {
    await Audit.create({
      actor: actorId, type: 'Deny', action: 'Blocked marketing send',
      detail: `${contact.name} | consent ${contact.consent.marketing} | rejected by API`, ip
    });
    const e = new Error(
      contact.consent.marketing === 'out'
        ? 'This contact has opted out of marketing. Sending a commercial message to an unsubscribed person is a separate contravention of the Spam Act 2003 per message.'
        : 'This contact has not opted in to marketing. Utility messages about their own enquiry are still allowed.');
    e.status = 403; e.code = 'consent_blocked';
    throw e;
  }
  return contact;
}

/** STOP handling. Case insensitive, whitespace tolerant, matched on inbound text. */
const OPT_OUT_WORDS = ['stop','unsubscribe','opt out','optout','no more','remove me'];
const isOptOut = text =>
  OPT_OUT_WORDS.some(w => String(text || '').trim().toLowerCase().replace(/[^a-z ]/g,'').includes(w));

async function recordOptOut(contactId, { message, source = 'Inbound keyword', actorId, ip }) {
  const c = await Contact.findByIdAndUpdate(contactId, {
    $set: {
      'consent.marketing': 'out',
      'consent.optedOutAt': new Date(),
      'consent.optOutMessage': message || '',
      'consent.source': source
    }
  }, { new: true });
  await Audit.create({ actor: actorId, type: 'Write', action: 'Recorded opt-out',
    detail: `${c ? c.name : contactId} | ${source}`, ip });
  return c;
}

module.exports = { assertCanSend, isOptOut, recordOptOut, OPT_OUT_WORDS };
