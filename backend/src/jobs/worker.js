/**
 * The background worker.
 *
 * The queue is a MongoDB collection rather than Redis. On a free Atlas tier with
 * four agents, a second service costs money and adds a failure mode for no gain.
 * findOneAndUpdate is atomic, so two workers cannot claim the same job.
 *
 * Run it in the same process in development, and as a separate Render worker in
 * production.
 */
const { connect } = require('../config/db');
const { Job, WebhookEvent, Contact, Conversation, Message, Settings, Audit, User, Backup, Form } = require('../models');
const wa = require('../services/whatsapp');
const backupSvc = require('../services/backup');
const { scoreLead } = require('../services/scoring');
const { isOptOut, recordOptOut } = require('../services/consent');
const cfg = require('../config/env');

const HOURS_24 = 24 * 60 * 60 * 1000;

async function claim() {
  return Job.findOneAndUpdate(
    { status: 'pending', runAfter: { $lte: new Date() } },
    { $set: { status: 'running' }, $inc: { attempts: 1 } },
    { sort: { createdAt: 1 }, new: true }
  );
}

/* Round robin, skipping agents who are away. */
async function nextAgent() {
  const s = await Settings.findOne({ key: 'default' });
  const where = { groups: 'g2' };
  if (s?.assignment?.skipAway !== false) where.away = false;
  const agents = await User.find(where).sort('_id');
  if (!agents.length) return s?.assignment?.fallbackAgent || null;
  const counts = await Contact.aggregate([
    { $match: { agent: { $in: agents.map(a => a._id) }, deletedAt: null } },
    { $group: { _id: '$agent', n: { $sum: 1 } } }
  ]);
  const byId = Object.fromEntries(counts.map(c => [String(c._id), c.n]));
  return agents.sort((a, b) => (byId[a._id] || 0) - (byId[b._id] || 0))[0]._id;
}
async function fetchLeadDetails(leadgenId) {
  if (!cfg.meta.token) {
    console.error('[worker] Meta access token (META_ACCESS_TOKEN) is not set; cannot fetch lead details.');
    return null;
  }
  try {
    const url = `https://graph.facebook.com/${cfg.meta.version}/${leadgenId}?access_token=${cfg.meta.token}`;
    const res = await fetch(url);
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json?.error?.message || `Meta API returned status ${res.status}`);
    }
    return json;
  } catch (err) {
    console.error(`[worker] failed to fetch lead details for ${leadgenId}:`, err.message);
    return null;
  }
}

async function processMetaLeadRecord(leadData, formId) {
  if (!leadData || !leadData.id) return null;
  const fields = {};
  for (const fd of leadData.field_data || []) {
    if (fd.name && fd.values && fd.values[0]) {
      fields[fd.name] = fd.values[0];
    }
  }

  const name = fields.full_name || 
               [fields.first_name, fields.last_name].filter(Boolean).join(' ') || 
               'Meta Lead';
  const phone = fields.phone_number || fields.phone || '';
  const email = fields.email || '';
  
  let suburb = fields.suburb || fields.area || 'Not set';
  let budget = fields.budget || 'Not set';
  let timeline = fields.timeline || 'Not set';
  let finance = fields.finance || 'Not set';

  for (const [k, v] of Object.entries(fields)) {
    const lk = k.toLowerCase();
    if (lk.includes('when') || lk.includes('buy') || lk.includes('time')) timeline = v;
    else if (lk.includes('budget') || lk.includes('price')) budget = v;
    else if (lk.includes('finance') || lk.includes('broker') || lk.includes('approved') || lk.includes('cash')) finance = v;
    else if (lk.includes('suburb') || lk.includes('location') || lk.includes('area')) suburb = v;
  }

  const sc = scoreLead({ timeline, finance, budget, area: suburb });
  const displayTimeline = sc.normalizedTimeline || timeline;
  const displayFinance = sc.normalizedFinance || finance;
  const displayBudget = sc.normalizedBudget || budget;
  const campaign = leadData.campaign_name || 'Meta Ad Campaign';

  let contact = null;
  if (phone) contact = await Contact.findOne({ phone, deletedAt: null });
  if (!contact && email) contact = await Contact.findOne({ email, deletedAt: null });

  if (!contact) {
    const agentId = await nextAgent();
    contact = await Contact.create({
      name,
      phone,
      email,
      channel: 'whatsapp',
      source: 'Meta Lead Ads',
      campaign,
      agent: agentId,
      suburb,
      budget: displayBudget,
      timeline: displayTimeline,
      finance: displayFinance,
      score: sc.score,
      scoreBreakdown: sc.breakdown,
      stage: 'new',
      qualification: {
        triagePoints: String(sc.triagePoints ?? 0),
        triageTier: sc.triageTier || '4 Just looking',
        timeline: displayTimeline,
        budget: displayBudget,
        finance: displayFinance
      },
      consent: {
        marketing: 'on',
        service: true,
        source: 'Meta Lead Form',
        givenAt: new Date(leadData.created_time || Date.now()),
        policyVersion: 'v3'
      }
    });

    const convo = await Conversation.create({
      contact: contact._id,
      channel: 'whatsapp',
      status: 'open',
      unread: 1
    });

    const triageText = sc.triageTier ? `\n• Triage Tier: ${sc.triageTier} (${sc.triagePoints}/6 pts)` : '';
    await Message.create({
      conversation: convo._id,
      contact: contact._id,
      direction: 'system',
      body: `Lead captured via Meta Ads Form (ID: ${formId || 'N/A'})${triageText}\n• When to buy: ${displayTimeline}\n• Budget: ${displayBudget}\n• Finance: ${displayFinance}`,
      status: 'delivered'
    });

    await Audit.create({
      type: 'Write',
      action: 'Imported Meta Lead',
      detail: `${contact.name} | ${contact.phone} | Tier: ${sc.triageTier || 'N/A'} | Form: ${formId}`
    });
  } else {
    // Update existing contact details, triage, and score with newest submission
    if (name && name !== 'Meta Lead') contact.name = name;
    if (email && !contact.email) contact.email = email;
    if (suburb && suburb !== 'Not set') contact.suburb = suburb;
    contact.budget = displayBudget;
    contact.timeline = displayTimeline;
    contact.finance = displayFinance;
    contact.score = sc.score;
    contact.scoreBreakdown = sc.breakdown;
    contact.qualification = {
      triagePoints: String(sc.triagePoints ?? 0),
      triageTier: sc.triageTier || '4 Just looking',
      timeline: displayTimeline,
      budget: displayBudget,
      finance: displayFinance
    };
    await contact.save();

    let convo = await Conversation.findOne({ contact: contact._id, channel: 'whatsapp' });
    if (!convo) {
      convo = await Conversation.create({ contact: contact._id, channel: 'whatsapp', status: 'open', unread: 1 });
    } else {
      convo.status = 'open';
      convo.unread = (convo.unread || 0) + 1;
      await convo.save();
    }

    const triageText = sc.triageTier ? `\n• Triage Tier: ${sc.triageTier} (${sc.triagePoints}/6 pts)` : '';

    await Message.create({
      conversation: convo._id,
      contact: contact._id,
      direction: 'system',
      body: `New Meta Form Submission (Form ID: ${formId || 'N/A'})${triageText}\n• When to buy: ${displayTimeline}\n• Budget: ${displayBudget}\n• Finance: ${displayFinance}`,
      status: 'delivered'
    });

    await Audit.create({
      type: 'Write',
      action: 'Updated Meta Lead',
      detail: `${contact.name} | ${contact.phone} | Tier: ${sc.triageTier || 'N/A'} | Form: ${formId}`
    });
  }

  return contact;
}

async function syncMetaLeads() {
  if (!cfg.meta.token) return { synced: 0 };
  let count = 0;
  try {
    const accUrl = `https://graph.facebook.com/${cfg.meta.version}/me/accounts?access_token=${cfg.meta.token}`;
    const accRes = await fetch(accUrl);
    const accData = await accRes.json();
    if (!accData.data || !accData.data.length) return { synced: 0 };

    for (const page of accData.data) {
      const pageToken = page.access_token || cfg.meta.token;
      const formsUrl = `https://graph.facebook.com/${cfg.meta.version}/${page.id}/leadgen_forms?access_token=${pageToken}`;
      const formsRes = await fetch(formsUrl);
      const formsData = await formsRes.json();
      if (!formsData.data) continue;

      for (const form of formsData.data) {
        const leadsUrl = `https://graph.facebook.com/${cfg.meta.version}/${form.id}/leads?limit=25&access_token=${pageToken}`;
        const leadsRes = await fetch(leadsUrl);
        const leadsData = await leadsRes.json();
        if (!leadsData.data) continue;

        for (const lead of leadsData.data) {
          const dedupeKey = String(lead.id);
          const existing = await WebhookEvent.findOne({ dedupeKey });
          if (!existing) {
            await WebhookEvent.create({ object: 'page', payload: { lead }, signature: 'poller', dedupeKey, processed: true });
            await processMetaLeadRecord(lead, form.id);
            count++;
          }
        }
      }
    }
  } catch (err) {
    console.error('[worker] syncMetaLeads error:', err.message);
  }
  return { synced: count };
}


async function triggerQualificationAutoReply(contact, convo) {
  const form = await Form.findOne({ status: 'published' }).sort('-version');
  const contactName = contact.name && contact.name !== 'Meta Lead' && contact.name !== contact.phone ? contact.name : 'there';
  const greeting = `Hi ${contactName}! 👋 Thanks for reaching out to Suburb Experts.

To connect you with the right senior buyer's agent, please take 30 seconds to tell us about your property search.`;
  const cta = 'Your Plans';

  let sent = false;
  // 1. Send the official approved Meta Flow template "prequalification" with flow_token component
  try {
    const flowComponents = [
      {
        type: 'button',
        sub_type: 'flow',
        index: '0',
        parameters: [
          {
            type: 'action',
            action: {
              flow_token: `lead_${contact._id}_${Date.now()}`
            }
          }
        ]
      }
    ];
    const res = await wa.sendTemplate(contact.phone, 'prequalification', 'en', flowComponents);
    sent = true;
    console.log('[worker] Sent approved prequalification flow template to', contact.phone, res?.messages?.[0]?.id || '');
  } catch (tplErr) {
    console.warn('[worker] prequalification template send failed:', tplErr.message, tplErr.meta || '');
  }

  // 2. If template failed, try sending direct interactive flow
  if (!sent && form?.metaFlowId) {
    try {
      await wa.sendFlow(contact.phone, {
        flowId: form.metaFlowId,
        header: 'Suburb Experts Advisory',
        body: greeting,
        footer: "Australia's Trusted Buyer's Agency",
        ctaText: 'Start (30 seconds)'
      });
      sent = true;
      console.log('[worker] Sent native flow message to', contact.phone);
    } catch (flowErr) {
      console.warn('[worker] native flow send failed:', flowErr.message);
    }
  }

  // 3. Fallback to direct advisory link if both flow attempts fail
  if (!sent) {
    const fallbackMsg = `${greeting}

👉 Complete our 4-step buyer questionnaire here: https://suburbexperts.com.au`;
    await wa.sendText(contact.phone, fallbackMsg).catch(e => console.warn('[worker] fallback text failed:', e.message));
    console.log('[worker] Sent fallback link text to', contact.phone);
  }

  await Message.create({
    conversation: convo._id,
    contact: contact._id,
    direction: 'out',
    body: "Discover Call - Two Minutes to know you!\n\nHello,\n\nWe would like to know more about your vision and your ambitions to better service you. Please fill out two minute questionnaire to schedule a discover call.",
    type: 'interactive',
    templateName: 'prequalification',
    flowCta: cta,
    bot: true,
    status: 'delivered'
  });

  convo.formPending = true;
  await convo.save();
}

async function processWebhook(job) {
  const ev = await WebhookEvent.findById(job.payload.eventId);
  if (!ev) return;

  for (const entry of ev.payload.entry || []) {
    for (const change of entry.changes || []) {
      const v = change.value || {};

      /* Lead generation events from Meta Ads */
      if (change.field === 'leadgen') {
        const leadgenId = v.leadgen_id;
        const formId = v.form_id;

        const leadData = await fetchLeadDetails(leadgenId);
        if (leadData) {
          await processMetaLeadRecord(leadData, formId);
        }
        continue;
      }

      /* Delivery and read receipts */
      for (const st of v.statuses || []) {
        await Message.findOneAndUpdate({ wamid: st.id },
          { status: st.status, ...(st.errors?.[0] && { error: st.errors[0].title }) });
      }

      /* Inbound messages */
      for (const m of v.messages || []) {
        const from = m.from;
        const profileName = v.contacts?.[0]?.profile?.name || from;

        const cleanFrom = String(from || '').replace(/\D/g, '');
        const fromCandidates = [from, cleanFrom, '+' + cleanFrom].filter(Boolean);
        if (cleanFrom.startsWith('61') && cleanFrom.length === 11) {
          fromCandidates.push('0' + cleanFrom.slice(2));
        }
        let contact = await Contact.findOne({
          $or: [
            { phone: { $in: fromCandidates } },
            { phone: new RegExp(cleanFrom.slice(-9) + '$') }
          ],
          deletedAt: null
        });
        if (!contact) {
          contact = await Contact.create({
            name: profileName, phone: cleanFrom, channel: 'whatsapp',
            source: 'WhatsApp inbound', agent: await nextAgent(),
            consent: { marketing: 'off', service: true, source: 'Started a conversation' }
          });
        }

        let convo = await Conversation.findOne({ contact: contact._id });
        if (!convo) {
          convo = await Conversation.create({ contact: contact._id, channel: 'whatsapp' });
        } else {
          convo.channel = 'whatsapp';
        }
        convo.lastInboundAt = new Date();
        convo.windowExpiresAt = new Date(Date.now() + HOURS_24);
        convo.unread += 1;

        let text = m.text?.body || m.button?.text || '';
        if (!text) {
          if (m.type === 'interactive') {
            text = m.interactive?.button_reply?.title || m.interactive?.list_reply?.title || '';
          } else if (m.type === 'image') {
            text = m.image?.caption || '[Image received]';
          } else if (m.type === 'audio' || m.type === 'voice') {
            text = '[Voice note received]';
          } else if (m.type === 'video') {
            text = m.video?.caption || '[Video received]';
          } else if (m.type === 'document') {
            text = m.document?.caption || (m.document?.filename ? `[Document: ${m.document.filename}]` : '[Document received]');
          } else if (m.type === 'sticker') {
            text = '[Sticker received]';
          } else if (m.type === 'location') {
            text = m.location?.name ? `[Location: ${m.location.name}]` : '[Location pinned]';
          } else if (m.type === 'reaction') {
            text = m.reaction?.emoji ? `[Reacted: ${m.reaction.emoji}]` : '[Reaction]';
          } else if (m.type === 'contacts') {
            text = '[Contact shared]';
          } else if (m.type === 'unsupported') {
            text = '[Unsupported message: voice note, sticker, reaction, or poll]';
          }
        }

        /* Opt-out keywords are checked before anything else. */
        if (text && isOptOut(text)) {
          await recordOptOut(contact._id, { message: text, source: 'Replied with a stop word' });
        }

        /* A completed qualification form arrives as nfm_reply. */
        let answers = null;
        if (m.type === 'interactive' && m.interactive?.type === 'nfm_reply') {
          try { answers = JSON.parse(m.interactive.nfm_reply.response_json); } catch { answers = null; }
        }

        const errorMsg = m.errors?.[0]?.message || (m.type === 'unsupported' ? 'Message type is currently not supported.' : undefined);
        await Message.create({
          conversation: convo._id, contact: contact._id, wamid: m.id, direction: 'in',
          type: m.type, body: text || (answers ? 'Completed the qualification form' : '[Unsupported message]'),
          mediaUrl: m.image?.id || m.video?.id || m.document?.id || m.audio?.id || undefined,
          error: errorMsg,
          formAnswers: answers ? Object.entries(answers).map(([k, val]) => ({ k, v: String(val) })) : undefined,
          status: 'delivered'
        }).catch(e => { if (e.code !== 11000) throw e; });   // 11000 means Meta retried

        if (answers) {
          const s = scoreLead(answers);
          contact.score = s.score;
          contact.scoreBreakdown = s.breakdown;
          contact.persona = s.persona;
          contact.suburb = answers.area || contact.suburb;
          contact.budget = answers.budget || contact.budget;
          contact.timeline = answers.timeline || contact.timeline;
          contact.finance = answers.finance || contact.finance;
          contact.qualification = answers;
          if (contact.stage === 'new') contact.stage = 'qualified';
          if (answers.consent === 'yes' || answers.marketing_consent === 'yes') {
            contact.consent.marketing = 'on';
            contact.consent.givenAt = new Date();
            contact.consent.source = 'Qualification form';
            contact.consent.policyVersion = 'v3';
          }
          convo.formPending = false;
          await Audit.create({ type: 'Write', action: 'Scored lead from the form',
            detail: `${contact.name} | ${s.score} | ${JSON.stringify(s.breakdown)}` });
        }

        await contact.save();
        await convo.save();

        /* Automatically send qualification form when customer sends "interested" */
        const isInterested = text && /interested/i.test(text);
        if (isInterested) {
          try {
            await triggerQualificationAutoReply(contact, convo);
          } catch (replyErr) {
            console.error('[worker] auto-reply trigger failed:', replyErr.message);
          }
        }
      }
    }
  }
  ev.processed = true;
  await ev.save();
}

/**
 * The daily backup.
 *
 * Two ways to run it and both are wired, because they fail differently. An
 * external cron keeps working when the app is down but needs the host to have
 * cron. This one needs the worker to be running but works on any host. Whichever
 * you use, the important part is the alarm below: a backup system that stops
 * quietly is indistinguishable from one that never existed.
 */
async function dailyBackup(job) {
  const rec = await backupSvc.runBackup({ reason: 'Scheduled, in-app worker' });
  const pruned = await backupSvc.prune();
  if (pruned.removed.length)
    await Audit.create({ type: 'Admin', action: 'Pruned old backups',
      detail: `${pruned.removed.length} removed, ${pruned.kept} kept` });

  // Queue tomorrow's before returning, so one failure does not end the schedule.
  await scheduleNextBackup();
  if (!rec.verified) throw new Error(`Backup did not verify: ${rec.verifyNote}`);
}

/** Queue the next run for 2am local time, if one is not already queued. */
async function scheduleNextBackup() {
  const exists = await Job.findOne({ kind: 'daily_backup', status: 'pending' });
  if (exists) return exists;
  const next = new Date();
  next.setHours(2, 0, 0, 0);
  if (next <= new Date()) next.setDate(next.getDate() + 1);
  return Job.create({ kind: 'daily_backup', runAfter: next, payload: {} });
}

/**
 * Has a backup gone quiet?
 *
 * Checked on every worker start. If the last good backup is more than 48 hours
 * old the trail gets a row, so it shows up on the audit screen rather than being
 * noticed the day someone needs a restore.
 */
async function checkBackupHealth() {
  const last = await Backup.findOne({ status: 'ok' }).sort('-startedAt');
  const hours = last ? (Date.now() - last.startedAt) / 3600000 : null;
  if (hours == null) {
    await Audit.create({ type: 'Admin', action: 'No backup has ever completed',
      detail: 'Atlas M0 has no automated backups, so until this runs there is no copy of the data.' });
  } else if (hours > 48) {
    await Audit.create({ type: 'Admin', action: 'Backups have gone stale',
      detail: `The last good backup was ${Math.round(hours)} hours ago.` });
  }
  return { hours };
}

const HANDLERS = { process_webhook: processWebhook, daily_backup: dailyBackup };

async function tick() {
  const job = await claim();
  if (!job) return false;
  try {
    const fn = HANDLERS[job.kind];
    if (!fn) throw new Error(`No handler for job kind ${job.kind}`);
    await fn(job);
    job.status = 'done'; job.completedAt = new Date();
  } catch (e) {
    job.lastError = e.message;
    // Three tries with a backoff, then it stops and someone looks at it.
    job.status = job.attempts >= 3 ? 'failed' : 'pending';
    job.runAfter = new Date(Date.now() + job.attempts * 30000);
    console.error(`[worker] ${job.kind} failed (attempt ${job.attempts})`, e.message);
  }
  await job.save();
  return true;
}

let lastSync = 0;
async function loop() {
  while (true) {
    let worked = true;
    while (worked) worked = await tick();
    if (Date.now() - lastSync > 15000) {
      lastSync = Date.now();
      await syncMetaLeads().catch(e => console.error('[worker] sync error:', e.message));
    }
    await new Promise(r => setTimeout(r, 2000));
  }
}

if (require.main === module) {
  connect().then(async () => {
    console.log('[worker] started');
    const dest = backupSvc.checkDestination();
    console.log(`[worker] backups will be written to ${dest.dir}`);
    for (const w of dest.warnings) console.warn(`[worker] BACKUP WARNING: ${w}`);
    await scheduleNextBackup();
    const h = await checkBackupHealth();
    if (h.hours == null) console.warn('[worker] no backup has ever completed');
    else if (h.hours > 48) console.warn(`[worker] the last good backup was ${Math.round(h.hours)} hours ago`);
    loop();
  }).catch(e => { console.error('[worker] failed to start', e); process.exit(1); });
}

module.exports = { tick, loop, processWebhook, processMetaLeadRecord, syncMetaLeads, nextAgent, dailyBackup, scheduleNextBackup, checkBackupHealth };
