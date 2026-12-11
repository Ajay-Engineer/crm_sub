/**
 * Seed. Safe to run more than once: it upserts groups, templates and settings,
 * and only creates sample client data when the database is empty.
 *
 * Groups and their page permissions mirror the front end exactly. If they drift,
 * the interface shows a menu the API then refuses, which is the worst outcome.
 */
const bcrypt = require('bcryptjs');
const { connect } = require('../config/db');
const { Group, User, Template, Settings, Contact, Conversation, Message, Engagement, NpsResponse, Task } = require('../models');
const { scoreLead } = require('../services/scoring');

const GROUPS = [
  { key: 'g1', name: 'Administrators', system: true,
    desc: 'Full access. Cannot be restricted, which prevents lockout.', perms: {} },
  { key: 'g2', name: 'Buyers agents', system: false,
    desc: 'Day to day lead work. No admin tooling.',
    perms: { dashboard:'view', myday:'edit', inbox:'edit', pipeline:'edit', contacts:'edit',
             duplicates:'edit', reports:'view', builder:'view' } },
  { key: 'g3', name: 'Marketing', system: false,
    desc: 'Campaign and content work. No access to client conversations.',
    perms: { dashboard:'view', myday:'edit', revenue:'view', reports:'edit', builder:'edit',
             templates:'edit', bot:'edit' } },
  { key: 'g4', name: 'Compliance', system: false,
    desc: 'Privacy and audit oversight. Read only on contact data.',
    perms: { dashboard:'view', myday:'view', contacts:'view', privacy:'edit', audit:'view' } },
  { key: 'g5', name: 'Manager reports', system: false,
    desc: 'Revenue oversight. Aggregate performance without individual client data.',
    perms: { dashboard:'view', myday:'view', revenue:'edit', reports:'view', builder:'edit', pipeline:'view' } }
];

const TEMPLATES = [
  { name: 'welcome_qualification_form', category: 'Utility', status: 'Approved', language: 'en', hasFlow: true,
    body: 'Hi {{1}}, thanks for getting in touch with Suburb Experts. Tap below to tell us what you are after. It takes about 30 seconds.' },
  { name: 'session_booking_reminder', category: 'Utility', status: 'Approved',
    body: 'Hi {{1}}, a reminder about your strategy session on {{2}}. Reply here if you need to change it.' },
  { name: 'inspection_update', category: 'Utility', status: 'Approved',
    body: 'Hi {{1}}, we inspected {{2}} today. The notes are on the way through.' },
  { name: 'monthly_market_update', category: 'Marketing', status: 'Approved',
    body: 'Hi {{1}}, here is this month\'s market update for {{2}}. Reply STOP to unsubscribe.' },
  { name: 'reengage_cold_lead', category: 'Marketing', status: 'Pending',
    body: 'Hi {{1}}, still looking in {{2}}? Reply STOP to unsubscribe.' },
  { name: 'login_code', category: 'Authentication', status: 'Approved',
    body: 'Your Suburb Experts code is {{1}}. It expires in 10 minutes.' }
];

const AGENTS = [
  { name: 'Jeyanthy Robertson', email: 'admin@cjvpartners.com.au', groups: ['g1','g2'] },
  { name: 'Marcus Hale',        email: 'marcus@suburbexperts.com.au', groups: ['g2','g5'] },
  { name: 'Priya Nair',         email: 'priya@suburbexperts.com.au',  groups: ['g2','g3'] },
  { name: 'Tom Baxter',         email: 'tom@suburbexperts.com.au',    groups: ['g2','g4'] }
];

const SAMPLE = [
  { name:'Rebecca Nguyen', phone:'+61400111222', suburb:'Parramatta NSW', budget:'$900k to $1.1m',
    timeline:'Next 4 to 8 weeks', finance:'Pre-approved', intent:'Buying an investment property',
    stage:'client', consent:'on' },
  { name:'David Chen', phone:'+61400333444', suburb:'Box Hill VIC', budget:'$1.1m to $1.4m',
    timeline:'3 to 6 months', finance:'In progress', intent:'Upsizing or downsizing', stage:'session', consent:'on' },
  { name:'Aisha Rahman', phone:'+61400555666', suburb:'Logan QLD', budget:'$600k to $750k',
    timeline:'Next 4 to 8 weeks', finance:'Pre-approved', intent:'Buying my first home', stage:'qualified', consent:'off' },
  { name:'Michael Doherty', phone:'+61400777888', suburb:'Not sure yet', budget:'Not sure yet',
    timeline:'Just researching', finance:'Not started yet', intent:'Just researching for now', stage:'new', consent:'off' },
  { name:'Sophie Turner', phone:'+61400999000', suburb:'Adelaide SA', budget:'$750k to $900k',
    timeline:'6 to 12 months', finance:'In progress', intent:'Buying through my SMSF', stage:'brief', consent:'out' }
];

async function seed(exitOnFinish = true) {
  await connect();

  for (const g of GROUPS)
    await Group.findOneAndUpdate({ key: g.key }, { $set: g }, { upsert: true });
  console.log(`[seed] ${GROUPS.length} groups`);

  for (const t of TEMPLATES)
    await Template.findOneAndUpdate({ name: t.name }, { $setOnInsert: t }, { upsert: true });
  console.log(`[seed] ${TEMPLATES.length} templates`);

  await Settings.findOneAndUpdate({ key: 'default' }, { $setOnInsert: {
    key: 'default', costPerHour: 95,
    nps: { enabled: true, daysAfterSettlement: 14,
           question: 'How likely are you to recommend Suburb Experts to a friend?' },
    assignment: { roundRobin: true, skipAway: true },
    afterHoursMessage: 'Thanks for your message. Our team is back from 9am and will reply then.',
    policyVersion: 'v3'
  } }, { upsert: true });

  const currentSettings = await Settings.findOne({ key: 'default' });
  if (currentSettings?.sampleFlushed) {
    console.log('[seed] database is flushed, skipping sample users and sample data');
    if (exitOnFinish) process.exit(0);
    return;
  }

  const pw = process.env.SEED_PASSWORD || 'ChangeThisNow2026!';
  const users = [];
  for (const a of AGENTS) {
    let u = await User.findOne({ email: a.email });
    if (!u) u = await User.create({ ...a, passwordHash: await bcrypt.hash(pw, 12) });
    users.push(u);
  }
  console.log(`[seed] ${users.length} users. Password for new accounts: ${pw}`);

  if (await Contact.countDocuments()) {
    console.log('[seed] contacts exist, leaving client data alone');
    if (exitOnFinish) process.exit(0);
    return;
  }

  for (const [i, s] of SAMPLE.entries()) {
    const sc = scoreLead({ timeline: s.timeline, finance: s.finance, budget: s.budget, area: s.suburb, intent: s.intent });
    const c = await Contact.create({
      name: s.name, phone: s.phone, channel: 'whatsapp', suburb: s.suburb, budget: s.budget,
      timeline: s.timeline, finance: s.finance, persona: sc.persona, stage: s.stage,
      score: sc.score, scoreBreakdown: sc.breakdown, agent: users[i % users.length]._id,
      source: 'WhatsApp inbound',
      consent: { marketing: s.consent, service: true, policyVersion: 'v3',
                 source: s.consent === 'on' ? 'Qualification form' : s.consent === 'out' ? 'Replied STOP' : 'Not given',
                 givenAt: s.consent === 'on' ? new Date() : undefined,
                 optedOutAt: s.consent === 'out' ? new Date() : undefined }
    });
    const convo = await Conversation.create({
      contact: c._id, channel: 'whatsapp', lastInboundAt: new Date(Date.now() - i * 3600000),
      windowExpiresAt: new Date(Date.now() + (24 - i * 4) * 3600000), unread: i === 0 ? 2 : 0
    });
    await Message.create({ conversation: convo._id, contact: c._id, direction: 'in',
      body: 'Hi, I saw your ad and I am looking to buy.', status: 'delivered' });

    if (s.stage === 'client') {
      await Engagement.create({ contact: c._id, fee: 16500, discount: 500, tier: 'Premium',
        hoursLogged: 38, directCosts: 850, signedAt: new Date(Date.now() - 40 * 86400000) });
      await NpsResponse.create({ contact: c._id, score: 10, comment: 'Found the place in five weeks.' });
    }
    await Task.create({ contact: c._id, title: `Follow up with ${s.name.split(' ')[0]}`,
      dueAt: new Date(Date.now() + (i - 1) * 86400000), assignee: users[i % users.length]._id });
  }
  console.log(`[seed] ${SAMPLE.length} sample contacts with conversations, tasks and engagements`);
  if (exitOnFinish) process.exit(0);
}

module.exports = { seed };

if (require.main === module) {
  seed(true).catch(e => { console.error('[seed] failed', e); process.exit(1); });
}
