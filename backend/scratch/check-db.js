const mongoose = require('mongoose');
require('dotenv').config();

async function run() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('No MONGODB_URI found in .env');
    process.exit(1);
  }
  console.log('Connecting to database...');
  await mongoose.connect(uri);

  // Define schemas
  const Contact = mongoose.model('Contact', new mongoose.Schema({}, { strict: false }), 'contacts');
  const WebhookEvent = mongoose.model('WebhookEvent', new mongoose.Schema({}, { strict: false }), 'webhookevents');
  const Job = mongoose.model('Job', new mongoose.Schema({}, { strict: false }), 'jobs');

  const contactsCount = await Contact.countDocuments();
  console.log(`Total contacts: ${contactsCount}`);

  const webhookCount = await WebhookEvent.countDocuments();
  console.log(`Total webhook events received: ${webhookCount}`);
  
  const lastWebhooks = await WebhookEvent.find().sort({ at: -1 }).limit(5);
  console.log('\nLast 5 webhook events:');
  lastWebhooks.forEach((w, idx) => {
    console.log(`[${idx+1}] Signature: ${w.signature ? 'Present' : 'None'}, dedupeKey: ${w.dedupeKey}, processed: ${w.processed}, error: ${w.error}, receivedAt: ${w.at}`);
    console.log(`    Payload sample: ${JSON.stringify(w.payload).substring(0, 150)}...`);
  });

  const jobsCount = await Job.countDocuments();
  console.log(`\nTotal background jobs in queue: ${jobsCount}`);
  const lastJobs = await Job.find().sort({ createdAt: -1 }).limit(5);
  console.log('Last 5 jobs:');
  lastJobs.forEach((j, idx) => {
    console.log(`[${idx+1}] Kind: ${j.kind}, Status: ${j.status}, Attempts: ${j.attempts}, Last Error: ${j.lastError}, RunAfter: ${j.runAfter}`);
  });

  await mongoose.disconnect();
}

run().catch(console.error);
