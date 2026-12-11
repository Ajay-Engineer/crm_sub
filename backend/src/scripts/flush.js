const { connect } = require('../config/db');
const {
  User, Contact, Conversation, Message, Engagement, NpsResponse,
  Task, RefreshToken, Settings, Group, Note, Call, File, ChangeLog,
  Audit, PrivacyRequest, Breach, WebhookEvent, Job, Form
} = require('../models');

async function flush(exitOnFinish = true) {
  await connect();
  console.log('[flush] Wiping all CRM data while preserving login credentials...');

  // Delete all client, interaction, activity and CRM operational data
  const delContacts = await Contact.deleteMany({});
  const delConversations = await Conversation.deleteMany({});
  const delMessages = await Message.deleteMany({});
  const delEngagements = await Engagement.deleteMany({});
  const delTasks = await Task.deleteMany({});
  const delNotes = await Note.deleteMany({});
  const delCalls = await Call.deleteMany({});
  const delFiles = await File.deleteMany({});
  const delNps = await NpsResponse.deleteMany({});
  const delChangeLogs = await ChangeLog.deleteMany({});
  const delAudits = await Audit.deleteMany({});
  const delPrivacy = await PrivacyRequest.deleteMany({});
  const delBreaches = await Breach.deleteMany({});
  const delWebhooks = await WebhookEvent.deleteMany({});
  const delJobs = await Job.deleteMany({});

  // Reset form submission counts
  await Form.updateMany({}, { $set: { submissions: 0 } });

  // Delete revoked/stale tokens, keeping active tokens for preserved users
  const adminUsers = await User.find({
    $or: [
      { email: 'admin@cjvpartners.com.au' },
      { groups: { $in: ['g1'] } }
    ]
  }).select('_id');
  const adminIds = adminUsers.map(u => u._id);
  
  await RefreshToken.deleteMany({
    $or: [
      { user: { $nin: adminIds } },
      { revokedAt: { $ne: null } },
      { expiresAt: { $lt: new Date() } }
    ]
  });

  // Preserve admin users and login accounts
  const result = await User.deleteMany({
    email: { $ne: 'admin@cjvpartners.com.au' },
    groups: { $nin: ['g1'] }
  });
  if (result.deletedCount > 0) {
    console.log(`[flush] Removed ${result.deletedCount} non-admin user accounts.`);
  }

  // Mark in Settings so sample data won't auto-seed on restart
  await Settings.findOneAndUpdate(
    { key: 'default' },
    { $set: { sampleFlushed: true } },
    { upsert: true }
  );

  console.log('[flush] Summary of cleared CRM records:', {
    contacts: delContacts.deletedCount,
    conversations: delConversations.deletedCount,
    messages: delMessages.deletedCount,
    engagements: delEngagements.deletedCount,
    tasks: delTasks.deletedCount,
    notes: delNotes.deletedCount,
    calls: delCalls.deletedCount,
    files: delFiles.deletedCount,
    npsResponses: delNps.deletedCount,
    changeLogs: delChangeLogs.deletedCount,
    audits: delAudits.deletedCount,
    privacyRequests: delPrivacy.deletedCount,
    breaches: delBreaches.deletedCount,
    webhookEvents: delWebhooks.deletedCount,
    jobs: delJobs.deletedCount
  });

  const remainingUsers = await User.find({}).select('+passwordHash').lean();
  console.log('[flush] Preserved login accounts:', remainingUsers.map(u => ({
    name: u.name,
    email: u.email,
    groups: u.groups,
    hasPasswordHash: !!u.passwordHash
  })));

  console.log('[flush] Database successfully flushed. Login credentials preserved.');
  if (exitOnFinish) process.exit(0);
}

module.exports = { flush };

if (require.main === module) {
  flush(true).catch(e => { console.error('[flush] error:', e); process.exit(1); });
}
