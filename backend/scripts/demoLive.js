// Live demo: sends 6 scripted customer queries through the real pipeline (POST /api/feedback)
// and prints where each ticket ended up. Run it while the backend (and ML service) are up,
// after `npm run seed:demo -- --yes`.
//
//   npm run demo:live                      6 queries, 10 s apart
//   npm run demo:live -- --enable-auto-reply   also switch auto-reply on for billing/account/shipping
//   npm run demo:live -- --gap 3           shorter gap (seconds)
//   npm run demo:live -- --url http://localhost:5000
//
// The public feedback form is rate limited (5 per 15 minutes per IP by default). Set
// FEEDBACK_RATE_LIMIT=20 in backend/.env before starting the backend to run this more than once.
require('dotenv').config();

const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const value = (n) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const base = (value('url') || `http://localhost:${process.env.PORT || 5000}`).replace(/\/$/, '');
const gapMs = (Number(value('gap')) || 10) * 1000;
const password = process.env.SEED_PASSWORD;
const managerEmail = 'morgan.hale@supportiq.local';

const CUSTOMERS = [
  { name: 'Hannah Whitfield', email: 'hannah.whitfield@demo.example' },
  { name: 'Diego Marín', email: 'diego.marin@demo.example' },
  { name: 'Sofia Lindgren', email: 'sofia.lindgren@demo.example' },
  { name: 'Tomás Okoye', email: 'tomas.okoye@demo.example' },
];

// expect: where a reviewer should see the ticket land (with a sensible ML model and default settings)
const QUERIES = [
  {
    customer: 0,
    subject: 'Where can I download my invoice?',
    message: 'Hi, I need the PDF invoice for last month for my accountant. Where do I download it from?',
    expect: 'Billing FAQ -> auto-resolved with a reply (needs auto-reply on for billing)',
  },
  {
    customer: 1,
    subject: 'Charged twice this month',
    message: 'I was charged twice for my Pro subscription on the 1st. Both charges show on my card. Please refund the duplicate.',
    expect: 'Billing -> pending approval, assigned to Priya Nair (Billing)',
  },
  {
    customer: 2,
    subject: 'Dashboard shows a blank page on Safari',
    message: 'Since this morning the dashboard shows a blank page on Safari 17. Chrome works fine. The console shows a script error.',
    expect: 'Technical -> review/escalated, assigned to Kenji Tanaka (Technical)',
  },
  {
    customer: 3,
    subject: 'URGENT: production API is down',
    message: 'Our production integration is completely down. Every call to your API returns HTTP 500 and our customers cannot check out. This is costing us money every minute, we need help immediately!',
    expect: 'Technical, CRITICAL -> escalated to Kenji; team leads and managers emailed',
  },
  {
    customer: 0,
    subject: 'Locked out of my account, urgent',
    message: 'I cannot log in. The 2FA code never arrives and I am locked out right before an important client meeting. Please restore my access urgently, this is critical.',
    expect: 'Accounts, CRITICAL -> escalated to Amara Okafor; managers emailed',
  },
  {
    customer: 1,
    subject: 'Quick question',
    message: 'Hello, I was wondering about something regarding what we discussed. Can someone get back to me?',
    expect: 'Low confidence -> General (fallback team), escalated to Morgan Hale',
  },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

const nameOf = (v) => (v && typeof v === 'object' ? v.name : v) || '-';

async function waitForRouting(ticketNumber, token) {
  for (let i = 0; i < 40; i++) {
    const { data } = await api(`/tickets?search=${encodeURIComponent(ticketNumber)}&limit=5`, { token });
    const t = (data.items || []).find((x) => x.ticketNumber === ticketNumber);
    if (t && t.automation?.state === 'done') return t;
    await sleep(1500);
  }
  return null;
}

async function main() {
  if (!password) throw new Error('Set SEED_PASSWORD in backend/.env (the password used by seed:demo)');
  const login = await api('/auth/login', { method: 'POST', body: { email: managerEmail, password } });
  if (login.status !== 200) throw new Error(`Could not log in as ${managerEmail} (${login.status}). Run "npm run seed:demo -- --yes" and start the backend first.`);
  const token = login.data.token;

  if (flag('enable-auto-reply')) {
    const r = await api('/settings', { method: 'PATCH', token, body: { autoReply: { billing: true, account: true, shipping: true } } });
    console.log(r.status === 200 ? 'Auto-reply switched on for billing, account and shipping.' : `Could not change auto-reply (${r.status}).`);
  }

  console.log(`Sending ${QUERIES.length} queries to ${base}, ${gapMs / 1000}s apart...\n`);
  const rows = [];
  for (const [i, q] of QUERIES.entries()) {
    const c = CUSTOMERS[q.customer];
    const sent = await api('/feedback', { method: 'POST', body: { name: c.name, email: c.email, subject: q.subject, message: q.message } });
    if (sent.status === 429) {
      console.log(`Rate limited by the feedback form. Set FEEDBACK_RATE_LIMIT=20 in backend/.env, restart the backend and run again.`);
      break;
    }
    if (sent.status !== 201) {
      console.log(`Query ${i + 1} failed (${sent.status}): ${JSON.stringify(sent.data)}`);
      continue;
    }
    const number = sent.data.ticketNumber;
    process.stdout.write(`${i + 1}. ${number} from ${c.name}: "${q.subject}" ... `);
    const t = await waitForRouting(number, token);
    if (!t) {
      console.log('still processing (check the queue)');
      continue;
    }
    console.log('routed');
    rows.push({ n: i + 1, ticket: number, customer: c.name, status: t.status, category: t.category, priority: t.priority, confidence: t.confidence != null ? `${Math.round(t.confidence * 100)}%` : '-', team: nameOf(t.team), assignedTo: nameOf(t.assignedTo), why: t.automation?.reason || '-', expect: q.expect });
    if (i < QUERIES.length - 1) await sleep(gapMs);
  }

  console.log('\nWhere each ticket went:\n');
  for (const r of rows) {
    console.log(`${r.n}. ${r.ticket}  ${r.customer}`);
    console.log(`   status ${r.status} | ${r.category} | ${r.priority} | confidence ${r.confidence}`);
    console.log(`   team ${r.team} | assigned to ${r.assignedTo}`);
    console.log(`   because: ${r.why}`);
    console.log(`   expected: ${r.expect}\n`);
  }
  console.log('Open the app: Queue > Pending approval / Escalated. Escalation emails are logged by the backend when SMTP is not configured.');
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
