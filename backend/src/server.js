const app = require('./app');
const cfg = require('./config/env');
const { connect } = require('./config/db');
const { seed } = require('./scripts/seed');
const { loop, scheduleNextBackup, checkBackupHealth } = require('./jobs/worker');

(async () => {
  await connect();
  if (cfg.env === 'development') {
    try {
      await seed(false);
    } catch (err) {
      console.error('[api] auto-seed error:', err);
    }
  }
  app.listen(cfg.port, () => {
    console.log(`[api] listening on ${cfg.port} in ${cfg.env}`);
    if (!cfg.meta.token) console.warn('[api] Meta is not configured. Sending will return 503 rather than pretend to work.');
    scheduleNextBackup().catch(e => console.error('[worker] backup schedule error:', e));
    checkBackupHealth().catch(e => console.error('[worker] health check error:', e));
    loop().catch(e => console.error('[worker] loop error:', e));
  });
})().catch(e => {
  console.error('[api] failed to start', e);
  process.exit(1);
});
