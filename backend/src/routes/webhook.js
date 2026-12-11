const router = require('express').Router();
const crypto = require('crypto');
const cfg = require('../config/env');
const { WebhookEvent, Job } = require('../models');

/**
 * Meta sends everything to one URL. This handler does three things and nothing else:
 * verify the signature, queue the payload, return 200.
 *
 * If it calls the database heavily or waits on Cloudinary, it times out and Meta
 * retries, which is how you get a storm.
 */

/* GET: the verification handshake, once, when you first point Meta at this URL. */
router.get('/', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && token === cfg.meta.verifyToken) return res.status(200).send(challenge);
  return res.sendStatus(403);
});

/**
 * POST: every event.
 *
 * The signature is computed over the RAW body, so express.json must not have
 * consumed it. server.js mounts express.raw for this path.
 */
router.post('/', async (req, res) => {
  const sig = req.get('x-hub-signature-256') || '';
  const raw = req.body;   // Buffer

  if (!cfg.meta.appSecret) {
    console.error('[webhook] META_APP_SECRET is not set, refusing to accept unverified traffic');
    return res.sendStatus(500);
  }

  const expected = 'sha256=' + crypto.createHmac('sha256', cfg.meta.appSecret).update(raw).digest('hex');
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    console.warn('[webhook] signature mismatch, rejected');
    return res.sendStatus(401);
  }

  let payload;
  try { payload = JSON.parse(raw.toString('utf8')); }
  catch { return res.sendStatus(400); }

  // Answer Meta first. Everything slow happens in the worker.
  res.sendStatus(200);

  try {
    const dedupeKey = firstMessageId(payload) || null;
    if (dedupeKey && await WebhookEvent.findOne({ dedupeKey })) return;   // Meta retried

    const ev = await WebhookEvent.create({ object: payload.object, payload, signature: sig, dedupeKey });
    await Job.create({ kind: 'process_webhook', payload: { eventId: ev._id } });
  } catch (e) {
    console.error('[webhook] failed to queue', e.message);
  }
});

function firstMessageId(p) {
  try {
    const change = p.entry[0].changes[0];
    if (change.field === 'leadgen') {
      return change.value.leadgen_id;
    }
    return change.value.messages[0].id;
  } catch {
    return null;
  }
}

module.exports = router;
