// Demo: create a burst of similar "payment failed" tickets so the spike detector fires.
// Usage:
//   npm run simulate:spike                    create 15 tickets spread over the last 50 minutes
//   npm run simulate:spike -- --count 25      create 25 instead
//   npm run simulate:spike -- --detect        ...then run spike detection now (needs the ML service)
//   npm run simulate:spike -- --cleanup       delete all demo tickets and alerts that only contain them
//
// Demo tickets use @spike-demo.example addresses (a reserved, undeliverable domain), so a
// bulk reply in the demo won't reach a real person. Tickets come pre-classified as billing,
// so the ticket pipeline is not run for them.
const { connectDB, disconnectDB } = require('../src/config/db');
const Ticket = require('../src/models/Ticket');
const Alert = require('../src/models/Alert');
const { detectSpikes } = require('../src/jobs/spikeDetector');
const { teamForCategory } = require('../src/services/routing.service');

const DEMO_DOMAIN = 'spike-demo.example';

const NAMES = [
  'Ava Thompson', 'Mateo Rossi', 'Yuki Sato', 'Omar Haddad', 'Lena Fischer', 'Sam Okafor', 'Ines Duarte',
  'Raj Mehta', 'Chloe Dubois', 'Jonas Berg', 'Maya Cohen', 'Leo Novak', 'Zoe Walsh', 'Ali Karim', 'Nora Lind',
];

const MESSAGES = [
  ['Payment failed at checkout', 'My payment failed at checkout three times. The card is valid and has funds.'],
  ['Payment failed', 'Trying to pay for my subscription but the payment failed with no explanation.'],
  ['Card payment keeps failing', 'Every time I enter my card the payment fails and the page says "transaction declined".'],
  ['Cannot complete payment', 'The payment failed again when I tried to renew my plan. Please help, my account expires today.'],
  ['Payment declined', 'My card payment was declined even though my bank says there is no problem on their side.'],
  ['Payment error on renewal', 'Renewal payment failed with an error. I have tried two different cards.'],
  ['Checkout payment failure', 'Checkout keeps failing at the payment step, it just says payment failed, try again later.'],
  ['Payment not going through', 'My payment is not going through, it fails every time I click Pay now.'],
  ['Payment failed for upgrade', 'I wanted to upgrade to Pro but the payment failed. Card works everywhere else.'],
  ['Payment failed - urgent', 'Our team cannot pay the invoice, payment failed on every attempt this morning.'],
];

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return undefined;
  const next = process.argv[i + 1];
  return next && !next.startsWith('--') ? next : true;
}

async function create(count) {
  const now = Date.now();
  const docs = Array.from({ length: count }, (_, i) => {
    const [subject, body] = MESSAGES[i % MESSAGES.length];
    const name = NAMES[i % NAMES.length];
    const local = name.toLowerCase().replace(/[^a-z]+/g, '.');
    const createdAt = new Date(now - Math.round(Math.random() * 50 * 60 * 1000)); // last 50 minutes
    return {
      source: i % 3 === 0 ? 'feedback' : 'email',
      customerName: name,
      customerEmail: `${local}.${i + 1}@${DEMO_DOMAIN}`,
      subject,
      body,
      category: 'billing',
      priority: 'high',
      sentiment: 'negative',
      confidence: Number((0.85 + Math.random() * 0.1).toFixed(2)),
      keywordsHighlighted: ['payment failed', 'card', 'checkout'],
      status: 'new',
      conversation: [{ from: 'customer', body, sentAt: createdAt }],
      createdAt,
    };
  });

  // One by one so each gets a ticket number and SLA from the model hooks
  const tickets = [];
  const team = (await teamForCategory('billing'))?._id; // so the alert reaches the Billing leads
  for (const d of docs) tickets.push(await new Ticket({ ...d, team }).save());
  console.log(`Created ${tickets.length} demo tickets: ${tickets[0].ticketNumber} ... ${tickets.at(-1).ticketNumber}`);
  return tickets;
}

async function cleanup() {
  const demo = await Ticket.find({ customerEmail: new RegExp(`@${DEMO_DOMAIN.replace('.', '\\.')}$`) }).select('_id').lean();
  const ids = demo.map((t) => t._id);
  // Alerts made only of demo tickets go too; mixed alerts just lose the demo tickets
  const alerts = await Alert.find({ ticketIds: { $in: ids } });
  const idSet = new Set(ids.map(String));
  let removedAlerts = 0;
  for (const a of alerts) {
    const rest = a.ticketIds.filter((id) => !idSet.has(String(id)));
    if (!rest.length) {
      await a.deleteOne();
      removedAlerts += 1;
    } else {
      a.ticketIds = rest;
      a.count = rest.length;
      await a.save();
    }
  }
  const { deletedCount } = await Ticket.deleteMany({ _id: { $in: ids } });
  console.log(`Deleted ${deletedCount} demo tickets and ${removedAlerts} demo alerts`);
}

(async () => {
  try {
    await connectDB();
    if (arg('cleanup')) {
      await cleanup();
      return;
    }

    const count = Number(arg('count') || 15);
    if (!Number.isInteger(count) || count < 1 || count > 500) throw new Error('--count must be 1-500');
    await create(count);

    if (arg('detect')) {
      const summary = await detectSpikes();
      if (!summary) throw new Error('Detection skipped (is the ML service running? see log above)');
      console.log('Detection:', summary);
      const alerts = await Alert.find({ status: { $in: ['active', 'incident'] } }).sort({ lastSeenAt: -1 }).limit(3).lean();
      alerts.forEach((a) => console.log(`  [${a.severity}] ${a.title}  (id ${a._id}, ${a.count} tickets)`));
    } else {
      console.log('The spike detector picks these up on its next 15-minute run (or rerun with --detect).');
    }
  } catch (err) {
    console.error(`Failed: ${err.message}`);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
})();
