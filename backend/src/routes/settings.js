const router = require('express').Router();
const { z } = require('zod');
const { Settings } = require('../models');
const { can } = require('../middleware/auth');
const { audit } = require('../middleware/audit');

/**
 * Settings.
 *
 * This file used to do `findOneAndUpdate({...}, { $set: req.body })` with no
 * validation at all. That was a permission bypass, not a shortcut: `plan` is a
 * path on this schema, so anyone holding settings edit could rewrite the revenue
 * targets through here, skipping both the administrator check on
 * PATCH /api/revenue/plan and its audit entry. The target everyone is measured
 * against could be moved by someone with no authority to move it, and nothing
 * would say so.
 *
 * An allow-list fixes it properly. Anything not named below is refused rather
 * than quietly dropped, because a setting that appears to save and does not is
 * its own kind of defect.
 */
const schema = z.object({
  costPerHour: z.coerce.number().min(0).max(1000).optional(),
  nps: z.object({
    enabled: z.boolean().optional(),
    daysAfterSettlement: z.coerce.number().int().min(0).max(365).optional(),
    question: z.string().max(300).optional()
  }).optional(),
  assignment: z.object({
    roundRobin: z.boolean().optional(),
    skipAway: z.boolean().optional(),
    fallbackAgent: z.string().nullable().optional()
  }).optional(),
  businessHours: z.record(z.string(), z.string()).optional(),
  afterHoursMessage: z.string().max(1000).optional(),
  policyVersion: z.string().max(20).optional()
}).strict();

const flatten = (obj, prefix = '') => Object.entries(obj).reduce((out, [k, v]) => {
  const path = prefix ? `${prefix}.${k}` : k;
  if (v && typeof v === 'object' && !Array.isArray(v)) Object.assign(out, flatten(v, path));
  else out[path] = v;
  return out;
}, {});

router.get('/', can('settings'), async (req, res, next) => {
  try {
    let s = await Settings.findOne({ key: 'default' });
    if (!s) s = await Settings.create({ key: 'default' });
    res.json(s);
  } catch (e) { next(e); }
});

router.patch('/', can('settings', 'edit'), async (req, res, next) => {
  try {
    // Refuse an attempt on the plan by name, so the caller gets told where to go
    // rather than watching a change silently disappear.
    if (req.body && 'plan' in req.body) {
      return res.status(403).json({ error: { code: 'plan_not_here',
        message: 'The revenue plan is changed at PATCH /api/revenue/plan by an administrator, so the change is audited.' } });
    }

    const body = schema.parse(req.body || {});
    const before = await Settings.findOne({ key: 'default' });
    const set = flatten(body);
    if (!Object.keys(set).length)
      return res.status(400).json({ error: { code: 'nothing_to_change', message: 'No settings were supplied.' } });

    const s = await Settings.findOneAndUpdate({ key: 'default' }, { $set: set },
      { new: true, upsert: true, runValidators: true });

    // Name the changes. The cost rate is worth calling out on its own because it
    // changes every margin figure on the revenue page.
    const named = Object.entries(set).map(([k, v]) => {
      const was = k.split('.').reduce((o, part) => (o == null ? o : o[part]), before);
      return `${k}: ${was ?? 'not set'} -> ${v}`;
    });
    if (before && set.costPerHour !== undefined && before.costPerHour !== s.costPerHour) {
      await audit(req, 'Admin', 'Changed agent cost per hour',
        `${before.costPerHour} -> ${s.costPerHour} | this changes every margin figure on the revenue page`);
    } else {
      await audit(req, 'Admin', 'Updated settings', named.join('; '));
    }
    res.json(s);
  } catch (e) { next(e); }
});

const { flush } = require('../scripts/flush');

router.post('/flush', can('settings', 'edit'), async (req, res, next) => {
  try {
    if (!req.isAdmin) {
      return res.status(403).json({ error: { code: 'admin_only', message: 'Only administrators can flush database data.' } });
    }
    await flush(false);
    await audit(req, 'Admin', 'Flushed sample database data', 'Preserved administrator account and system settings');
    res.json({ ok: true, message: 'All sample data flushed successfully. Only Administrator user preserved.' });
  } catch (e) { next(e); }
});

module.exports = router;
