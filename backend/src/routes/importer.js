/**
 * CSV import.
 *
 * Two things make an import safe: a dry run that shows what would happen, and a
 * duplicate check before anything is written. Both are here. The front end sends
 * parsed rows as JSON, so no file parsing library is needed on the server.
 */
const router = require('express').Router();
const { Contact } = require('../models');
const { can } = require('../middleware/auth');
const { audit, auditMany } = require('../middleware/audit');
const { scoreLead } = require('../services/scoring');

const COLUMNS = ['name','phone','email','suburb','budget','timeline','finance','persona','source','channel','consent'];
const digits = s => String(s || '').replace(/\D/g, '').slice(-9);

router.get('/template', can('import'), (req, res) => {
  res.json({
    columns: COLUMNS,
    sample: [{
      name: 'Jane Example', phone: '+61 400 000 000', email: 'jane@example.com',
      suburb: 'Parramatta NSW', budget: '$900k to $1.1m', timeline: '3 to 6 months',
      finance: 'Pre-approved', persona: 'Investor', source: 'Referral', channel: 'whatsapp', consent: 'off'
    }],
    note: 'Consent must be on, off or out. Leave it off unless you hold written evidence the person agreed to marketing.'
  });
});

router.post('/preview', can('import', 'edit'), async (req, res, next) => {
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (!rows.length) return res.status(400).json({ error: { code: 'no_rows', message: 'The file had no rows.' } });

    const existing = await Contact.find({ deletedAt: null }, 'name phone email').lean();
    const byPhone = new Set(existing.map(c => digits(c.phone)).filter(Boolean));
    const byEmail = new Set(existing.map(c => (c.email || '').toLowerCase()).filter(Boolean));

    const ok = [], dupes = [], invalid = [];
    for (const [i, r] of rows.entries()) {
      const line = i + 2;   // header is line 1
      if (!r.name || String(r.name).trim().length < 2) { invalid.push({ line, why: 'Name is missing.' }); continue; }
      if (!r.phone && !r.email) { invalid.push({ line, why: 'Needs a phone number or an email address.' }); continue; }
      if (r.consent && !['on','off','out'].includes(String(r.consent).toLowerCase()))
        { invalid.push({ line, why: 'Consent must be on, off or out.' }); continue; }
      if ((r.phone && byPhone.has(digits(r.phone))) || (r.email && byEmail.has(String(r.email).toLowerCase())))
        { dupes.push({ line, name: r.name, why: 'Already in the CRM.' }); continue; }
      ok.push(r);
    }
    res.json({ willImport: ok.length, duplicates: dupes, invalid, total: rows.length });
  } catch (e) { next(e); }
});

router.post('/commit', can('import', 'edit'), async (req, res, next) => {
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (!rows.length)
      return res.status(400).json({ error: { code: 'no_rows', message: 'There was nothing to import.' } });

    /**
     * Re-run the checks here, not just in preview.
     *
     * The preview is a courtesy to the person clicking. It is not a control: any
     * caller can post straight to this endpoint and skip it. Duplicates are the
     * expensive mistake, because once two records exist for one person the
     * reporting is wrong and two agents work the same lead.
     */
    const existing = await Contact.find({ deletedAt: null }, 'phone email').lean();
    const seenPhone = new Set(existing.map(c => digits(c.phone)).filter(Boolean));
    const seenEmail = new Set(existing.map(c => (c.email || '').toLowerCase()).filter(Boolean));
    const rejected = [];
    const accepted = [];
    for (const [i, r] of rows.entries()) {
      const line = i + 2;
      if (!r.name || String(r.name).trim().length < 2) { rejected.push({ line, why: 'Name is missing.' }); continue; }
      if (!r.phone && !r.email) { rejected.push({ line, why: 'Needs a phone number or an email address.' }); continue; }
      if (r.consent && !['on','off','out'].includes(String(r.consent).toLowerCase()))
        { rejected.push({ line, why: 'Consent must be on, off or out.' }); continue; }
      const ph = digits(r.phone), em = (r.email || '').toLowerCase();
      if ((ph && seenPhone.has(ph)) || (em && seenEmail.has(em)))
        { rejected.push({ line, name: r.name, why: 'Already in the CRM.' }); continue; }
      // Guard against duplicates inside the same file, not just against the database.
      if (ph) seenPhone.add(ph);
      if (em) seenEmail.add(em);
      accepted.push(r);
    }

    const created = [];
    for (const r of accepted) {
      const s = scoreLead({ timeline: r.timeline, finance: r.finance, budget: r.budget, area: r.suburb, intent: r.persona });
      const c = await Contact.create({
        name: r.name, phone: r.phone, email: r.email, suburb: r.suburb, budget: r.budget,
        timeline: r.timeline, finance: r.finance, persona: r.persona || s.persona,
        source: r.source || 'CSV import', channel: r.channel || 'whatsapp',
        score: s.score, scoreBreakdown: s.breakdown,
        consent: { marketing: (r.consent || 'off').toLowerCase(), source: 'CSV import',
                   policyVersion: 'v3', givenAt: r.consent === 'on' ? new Date() : undefined }
      });
      created.push(c._id);
    }
    await auditMany(req, 'Write', 'Imported contact', created, id => String(id));
    await audit(req, 'Write', 'Completed CSV import',
      `${created.length} imported, ${rejected.length} rejected of ${rows.length} rows`);
    res.status(201).json({ created: created.length, rejected, total: rows.length });
  } catch (e) { next(e); }
});

module.exports = router;
