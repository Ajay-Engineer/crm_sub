/**
 * Run one backup and exit. For an external scheduler, which is the more reliable
 * of the two options because it does not depend on the app being up.
 *
 *   npm run backup
 *
 * As a cron entry, 2am daily:
 *   0 2 * * * cd /app && BACKUP_DIR=/data/backups npm run backup >> /data/backup.log 2>&1
 */
const { connect } = require('../config/db');
const svc = require('../services/backup');

(async () => {
  await connect();
  const dest = svc.checkDestination();
  console.log(`[backup] writing to ${dest.dir}`);
  for (const w of dest.warnings) console.warn(`[backup] WARNING: ${w}`);

  const rec = await svc.runBackup({ reason: 'Scheduled, command line' });
  console.log(`[backup] ${rec.documents} documents, ${Math.round(rec.bytes / 1024)} KB`);
  console.log(`[backup] verification: ${rec.verified ? 'passed' : 'FAILED'} - ${rec.verifyNote}`);

  const pruned = await svc.prune();
  if (pruned.removed.length) console.log(`[backup] pruned ${pruned.removed.length} old file(s)`);

  // A failed verification must fail the process, or cron reports success forever.
  process.exit(rec.verified ? 0 : 1);
})().catch(e => { console.error('[backup] failed:', e.message); process.exit(1); });
