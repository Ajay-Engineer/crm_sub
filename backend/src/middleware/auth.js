const jwt = require('jsonwebtoken');
const cfg = require('../config/env');
const { User, Group, Audit } = require('../models');

/** Verify the access token and attach the user. */
async function requireAuth(req, res, next) {
  const hdr = req.headers.authorization || '';
  const token = hdr.startsWith('Bearer ') ? hdr.slice(7) : null;
  if (!token) return res.status(401).json({ error: { code: 'no_token', message: 'Sign in to continue.' } });

  try {
    const payload = jwt.verify(token, cfg.jwtSecret);
    const user = await User.findById(payload.sub);
    if (!user) return res.status(401).json({ error: { code: 'no_user', message: 'Sign in again.' } });
    req.user = user;
    next();
  } catch (e) {
    const expired = e.name === 'TokenExpiredError';
    return res.status(401).json({
      error: { code: expired ? 'expired' : 'bad_token',
               message: expired ? 'Your session expired. Sign in again.' : 'Sign in to continue.' }
    });
  }
}

/**
 * Effective permissions: the union of the user's groups, most permissive wins.
 * Administrators get everything and cannot be restricted.
 *
 * This runs on EVERY request. The front end hiding a menu item is convenience.
 * This is the control.
 */
async function loadPerms(req, res, next) {
  const groups = await Group.find({ key: { $in: req.user.groups || [] } });
  const perms = {};
  let isAdmin = false;
  for (const g of groups) {
    if (g.system) { isAdmin = true; continue; }
    for (const [page, level] of g.perms.entries()) {
      if (perms[page] === 'edit') continue;
      perms[page] = level;
    }
  }
  req.isAdmin = isAdmin;
  if (!isAdmin && Object.keys(perms).length === 0) {
    perms.dashboard = 'view';
  }
  req.perms = isAdmin ? new Proxy({}, { get: () => 'edit', has: () => true }) : perms;
  next();
}

/** Gate a route on a page and a level. */
const can = (page, level = 'view') => (req, res, next) => {
  if (req.isAdmin) return next();
  const got = req.perms[page];
  const ok = level === 'view' ? (got === 'view' || got === 'edit') : got === 'edit';
  if (ok) return next();
  Audit.create({ actor: req.user._id, type: 'Deny', action: 'Blocked page access',
    detail: `${page} at ${level}`, ip: req.ip }).catch(()=>{});
  return res.status(403).json({
    error: { code: 'forbidden', message: `Your group does not have ${level} access to ${page}.` }
  });
};

const adminOnly = (req, res, next) =>
  req.isAdmin ? next()
    : res.status(403).json({ error: { code: 'admin_only', message: 'Administrators only.' } });

module.exports = { requireAuth, loadPerms, can, adminOnly };
