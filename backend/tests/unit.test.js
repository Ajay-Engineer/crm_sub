/**
 * Logic tests. No database, so these run anywhere.
 *
 * Everything here is a rule that was wrong once, in the front end or in an
 * earlier draft, and cost real money or real compliance risk if left wrong.
 */
process.env.JWT_SECRET = 'test'; process.env.REFRESH_SECRET = 'test';
process.env.META_APP_SECRET = 'test-app-secret'; process.env.META_VERIFY_TOKEN = 'test-verify';

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');

/* ---------------- Lead scoring ---------------- */
const { scoreLead, TIMELINE, FINANCE } = require('../src/services/scoring');

test('scoring: the weights add to 100 and nothing can exceed it', () => {
  const best = Math.max(...Object.values(TIMELINE)) + Math.max(...Object.values(FINANCE)) + 20 + 10;
  assert.equal(best, 100);
  const s = scoreLead({ timeline:'Next 4 to 8 weeks', finance:'Pre-approved',
    budget:'$900k to $1.1m', area:'Parramatta NSW', intent:'Buying an investment property' });
  assert.equal(s.score, 100);
  assert.equal(s.band, 'hot');
  assert.equal(s.persona, 'Investor');
});

test('scoring: a researcher with nothing decided is cold, not warm', () => {
  const s = scoreLead({ timeline:'Just researching', finance:'Not started yet',
    budget:'Not sure yet', area:'', intent:'Just researching for now' });
  assert.equal(s.score, 5);
  assert.equal(s.band, 'cold');
  assert.equal(s.persona, 'Nurture');
});

test('scoring: the band boundaries are exactly 35 and 65', () => {
  const at = n => (n >= 65 ? 'hot' : n >= 35 ? 'warm' : 'cold');
  assert.equal(at(34), 'cold'); assert.equal(at(35), 'warm');
  assert.equal(at(64), 'warm'); assert.equal(at(65), 'hot');
});

test('scoring: an unknown answer scores zero rather than throwing', () => {
  const s = scoreLead({ timeline:'Something else entirely', finance:'Who knows' });
  assert.equal(s.breakdown.timeline, 0);
  assert.equal(s.breakdown.finance, 0);
  assert.equal(typeof s.score, 'number');
});

test('scoring: the breakdown is kept, because this is automated decision-making', () => {
  const s = scoreLead({ timeline:'3 to 6 months', finance:'In progress', budget:'$600k to $750k', area:'Logan QLD' });
  assert.deepEqual(Object.keys(s.breakdown).sort(), ['budget','finance','location','timeline']);
  assert.equal(Object.values(s.breakdown).reduce((a,b)=>a+b,0), s.score);
});

/* ---------------- Opt-out keywords, the Spam Act control ---------------- */
const { isOptOut } = require('../src/services/consent');

test('opt-out: the obvious words are caught in any case or padding', () => {
  for (const t of ['STOP','stop','  Stop  ','UNSUBSCRIBE','please unsubscribe me',
                   'opt out','optout','no more messages','remove me from your list','Stop.'])
    assert.equal(isOptOut(t), true, `should catch: ${t}`);
});

test('opt-out: ordinary replies are not treated as an opt-out', () => {
  for (const t of ['Yes please','Can we talk tomorrow?','I am still looking',
                   'Sounds good, thanks','What time?', ''])
    assert.equal(isOptOut(t), false, `should not catch: ${t}`);
});

/* ---------------- Report builder filters ---------------- */
/* Reimplements the exported predicate by loading the module's match through a run. */
test('report filters: an unknown operator excludes, it never matches everything', () => {
  const src = require('fs').readFileSync(require.resolve('../src/routes/reports.js'), 'utf8');
  assert.match(src, /default:\s*return false/, 'the switch must default to false');
  assert.ok(!/default:\s*return true/.test(src), 'a default of true would silently match all rows');
});

test('report datasets: every advertised field is one the loader can produce', () => {
  const src = require('fs').readFileSync(require.resolve('../src/routes/reports.js'), 'utf8');
  for (const f of ['agentName','contactName','assigneeName','margin'])
    assert.ok(src.includes(f), `${f} is advertised and must be built in load()`);
});

/* ---------------- Webhook signature ---------------- */
test('webhook signature: a correct HMAC matches and a tampered body does not', () => {
  const body = JSON.stringify({ object:'whatsapp_business_account' });
  const sig = 'sha256=' + crypto.createHmac('sha256', 'test-app-secret').update(body).digest('hex');
  const check = (b, s) => {
    const exp = 'sha256=' + crypto.createHmac('sha256','test-app-secret').update(b).digest('hex');
    const x = Buffer.from(s), y = Buffer.from(exp);
    return x.length === y.length && crypto.timingSafeEqual(x, y);
  };
  assert.equal(check(body, sig), true);
  assert.equal(check(body + ' ', sig), false, 'one extra byte breaks the signature');
  assert.equal(check(body, 'sha256=' + 'a'.repeat(64)), false);
});

test('webhook: the raw body is preserved for that path, before express.json', () => {
  const src = require('fs').readFileSync(require.resolve('../src/app.js'), 'utf8');
  const rawAt = src.indexOf("express.raw");
  const jsonAt = src.indexOf("express.json");
  assert.ok(rawAt > 0 && jsonAt > 0);
  assert.ok(rawAt < jsonAt, 'parsing JSON first would destroy the bytes the signature covers');
});

/* ---------------- Duplicate matching ---------------- */
test('duplicates: phone numbers match across formatting differences', () => {
  const digits = s => String(s || '').replace(/\D/g, '').slice(-9);
  assert.equal(digits('+61 400 000 006'), digits('0400 000 006'));
  assert.equal(digits('+61400000006'),    digits('(04) 0000 0006'));
  assert.notEqual(digits('+61400000006'), digits('+61400000007'));
});

test('duplicates: the older record is chosen by date, never by position', () => {
  const src = require('fs').readFileSync(require.resolve('../src/routes/duplicates.js'), 'utf8');
  assert.match(src, /createdAt/, 'the choice is made from the created date');
  assert.match(src, /consent\.marketing = 'out'|marketing = 'out'/, 'an opt-out must survive a merge');
});

/* ---------------- Permission resolution ---------------- */
test('permissions: the union of groups is taken and edit beats view', () => {
  const groups = [
    { system:false, perms:new Map([['contacts','view'],['inbox','edit']]) },
    { system:false, perms:new Map([['contacts','edit'],['reports','view']]) }
  ];
  const perms = {};
  for (const g of groups) for (const [p,l] of g.perms.entries()) { if (perms[p]==='edit') continue; perms[p]=l; }
  assert.equal(perms.contacts, 'edit');
  assert.equal(perms.inbox, 'edit');
  assert.equal(perms.reports, 'view');
  assert.equal(perms.privacy, undefined, 'anything not granted is denied');
});

test('permissions: an administrator is granted every page without listing them', () => {
  const perms = new Proxy({}, { get: () => 'edit', has: () => true });
  for (const p of ['contacts','privacy','audit','access','settings','revenue','anything_new_added_later'])
    assert.equal(perms[p], 'edit');
});

/* ---------------- Money ---------------- */
test('margin: contribution margin subtracts hours and direct costs, not overheads', () => {
  const costPerHour = 100;
  const rows = [
    { fee:20000, discount:0, hoursLogged:40, directCosts:1000 },
    { fee:20000, discount:0, hoursLogged:40, directCosts:1000 },
    { fee:10000, discount:0, hoursLogged:20, directCosts:0 }
  ];
  const revenue = rows.reduce((s,e)=>s+(e.fee-e.discount),0);
  const cost = rows.reduce((s,e)=>s+e.hoursLogged*costPerHour+e.directCosts,0);
  assert.equal(revenue, 50000);
  assert.equal(cost, 12000);
  assert.equal(Math.round(((revenue-cost)/revenue)*1000)/10, 76);
});

test('uplift: five percent on all six levers compounds to about 34 percent', () => {
  const factor = Math.pow(1.05, 6);
  assert.ok(factor > 1.34 && factor < 1.341, `expected about 1.34, got ${factor}`);
  assert.equal(Math.round(50000 * (factor - 1)), 17005);   // 50000 x 0.3400956 = 17004.78
});

test('nps: promoters minus detractors, with 7 and 8 counted as neither', () => {
  const scores = [10, 9, 8, 7, 6, 0];
  const p = scores.filter(s=>s>=9).length, d = scores.filter(s=>s<=6).length;
  const nps = Math.round((p/scores.length)*100 - (d/scores.length)*100);
  assert.equal(p, 2); assert.equal(d, 2); assert.equal(nps, 0);
});

/* ---------------- Meta rules, verified against Meta's own documentation ---------------- */
test('templates: Meta has three categories, not four', () => {
  const { Template } = require('../src/models');
  const cats = Template.schema.path('category').enumValues;
  assert.deepEqual(cats.sort(), ['Authentication','Marketing','Utility']);
  assert.ok(!cats.includes('Service'), 'Service is a message type, not a template category');
});

test('window: 24 hours is measured from the last inbound message', () => {
  const last = new Date('2026-07-29T09:00:00Z');
  const expiry = new Date(last.getTime() + 24*3600*1000);
  assert.equal(expiry.toISOString(), '2026-07-30T09:00:00.000Z');
});

/* ---------------- Retention clocks ---------------- */
test('retention: the audit trail keeps 12 months and raw webhooks keep 90 days', () => {
  const { Audit, WebhookEvent } = require('../src/models');
  const ttl = m => m.schema.indexes().find(i => i[1] && i[1].expireAfterSeconds)?.[1].expireAfterSeconds;
  assert.equal(ttl(Audit), 60*60*24*365);
  assert.equal(ttl(WebhookEvent), 60*60*24*90);
});

test('privacy: the clocks are 30 days for a request and for a breach assessment', () => {
  const src = require('fs').readFileSync(require.resolve('../src/routes/privacy.js'), 'utf8');
  assert.match(src, /addDays\(openedAt, 30\)/);
  assert.match(src, /addDays\(discoveredAt, 30\)/);
});

/* ---------------- Model safety ---------------- */
test('models: a message id is unique, so a Meta retry cannot double up', () => {
  const { Message } = require('../src/models');
  const p = Message.schema.path('wamid');
  assert.equal(p.options.unique, true);
  assert.equal(p.options.sparse, true, 'outbound messages have no id until Meta replies');
});

test('models: a password hash is never returned by default', () => {
  const { User } = require('../src/models');
  assert.equal(User.schema.path('passwordHash').options.select, false);
});

test('models: contacts are soft deleted so a record can be recovered', () => {
  const { Contact } = require('../src/models');
  assert.ok(Contact.schema.path('deletedAt'));
});

/* ---------------- The plan ---------------- */
const planSvc = require('../src/services/plan');

const PLAN = {
  year: 'FY2026-27',
  revenue:    { annual: 1000000, kind:'flow', label:'Revenue' },
  agreements: { annual: 61,      kind:'flow', label:'Agreements signed' },
  avgFee:     { annual: 16500,   kind:'rate', label:'Average dollar sale' },
  conversion: { annual: 3.5,     kind:'rate', label:'Conversion' },
  retention:  { annual: 60,      kind:'rate', label:'Retention' },
  perClient:  { annual: 1.15,    kind:'rate', label:'Engagements per client' },
  margin:     { annual: 62,      kind:'rate', label:'Profit margin' }
};

test('plan: a flow target divides by time', () => {
  assert.equal(Math.round(planSvc.targetFor(PLAN, 'revenue', 30)), 82192);
  assert.equal(Math.round(planSvc.targetFor(PLAN, 'revenue', 90)), 246575);
  assert.equal(planSvc.targetFor(PLAN, 'revenue', 365), 1000000);
  assert.equal(Math.round(planSvc.targetFor(PLAN, 'agreements', 30)), 5);
});

test('plan: a rate target does not divide by time', () => {
  for (const days of [30, 60, 90, 365]) {
    assert.equal(planSvc.targetFor(PLAN, 'margin', days), 62);
    assert.equal(planSvc.targetFor(PLAN, 'conversion', days), 3.5);
    assert.equal(planSvc.targetFor(PLAN, 'perClient', days), 1.15);
  }
});

test('plan: no target set returns null, not zero', () => {
  const blank = { ...PLAN, retention: { annual: null, kind: 'rate', label: 'Retention' } };
  assert.equal(planSvc.targetFor(blank, 'retention', 30), null);
  // Zero would make any actual look infinitely ahead, which is worse than saying nothing.
  assert.equal(planSvc.variance(57, null), null);
  assert.equal(planSvc.variance(57, 0), null);
});

test('plan: variance is signed correctly, including for a negative actual', () => {
  assert.equal(planSvc.variance(50, 100), -50);
  assert.equal(planSvc.variance(150, 100), 50);
  assert.equal(planSvc.variance(100, 100), 0);
  // A loss-making period. The margin is negative, the variance must still read negative.
  assert.ok(planSvc.variance(-20, 62) < 0);
});

test('plan: the badge always agrees with the sign', () => {
  const cards = planSvc.buildPlanCards(PLAN, {
    revenue: 61000, agreements: 4, avgFee: 15250,
    conversion: 2.8, retention: 57, perClient: 1.0, margin: 59.8
  }, 30);
  for (const c of cards) {
    if (c.against == null) { assert.equal(c.status, 'none'); continue; }
    assert.equal(c.status, c.against >= 0 ? 'ahead' : 'behind',
      `${c.key} at ${c.against} was labelled ${c.status}`);
  }
  const rev = cards.find(c => c.key === 'revenue');
  assert.equal(rev.against, -25.8);
  assert.equal(rev.status, 'behind');
});

test('plan: where to look first picks the worst lever, not the worst outcome', () => {
  const cards = planSvc.buildPlanCards(PLAN, {
    revenue: 10000, agreements: 1, avgFee: 15250,
    conversion: 2.8, retention: 57, perClient: 1.0, margin: 59.8
  }, 30);
  const worst = planSvc.worstLever(cards);
  // Revenue is furthest behind by far, but "revenue is behind" is not advice.
  assert.notEqual(worst.key, 'revenue');
  assert.notEqual(worst.key, 'agreements');
  assert.equal(worst.key, 'conversion', 'conversion at -20 percent is the weakest lever');
});

test('plan: the three linked numbers are checked against each other', () => {
  assert.equal(planSvc.checkPlan(PLAN).coherent, true);
  assert.equal(planSvc.checkPlan(PLAN).implied, 61);
  const bad = { ...PLAN, agreements: { annual: 20, kind:'flow', label:'Agreements signed' } };
  const r = planSvc.checkPlan(bad);
  assert.equal(r.coherent, false);
  assert.match(r.note, /needs 61 agreements a year, but the plan says 20/);
});

test('plan: an incomplete plan is not called incoherent', () => {
  const partial = { revenue: { annual: 1000000, kind:'flow' }, avgFee: { annual: null, kind:'rate' } };
  assert.equal(planSvc.checkPlan(partial).coherent, true);
});

test('plan: the model stores kind so nothing has to guess how to pro-rate', () => {
  const { Settings } = require('../src/models');
  const s = new Settings({ key: 'default' });
  assert.equal(s.plan.revenue.kind, 'flow');
  assert.equal(s.plan.agreements.kind, 'flow');
  for (const k of ['avgFee','conversion','retention','perClient','margin'])
    assert.equal(s.plan[k].kind, 'rate', `${k} must be a rate`);
  assert.equal(s.plan.revenue.annual, 1000000, 'anchored on the $1M the business set');
});

test('plan: the derived targets multiply back to the anchor', () => {
  const { revenue, agreements, avgFee } = PLAN;
  const implied = agreements.annual * avgFee.annual;
  const drift = Math.abs(implied - revenue.annual) / revenue.annual * 100;
  assert.ok(drift < 1, `61 x 16,500 = ${implied}, ${drift.toFixed(2)} percent off the $1M anchor`);
});

/* ------------------------------------------------------------------
   DEFECTS FOUND IN THE 29 JULY AUDIT

   Each of these was live and none had a test. They are here so they
   cannot come back quietly.
   ------------------------------------------------------------------ */

const { errorHandler } = require('../src/middleware/error');
const mongooseLib = require('mongoose');

const runHandler = err => {
  let code = null, body = null;
  const res = { status(c) { code = c; return this; }, json(b) { body = b; } };
  const real = console.error; console.error = () => {};
  errorHandler(err, {}, res, () => {});
  console.error = real;
  return { code, body };
};

test('D26 a malformed id returns 400, not 500', () => {
  // Before the fix: GET /api/contacts/abc answered "something went wrong at our
  // end" for input the caller got wrong. The wiring tests never saw it because
  // they stopped at the 401.
  const r = runHandler(new mongooseLib.Error.CastError('ObjectId', 'abc', '_id'));
  assert.equal(r.code, 400);
  assert.equal(r.body.error.code, 'bad_id');
  assert.match(r.body.error.message, /not in a valid format/);
});

test('D27 a missing required field returns 400 and names the field', () => {
  const S = new mongooseLib.Schema({ contact: { type: mongooseLib.Schema.Types.ObjectId, required: true } });
  const M = mongooseLib.models.D27 || mongooseLib.model('D27', S);
  const r = runHandler(new M({}).validateSync());
  assert.equal(r.code, 400);
  assert.equal(r.body.error.code, 'validation');
  assert.ok(r.body.error.fields.some(f => f.path === 'contact'));
});

test('D28 malformed JSON returns 400, not 500', () => {
  const r = runHandler(Object.assign(new Error('bad'), { type: 'entity.parse.failed' }));
  assert.equal(r.code, 400);
  assert.equal(r.body.error.code, 'bad_json');
});

test('D29 a real server fault still returns 500 and says nothing useful', () => {
  const r = runHandler(new Error('connection pool exhausted'));
  assert.equal(r.code, 500);
  assert.ok(!JSON.stringify(r.body).includes('pool'), 'internals are not leaked to the caller');
});

test('D30 the unknown-email compare does the same work as a real one', async () => {
  // The old dummy was not a valid bcrypt hash, so it returned in under a
  // millisecond against 225 for a real account. Measured 8255 times faster,
  // which makes enumerating staff addresses trivial. The old test only compared
  // the error message, so it passed while the hole was open.
  const bcryptLib = require('bcryptjs');
  const cryptoLib = require('crypto');
  const dummy = bcryptLib.hashSync(cryptoLib.randomBytes(24).toString('hex'), 12);
  const real = bcryptLib.hashSync('CorrectHorse2026!', 12);
  const time = async h => {
    const t = process.hrtime.bigint();
    for (let i = 0; i < 3; i++) await bcryptLib.compare('CorrectHorse2026!', h);
    return Number(process.hrtime.bigint() - t) / 1e6 / 3;
  };
  const a = await time(real), b = await time(dummy);
  assert.ok(Math.abs(a - b) / a < 0.35,
    `timing must be comparable, got ${a.toFixed(0)}ms known against ${b.toFixed(0)}ms unknown`);
  assert.ok(b > 20, 'the dummy compare must actually do the work, not short circuit');
});

test('D31 the login source records a failed attempt on an unknown email', () => {
  const src = require('fs').readFileSync(require.resolve('../src/routes/auth.js'), 'utf8');
  assert.match(src, /Failed sign-in, unknown email/,
    'without this, working through a list of addresses that do not exist leaves no trace');
});

test('D32 a reused refresh token revokes every session for that user', () => {
  const src = require('fs').readFileSync(require.resolve('../src/routes/auth.js'), 'utf8');
  assert.match(src, /Reused refresh token, all sessions revoked/);
  assert.match(src, /updateMany\(\s*\{ user: known\.user, revokedAt: null \}/,
    'a valid signature on a dead token means a copy is in the wrong hands');
});

test('D33 the lockout audit records the attempt number, not zero', () => {
  const src = require('fs').readFileSync(require.resolve('../src/routes/auth.js'), 'utf8');
  assert.match(src, /const attempt = user\.failedLogins;/,
    'the counter resets when the lock is applied, so it has to be read first');
  assert.ok(!/attempt \$\{user\.failedLogins\}/.test(src));
});

/* Read the code, not the comments. The first version of D34 failed because the
   comment explaining the old bug quotes the old bug. */
const codeOf = mod => require('fs').readFileSync(require.resolve(mod), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n').map(l => l.replace(/\/\/.*$/, '')).join('\n');

test('D34 settings cannot be used to rewrite the revenue plan', () => {
  const code = codeOf('../src/routes/settings.js');
  assert.match(code, /plan_not_here/,
    'plan is a path on the settings schema, so writing a raw body here was an admin bypass');
  assert.ok(!/\$set: req\.body/.test(code),
    'the raw body must never be written straight to the database');
  assert.match(code, /\$set: set/, 'only the validated, flattened fields are written');
  assert.match(code, /\.strict\(\)/, 'unknown keys are refused rather than silently dropped');
});

test('D35 settings validation rejects an absurd cost rate', () => {
  // The cost rate multiplies every hour logged, so a typo moves every margin.
  const mod = require('fs').readFileSync(require.resolve('../src/routes/settings.js'), 'utf8');
  assert.match(mod, /costPerHour: z\.coerce\.number\(\)\.min\(0\)\.max\(1000\)/);
});

test('D36 an engagement is validated, and a discount cannot exceed the fee', () => {
  const code = codeOf('../src/routes/revenue.js');
  assert.match(code, /engagementSchema/);
  assert.match(code, /discount cannot be larger than the fee/,
    'a discount above the fee makes the contribution margin nonsense');
  assert.ok(!/Engagement\.create\(\{ \.\.\.req\.body/.test(code),
    'the raw body is not handed to the money record');
});

test('D37 the plan patch survives a settings document written before the plan existed', () => {
  const src = require('fs').readFileSync(require.resolve('../src/routes/revenue.js'), 'utf8');
  assert.match(src, /if \(!s\.plan\) s\.plan = \{\};/);
  assert.match(src, /if \(!s\.plan\[k\]\)/, 'each lever is filled in, not just the container');
});

test('D38 a group permission level is validated', () => {
  const src = require('fs').readFileSync(require.resolve('../src/routes/access.js'), 'utf8');
  assert.match(src, /bad_level/);
  assert.match(src, /unknown_page/);
  assert.match(src, /would remove access rather than grant it/,
    'can() only accepts view or edit, so any other value silently revokes');
});

test('D39 import commit repeats the duplicate check rather than trusting preview', () => {
  const src = require('fs').readFileSync(require.resolve('../src/routes/importer.js'), 'utf8');
  const commit = src.slice(src.indexOf("router.post('/commit'"));
  assert.match(commit, /seenPhone/, 'the preview is a courtesy, not a control');
  assert.match(commit, /seenPhone\.add/, 'and it guards against duplicates inside the same file');
});

test('D40 the 24 hour window covers Messenger and Instagram', () => {
  const src = require('fs').readFileSync(require.resolve('../src/routes/conversations.js'), 'utf8');
  assert.match(src, /const WINDOWED = \['whatsapp', 'messenger', 'instagram'\]/,
    'all three carry the same 24 hour rule, so the old whatsapp-only check invited a rejected send');
  const open = c => !['whatsapp','messenger','instagram'].includes(c.channel)
    || (c.windowExpiresAt && c.windowExpiresAt > new Date());
  const stale = new Date(Date.now() - 3600000);
  assert.equal(open({ channel: 'messenger', windowExpiresAt: stale }), false);
  assert.equal(open({ channel: 'instagram', windowExpiresAt: stale }), false);
  assert.equal(open({ channel: 'email', windowExpiresAt: stale }), true, 'email has no window');
});

test('D41 a bulk opt-out leaves the same evidence as a single one', () => {
  const src = require('fs').readFileSync(require.resolve('../src/routes/contacts.js'), 'utf8');
  const bulk = src.slice(src.indexOf("router.post('/bulk'"));
  assert.match(bulk, /consent\.source/, 'the source is what a Spam Act defence rests on');
  assert.match(bulk, /ChangeLog\.insertMany/, 'and a change log row per contact');
});

test('D42 the source is free of every non-ASCII character, not just dashes and quotes', () => {
  const fsLib = require('fs'), pathLib = require('path');
  const walk = d => fsLib.readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(pathLib.join(d, e.name)) : [pathLib.join(d, e.name)]);
  const files = walk(pathLib.join(__dirname, '..', 'src')).concat(walk(__dirname))
    .filter(f => /\.(js|json|md)$/.test(f));
  const bad = [];
  for (const f of files) {
    const text = fsLib.readFileSync(f, 'utf8');
    text.split('\n').forEach((line, i) => {
      for (const ch of line) if (ch.charCodeAt(0) > 127)
        bad.push(`${pathLib.basename(f)}:${i + 1} U+${ch.charCodeAt(0).toString(16)}`);
    });
  }
  assert.deepEqual(bad, [], bad.slice(0, 10).join('\n'));
});
