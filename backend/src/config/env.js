require('dotenv').config({ quiet: true });

// Fail fast if required settings are missing
const required = ['MONGO_URI', 'JWT_SECRET'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`Missing required env vars: ${missing.join(', ')}. See .env.example`);
  process.exit(1);
}

// Email polling interval in minutes (cron "*/N"), must be 1-59
const pollMinutes = Number(process.env.EMAIL_POLL_INTERVAL_MINUTES || 2);
if (!Number.isInteger(pollMinutes) || pollMinutes < 1 || pollMinutes > 59) {
  console.error('EMAIL_POLL_INTERVAL_MINUTES must be a whole number between 1 and 59');
  process.exit(1);
}

module.exports = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  seedPassword: process.env.SEED_PASSWORD,

  email: {
    user: process.env.EMAIL_USER,
    password: process.env.EMAIL_APP_PASSWORD,
    fromName: process.env.EMAIL_FROM_NAME || 'SupportIQ Support',
    imapHost: process.env.IMAP_HOST || 'imap.gmail.com',
    imapPort: Number(process.env.IMAP_PORT) || 993,
    smtpHost: process.env.SMTP_HOST || 'smtp.gmail.com',
    smtpPort: Number(process.env.SMTP_PORT) || 465,
    readerEnabled: process.env.EMAIL_READER_ENABLED !== 'false',
    pollMinutes,
    maxPerPoll: Number(process.env.EMAIL_MAX_PER_POLL) || 50,
  },

  // Python ML service (ml-service/app.py)
  ml: {
    url: (process.env.ML_SERVICE_URL || 'http://localhost:8000').replace(/\/+$/, ''),
    timeoutMs: Number(process.env.ML_TIMEOUT_MS) || 5000, // /classify, /health
    embedTimeoutMs: Number(process.env.ML_EMBED_TIMEOUT_MS) || 15000, // /embed, /similar
  },
};
