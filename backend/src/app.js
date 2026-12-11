/**
 * The Express application, separated from the listener so tests can mount it
 * against an in-memory MongoDB without opening a port.
 *
 * Order matters in two places:
 *  1. express.raw is mounted on the webhook path BEFORE express.json, because the
 *     HMAC signature is computed over the raw bytes. Parse first and it fails.
 *  2. requireAuth and loadPerms run before every CRM route, so a permission check
 *     cannot be skipped by adding a route and forgetting the guard.
 */
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const cfg = require('./config/env');
const { requireAuth, loadPerms } = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet());
const allowedOrigins = cfg.corsOrigin.split(',').map(s => s.trim());
app.use(cors({
  origin: (origin, callback) => {
    if (
      !origin ||
      allowedOrigins.includes('*') ||
      allowedOrigins.includes(origin) ||
      /^https?:\/\/([a-zA-Z0-9-]+\.)*suburbexperts\.com\.au$/.test(origin) ||
      /^https:\/\/.*suburb.*\.web\.app$/.test(origin) ||
      /^https:\/\/.*suburb.*\.firebaseapp\.com$/.test(origin)
    ) {
      return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true
}));

/* Webhook first, with the raw body preserved. */
app.use('/api/webhook', express.raw({ type: '*/*', limit: '1mb' }), require('./routes/webhook'));

app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (req, res) => res.json({
  ok: true,
  env: cfg.env,
  version: '1.0.4',
  metaConfigured: Boolean(cfg.meta.token && cfg.meta.phoneId),
  at: new Date()
}));

const limiterSkip = () => process.env.NODE_ENV === 'test' || !!process.env.NODE_TEST_CONTEXT || (process.env.MONGODB_URI && process.env.MONGODB_URI.includes('crmtest'));

/* Sign-in is the one route worth rate limiting hard. Credential stuffing starts here. */
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, skip: limiterSkip, standardHeaders: true, legacyHeaders: false }),
  require('./routes/auth'));

/* Public leads submission from website chatbot & instant forms */
app.use('/api/public/leads', rateLimit({ windowMs: 15 * 60 * 1000, limit: 100, skip: limiterSkip, standardHeaders: true, legacyHeaders: false }),
  require('./routes/publicLeads'));

/* Everything below needs a valid token and resolved permissions. */
const guarded = express.Router();
guarded.use(requireAuth, loadPerms);
guarded.use(rateLimit({ windowMs: 60 * 1000, limit: 300, skip: limiterSkip, standardHeaders: true, legacyHeaders: false }));

guarded.use('/dashboard',     require('./routes/dashboard'));
guarded.use('/contacts',      require('./routes/contacts'));
guarded.use('/conversations', require('./routes/conversations').router);
guarded.use('/duplicates',    require('./routes/duplicates'));
guarded.use('/revenue',       require('./routes/revenue'));
guarded.use('/reports',       require('./routes/reports'));
guarded.use('/privacy',       require('./routes/privacy'));
guarded.use('/audit',         require('./routes/audit'));
guarded.use('/access',        require('./routes/access'));
guarded.use('/templates',     require('./routes/templates'));
guarded.use('/forms',         require('./routes/forms'));
guarded.use('/settings',      require('./routes/settings'));
guarded.use('/backups',       require('./routes/backups'));
guarded.use('/import',        require('./routes/importer'));
guarded.use('/',              require('./routes/activity'));   // tasks, notes, calls, files, timeline

app.use('/api', guarded);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
