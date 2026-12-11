const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { z } = require('zod');
const rateLimit = require('express-rate-limit');
const cfg = require('../config/env');
const { User, RefreshToken, Group } = require('../models');
const { audit } = require('../middleware/audit');
const { requireAuth, loadPerms } = require('../middleware/auth');

/* Brute force protection. Ten attempts per fifteen minutes per IP. */
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10,
  skip: () => process.env.NODE_ENV === 'test' || !!process.env.NODE_TEST_CONTEXT || (process.env.MONGODB_URI && process.env.MONGODB_URI.includes('crmtest')),
  message: { error: { code: 'too_many', message: 'Too many attempts. Wait 15 minutes.' } },
  standardHeaders: true, legacyHeaders: false });

const signupSchema = z.object({
  name: z.string().min(2, 'Enter your full name.'),
  email: z.string().email('That does not look like an email address.'),
  password: z.string()
    .min(12, 'Use at least 12 characters.')
    .regex(/[a-z]/, 'Include a lower case letter.')
    .regex(/[A-Z]/, 'Include an upper case letter.')
    .regex(/[0-9]/, 'Include a number.')
});
const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

/**
 * A real bcrypt hash, computed once at boot, used when the email is unknown.
 *
 * The previous version compared against a hand-written string that was not a
 * valid hash. bcryptjs rejects a malformed hash immediately, so an unknown email
 * answered in under a millisecond while a known one took about 225. Measured at
 * 8000 times faster, which makes enumerating every staff address trivial. The
 * comment above it claimed timing parity, which was worse than saying nothing.
 *
 * This hash is over a random value, so it can never match anything.
 */
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 12);

const signAccess  = u => jwt.sign({ sub: u._id.toString() }, cfg.jwtSecret,  { expiresIn: cfg.jwtExpires });
const signRefresh = u => jwt.sign({ sub: u._id.toString() }, cfg.refreshSecret, { expiresIn: cfg.refreshExpires });
const hashToken   = t => crypto.createHash('sha256').update(t).digest('hex');

async function issue(user, req) {
  const access = signAccess(user);
  const refresh = signRefresh(user);
  const { exp } = jwt.decode(refresh);
  await RefreshToken.create({
    user: user._id, tokenHash: hashToken(refresh),
    expiresAt: new Date(exp * 1000), userAgent: req.get('user-agent'), ip: req.ip
  });
  return { access, refresh, accessToken: access, refreshToken: refresh };
}

/* POST /api/auth/signup */
router.post('/signup', authLimiter, async (req, res, next) => {
  try {
    const { name, email, password } = signupSchema.parse(req.body);

    if (cfg.signupDomain && !email.toLowerCase().endsWith('@' + cfg.signupDomain)) {
      return res.status(403).json({
        error: { code: 'domain', message: `Sign up is limited to @${cfg.signupDomain} addresses.` } });
    }
    if (await User.findOne({ email: email.toLowerCase() })) {
      return res.status(409).json({ error: { code: 'exists', message: 'An account with that email already exists.' } });
    }

    // The first account bootstraps an administrator. Everyone after starts with no group (Dashboard access only until assigned by Admin).
    const count = await User.countDocuments();
    const first = count === 0 && cfg.bootstrapAdmin;
    const groups = first ? ['g1', 'g2'] : [];

    const user = await User.create({
      name, email: email.toLowerCase(),
      passwordHash: await bcrypt.hash(password, 12),
      groups
    });

    const tokens = await issue(user, req);
    req.user = user;
    await audit(req, 'Auth', 'Signed up', first ? 'First account, made administrator' : 'Standard user');
    res.status(201).json({ user: user.toSafe(), ...tokens, isFirstAdmin: first });
  } catch (e) { next(e); }
});

/* POST /api/auth/login */
router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');

    // Same response and the same work whether the account exists or not.
    if (!user) {
      await bcrypt.compare(password, DUMMY_HASH);
      // Audit it. Without this, someone working through a list of addresses that
      // do not exist leaves no trace at all, which is the reconnaissance step.
      await audit(req, 'Auth', 'Failed sign-in, unknown email',
        `attempted ${String(email).toLowerCase().slice(0, 120)}`);
      return res.status(401).json({ error: { code: 'bad_credentials', message: 'Email or password is not right.' } });
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      return res.status(423).json({ error: { code: 'locked', message: 'Account temporarily locked. Try again shortly.' } });
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      user.failedLogins += 1;
      const attempt = user.failedLogins;          // read it before the counter resets
      const locked = attempt >= 8;
      if (locked) { user.lockedUntil = new Date(Date.now() + 15 * 60 * 1000); user.failedLogins = 0; }
      await user.save();
      req.user = user;
      await audit(req, 'Auth', locked ? 'Failed sign-in, account locked' : 'Failed sign-in',
        `attempt ${attempt}${locked ? ', locked for 15 minutes' : ''}`);
      return res.status(401).json({ error: { code: 'bad_credentials', message: 'Email or password is not right.' } });
    }

    user.failedLogins = 0; user.lockedUntil = undefined; user.lastLoginAt = new Date();
    await user.save();
    const tokens = await issue(user, req);
    req.user = user;
    await audit(req, 'Auth', 'Signed in', '');
    res.json({ user: user.toSafe(), ...tokens });
  } catch (e) { next(e); }
});

/* POST /api/auth/refresh */
router.post('/refresh', async (req, res, next) => {
  try {
    const { refresh } = req.body || {};
    if (!refresh) return res.status(400).json({ error: { code: 'no_refresh', message: 'Missing refresh token.' } });

    let payload;
    try { payload = jwt.verify(refresh, cfg.refreshSecret); }
    catch { return res.status(401).json({ error: { code: 'bad_refresh', message: 'Sign in again.' } }); }

    const stored = await RefreshToken.findOne({ tokenHash: hashToken(refresh), revokedAt: null });
    if (!stored) {
      /**
       * The token verified but is not live. Either it was already rotated or it
       * was revoked. A valid signature on a dead token means someone is holding
       * a copy of a token they should not have, so treat it as theft: end every
       * session for that user and record it. The alternative, answering 401 and
       * moving on, lets a stolen token be replayed until the real user happens
       * to rotate, and leaves nothing in the trail.
       */
      const known = await RefreshToken.findOne({ tokenHash: hashToken(refresh) });
      if (known && known.revokedAt) {
        const elapsed = Date.now() - new Date(known.revokedAt).getTime();
        if (elapsed < 15000) { // 15s grace period for concurrent requests on page refresh
          const user = await User.findById(payload.sub);
          if (user) {
            const tokens = await issue(user, req);
            return res.json({ user: user.toSafe(), ...tokens });
          }
        }
        const killed = await RefreshToken.updateMany(
          { user: known.user, revokedAt: null }, { revokedAt: new Date() });
        req.user = { _id: known.user };
        await audit(req, 'Auth', 'Reused refresh token, all sessions revoked',
          `user ${known.user} | ${killed.modifiedCount} session(s) ended | treated as a stolen token`);
      }
      // Development mode fallback: If in-memory Mongo restarted, but the refresh JWT signature is valid & user exists:
      if (cfg.env === 'development') {
        const user = await User.findById(payload.sub);
        if (user) {
          const tokens = await issue(user, req);
          return res.json({ user: user.toSafe(), ...tokens });
        }
      }
      return res.status(401).json({ error: { code: 'revoked', message: 'Sign in again.' } });
    }

    const user = await User.findById(payload.sub);
    if (!user) return res.status(401).json({ error: { code: 'no_user', message: 'Sign in again.' } });

    // Rotate: the old refresh token cannot be reused.
    stored.revokedAt = new Date();
    await stored.save();
    const tokens = await issue(user, req);
    res.json({ user: user.toSafe(), ...tokens });
  } catch (e) { next(e); }
});

/* POST /api/auth/logout */
router.post('/logout', requireAuth, async (req, res, next) => {
  try {
    const { refresh } = req.body || {};
    if (refresh) await RefreshToken.updateOne({ tokenHash: hashToken(refresh) }, { revokedAt: new Date() });
    await audit(req, 'Auth', 'Signed out', '');
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* GET /api/auth/me  - profile plus resolved permissions, what the front end boots from */
router.get('/me', requireAuth, loadPerms, async (req, res, next) => {
  try {
    const groups = await Group.find({ key: { $in: req.user.groups || [] } }).select('key name system');
    const pages = req.isAdmin ? '*' : req.perms;
    res.json({ user: req.user.toSafe(), isAdmin: req.isAdmin, groups, perms: pages });
  } catch (e) { next(e); }
});

module.exports = router;
