const { Audit } = require('../models');

function audit(req, type, action, detail) {
  Audit.create({
    actor: req.user ? req.user._id : undefined,
    type, action, detail, ip: req.ip
  }).catch(e => console.error('[audit] failed to write', e.message));
}

/**
 * Bulk actions write one entry per record, not one for the batch.
 * The compliance specification is explicit about this: "who touched this record"
 * is unanswerable if fifty changes share one line.
 */
function auditMany(req, type, action, ids, detailFor = id => String(id)) {
  Audit.insertMany(ids.map(id => ({
    actor: req.user ? req.user._id : undefined,
    type, action, detail: detailFor(id), ip: req.ip
  }))).catch(e => console.error('[audit] bulk write failed', e.message));
}

module.exports = { audit, auditMany };
