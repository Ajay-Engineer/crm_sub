/**
 * Test harness.
 *
 * The integration suite needs a real MongoDB, because it tests behaviour that
 * only a database can produce: unique indexes, atomic updates, aggregation.
 * Two ways to give it one, in order of preference:
 *
 *   MONGODB_TEST_URI=mongodb+srv://...   an Atlas cluster or a local mongod
 *   nothing set                          mongodb-memory-server downloads a mongod
 *
 * If neither is available the suite reports that clearly and skips, rather than
 * passing quietly and giving false comfort.
 */
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.REFRESH_SECRET = 'test-refresh';
process.env.META_APP_SECRET = 'test-app-secret';
process.env.META_VERIFY_TOKEN = 'test-verify';
process.env.META_ACCESS_TOKEN = '';
process.env.META_PHONE_NUMBER_ID = '';
process.env.META_WABA_ID = '';
process.env.ALLOWED_SIGNUP_DOMAIN = '';
process.env.CORS_ORIGIN = 'http://localhost:5173';

const mongoose = require('mongoose');
let mem = null;

async function uri() {
  if (process.env.MONGODB_TEST_URI) return process.env.MONGODB_TEST_URI;
  // mongodb-memory-server downloads a mongod binary the first time. On a machine
  // with no access to that download it hangs, so give it a bounded window.
  const { MongoMemoryServer } = require('mongodb-memory-server');
  const started = await Promise.race([
    MongoMemoryServer.create(),
    new Promise((_, rej) => setTimeout(() => rej(new Error('mongodb-memory-server could not obtain a mongod binary within 25 seconds')), 25000))
  ]);
  mem = started;
  return started.getUri('crmtest');
}

/** Returns the app, or null when no database is reachable. */
async function start() {
  try {
    process.env.MONGODB_URI = await uri();
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
    return require('../src/app');
  } catch (e) {
    console.error('\n[tests] No MongoDB available, so the integration suite cannot run.');
    console.error('[tests] Reason:', e.message.split('\n')[0]);
    console.error('[tests] Fix it with either of these:');
    console.error('[tests]   MONGODB_TEST_URI="mongodb://127.0.0.1:27017/crmtest" npm test');
    console.error('[tests]   MONGODB_TEST_URI="<your Atlas connection string>" npm test\n');
    return null;
  }
}

async function stop() {
  try { await mongoose.disconnect(); } catch {}
  if (mem) await mem.stop();
}

async function wipe() {
  for (const c of Object.values(mongoose.connection.collections)) await c.deleteMany({});
}

module.exports = { start, stop, wipe, mongoose };
