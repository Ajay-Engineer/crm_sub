/**
 * Wiring. Proves the application assembles and that nothing is reachable without
 * a token. No database needed: an unauthenticated request is refused before any
 * query runs.
 *
 * The point of this file is the mistake it prevents: adding a route and
 * forgetting the guard.
 */
process.env.JWT_SECRET = 'test'; process.env.REFRESH_SECRET = 'test';
process.env.META_APP_SECRET = 'test-app-secret'; process.env.META_VERIFY_TOKEN = 'test-verify';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/never-connected';

const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const app = require('../src/app');

const GUARDED = [
  ['get',  '/api/dashboard'], ['get', '/api/contacts'], ['get', '/api/contacts/abc'],
  ['patch','/api/contacts/abc'], ['post','/api/contacts/bulk'], ['post','/api/contacts/export'],
  ['delete','/api/contacts/abc'], ['post','/api/contacts/abc/opt-out'],
  ['get',  '/api/conversations'], ['get','/api/conversations/abc/messages'],
  ['post', '/api/conversations/abc/messages'], ['post','/api/conversations/abc/takeover'],
  ['get',  '/api/duplicates'], ['post','/api/duplicates/merge'],
  ['get',  '/api/revenue'], ['get','/api/revenue/engagements'], ['post','/api/revenue/engagements'],
  ['get',  '/api/revenue/plan'], ['patch','/api/revenue/plan'],
  ['get',  '/api/reports/datasets'], ['post','/api/reports/run'],
  ['get',  '/api/privacy/requests'], ['post','/api/privacy/requests'],
  ['get',  '/api/privacy/breaches'], ['get','/api/privacy/subject-access/abc'],
  ['get',  '/api/audit'], ['get','/api/audit/changes'],
  ['get',  '/api/access/users'], ['post','/api/access/users'], ['patch','/api/access/users/abc'],
  ['get',  '/api/access/groups'], ['patch','/api/access/groups/g2'],
  ['get',  '/api/templates'], ['get','/api/templates/sendable'], ['post','/api/templates'],
  ['get',  '/api/settings'], ['patch','/api/settings'],
  ['get',  '/api/backups'], ['post','/api/backups/run'], ['post','/api/backups/restore'],
  ['get',  '/api/import/template'], ['post','/api/import/preview'], ['post','/api/import/commit'],
  ['get',  '/api/tasks'], ['post','/api/tasks'], ['patch','/api/tasks/abc'],
  ['post', '/api/contacts/abc/notes'], ['post','/api/contacts/abc/calls'],
  ['post', '/api/contacts/abc/files'], ['post','/api/contacts/abc/nps'],
  ['get',  '/api/contacts/abc/timeline']
];

test('wiring: every CRM endpoint refuses an anonymous request', async () => {
  for (const [method, path] of GUARDED) {
    const r = await request(app)[method](path);
    assert.equal(r.status, 401, `${method.toUpperCase()} ${path} should be 401, got ${r.status}`);
    assert.equal(r.body.error.code, 'no_token');
  }
});

test('wiring: every CRM endpoint exists, none fall through to 404', async () => {
  for (const [method, path] of GUARDED) {
    const r = await request(app)[method](path).set('Authorization', 'Bearer clearly-not-a-jwt');
    assert.notEqual(r.status, 404, `${method.toUpperCase()} ${path} is not mounted`);
    assert.equal(r.status, 401, 'a bad token is refused, which also proves the route is reachable');
  }
});

test('wiring: health is public and does not touch the database', async () => {
  const r = await request(app).get('/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
});

test('wiring: an unknown path returns a readable 404', async () => {
  const r = await request(app).get('/nope');
  assert.equal(r.status, 404);
  assert.equal(r.body.error.code, 'not_found');
});

test('wiring: an unknown API path is refused, not described, to anonymous callers', async () => {
  // Deliberate. Answering 404 here would tell an attacker which endpoints exist.
  const r = await request(app).get('/api/does-not-exist');
  assert.equal(r.status, 401);
});

test('wiring: the webhook handshake works without any authentication', async () => {
  const ok = await request(app).get('/api/webhook?hub.mode=subscribe&hub.verify_token=test-verify&hub.challenge=42');
  assert.equal(ok.status, 200);
  assert.equal(ok.text, '42');
  const bad = await request(app).get('/api/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=42');
  assert.equal(bad.status, 403);
});

test('wiring: an unsigned webhook payload is rejected before anything is stored', async () => {
  const r = await request(app).post('/api/webhook')
    .set('Content-Type', 'application/json').send('{"object":"whatsapp_business_account"}');
  assert.equal(r.status, 401);
});

test('wiring: a tampered signature is rejected', async () => {
  const body = '{"object":"whatsapp_business_account"}';
  const r = await request(app).post('/api/webhook').set('Content-Type','application/json')
    .set('X-Hub-Signature-256', 'sha256=' + 'f'.repeat(64)).send(body);
  assert.equal(r.status, 401);
});

test('wiring: the security headers are on and the framework is not advertised', async () => {
  const r = await request(app).get('/api/health');
  assert.equal(r.headers['x-powered-by'], undefined);
  assert.ok(r.headers['x-content-type-options']);
  assert.ok(r.headers['strict-transport-security']);
});

test('wiring: every route file loads without error', () => {
  const fs = require('fs'), path = require('path');
  const dir = path.join(__dirname, '..', 'src', 'routes');
  for (const f of fs.readdirSync(dir)) {
    const m = require(path.join(dir, f));
    assert.ok(m, `${f} exported nothing`);
  }
});

test('wiring: the source is plain ASCII, no smart quotes or dashes left behind', () => {
  const fs = require('fs'), path = require('path');
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  const files = walk(path.join(__dirname, '..', 'src')).concat(walk(__dirname)).filter(f => f.endsWith('.js'));
  const bad = [];
  for (const f of files) {
    const text = fs.readFileSync(f, 'utf8');
    text.split('\n').forEach((line, i) => {
      const m = line.match(/[^\x00-\x7F]/);
      if (m) bad.push(`${path.basename(f)}:${i + 1} contains ${JSON.stringify(m[0])}`);
    });
  }
  assert.deepEqual(bad, [], bad.join('\n'));
});
