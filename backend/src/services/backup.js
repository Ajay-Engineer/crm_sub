/**
 * Daily backup.
 *
 * Atlas M0 has no automated backups. The compliance specification requires a
 * restore that has been tested, not a backup that exists, so this file does three
 * things and the third is the one that matters:
 *
 *   1. Write every collection to a gzipped newline-delimited JSON file.
 *   2. Prune old files on a retention schedule.
 *   3. Read the file back and count what is in it, comparing against the live
 *      database. A backup nobody has read is a hope, not a backup.
 *
 * Why not mongodump. It needs the mongodb-database-tools binary, which is not on
 * a plain Node image and cannot be installed on every host. This writes the same
 * documents through the driver we already have, so it works anywhere the app
 * runs. If mongodump is available it is still the better tool for a large
 * database; at this size it is not worth the dependency.
 *
 * WHERE THE FILES GO MATTERS MORE THAN ANY OF THE ABOVE.
 * On Render the container filesystem is wiped on every deploy and restart. A
 * backup written next to the application dies with the application, which is the
 * exact moment you need it. BACKUP_DIR must point at a mounted persistent disk,
 * or the files must be copied off the box. checkDestination() below warns loudly
 * when it looks like neither has been done, because a backup that silently
 * evaporates is worse than no backup: it buys false confidence.
 */
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const zlib = require('zlib');
const os = require('os');
const { pipeline } = require('stream/promises');
const mongoose = require('mongoose');
const { Backup, Audit } = require('../models');

const DIR = process.env.BACKUP_DIR || path.join(os.tmpdir(), 'suburbexperts-backups');
const KEEP_DAILY = Number(process.env.BACKUP_KEEP_DAILY || 14);
const KEEP_WEEKLY = Number(process.env.BACKUP_KEEP_WEEKLY || 8);

/* Collections whose contents are debug material, not business records. Excluded
   to keep the file small; they carry their own TTL and nobody would restore them. */
const SKIP = ['webhookevents', 'jobs'];

const stamp = d => d.toISOString().replace(/[:.]/g, '-').slice(0, 19);

/**
 * Is the destination somewhere a backup can survive?
 *
 * Not a guess dressed as a check: it reports what it can actually tell, and says
 * so when it cannot tell.
 */
function checkDestination() {
  const abs = path.resolve(DIR);
  const inApp = abs.startsWith(path.resolve(process.cwd()));
  const inTmp = abs.startsWith(path.resolve(os.tmpdir()));
  const configured = !!process.env.BACKUP_DIR;
  const warnings = [];
  if (!configured)
    warnings.push('BACKUP_DIR is not set, so backups are going to the system temporary directory. That is wiped on restart. Set BACKUP_DIR to a mounted disk.');
  if (inApp)
    warnings.push('BACKUP_DIR is inside the application directory. On Render that is replaced on every deploy, so the backups will not survive one.');
  if (inTmp && configured)
    warnings.push('BACKUP_DIR is inside the temporary directory, which is not persistent.');
  if (!process.env.BACKUP_OFFSITE_CONFIRMED)
    warnings.push('Nothing here copies the files off this machine. A disk on the same host does not protect against losing the host. Set BACKUP_OFFSITE_CONFIRMED=yes once a copy job exists, so this stops nagging.');
  return { dir: abs, persistent: configured && !inApp && !inTmp, warnings };
}

/** Run a backup. Returns the Backup record. */
async function runBackup({ actorId = null, reason = 'Scheduled' } = {}) {
  const startedAt = new Date();
  const dest = checkDestination();
  await fsp.mkdir(dest.dir, { recursive: true });

  const file = path.join(dest.dir, `suburbexperts-${stamp(startedAt)}.ndjson.gz`);
  const record = await Backup.create({
    startedAt, file, reason, actor: actorId, status: 'running',
    destinationPersistent: dest.persistent, warnings: dest.warnings
  });

  try {
    const db = mongoose.connection.db;
    if (!db) throw new Error('No database connection. The backup did not run.');
    const names = (await db.listCollections().toArray())
      .map(c => c.name)
      .filter(n => !SKIP.includes(n.toLowerCase()))
      .sort();

    const gzip = zlib.createGzip({ level: 9 });
    const out = fs.createWriteStream(file);
    const done = pipeline(gzip, out);

    const write = obj => new Promise((resolve, reject) => {
      gzip.write(JSON.stringify(obj) + '\n', err => (err ? reject(err) : resolve()));
    });

    const counts = {};
    await write({ __meta: { app: 'suburbexperts-crm', at: startedAt.toISOString(),
                            format: 'ndjson.gz', version: 1, collections: names } });
    for (const name of names) {
      let n = 0;
      const cursor = db.collection(name).find({});
      for await (const doc of cursor) { await write({ __c: name, d: doc }); n++; }
      counts[name] = n;
    }
    gzip.end();
    await done;

    const { size } = await fsp.stat(file);
    record.finishedAt = new Date();
    record.bytes = size;
    record.counts = counts;
    record.documents = Object.values(counts).reduce((a, b) => a + b, 0);

    /* Verify by reading it back. This is the whole point. */
    const v = await verify(file, counts);
    record.verified = v.ok;
    record.verifyNote = v.note;
    record.status = v.ok ? 'ok' : 'unverified';
    await record.save();

    await Audit.create({ actor: actorId, type: 'Admin',
      action: v.ok ? 'Backup completed and verified' : 'Backup completed but did not verify',
      detail: `${path.basename(file)} | ${record.documents} documents | ${Math.round(size / 1024)} KB | ${v.note}` });
    return record;
  } catch (e) {
    record.status = 'failed';
    record.finishedAt = new Date();
    record.error = e.message;
    await record.save();
    await Audit.create({ actor: actorId, type: 'Admin', action: 'Backup failed', detail: e.message });
    throw e;
  }
}

/**
 * Read the file back and count what is actually in it.
 *
 * Comparing against the counts we wrote would only prove we can count twice. It
 * compares against the live collections, so a truncated or corrupt file is caught
 * rather than recorded as a success.
 */
async function verify(file, expected) {
  const counts = {};
  let meta = null, lines = 0;
  await new Promise((resolve, reject) => {
    const rl = require('readline').createInterface({
      input: fs.createReadStream(file).pipe(zlib.createGunzip())
    });
    rl.on('line', line => {
      if (!line.trim()) return;
      lines++;
      let obj; try { obj = JSON.parse(line); } catch { return reject(new Error(`Line ${lines} is not valid JSON.`)); }
      if (obj.__meta) { meta = obj.__meta; return; }
      counts[obj.__c] = (counts[obj.__c] || 0) + 1;
    });
    rl.on('close', resolve);
    rl.on('error', reject);
  });

  if (!meta) return { ok: false, note: 'The file has no header record, so it is not a complete backup.' };

  const db = mongoose.connection.db;
  const mismatches = [];
  for (const name of meta.collections) {
    const live = await db.collection(name).countDocuments();
    const inFile = counts[name] || 0;
    // A live count can move while a backup runs. Only flag a shortfall, and only
    // one large enough that it is not a document written mid-dump.
    if (inFile < live - 5) mismatches.push(`${name}: ${inFile} in the file, ${live} live`);
    if (expected && expected[name] !== undefined && expected[name] !== inFile)
      mismatches.push(`${name}: wrote ${expected[name]}, read back ${inFile}`);
  }
  return mismatches.length
    ? { ok: false, note: 'Read back with differences. ' + mismatches.join('; ') }
    : { ok: true, note: `Read back ${lines - 1} documents across ${meta.collections.length} collections.` };
}

/**
 * Retention. Keep the last N daily files, then one per week for M weeks.
 * Deleting is the part of a backup system most likely to go wrong, so it only
 * ever removes files matching our own name pattern and it reports what it removed.
 */
async function prune() {
  const dest = checkDestination();
  let files;
  try { files = await fsp.readdir(dest.dir); } catch { return { removed: [], kept: 0 }; }
  const ours = files.filter(f => /^suburbexperts-.*\.ndjson\.gz$/.test(f)).sort().reverse();

  const keep = new Set(ours.slice(0, KEEP_DAILY));
  const weeks = new Set();
  for (const f of ours) {
    const d = new Date(f.slice('suburbexperts-'.length, 'suburbexperts-'.length + 10));
    if (isNaN(d)) continue;
    const wk = `${d.getUTCFullYear()}-${Math.floor(d.getUTCDate() / 7)}-${d.getUTCMonth()}`;
    if (!weeks.has(wk) && weeks.size < KEEP_WEEKLY) { weeks.add(wk); keep.add(f); }
  }
  const removed = [];
  for (const f of ours) {
    if (keep.has(f)) continue;
    await fsp.unlink(path.join(dest.dir, f));
    removed.push(f);
  }
  return { removed, kept: keep.size };
}

/** What is on disk right now, so the screen shows files and not just intentions. */
async function listFiles() {
  const dest = checkDestination();
  try {
    const files = await fsp.readdir(dest.dir);
    const out = [];
    for (const f of files.filter(x => /^suburbexperts-.*\.ndjson\.gz$/.test(x))) {
      const st = await fsp.stat(path.join(dest.dir, f));
      out.push({ name: f, bytes: st.size, at: st.mtime });
    }
    return out.sort((a, b) => b.at - a.at);
  } catch { return []; }
}

module.exports = { runBackup, verify, prune, listFiles, checkDestination, DIR, KEEP_DAILY, KEEP_WEEKLY };
