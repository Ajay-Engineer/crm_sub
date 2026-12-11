/**
 * Users, groups and page permissions.
 *
 * Two guard rails, both learned from locking people out of systems:
 *  1. The Administrators group cannot have its permissions edited away.
 *  2. You cannot remove yourself from Administrators, and the last admin
 *     cannot be removed by anyone.
 */
const router = require('express').Router();
const { z } = require('zod');
const bcrypt = require('bcryptjs');
const { User, Group, RefreshToken } = require('../models');
const { adminOnly } = require('../middleware/auth');
const { audit } = require('../middleware/audit');

router.get('/users', adminOnly, async (req, res, next) => {
  try {
    const rows = await User.find().sort('name');
    res.json({ rows: rows.map(u => ({ ...u.toSafe(), lastLoginAt: u.lastLoginAt, locked: u.lockedUntil > new Date() })) });
  } catch (e) { next(e); }
});

router.post('/users', adminOnly, async (req, res, next) => {
  try {
    const body = z.object({
      name: z.string().min(2), email: z.string().email(),
      password: z.string().min(6), groups: z.array(z.string()).default([])
    }).parse(req.body);
    if (await User.findOne({ email: body.email.toLowerCase() }))
      return res.status(409).json({ error: { code: 'exists', message: 'That email address already has an account.' } });
    const u = await User.create({ name: body.name, email: body.email.toLowerCase(),
      passwordHash: await bcrypt.hash(body.password, 12), groups: body.groups });
    await audit(req, 'Admin', 'Created user', `${u.email} | groups ${u.groups.join(', ') || 'none'}`);
    res.status(201).json(u.toSafe());
  } catch (e) { next(e); }
});

router.patch('/users/:id', adminOnly, async (req, res, next) => {
  try {
    const u = await User.findById(req.params.id);
    if (!u) return res.status(404).json({ error: { code: 'not_found', message: 'User not found.' } });
    const nextGroups = req.body.groups;

    if (Array.isArray(nextGroups) && u.groups.includes('g1') && !nextGroups.includes('g1')) {
      if (String(u._id) === String(req.user._id))
        return res.status(422).json({ error: { code: 'self_lockout',
          message: 'You cannot remove yourself from Administrators. Ask another admin.' } });
      const admins = await User.countDocuments({ groups: 'g1' });
      if (admins <= 1)
        return res.status(422).json({ error: { code: 'last_admin',
          message: 'This is the only administrator. Promote someone else first.' } });
    }

    const before = { name: u.name, groups: [...u.groups], away: u.away };
    if (req.body.name !== undefined) u.name = req.body.name;
    if (req.body.away !== undefined) u.away = req.body.away;
    if (Array.isArray(nextGroups)) u.groups = nextGroups;
    await u.save();
    await audit(req, 'Admin', 'Updated user',
      `${u.email} | groups ${before.groups.join(',') || 'none'} -> ${u.groups.join(',') || 'none'}`);
    res.json(u.toSafe());
  } catch (e) { next(e); }
});

/* Disabling a user revokes their refresh tokens, so access stops now, not in 15 minutes. */
router.post('/users/:id/revoke', adminOnly, async (req, res, next) => {
  try {
    const n = await RefreshToken.updateMany({ user: req.params.id, revokedAt: null }, { revokedAt: new Date() });
    await audit(req, 'Admin', 'Revoked sessions', `user ${req.params.id} | ${n.modifiedCount} sessions ended`);
    res.json({ ok: true, revoked: n.modifiedCount });
  } catch (e) { next(e); }
});

router.get('/groups', adminOnly, async (req, res, next) => {
  try { res.json({ rows: await Group.find().sort('key') }); } catch (e) { next(e); }
});

router.post('/groups', adminOnly, async (req, res, next) => {
  try {
    const body = z.object({
      name: z.string().min(2),
      desc: z.string().optional().default('Custom group'),
      perms: z.record(z.string()).optional().default({})
    }).parse(req.body);

    const count = await Group.countDocuments();
    const key = `g${count + 1}`;
    const g = await Group.create({
      key,
      name: body.name,
      desc: body.desc,
      perms: new Map(Object.entries(body.perms)),
      system: false
    });
    await audit(req, 'Admin', 'Created group', `${g.name} (${g.key})`);
    res.status(201).json(g);
  } catch (e) { next(e); }
});

router.patch('/groups/:key', adminOnly, async (req, res, next) => {
  try {
    const g = await Group.findOne({ key: req.params.key });
    if (!g) return res.status(404).json({ error: { code: 'not_found', message: 'Group not found.' } });
    if (g.system)
      return res.status(422).json({ error: { code: 'system_group',
        message: 'Administrators always has full access. Move the person to a different group instead.' } });

    /**
     * Validate before writing. can() only accepts 'view' or 'edit', so any other
     * value silently removes access instead of granting it, and a mistyped page
     * key creates a permission that will never be checked. Both look like a saved
     * change and behave like a revoked one.
     */
    const PAGES = ['dashboard','myday','inbox','pipeline','contacts','duplicates','revenue',
                   'reports','builder','bot','templates','privacy','audit','access','import',
                   'settings','backups'];
    if (req.body.perms) {
      const entries = Object.entries(req.body.perms);
      const badPage  = entries.filter(([k]) => !PAGES.includes(k)).map(([k]) => k);
      const badLevel = entries.filter(([, v]) => !['view','edit'].includes(v))
                              .map(([k, v]) => `${k}=${v}`);
      if (badPage.length)
        return res.status(400).json({ error: { code: 'unknown_page',
          message: `No such page: ${badPage.join(', ')}. A permission on a page that does not exist would never be checked.` } });
      if (badLevel.length)
        return res.status(400).json({ error: { code: 'bad_level',
          message: `A permission must be view or edit. Got ${badLevel.join(', ')}, which would remove access rather than grant it.` } });
    }

    const before = Object.fromEntries(g.perms);
    if (req.body.perms) g.perms = new Map(Object.entries(req.body.perms));
    if (req.body.name) g.name = req.body.name;
    if (req.body.desc !== undefined) g.desc = req.body.desc;
    await g.save();

    const changed = Object.keys({ ...before, ...Object.fromEntries(g.perms) })
      .filter(k => before[k] !== g.perms.get(k))
      .map(k => `${k}: ${before[k] || 'none'} -> ${g.perms.get(k) || 'none'}`);
    await audit(req, 'Admin', 'Changed group permissions', `${g.name} | ${changed.join('; ') || 'no change'}`);
    res.json(g);
  } catch (e) { next(e); }
});

router.delete('/groups/:key', adminOnly, async (req, res, next) => {
  try {
    const g = await Group.findOne({ key: req.params.key });
    if (!g) return res.status(404).json({ error: { code: 'not_found', message: 'Group not found.' } });
    if (g.system || g.key === 'g1')
      return res.status(422).json({ error: { code: 'system_group',
        message: 'The Administrators group cannot be deleted.' } });

    await Group.deleteOne({ _id: g._id });
    await User.updateMany({ groups: g.key }, { $pull: { groups: g.key } });
    await audit(req, 'Admin', 'Deleted group', `${g.name} (${g.key})`);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = router;
