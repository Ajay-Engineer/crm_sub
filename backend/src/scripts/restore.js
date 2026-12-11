/**
 * Restore from a backup file.
 *
 * Deliberately a script and not a button. A restore overwrites live data, so it
 * should take a decision and a typed confirmation, not a click.
 *
 *   npm run restore -- /path/to/file.ndjson.gz              dry run, changes nothing
 *   npm run restore -- /path/to/file.ndjson.gz --confirm     actually writes
 *   npm run restore -- /path/to/file.ndjson.gz --confirm --only contacts,messages
 *
 * The dry run is the default because getting this the wrong way round is how
 * people lose data while trying to recover it.
 */
const fs = require('fs');
const zlib = require('zlib');
const readline = require('readline');
const mongoose = require('mongoose');
const { connect } = require('../config/db');

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--'));
const confirm = args.includes('--confirm');
const onlyArg = args[args.indexOf('--only') + 1];
const only = args.includes('--only') && onlyArg ? onlyArg.split(',').map(s => s.trim()) : null;

async function main() {
  if (!file) {
    console.error('Give the path to a backup file.');
    console.error('  npm run restore -- /path/to/suburbexperts-....ndjson.gz');
    process.exit(1);
  }
  if (!fs.existsSync(file)) { console.error(`No such file: ${file}`); process.exit(1); }

  await connect();
  const db = mongoose.connection.db;

  const docs = {};
  let meta = null, bad = 0;
  await new Promise((resolve, reject) => {
    const rl = readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()) });
    rl.on('line', line => {
      if (!line.trim()) return;
      let o; try { o = JSON.parse(line); } catch { bad++; return; }
      if (o.__meta) { meta = o.__meta; return; }
      (docs[o.__c] = docs[o.__c] || []).push(o.d);
    });
    rl.on('close', resolve); rl.on('error', reject);
  });

  if (!meta) { console.error('That file has no header record. It is not a complete backup.'); process.exit(1); }
  if (bad)   { console.error(`${bad} line(s) could not be parsed. Stopping rather than restoring part of a file.`); process.exit(1); }

  const targets = Object.keys(docs).filter(c => !only || only.includes(c)).sort();

  console.log(`\nBackup taken ${meta.at}`);
  console.log(`File         ${file}\n`);
  console.log('collection'.padEnd(22) + 'in file'.padStart(9) + 'live now'.padStart(10) + '   after');
  console.log('-'.repeat(56));
  for (const c of targets) {
    const live = await db.collection(c).countDocuments();
    console.log(c.padEnd(22) + String(docs[c].length).padStart(9) + String(live).padStart(10)
      + '   ' + String(docs[c].length).padStart(5) + (live > docs[c].length ? '  LOSES DATA' : ''));
  }
  if (only) console.log(`\nOnly these collections: ${only.join(', ')}`);

  if (!confirm) {
    console.log('\nThis was a dry run. Nothing was written.');
    console.log('Add --confirm to actually restore. Every collection listed above is replaced.\n');
    process.exit(0);
  }

  console.log('\nRestoring. Each collection is replaced with the contents of the file.');
  for (const c of targets) {
    await db.collection(c).deleteMany({});
    // Insert in batches: one large insertMany can exceed the 16 MB command limit.
    const rows = docs[c];
    for (let i = 0; i < rows.length; i += 500) {
      const batch = rows.slice(i, i + 500);
      if (batch.length) await db.collection(c).insertMany(batch, { ordered: false });
    }
    console.log(`  ${c}: ${rows.length} documents`);
  }

  await db.collection('audits').insertOne({
    type: 'Admin', action: 'Restored from a backup',
    detail: `${file} | taken ${meta.at} | ${targets.length} collections`,
    at: new Date()
  });
  console.log('\nDone. The restore is recorded in the audit trail.\n');
  process.exit(0);
}

main().catch(e => { console.error('Restore failed:', e.message); process.exit(1); });
