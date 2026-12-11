/**
 * Backups.
 *
 * Administrators only, both to read and to run. Knowing when the last backup
 * worked, and whether it verified, is operational information that belongs with
 * the people accountable for it.
 */
const router = require('express').Router();
const { Backup } = require('../models');
const { adminOnly } = require('../middleware/auth');
const { audit } = require('../middleware/audit');
const svc = require('../services/backup');

router.get('/', adminOnly, async (req, res, next) => {
  try {
    const [rows, files] = await Promise.all([
      Backup.find().sort('-startedAt').limit(60).populate('actor', 'name'),
      svc.listFiles()
    ]);
    const dest = svc.checkDestination();
    const last = rows.find(r => r.status === 'ok');
    const lastAttempt = rows[0] || null;

    // How overdue is it? Silence is the failure mode of a backup system.
    const hours = last ? (Date.now() - last.startedAt) / 3600000 : null;
    const health = !last ? 'never'
                 : hours > 48 ? 'stale'
                 : lastAttempt && lastAttempt.status === 'failed' ? 'last-failed'
                 : 'ok';

    res.json({
      rows, files,
      destination: { dir: dest.dir, persistent: dest.persistent, warnings: dest.warnings },
      retention: { daily: svc.KEEP_DAILY, weekly: svc.KEEP_WEEKLY },
      health,
      lastGood: last ? { at: last.startedAt, documents: last.documents, note: last.verifyNote } : null,
      hoursSinceGood: hours == null ? null : Math.round(hours)
    });
  } catch (e) { next(e); }
});

router.post('/run', adminOnly, async (req, res, next) => {
  try {
    await audit(req, 'Admin', 'Started a backup by hand', '');
    const rec = await svc.runBackup({ actorId: req.user._id, reason: 'Run by hand' });
    const pruned = await svc.prune();
    res.status(201).json({ backup: rec, pruned });
  } catch (e) { next(e); }
});

/**
 * The restore is not here on purpose.
 *
 * A one-click restore over a live database is how a bad afternoon becomes a
 * disaster. It is a command line script with a dry run and an explicit
 * confirmation, run by a person who has decided to do it.
 */
router.post('/restore', adminOnly, (req, res) => {
  res.status(501).json({ error: { code: 'use_the_script',
    message: 'Restoring is deliberately not available over the API. Run npm run restore -- <file> on the server, which does a dry run first and requires you to confirm.' } });
});

module.exports = router;
