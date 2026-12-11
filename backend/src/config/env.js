require('dotenv').config();

const need = (k, fallback) => {
  const v = process.env[k] ?? fallback;
  if (v === undefined) throw new Error(`Missing required env var ${k}. Copy .env.example to .env.`);
  return v;
};

module.exports = {
  env:        process.env.NODE_ENV || 'development',
  port:       Number(process.env.PORT || 4000),
  mongoUri:   need('MONGODB_URI', 'mongodb://127.0.0.1:27017/suburbexperts'),
  mongoPool:  Number(process.env.MONGO_MAX_POOL || 10),
  jwtSecret:      need('JWT_SECRET', 'dev-only-insecure-secret'),
  jwtExpires:     process.env.JWT_EXPIRES || '15m',
  refreshSecret:  need('REFRESH_SECRET', 'dev-only-insecure-refresh'),
  refreshExpires: process.env.REFRESH_EXPIRES || '30d',
  signupDomain:   process.env.ALLOWED_SIGNUP_DOMAIN || '',
  bootstrapAdmin: String(process.env.BOOTSTRAP_FIRST_ADMIN || 'true') === 'true',

  corsOrigin:     process.env.CORS_ORIGIN || 'http://localhost:5173,https://suburbexperts.com.au,https://www.suburbexperts.com.au,https://crm.suburbexperts.com.au,https://suburbexperts-1d9a6.web.app,https://suburbexpertscrm.web.app,https://suburbcrm.web.app,*',

  meta: {
    appSecret:   process.env.META_APP_SECRET || '',
    verifyToken: process.env.META_VERIFY_TOKEN || '',
    phoneId:     process.env.META_PHONE_NUMBER_ID || '',
    wabaId:      process.env.META_WABA_ID || '',
    token:       process.env.META_ACCESS_TOKEN || '',
    version:     process.env.META_GRAPH_VERSION || 'v23.0'
  },
  costPerHour: Number(process.env.AGENT_COST_PER_HOUR || 95)
};
