const mongoose = require('mongoose');
const cfg = require('./env');

/**
 * One connection pool for the whole process, created once.
 *
 * Atlas M0 allows 500 concurrent connections. That sounds like a lot and it is,
 * for four agents. The way people exhaust it is opening a client per request or
 * per serverless invocation. We do neither: one pooled client, reused.
 *
 * maxPoolSize 10 is deliberate. More pool does not make a small app faster and
 * it does eat the shared-tier connection budget.
 */
let connecting = null;
let mongod = null;

async function connect(uri = cfg.mongoUri) {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (connecting) return connecting;

  mongoose.set('strictQuery', true);

  const attemptConnect = (targetUri) => {
    return mongoose.connect(targetUri, {
      maxPoolSize: cfg.mongoPool,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 3000,
      socketTimeoutMS: 45000,
      retryWrites: true
    }).then(m => {
      console.log(`[db] connected, pool max ${cfg.mongoPool}`);
      return m.connection;
    });
  };

  connecting = attemptConnect(uri).catch(async (err) => {
    if (cfg.env === 'development' && (err.message.includes('ECONNREFUSED') || err.name === 'MongooseServerSelectionError')) {
      console.log('[db] Local MongoDB not detected. Launching MongoMemoryServer...');
      try {
        const { MongoMemoryServer } = require('mongodb-memory-server');
        mongod = await MongoMemoryServer.create();
        const memoryUri = mongod.getUri();
        console.log(`[db] In-memory MongoDB active at ${memoryUri}`);
        return await attemptConnect(memoryUri);
      } catch (memErr) {
        console.error('[db] Failed to start MongoMemoryServer:', memErr);
      }
    }
    connecting = null;
    throw err;
  });

  return connecting;
}

async function disconnect() {
  connecting = null;
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}

module.exports = { connect, disconnect, mongoose };
