const path = require('path');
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

const list = (value, fallback) =>
  (value || fallback)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

// Routing thresholds: 0-1, and auto must not be below review
const autoThreshold = Number(process.env.AUTO_THRESHOLD || 0.85);
const reviewThreshold = Number(process.env.REVIEW_THRESHOLD || 0.6);
const inRange = (n) => Number.isFinite(n) && n >= 0 && n <= 1;
if (!inRange(autoThreshold) || !inRange(reviewThreshold) || autoThreshold < reviewThreshold) {
  console.error('AUTO_THRESHOLD and REVIEW_THRESHOLD must be 0-1, with AUTO_THRESHOLD >= REVIEW_THRESHOLD');
  process.exit(1);
}

// LLM_PROVIDER=gemini|groq|none; unset = whichever API key is present (Gemini first)
const llmProvider = (() => {
  const p = (process.env.LLM_PROVIDER || '').trim().toLowerCase();
  if (p === 'none') return null;
  if (p === 'gemini' || p === 'groq') return p;
  if (p) {
    console.error('LLM_PROVIDER must be gemini, groq or none');
    process.exit(1);
  }
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.GROQ_API_KEY) return 'groq';
  return null;
})();

module.exports = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  // Short-lived access token (kept in memory by the frontend) + long-lived refresh cookie
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || `${process.env.JWT_SECRET}:refresh`,
  refreshTokenDays: Number(process.env.REFRESH_TOKEN_DAYS) || 7,
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  seedPassword: process.env.SEED_PASSWORD,
  // Number of reverse proxies in front of the API (0 = none); needed to see real client IPs
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
  // Refresh cookie "Secure" flag; defaults to on in production. Turn off only for plain-http setups.
  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : process.env.NODE_ENV === 'production',
  // Google sign-in (OAuth web client ID; empty = disabled)
  googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
  // Anyone with an address at these domains may sign up as an agent
  allowedEmailDomains: list(process.env.ALLOWED_EMAIL_DOMAINS, '').map((d) => d.toLowerCase().replace(/^@/, '')),
  // Login, register and Google requests allowed per IP per window (successful sign-ins don't count)
  authLimit: {
    max: Number(process.env.AUTH_RATE_LIMIT) || 10,
    windowMinutes: Number(process.env.AUTH_RATE_WINDOW_MINUTES) || 15,
  },
  // POST /api/feedback submissions allowed per IP per window
  feedbackLimit: {
    max: Number(process.env.FEEDBACK_RATE_LIMIT) || 5,
    windowMinutes: Number(process.env.FEEDBACK_RATE_WINDOW_MINUTES) || 15,
  },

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
    retrainTimeoutMs: Number(process.env.ML_RETRAIN_TIMEOUT_MS) || 600000, // /retrain
    retrainEnabled: process.env.RETRAIN_SCHEDULER_ENABLED !== 'false', // jobs/retrainJob.js
  },

  // Ticket pipeline (services/pipeline.js): classify -> similar -> draft -> route
  pipeline: {
    autoThreshold,
    reviewThreshold,
    simpleCategories: list(process.env.SIMPLE_CATEGORIES, 'billing,account,shipping'),
    // Draft mode by default: replies are only sent after an agent approves them
    autoReplyEnabled: process.env.AUTO_REPLY_ENABLED === 'true',
    supportTeamEmail: list(process.env.SUPPORT_TEAM_EMAIL, ''),
  },

  // Spike detection job (jobs/spikeDetector.js)
  spike: {
    enabled: process.env.SPIKE_DETECTOR_ENABLED !== 'false',
    threshold: Math.max(2, parseInt(process.env.SPIKE_THRESHOLD, 10) || 10), // tickets per cluster
    // Base URL of the frontend; alert emails link to <url>/alerts/<id>
    dashboardUrl: (process.env.DASHBOARD_URL || (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',')[0])
      .trim()
      .replace(/\/+$/, ''),
  },

  // Analytics + scheduled PDF reports (jobs/reportGenerator.js). Dates use `timezone`.
  analytics: {
    timezone: process.env.REPORT_TIMEZONE || Intl.DateTimeFormat().resolvedOptions().timeZone,
    // Estimated agent time one auto-resolved ticket would have taken
    agentMinutesPerTicket: Number(process.env.AGENT_MINUTES_PER_TICKET) || 8,
  },
  reports: {
    enabled: process.env.REPORT_SCHEDULER_ENABLED !== 'false',
    dir: path.resolve(__dirname, '../..', process.env.REPORTS_DIR || 'reports'),
  },

  // Optional LLM that rewrites knowledge-base answers into a personal reply
  llm: {
    provider: llmProvider,
    apiKey: llmProvider === 'gemini' ? process.env.GEMINI_API_KEY : process.env.GROQ_API_KEY,
    model: process.env.LLM_MODEL || (llmProvider === 'gemini' ? 'gemini-2.5-flash' : 'llama-3.3-70b-versatile'),
    timeoutMs: Number(process.env.LLM_TIMEOUT_MS) || 10000,
  },
};
