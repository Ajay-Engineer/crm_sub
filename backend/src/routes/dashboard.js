/**
 * The dashboard. Counts only, computed from live collections.
 */
const router = require('express').Router();
const { Contact, Conversation, Task, Message, PrivacyRequest } = require('../models');
const { can } = require('../middleware/auth');
const { syncMetaLeads } = require('../jobs/worker');

router.get('/', can('dashboard'), async (req, res, next) => {
  try {
    await syncMetaLeads().catch(e => console.error('[dashboard] sync error:', e.message));

    const now = new Date();
    const dayAgo = new Date(now - 86400000);
    const weekAgo = new Date(now - 7 * 86400000);

    const [total, hot, newLeads, unread, closing, overdue, dueToday, outbound, privacyOpen, unassigned] =
      await Promise.all([
        Contact.countDocuments({ deletedAt: null }),
        Contact.countDocuments({ deletedAt: null, score: { $gte: 65 } }),
        Contact.countDocuments({ deletedAt: null, createdAt: { $gte: weekAgo } }),
        Conversation.countDocuments({ unread: { $gt: 0 } }),
        Conversation.countDocuments({ windowExpiresAt: { $gt: now, $lt: new Date(now.getTime() + 4 * 3600000) } }),
        Task.countDocuments({ done: false, dueAt: { $lt: now } }),
        Task.countDocuments({ done: false, dueAt: { $gte: new Date(now.toDateString()), $lt: new Date(now.getTime() + 86400000) } }),
        Message.countDocuments({ direction: 'out', createdAt: { $gte: dayAgo } }),
        PrivacyRequest.countDocuments({ status: { $ne: 'Completed' } }),
        Contact.countDocuments({ deletedAt: null, agent: null })
      ]);

    const stages = await Contact.aggregate([
      { $match: { deletedAt: null } },
      { $group: { _id: '$stage', count: { $sum: 1 } } }
    ]);

    res.json({
      cards: { total, hot, newLeads, unread, closing, overdue, dueToday, outbound, privacyOpen, unassigned },
      pipeline: stages.map(s => ({ stage: s._id, count: s.count })),
      warnings: [
        ...(closing   ? [`${closing} conversation(s) close within 4 hours. After that only an approved template can be sent.`] : []),
        ...(overdue   ? [`${overdue} task(s) are overdue.`] : []),
        ...(unassigned? [`${unassigned} lead(s) have no agent.`] : []),
        ...(privacyOpen ? [`${privacyOpen} privacy request(s) are open. The Privacy Act clock is 30 days.`] : [])
      ]
    });
  } catch (e) { next(e); }
});

module.exports = router;
