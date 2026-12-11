/**
 * Backup tests.
 *
 * These write a real gzip file, read it back, and check the verification catches
 * a truncated one. No MongoDB: the database is stubbed at the driver surface that
 * the service actually uses, so the file handling, the counting, the verification
 * and the retention are all genuinely exercised.
 *
 * The one thing these cannot prove is that a restore into a real Atlas cluster
 * works. That needs a cluster and it is stated as uncovered in the specification.
 */
process.env.JWT_SECRET = 'test'; process.env.REFRESH_SECRET = 'test';
process.env.BACKUP_KEEP_DAILY = '3';
process.env.BACKUP_KEEP_WEEKLY = '2';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const os = require('os');
const zlib = require('zlib');

const DIR = path.join(os.tmpdir(), 'se-backup-test-' + Date.now());
process.env.BACKUP_DIR = DIR;

const mongoose = require('mongoose');
const models = require('../src/models');
const svc = require('../src/services/backup');

/* A database that behaves like the bits of the driver the service touches. */
function fakeDb(data) {
  return {
    listCollections: () => ({ toArray: async () => Object.keys(data).map(name => ({ name })) }),
    collection: name => ({
      find: () => ({ async *[Symbol.asyncIterator]() { for (const d of (data[name] || [])) yield d; } }),
      countDocuments: async () => (data[name] || []).length
    })
  };
}

const saved = [];
function stubModels() {
  models.Backup.create = async doc => {
    const rec = { ...doc, save: async () => { saved.push({ ...rec }); return rec; } };
    return rec;
  };
  models.Audit.create = async () => ({});
}

test.before(() => { stubModels(); });
test.after(async () => { await fsp.rm(DIR, { recursive: true, force: true }); });

const DATA = {
  contacts: Array.from({ length: 21 }, (_, i) => ({ _id: 'c' + i, name: 'Person ' + i })),
  messages: Array.from({ length: 140 }, (_, i) => ({ _id: 'm' + i, body: 'hello ' + i })),
  engagements: Array.from({ length: 17 }, (_, i) => ({ _id: 'e' + i, fee: 15000 })),
  audits: [{ _id: 'a1', action: 'Signed in' }],
  webhookevents: Array.from({ length: 900 }, (_, i) => ({ _id: 'w' + i, payload: { big: 'x'.repeat(200) } })),
  jobs: [{ _id: 'j1', kind: 'process_webhook' }]
};

test('backup: it writes a file and reports what went into it', async () => {
  mongoose.connection.db = fakeDb(DATA);
  const rec = await svc.runBackup({ reason: 'Test' });
  assert.equal(rec.status, 'ok', rec.verifyNote);
  assert.equal(rec.verified, true);
  assert.ok(fs.existsSync(rec.file), 'the file exists on disk');
  assert.ok(rec.bytes > 0);
  // 21 + 140 + 17 + 1 = 179. Raw webhooks and the job queue are excluded.
  assert.equal(rec.documents, 179, 'counted the business records');
  assert.equal(rec.counts.webhookevents, undefined, 'raw webhook payloads are not backed up');
  assert.equal(rec.counts.jobs, undefined, 'the job queue is not backed up');
});

test('backup: every document is actually in the file, not just counted', async () => {
  const files = await svc.listFiles();
  const text = zlib.gunzipSync(fs.readFileSync(path.join(DIR, files[0].name))).toString();
  const lines = text.trim().split('\n').map(JSON.parse);
  const meta = lines.shift();
  assert.equal(meta.__meta.app, 'suburbexperts-crm');
  assert.equal(lines.length, 179);
  const names = lines.filter(l => l.__c === 'contacts').map(l => l.d.name);
  assert.equal(names.length, 21);
  assert.ok(names.includes('Person 0') && names.includes('Person 20'),
    'the first and last document both survived, so nothing was lost at either end');
});

test('backup: verification fails on a truncated file rather than passing it', async () => {
  const files = await svc.listFiles();
  const full = path.join(DIR, files[0].name);
  const cut = path.join(DIR, 'suburbexperts-truncated-test.ndjson.gz');
  const lines = zlib.gunzipSync(fs.readFileSync(full)).toString().trim().split('\n');
  fs.writeFileSync(cut, zlib.gzipSync(lines.slice(0, 40).join('\n') + '\n'));
  const v = await svc.verify(cut, null);
  assert.equal(v.ok, false, 'a file missing most of its rows must not verify');
  assert.match(v.note, /in the file/);
  await fsp.unlink(cut);
});

test('backup: verification fails on a file with no header', async () => {
  const bad = path.join(DIR, 'suburbexperts-noheader-test.ndjson.gz');
  fs.writeFileSync(bad, zlib.gzipSync(JSON.stringify({ __c: 'contacts', d: {} }) + '\n'));
  const v = await svc.verify(bad, null);
  assert.equal(v.ok, false);
  assert.match(v.note, /no header/);
  await fsp.unlink(bad);
});

test('backup: a live count moving mid-dump does not fail the verification', async () => {
  // A document written while the backup runs is normal and must not raise an alarm.
  const files = await svc.listFiles();
  const grown = { ...DATA, contacts: [...DATA.contacts, { _id: 'c99', name: 'Arrived mid-dump' }] };
  mongoose.connection.db = fakeDb(grown);
  const v = await svc.verify(path.join(DIR, files[0].name), null);
  assert.equal(v.ok, true, 'one extra live document is tolerated: ' + v.note);
  mongoose.connection.db = fakeDb(DATA);
});

test('backup: a real shortfall is caught', async () => {
  const files = await svc.listFiles();
  const muchBigger = { ...DATA, contacts: Array.from({ length: 200 }, (_, i) => ({ _id: 'c' + i })) };
  mongoose.connection.db = fakeDb(muchBigger);
  const v = await svc.verify(path.join(DIR, files[0].name), null);
  assert.equal(v.ok, false, 'a file holding 21 of 200 contacts must not verify');
  mongoose.connection.db = fakeDb(DATA);
});

test('backup: retention keeps the recent files and removes the rest', async () => {
  // Three more runs, four files in total, keep daily set to three.
  for (let i = 0; i < 3; i++) {
    await new Promise(r => setTimeout(r, 1100));   // the name carries the second
    await svc.runBackup({ reason: 'Test' });
  }
  const before = await svc.listFiles();
  assert.ok(before.length >= 4, before.length + ' files before pruning');
  const pruned = await svc.prune();
  const after = await svc.listFiles();
  assert.ok(after.length <= before.length, 'pruning did not add files');
  assert.ok(after.length >= 3, 'the three most recent are kept');
  assert.ok(pruned.removed.every(f => /^suburbexperts-.*\.ndjson\.gz$/.test(f)),
    'only ever removes files matching our own name pattern');
});

test('backup: prune will not touch a file it did not write', async () => {
  const foreign = path.join(DIR, 'someone-elses-important-file.txt');
  fs.writeFileSync(foreign, 'do not delete me');
  await svc.prune();
  assert.ok(fs.existsSync(foreign), 'an unrelated file in the directory survived');
  await fsp.unlink(foreign);
});

test('backup: an ephemeral destination is reported, not assumed to be fine', () => {
  const before = process.env.BACKUP_DIR;
  delete process.env.BACKUP_DIR;
  delete require.cache[require.resolve('../src/services/backup')];
  const fresh = require('../src/services/backup');
  const d = fresh.checkDestination();
  assert.equal(d.persistent, false);
  assert.ok(d.warnings.some(w => /wiped on restart/.test(w)),
    'it says plainly that the files will not survive');
  assert.ok(d.warnings.some(w => /off this machine/.test(w)),
    'and that nothing copies them off the host');
  process.env.BACKUP_DIR = before;
  delete require.cache[require.resolve('../src/services/backup')];
});

test('backup: a failed run is recorded rather than swallowed', async () => {
  mongoose.connection.db = null;
  await assert.rejects(() => svc.runBackup({ reason: 'Test' }), /No database connection/);
  const failed = saved.filter(r => r.status === 'failed');
  assert.ok(failed.length >= 1, 'the failure was written to the backup log');
  assert.match(failed[failed.length - 1].error, /No database connection/);
  mongoose.connection.db = fakeDb(DATA);
});
