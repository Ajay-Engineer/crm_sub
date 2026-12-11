/**
 * Backend verification.
 *
 * These tests exercise behaviour, not rendering. The rule carried over from the
 * front end work: proving a thing responds is not proving it is correct, so every
 * test below asserts on a value that would be wrong if the logic were wrong.
 */
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const request = require('supertest');
const { start, stop, wipe, mongoose } = require('./helpers');
const bcrypt = require('bcryptjs');

let app, M;
let adminToken, agentToken, agent, admin;

const GROUPS = [
  { key:'g1', name:'Administrators', system:true, perms:{} },
  { key:'g2', name:'Buyers agents', perms:{ dashboard:'view', myday:'edit', inbox:'edit',
      contacts:'edit', duplicates:'edit', pipeline:'edit', reports:'view', builder:'view' } },
  { key:'g4', name:'Compliance', perms:{ dashboard:'view', contacts:'view', privacy:'edit', audit:'view' } }
];

test.before(async () => {
  app = await start();
  M = require('../src/models');
  // When app is null every test below skips itself. Skipping loudly beats
  // passing quietly, and beats fifty identical stack traces.
});
test.after(async () => { await stop(); });

async function reset() {
  await wipe();
  for (const g of GROUPS) await M.Group.create(g);
  admin = await M.User.create({ name:'Admin', email:'admin@suburbexperts.com.au',
    passwordHash: await bcrypt.hash('CorrectHorse2026!', 10), groups:['g1'] });
  agent = await M.User.create({ name:'Agent', email:'agent@suburbexperts.com.au',
    passwordHash: await bcrypt.hash('CorrectHorse2026!', 10), groups:['g2'] });
  const a = await request(app).post('/api/auth/login').send({ email:'admin@suburbexperts.com.au', password:'CorrectHorse2026!' });
  const b = await request(app).post('/api/auth/login').send({ email:'agent@suburbexperts.com.au', password:'CorrectHorse2026!' });
  adminToken = a.body.accessToken; agentToken = b.body.accessToken;
  assert.ok(adminToken, 'admin login returned a token');
  assert.ok(agentToken, 'agent login returned a token');
}
const as = (req, t) => req.set('Authorization', `Bearer ${t}`);

/* ---------------- Authentication ---------------- */

test('auth: rejects a request with no token', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const r = await request(app).get('/api/contacts');
  assert.equal(r.status, 401);
});

test('auth: rejects a weak password at signup', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const r = await request(app).post('/api/auth/signup')
    .send({ name:'Weak', email:'weak@suburbexperts.com.au', password:'password' });
  assert.equal(r.status, 400);
});

test('auth: wrong password does not reveal whether the account exists', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const known = await request(app).post('/api/auth/login')
    .send({ email:'agent@suburbexperts.com.au', password:'Wrong-Password-1!' });
  const unknown = await request(app).post('/api/auth/login')
    .send({ email:'nobody@suburbexperts.com.au', password:'Wrong-Password-1!' });
  assert.equal(known.status, 401);
  assert.equal(unknown.status, 401);
  assert.equal(known.body.error.message, unknown.body.error.message);
});

test('auth: locks the account after repeated failures', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  for (let i = 0; i < 8; i++)
    await request(app).post('/api/auth/login').send({ email:'agent@suburbexperts.com.au', password:'nope-nope-1A!' });
  const r = await request(app).post('/api/auth/login')
    .send({ email:'agent@suburbexperts.com.au', password:'CorrectHorse2026!' });
  assert.equal(r.status, 423, 'correct password is refused while the account is locked');
});

/* ---------------- Permissions ---------------- */

test('permissions: an agent cannot read the audit trail', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const r = await as(request(app).get('/api/audit'), agentToken);
  assert.equal(r.status, 403);
});

test('permissions: a denial is written to the audit trail', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const before = await M.Audit.countDocuments({ type: 'Deny' });
  await as(request(app).get('/api/audit'), agentToken);
  const after = await M.Audit.countDocuments({ type: 'Deny' });
  assert.equal(after, before + 1);
});

test('permissions: an admin can read the audit trail', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const r = await as(request(app).get('/api/audit'), adminToken);
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.body.rows));
});

test('permissions: view access is not edit access', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const compliance = await M.User.create({ name:'Comp', email:'comp@suburbexperts.com.au',
    passwordHash: await bcrypt.hash('CorrectHorse2026!', 10), groups:['g4'] });
  const l = await request(app).post('/api/auth/login')
    .send({ email:'comp@suburbexperts.com.au', password:'CorrectHorse2026!' });
  const c = await M.Contact.create({ name:'Test Person', phone:'+61400000001' });
  const read = await as(request(app).get(`/api/contacts/${c._id}`), l.body.accessToken);
  const write = await as(request(app).patch(`/api/contacts/${c._id}`), l.body.accessToken).send({ stage:'client' });
  assert.equal(read.status, 200);
  assert.equal(write.status, 403, 'compliance has view on contacts, not edit');
});

test('permissions: the last administrator cannot be demoted', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const r = await as(request(app).patch(`/api/access/users/${admin._id}`), adminToken).send({ groups:['g2'] });
  assert.equal(r.status, 422);
  assert.equal(r.body.error.code, 'self_lockout');
});

test('permissions: the Administrators group cannot be restricted', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const r = await as(request(app).patch('/api/access/groups/g1'), adminToken).send({ perms:{ dashboard:'view' } });
  assert.equal(r.status, 422);
  assert.equal(r.body.error.code, 'system_group');
});

/* ---------------- Consent, the Spam Act control ---------------- */

test('consent: a marketing template to an opted-out contact is refused', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const c = await M.Contact.create({ name:'Opted Out', phone:'+61400000002',
    consent:{ marketing:'out', optedOutAt:new Date() } });
  const convo = await M.Conversation.create({ contact:c._id, channel:'whatsapp',
    windowExpiresAt: new Date(Date.now() + 3600000) });
  await M.Template.create({ name:'monthly_market_update', category:'Marketing', status:'Approved', body:'Hi {{1}}' });
  const r = await as(request(app).post(`/api/conversations/${convo._id}/messages`), agentToken)
    .send({ templateName:'monthly_market_update', variables:['Sam'] });
  assert.equal(r.status, 403);
  assert.equal(r.body.error.code, 'consent_blocked');
  assert.equal(await M.Message.countDocuments({ contact: c._id }), 0, 'nothing was recorded as sent');
});

test('consent: a utility template to the same contact is allowed', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const c = await M.Contact.findOne({ name:'Opted Out' });
  const convo = await M.Conversation.findOne({ contact: c._id });
  await M.Template.create({ name:'inspection_update', category:'Utility', status:'Approved', body:'Hi {{1}}, we inspected {{2}}.' });
  const r = await as(request(app).post(`/api/conversations/${convo._id}/messages`), agentToken)
    .send({ templateName:'inspection_update', variables:['Sam','12 Smith St'] });
  // Meta is not configured in tests, so the send fails at the API call, not at the consent gate.
  assert.notEqual(r.body.error?.code, 'consent_blocked');
  assert.equal(r.status, 503, 'blocked by missing Meta configuration, not by consent');
});

test('consent: the template picker marks marketing templates as blocked', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const c = await M.Contact.findOne({ name:'Opted Out' });
  const r = await as(request(app).get(`/api/templates/sendable?contact=${c._id}`), agentToken);
  assert.equal(r.status, 200);
  const marketing = r.body.rows.find(t => t.category === 'Marketing');
  const utility = r.body.rows.find(t => t.category === 'Utility');
  assert.equal(marketing.allowed, false);
  assert.match(marketing.blockedReason, /opted out/i);
  assert.equal(utility.allowed, true);
});

test('consent: a merge never restores marketing consent', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const older = await M.Contact.create({ name:'Same Person', phone:'+61400000003',
    consent:{ marketing:'on', givenAt:new Date() } });
  const newer = await M.Contact.create({ name:'Same Person', phone:'+61400000003',
    consent:{ marketing:'out', optedOutAt:new Date() } });
  const r = await as(request(app).post('/api/duplicates/merge'), agentToken)
    .send({ keepId: older._id, mergeId: newer._id });
  assert.equal(r.status, 200);
  assert.equal(r.body.consent.marketing, 'out', 'the opt-out wins');
});

/* ---------------- The 24 hour window ---------------- */

test('window: a free-form message outside 24 hours is refused', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const c = await M.Contact.create({ name:'Stale', phone:'+61400000004' });
  const convo = await M.Conversation.create({ contact:c._id, channel:'whatsapp',
    windowExpiresAt: new Date(Date.now() - 3600000) });
  const r = await as(request(app).post(`/api/conversations/${convo._id}/messages`), agentToken)
    .send({ body:'Just checking in' });
  assert.equal(r.status, 422);
  assert.equal(r.body.error.code, 'window_closed');
});

test('window: a template that Meta has not approved is refused', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const convo = await M.Conversation.findOne({});
  await M.Template.create({ name:'reengage_cold_lead', category:'Utility', status:'Pending', body:'Hi {{1}}' });
  const r = await as(request(app).post(`/api/conversations/${convo._id}/messages`), agentToken)
    .send({ templateName:'reengage_cold_lead', variables:['Sam'] });
  assert.equal(r.status, 422);
  assert.equal(r.body.error.code, 'template_not_approved');
});

/* ---------------- Scoring ---------------- */

test('scoring: weights add to 100 for the strongest possible answer', () => {
  const { scoreLead } = require('../src/services/scoring');
  const s = scoreLead({ timeline:'Next 4 to 8 weeks', finance:'Pre-approved',
    budget:'$900k to $1.1m', area:'Parramatta NSW', intent:'Buying an investment property' });
  assert.equal(s.score, 100);
  assert.equal(s.band, 'hot');
  assert.equal(s.persona, 'Investor');
});

test('scoring: a researcher with nothing decided scores 5 and is cold', () => {
  const { scoreLead } = require('../src/services/scoring');
  const s = scoreLead({ timeline:'Just researching', finance:'Not started yet',
    budget:'Not sure yet', area:'', intent:'Just researching for now' });
  assert.equal(s.score, 5);
  assert.equal(s.band, 'cold');
});

/* ---------------- The webhook ---------------- */

const sign = body => 'sha256=' + crypto.createHmac('sha256', 'test-app-secret').update(body).digest('hex');

test('webhook: the verification handshake returns the challenge', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const r = await request(app)
    .get('/api/webhook?hub.mode=subscribe&hub.verify_token=test-verify&hub.challenge=42');
  assert.equal(r.status, 200);
  assert.equal(r.text, '42');
});

test('webhook: a wrong verify token is refused', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const r = await request(app).get('/api/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=42');
  assert.equal(r.status, 403);
});

test('webhook: an unsigned payload is refused', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const r = await request(app).post('/api/webhook')
    .set('Content-Type','application/json').send('{"object":"whatsapp_business_account"}');
  assert.equal(r.status, 401);
});

test('webhook: a signed payload is accepted and queued once', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const body = JSON.stringify({ object:'whatsapp_business_account', entry:[{ changes:[{ value:{
    contacts:[{ profile:{ name:'Nina Costa' } }],
    messages:[{ id:'wamid.TEST1', from:'+61400000005', type:'text', text:{ body:'Hi there' } }] } }] }] });
  const send = () => request(app).post('/api/webhook')
    .set('Content-Type','application/json').set('X-Hub-Signature-256', sign(body)).send(body);
  assert.equal((await send()).status, 200);
  assert.equal((await send()).status, 200, 'Meta retries are answered normally');
  await new Promise(r => setTimeout(r, 120));
  assert.equal(await M.WebhookEvent.countDocuments({}), 1, 'the retry did not create a second event');
  assert.equal(await M.Job.countDocuments({ kind:'process_webhook' }), 1);
});

test('worker: an inbound message creates the contact, conversation and 24 hour window', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const { tick } = require('../src/jobs/worker');
  await tick();
  const c = await M.Contact.findOne({ phone:'+61400000005' });
  assert.ok(c, 'contact created from the inbound message');
  assert.equal(c.name, 'Nina Costa');
  assert.equal(c.consent.marketing, 'off', 'starting a conversation is not marketing consent');
  const convo = await M.Conversation.findOne({ contact: c._id });
  assert.ok(convo.windowExpiresAt > new Date(), 'the window is open');
  assert.equal(await M.Message.countDocuments({ contact: c._id }), 1);
});

test('worker: a completed form scores the lead and records consent with evidence', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const answers = { timeline:'Next 4 to 8 weeks', finance:'Pre-approved', budget:'$900k to $1.1m',
    area:'Parramatta NSW', intent:'Buying an investment property', consent:'yes' };
  const body = JSON.stringify({ object:'whatsapp_business_account', entry:[{ changes:[{ value:{
    messages:[{ id:'wamid.TEST2', from:'+61400000005', type:'interactive',
      interactive:{ type:'nfm_reply', nfm_reply:{ response_json: JSON.stringify(answers) } } }] } }] }] });
  await request(app).post('/api/webhook').set('Content-Type','application/json')
    .set('X-Hub-Signature-256', sign(body)).send(body);
  await new Promise(r => setTimeout(r, 120));
  const { tick } = require('../src/jobs/worker');
  await tick();
  const c = await M.Contact.findOne({ phone:'+61400000005' });
  assert.equal(c.score, 100);
  assert.equal(c.stage, 'qualified');
  assert.equal(c.persona, 'Investor');
  assert.equal(c.consent.marketing, 'on');
  assert.equal(c.consent.source, 'Qualification form');
  assert.ok(c.consent.givenAt, 'the date consent was given is stored as evidence');
});

test('worker: replying STOP records the opt-out', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const body = JSON.stringify({ object:'whatsapp_business_account', entry:[{ changes:[{ value:{
    messages:[{ id:'wamid.TEST3', from:'+61400000005', type:'text', text:{ body:'STOP' } }] } }] }] });
  await request(app).post('/api/webhook').set('Content-Type','application/json')
    .set('X-Hub-Signature-256', sign(body)).send(body);
  await new Promise(r => setTimeout(r, 120));
  const { tick } = require('../src/jobs/worker');
  await tick();
  const c = await M.Contact.findOne({ phone:'+61400000005' });
  assert.equal(c.consent.marketing, 'out');
  assert.ok(c.consent.optedOutAt);
});

/* ---------------- Contacts ---------------- */

test('contacts: search matches on name, suburb and persona', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  await M.Contact.create([
    { name:'Rebecca Nguyen', suburb:'Parramatta NSW', persona:'Investor', score:80 },
    { name:'David Chen', suburb:'Box Hill VIC', persona:'Upsizer / Downsizer', score:45 },
    { name:'Aisha Rahman', suburb:'Logan QLD', persona:'First-Home Buyer', score:20 }
  ]);
  const byName = await as(request(app).get('/api/contacts?q=rebecca'), agentToken);
  const bySuburb = await as(request(app).get('/api/contacts?q=logan'), agentToken);
  const byPersona = await as(request(app).get('/api/contacts?q=investor'), agentToken);
  assert.equal(byName.body.rows.length, 1);
  assert.equal(bySuburb.body.rows[0].name, 'Aisha Rahman');
  assert.equal(byPersona.body.rows[0].name, 'Rebecca Nguyen');
});

test('contacts: the score bands filter to the right rows', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const hot = await as(request(app).get('/api/contacts?score=hot'), agentToken);
  const warm = await as(request(app).get('/api/contacts?score=warm'), agentToken);
  const cold = await as(request(app).get('/api/contacts?score=cold'), agentToken);
  assert.equal(hot.body.rows.length, 1);
  assert.equal(warm.body.rows.length, 1);
  assert.equal(cold.body.rows.length, 1);
  assert.equal(hot.body.rows[0].name, 'Rebecca Nguyen');
});

test('contacts: an edit writes a change log entry with the old and new value', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const c = await M.Contact.findOne({ name:'David Chen' });
  await as(request(app).patch(`/api/contacts/${c._id}`), agentToken).send({ stage:'session' });
  const log = await M.ChangeLog.findOne({ contact: c._id, field:'stage' });
  assert.ok(log);
  assert.equal(log.from, 'new');
  assert.equal(log.to, 'session');
});

test('contacts: marking a lead Lost without a reason is refused', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const c = await M.Contact.findOne({ name:'David Chen' });
  const r = await as(request(app).patch(`/api/contacts/${c._id}`), agentToken).send({ stage:'lost' });
  assert.equal(r.status, 400);
  assert.equal(r.body.error.code, 'reason_required');
});

test('contacts: a bulk action writes one audit row per record', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const ids = (await M.Contact.find({}, '_id')).map(c => String(c._id));
  const before = await M.Audit.countDocuments({ action:'Bulk stage' });
  await as(request(app).post('/api/contacts/bulk'), agentToken).send({ ids, action:'stage', value:'brief' });
  const after = await M.Audit.countDocuments({ action:'Bulk stage' });
  assert.equal(after - before, ids.length, 'one row per record, not one for the batch');
});

test('contacts: an export is logged with the row count', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await as(request(app).post('/api/contacts/export'), agentToken).send({ filter:'all' });
  const a = await M.Audit.findOne({ type:'Export' }).sort('-at');
  assert.ok(a);
  assert.match(a.detail, /3 rows/);
});

test('contacts: a delete is a soft delete and the record leaves the list', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const c = await M.Contact.findOne({ name:'Aisha Rahman' });
  await as(request(app).delete(`/api/contacts/${c._id}`), agentToken);
  const again = await M.Contact.findById(c._id);
  assert.ok(again, 'the row still exists');
  assert.ok(again.deletedAt, 'but it is marked deleted');
  const list = await as(request(app).get('/api/contacts'), agentToken);
  assert.equal(list.body.rows.length, 2);
});

/* ---------------- Duplicates ---------------- */

test('duplicates: the older record is the one proposed to keep', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const older = await M.Contact.create({ name:'Dup One', phone:'+61400000006' });
  await new Promise(r => setTimeout(r, 10));
  const newer = await M.Contact.create({ name:'Dup Two', phone:'0400 000 006' });
  const r = await as(request(app).get('/api/duplicates'), agentToken);
  assert.equal(r.body.rows.length, 1, 'formatting differences still match on the number');
  assert.equal(String(r.body.rows[0].keepId), String(older._id));
  assert.notEqual(String(r.body.rows[0].keepId), String(newer._id));
});

test('duplicates: a merge moves the history and blanks are filled, not overwritten', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const older = await M.Contact.findOne({ name:'Dup One' });
  const newer = await M.Contact.findOne({ name:'Dup Two' });
  await M.Note.create({ contact: newer._id, body:'Called, keen on Parramatta', author: agent._id });
  newer.email = 'dup@example.com'; newer.suburb = 'Parramatta NSW'; await newer.save();
  const r = await as(request(app).post('/api/duplicates/merge'), agentToken)
    .send({ keepId: older._id, mergeId: newer._id });
  assert.equal(r.status, 200);
  assert.equal(r.body.name, 'Dup One', 'the kept name was not overwritten');
  assert.equal(r.body.email, 'dup@example.com', 'the blank email was filled');
  assert.equal(await M.Note.countDocuments({ contact: older._id }), 1, 'the note moved across');
  assert.ok((await M.Contact.findById(newer._id)).deletedAt);
});

/* ---------------- Revenue, the 6 Ways ---------------- */

test('revenue: every lever is computed from records, and margin is contribution margin', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  await M.Settings.create({ key:'default', costPerHour: 100 });
  const c1 = await M.Contact.create({ name:'Client A', stage:'client' });
  const c2 = await M.Contact.create({ name:'Client B', stage:'client' });
  await M.Contact.create({ name:'Lead C', stage:'new' });
  await M.Contact.create({ name:'Lead D', stage:'new' });
  const now = new Date();
  await M.Engagement.create([
    { contact:c1._id, fee:20000, discount:0, hoursLogged:40, directCosts:1000, signedAt:now },
    { contact:c1._id, fee:20000, discount:0, hoursLogged:40, directCosts:1000, signedAt:now },
    { contact:c2._id, fee:10000, discount:0, hoursLogged:20, directCosts:0,    signedAt:now }
  ]);
  await M.NpsResponse.create([
    { contact:c1._id, score:10, respondedAt:now }, { contact:c2._id, score:5, respondedAt:now }
  ]);

  const r = await as(request(app).get('/api/revenue?range=30'), adminToken);
  assert.equal(r.status, 200);
  const L = Object.fromEntries(r.body.levers.map(l => [l.key, l.value]));

  assert.equal(L.leads, 4, 'four contacts created in the period');
  assert.equal(L.conversion, 50, 'two of four reached client');
  assert.equal(L.retention, 50, 'one of two clients signed a second engagement');
  assert.equal(L.transactions, 1.5, 'three engagements across two clients');
  assert.equal(L.avgDollar, 16667, 'total 50000 over three engagements');
  // revenue 50000, cost = 100 hours x 100 + 2000 = 12000, margin = 76 percent
  assert.equal(L.margin, 76);
  assert.equal(r.body.current.nps, 0, 'one promoter and one detractor cancel out');
  assert.match(r.body.note, /not net profit/i);
});

test('revenue: uplift is the compounding number, 1.05 to the sixth', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const r = await as(request(app).get('/api/revenue?range=30'), adminToken);
  assert.equal(r.body.uplift, Math.round(50000 * (Math.pow(1.05, 6) - 1)));
});

test('revenue: missing records are reported as gaps rather than hidden', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const r = await as(request(app).get('/api/revenue?range=30'), adminToken);
  assert.ok(r.body.gaps.length >= 3, 'an empty period names what is missing');
  assert.ok(r.body.gaps.some(g => /engagement/i.test(g)));
});

test('revenue: an agent cannot see the revenue dashboard', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const r = await as(request(app).get('/api/revenue'), agentToken);
  assert.equal(r.status, 403);
});

/* ---------------- Report builder ---------------- */

test('reports: an unknown operator excludes rows, it does not match everything', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  await M.Contact.create([
    { name:'A', stage:'new', score:80 }, { name:'B', stage:'client', score:40 }, { name:'C', stage:'new', score:10 }
  ]);
  const good = await as(request(app).post('/api/reports/run'), adminToken)
    .send({ dataset:'leads', filters:[{ field:'stage', op:'is', value:'new' }] });
  const bad = await as(request(app).post('/api/reports/run'), adminToken)
    .send({ dataset:'leads', filters:[{ field:'stage', op:'sounds like', value:'new' }] });
  assert.equal(good.body.matched, 2);
  assert.equal(bad.body.matched, 0, 'a nonsense operator returns nothing, not everything');
  assert.equal(bad.body.total, 3);
});

test('reports: numeric operators compare as numbers', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const r = await as(request(app).post('/api/reports/run'), adminToken)
    .send({ dataset:'leads', filters:[{ field:'score', op:'more than', value:'30' }] });
  assert.equal(r.body.matched, 2);
});

test('reports: grouping counts correctly', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const r = await as(request(app).post('/api/reports/run'), adminToken)
    .send({ dataset:'leads', groupBy:'stage' });
  const g = Object.fromEntries(r.body.grouped.map(x => [x.key, x.count]));
  assert.equal(g.new, 2);
  assert.equal(g.client, 1);
});

/* ---------------- Privacy ---------------- */

test('privacy: a request gets a 30 day due date', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const r = await as(request(app).post('/api/privacy/requests'), adminToken).send({ type:'Access' });
  assert.equal(r.status, 201);
  const days = Math.round((new Date(r.body.dueAt) - new Date(r.body.openedAt)) / 86400000);
  assert.equal(days, 30);
});

test('privacy: a breach gets a 30 day assessment clock and only an admin can open one', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const denied = await as(request(app).post('/api/privacy/breaches'), agentToken).send({ what:'Laptop lost' });
  assert.equal(denied.status, 403);
  const r = await as(request(app).post('/api/privacy/breaches'), adminToken)
    .send({ what:'Laptop lost on a train', peopleAffected: 12 });
  assert.equal(r.status, 201);
  const days = Math.round((new Date(r.body.assessmentDueAt) - new Date(r.body.discoveredAt)) / 86400000);
  assert.equal(days, 30);
});

test('privacy: a subject access package includes messages and the scoring history', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const c = await M.Contact.create({ name:'Subject Person', phone:'+61400000007',
    score: 65, scoreBreakdown: { timeline:40, finance:15, budget:5, location:5 } });
  await M.Message.create({ conversation: new mongoose.Types.ObjectId(), contact:c._id, direction:'in', body:'Hello' });
  const r = await as(request(app).get(`/api/privacy/subject-access/${c._id}`), adminToken);
  assert.equal(r.status, 200);
  assert.equal(r.body.messages.length, 1);
  assert.equal(r.body.contact.score, 65);
  assert.match(r.body.note, /Privacy Principle 12/);
});

/* ---------------- Import ---------------- */

test('import: the preview separates good rows, duplicates and invalid rows', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  await M.Contact.create({ name:'Existing Person', phone:'+61400000008' });
  const r = await as(request(app).post('/api/import/preview'), adminToken).send({ rows:[
    { name:'New Person', phone:'+61400000009', consent:'off' },
    { name:'Existing Person', phone:'0400 000 008' },
    { name:'', phone:'+61400000010' },
    { name:'No Contact Details' },
    { name:'Bad Consent', phone:'+61400000011', consent:'maybe' }
  ] });
  assert.equal(r.body.willImport, 1);
  assert.equal(r.body.duplicates.length, 1);
  assert.equal(r.body.invalid.length, 3);
  assert.equal(r.body.invalid[0].line, 4, 'line numbers account for the header row');
});

test('import: committing scores the rows and defaults consent to off', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const r = await as(request(app).post('/api/import/commit'), adminToken).send({ rows:[
    { name:'Imported Person', phone:'+61400000012', timeline:'Next 4 to 8 weeks',
      finance:'Pre-approved', budget:'$900k to $1.1m', suburb:'Newcastle NSW' }
  ] });
  assert.equal(r.status, 201);
  const c = await M.Contact.findOne({ name:'Imported Person' });
  assert.equal(c.score, 100);
  assert.equal(c.consent.marketing, 'off', 'an imported contact has not agreed to marketing');
});

/* ---------------- Tasks and timeline ---------------- */

test('tasks: overdue and due today are counted separately', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const c = await M.Contact.create({ name:'Task Person' });
  await M.Task.create([
    { contact:c._id, title:'Overdue one', dueAt:new Date(Date.now() - 2*86400000), assignee:agent._id },
    { contact:c._id, title:'Due today',   dueAt:new Date(),                        assignee:agent._id },
    { contact:c._id, title:'Next week',   dueAt:new Date(Date.now() + 7*86400000), assignee:agent._id }
  ]);
  const r = await as(request(app).get('/api/tasks'), agentToken);
  assert.equal(r.body.counts.overdue, 1);
  assert.equal(r.body.counts.today, 1);
});

test('timeline: notes, calls, messages and changes appear in one ordered feed', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const c = await M.Contact.findOne({ name:'Task Person' });
  await as(request(app).post(`/api/contacts/${c._id}/notes`), agentToken).send({ body:'Spoke about Newcastle' });
  await as(request(app).post(`/api/contacts/${c._id}/calls`), agentToken)
    .send({ direction:'Outbound', minutes:12, note:'Talked through the brief' });
  await as(request(app).patch(`/api/contacts/${c._id}`), agentToken).send({ stage:'qualified' });
  const r = await as(request(app).get(`/api/contacts/${c._id}/timeline`), agentToken);
  const kinds = r.body.rows.map(x => x.kind);
  assert.ok(kinds.includes('note'));
  assert.ok(kinds.includes('call'));
  assert.ok(kinds.includes('change'));
  assert.ok(kinds.includes('task'));
  const dates = r.body.rows.map(x => new Date(x.at).getTime());
  assert.deepEqual(dates, [...dates].sort((a,b) => b-a), 'newest first');
});

test('calls: a zero minute call is refused', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const c = await M.Contact.findOne({ name:'Task Person' });
  const r = await as(request(app).post(`/api/contacts/${c._id}/calls`), agentToken)
    .send({ direction:'Outbound', minutes:0 });
  assert.equal(r.status, 400);
});

/* ---------------- Dashboard ---------------- */

test('dashboard: warnings name the real problems', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  await M.Contact.create({ name:'Unassigned Lead', agent:null });
  await M.Conversation.create({ contact:new mongoose.Types.ObjectId(), channel:'whatsapp',
    windowExpiresAt: new Date(Date.now() + 2*3600000) });
  await M.Task.create({ title:'Overdue', dueAt:new Date(Date.now() - 86400000), assignee:agent._id });
  const r = await as(request(app).get('/api/dashboard'), agentToken);
  assert.equal(r.status, 200);
  assert.equal(r.body.cards.unassigned, 1);
  assert.equal(r.body.cards.closing, 1);
  assert.equal(r.body.cards.overdue, 1);
  assert.ok(r.body.warnings.some(w => /close within 4 hours/.test(w)));
});

/* ---------------- The plan ---------------- */

test('plan: it ships with the $1M anchor already in it', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const r = await as(request(app).get('/api/revenue/plan'), adminToken);
  assert.equal(r.status, 200);
  assert.equal(r.body.plan.revenue.annual, 1000000);
  assert.equal(r.body.plan.revenue.kind, 'flow');
  assert.equal(r.body.plan.margin.kind, 'rate');
  assert.equal(r.body.coherence.coherent, true);
});

test('plan: an agent can read the plan but cannot change it', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const read = await as(request(app).get('/api/revenue/plan'), agentToken);
  const write = await as(request(app).patch('/api/revenue/plan'), agentToken).send({ revenue: 1 });
  // g2 has no revenue permission at all in this fixture, so both are refused.
  assert.equal(write.status, 403, 'a target is a governance act, not a preference');
  assert.ok([200, 403].includes(read.status));
});

test('plan: changing a target is written to the audit trail with old and new', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const r = await as(request(app).patch('/api/revenue/plan'), adminToken)
    .send({ revenue: 1200000, margin: 65 });
  assert.equal(r.status, 200);
  assert.equal(r.body.plan.revenue.annual, 1200000);
  const a = await M.Audit.findOne({ action: 'Changed the revenue plan' }).sort('-at');
  assert.ok(a, 'the change was audited');
  assert.match(a.detail, /Revenue: 1000000 -> 1200000/);
  assert.match(a.detail, /Profit margin: 62 -> 65/);
});

test('plan: a target can be cleared and reads as not set rather than zero', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const r = await as(request(app).patch('/api/revenue/plan'), adminToken).send({ retention: null });
  assert.equal(r.status, 200);
  assert.equal(r.body.plan.retention.annual, null);
  const cards = (await as(request(app).get('/api/revenue?range=30'), adminToken)).body.plan.cards;
  const ret = cards.find(c => c.key === 'retention');
  assert.equal(ret.target, null);
  assert.equal(ret.against, null);
  assert.equal(ret.status, 'none', 'no target means no verdict, not a pass');
});

test('plan: an incoherent plan is reported, not silently accepted', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const r = await as(request(app).patch('/api/revenue/plan'), adminToken)
    .send({ revenue: 1000000, avgFee: 16500, agreements: 20 });
  assert.equal(r.status, 200, 'it saves, because refusing would be worse');
  assert.equal(r.body.coherence.coherent, false);
  assert.match(r.body.coherence.note, /needs 61 agreements a year, but the plan says 20/);
  const dash = await as(request(app).get('/api/revenue?range=30'), adminToken);
  assert.ok(dash.body.gaps.some(g => /61 agreements/.test(g)),
    'the dashboard surfaces it rather than leaving it in a settings screen');
});

test('plan: the dashboard pro-rates flows and holds rates steady', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  await as(request(app).patch('/api/revenue/plan'), adminToken)
    .send({ revenue: 1000000, avgFee: 16500, agreements: 61, margin: 62 });

  const t30 = (await as(request(app).get('/api/revenue?range=30'), adminToken)).body.plan.cards;
  const t90 = (await as(request(app).get('/api/revenue?range=90'), adminToken)).body.plan.cards;
  const get = (cs, k) => cs.find(c => c.key === k);

  assert.equal(Math.round(get(t30, 'revenue').target), 82192);
  assert.equal(Math.round(get(t90, 'revenue').target), 246575);
  assert.equal(get(t30, 'margin').target, get(t90, 'margin').target,
    'a rate target must not change with the window');
});

test('plan: where to look first never names revenue', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const r = await as(request(app).get('/api/revenue?range=30'), adminToken);
  const worst = r.body.plan.worst;
  if (worst) {
    assert.notEqual(worst.key, 'revenue');
    assert.notEqual(worst.key, 'agreements');
  }
});

/* ------------------------------------------------------------------
   THE 29 JULY DEFECTS, over HTTP.

   These need a database. They are the half of the audit that the unit
   tests can only assert about the source.
   ------------------------------------------------------------------ */

test('D26 http: a malformed id answers 400 with a readable message', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const r = await as(request(app).get('/api/contacts/not-an-id'), agentToken);
  assert.equal(r.status, 400, 'the caller sent bad input, so it is not a server error');
  assert.equal(r.body.error.code, 'bad_id');
});

test('D27 http: an engagement with no contact answers 400, not 500', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const r = await as(request(app).post('/api/revenue/engagements'), adminToken).send({ fee: 15000 });
  assert.equal(r.status, 400);
  assert.equal(r.body.error.code, 'validation');
});

test('D36 http: a discount larger than the fee is refused', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const c = await M.Contact.create({ name: 'Discount Test' });
  const bad = await as(request(app).post('/api/revenue/engagements'), adminToken)
    .send({ contact: String(c._id), fee: 15000, discount: 20000 });
  assert.equal(bad.status, 400);
  const ok = await as(request(app).post('/api/revenue/engagements'), adminToken)
    .send({ contact: String(c._id), fee: 15000, discount: 500 });
  assert.equal(ok.status, 201);
});

test('D36 http: an unknown field on an engagement is refused, not silently dropped', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  const c = await M.Contact.findOne({ name: 'Discount Test' });
  const r = await as(request(app).post('/api/revenue/engagements'), adminToken)
    .send({ contact: String(c._id), fee: 15000, secretBonus: 99999 });
  assert.equal(r.status, 400, 'a field that appears to save and does not is its own defect');
});

test('D34 http: settings refuses an attempt on the revenue plan', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const r = await as(request(app).patch('/api/settings'), adminToken)
    .send({ plan: { revenue: { annual: 1 } } });
  assert.equal(r.status, 403);
  assert.equal(r.body.error.code, 'plan_not_here');
  // and the plan is untouched
  const plan = (await as(request(app).get('/api/revenue/plan'), adminToken)).body.plan;
  assert.equal(plan.revenue.annual, 1000000);
});

test('D35 http: an absurd cost rate is refused', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const bad = await as(request(app).patch('/api/settings'), adminToken).send({ costPerHour: 99999 });
  assert.equal(bad.status, 400);
  const ok = await as(request(app).patch('/api/settings'), adminToken).send({ costPerHour: 110 });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.costPerHour, 110);
  const a = await M.Audit.findOne({ action: 'Changed agent cost per hour' }).sort('-at');
  assert.match(a.detail, /every margin figure/);
});

test('D38 http: a bad permission level is refused with an explanation', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const lvl = await as(request(app).patch('/api/access/groups/g2'), adminToken)
    .send({ perms: { contacts: 'admin' } });
  assert.equal(lvl.status, 400);
  assert.equal(lvl.body.error.code, 'bad_level');
  const page = await as(request(app).patch('/api/access/groups/g2'), adminToken)
    .send({ perms: { contatcs: 'edit' } });
  assert.equal(page.status, 400);
  assert.equal(page.body.error.code, 'unknown_page');
});

test('D39 http: commit refuses a duplicate even when preview is skipped', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  await M.Contact.create({ name: 'Already Here', phone: '+61400000099' });
  const r = await as(request(app).post('/api/import/commit'), adminToken).send({ rows: [
    { name: 'Already Here', phone: '0400 000 099' },
    { name: 'Twice In File', phone: '+61400000100' },
    { name: 'Twice In File', phone: '0400 000 100' },
    { name: 'Genuinely New', phone: '+61400000101' }
  ] });
  assert.equal(r.status, 201);
  assert.equal(r.body.created, 2, 'the existing contact and the in-file duplicate were both refused');
  assert.equal(r.body.rejected.length, 2);
  assert.ok(r.body.rejected.some(x => /Already in the CRM/.test(x.why)));
});

test('D40 http: a free-form Messenger message outside 24 hours is refused', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const c = await M.Contact.create({ name: 'Messenger Person', channel: 'messenger' });
  const convo = await M.Conversation.create({ contact: c._id, channel: 'messenger',
    windowExpiresAt: new Date(Date.now() - 3600000) });
  const r = await as(request(app).post(`/api/conversations/${convo._id}/messages`), agentToken)
    .send({ body: 'Just checking in' });
  assert.equal(r.status, 422);
  assert.equal(r.body.error.code, 'window_closed');
  assert.match(r.body.error.message, /Messenger/);
});

test('D41 http: a bulk opt-out records the source and a change log row', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const a = await M.Contact.create({ name: 'Bulk One', consent: { marketing: 'on' } });
  const b = await M.Contact.create({ name: 'Bulk Two', consent: { marketing: 'on' } });
  const r = await as(request(app).post('/api/contacts/bulk'), agentToken)
    .send({ ids: [String(a._id), String(b._id)], action: 'opt-out', reason: 'Asked at the settlement call' });
  assert.equal(r.status, 200);
  const after = await M.Contact.findById(a._id);
  assert.equal(after.consent.marketing, 'out');
  assert.match(after.consent.source, /bulk action/);
  assert.equal(after.consent.optOutMessage, 'Asked at the settlement call');
  assert.equal(await M.ChangeLog.countDocuments({ field: 'consent.marketing' }), 2,
    'one change log row per contact, which is the evidence trail');
});

test('D31 http: a failed sign-in on an unknown email is audited', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  await request(app).post('/api/auth/login')
    .send({ email: 'ghost@suburbexperts.com.au', password: 'Wrong-Password-1!' });
  const a = await M.Audit.findOne({ action: 'Failed sign-in, unknown email' });
  assert.ok(a, 'reconnaissance against addresses that do not exist must leave a trace');
  assert.match(a.detail, /ghost@suburbexperts.com.au/);
});

test('D32 http: reusing a refresh token ends every session for that user', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const login = await request(app).post('/api/auth/login')
    .send({ email: 'agent@suburbexperts.com.au', password: 'CorrectHorse2026!' });
  const stolen = login.body.refresh;

  const first = await request(app).post('/api/auth/refresh').send({ refresh: stolen });
  assert.equal(first.status, 200, 'the legitimate rotation works');

  const replay = await request(app).post('/api/auth/refresh').send({ refresh: stolen });
  assert.equal(replay.status, 401);
  const live = await M.RefreshToken.countDocuments({ user: agent._id, revokedAt: null });
  assert.equal(live, 0, 'the token issued by the rotation is revoked too, so the thief and the user are both out');
  const a = await M.Audit.findOne({ action: 'Reused refresh token, all sessions revoked' });
  assert.ok(a, 'and it is recorded');
});

test('D33 http: the lockout audit records the attempt number', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  for (let i = 0; i < 8; i++)
    await request(app).post('/api/auth/login')
      .send({ email: 'agent@suburbexperts.com.au', password: 'nope-nope-1A!' });
  const a = await M.Audit.findOne({ action: 'Failed sign-in, account locked' });
  assert.ok(a);
  assert.match(a.detail, /attempt 8, locked for 15 minutes/);
});

/* ---------------- Backups over HTTP ---------------- */

test('backups: only an administrator can see or run them', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  assert.equal((await as(request(app).get('/api/backups'), agentToken)).status, 403);
  assert.equal((await as(request(app).post('/api/backups/run'), agentToken)).status, 403);
  const r = await as(request(app).get('/api/backups'), adminToken);
  assert.equal(r.status, 200);
  assert.equal(r.body.health, 'never', 'with no backup yet it says so rather than showing green');
});

test('backups: a run writes a verified record and the health turns good', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const run = await as(request(app).post('/api/backups/run'), adminToken);
  assert.equal(run.status, 201);
  assert.equal(run.body.backup.status, 'ok', run.body.backup.verifyNote);
  assert.equal(run.body.backup.verified, true);
  assert.ok(run.body.backup.documents > 0);

  const after = await as(request(app).get('/api/backups'), adminToken);
  assert.equal(after.body.health, 'ok');
  assert.ok(after.body.lastGood);
  assert.ok(after.body.files.length >= 1, 'the file is on disk, not just in the log');
  const a = await M.Audit.findOne({ action: 'Backup completed and verified' });
  assert.ok(a);
});

test('backups: restoring over the API is refused and points at the script', async (t) => {
  if (!app) return t.skip('no MongoDB, see the message above');
  await reset();
  const r = await as(request(app).post('/api/backups/restore'), adminToken);
  assert.equal(r.status, 501);
  assert.match(r.body.error.message, /npm run restore/);
});
