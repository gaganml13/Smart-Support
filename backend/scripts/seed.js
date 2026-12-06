// Seeds 3 users (one per role) and 30 sample tickets.
// WARNING: wipes the users, tickets and counters collections first.
const { seedPassword } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const User = require('../src/models/User');
const Invite = require('../src/models/Invite');
const Team = require('../src/models/Team');
const { ensureAccessData, roleByName } = require('../src/services/access.service');
const { teamForCategory } = require('../src/services/routing.service');
const { LEGACY_ROLE_NAMES } = require('../src/utils/permissions');
const Ticket = require('../src/models/Ticket');
const Counter = require('../src/models/Counter');

const HOUR = 60 * 60 * 1000;
const ago = (hours) => new Date(Date.now() - hours * HOUR);

const USERS = [
  { name: 'Sam Rivera', email: 'agent@supportiq.local', role: 'agent' },
  { name: 'Jordan Lee', email: 'lead@supportiq.local', role: 'lead' },
  { name: 'Taylor Morgan', email: 'manager@supportiq.local', role: 'manager' },
];

// h = hours ago created; status drives which extra fields are filled in
const TICKETS = [
  // Cluster: 2FA codes not arriving (recent spike, good for spike detection later)
  { h: 0.8, src: 'email', name: 'Marcus Vance', email: 'marcus.vance@example.com', subject: '2FA code never arrives', body: 'I have tried logging in five times and the verification code SMS never comes through. I am locked out of my account and need to process payroll today.', cat: 'account', pri: 'critical', sent: 'negative', conf: 0.58, kw: ['2FA', 'locked out', 'verification code'], status: 'escalated' },
  { h: 1.5, src: 'email', name: 'Aisha Khan', email: 'aisha.khan@example.com', subject: 'Not receiving login verification code', body: 'Since this morning I am not getting the login code by SMS. Tried resend several times. Please help.', cat: 'account', pri: 'high', sent: 'negative', conf: 0.81, kw: ['login code', 'SMS'], status: 'pending_approval' },
  { h: 2, src: 'feedback', name: 'Diego Alvarez', email: 'diego.alvarez@example.com', subject: 'Cannot log in - no code', body: 'The two-factor code is not being delivered to my phone. Is there an outage?', cat: 'account', pri: 'high', sent: 'negative', conf: 0.77, kw: ['two-factor', 'outage'], status: 'pending_approval' },
  { h: 3.2, src: 'email', name: 'Hannah Schmidt', email: 'hannah.schmidt@example.de', subject: 'Bestätigungscode kommt nicht an', body: 'Ich bekomme keinen Bestätigungscode per SMS und kann mich nicht anmelden.', lang: 'de', cat: 'account', pri: 'high', sent: 'negative', conf: 0.52, kw: ['Bestätigungscode', 'SMS'], status: 'escalated' },
  { h: 4.5, src: 'email', name: 'Oliver Brooks', email: 'oliver.brooks@example.com', subject: 'Verification SMS delayed', body: 'Codes are arriving 20 minutes late, by which time they have expired.', cat: 'account', pri: 'medium', sent: 'negative', conf: 0.84, kw: ['SMS', 'expired'], status: 'new' },

  // Billing
  { h: 6, src: 'email', name: 'Priya Nair', email: 'priya.nair@example.com', subject: 'Charged twice this month', body: 'My card was charged twice for the Pro plan on the 1st. Please refund the duplicate charge.', cat: 'billing', pri: 'high', sent: 'negative', conf: 0.93, kw: ['charged twice', 'duplicate charge'], status: 'pending_approval' },
  { h: 26, src: 'email', name: 'Ethan Clarke', email: 'ethan.clarke@example.com', subject: 'Where can I download my invoice?', body: 'I need a PDF invoice for last month for my accountant. Where do I find it?', cat: 'billing', pri: 'low', sent: 'neutral', conf: 0.97, kw: ['invoice', 'PDF'], status: 'auto_resolved' },
  { h: 50, src: 'feedback', name: 'Sofia Rossi', email: 'sofia.rossi@example.it', subject: 'Update billing address', body: 'How do I change the billing address shown on my invoices? We moved offices.', cat: 'billing', pri: 'low', sent: 'neutral', conf: 0.95, kw: ['billing address'], status: 'auto_resolved' },
  { h: 72, src: 'email', name: 'Liam O\'Connor', email: 'liam.oconnor@example.ie', subject: 'VAT missing from invoice', body: 'Our VAT number is not printed on the invoice. We need it for tax compliance.', cat: 'billing', pri: 'medium', sent: 'neutral', conf: 0.88, kw: ['VAT', 'invoice'], status: 'resolved' },

  // Refunds
  { h: 8, src: 'email', name: 'Chloe Martin', email: 'chloe.martin@example.fr', subject: 'Refund for annual plan', body: 'I upgraded to annual by mistake yesterday. Can I get a refund and switch back to monthly?', cat: 'refund', pri: 'medium', sent: 'neutral', conf: 0.86, kw: ['refund', 'annual'], status: 'pending_approval' },
  { h: 30, src: 'email', name: 'Noah Williams', email: 'noah.williams@example.com', subject: 'Requesting refund - service unusable', body: 'The app has been crashing for a week and I want my money back. This is unacceptable.', cat: 'refund', pri: 'high', sent: 'negative', conf: 0.62, kw: ['crashing', 'money back'], status: 'escalated' },
  { h: 96, src: 'feedback', name: 'Mia Johnson', email: 'mia.johnson@example.com', subject: 'Refund processed?', body: 'You approved my refund last week but I have not seen it on my statement.', cat: 'refund', pri: 'medium', sent: 'neutral', conf: 0.9, kw: ['refund', 'statement'], status: 'resolved' },

  // Technical
  { h: 0.5, src: 'email', name: 'Kenji Tanaka', email: 'kenji.tanaka@example.jp', subject: 'API returning 500 errors', body: 'All calls to /v2/orders are returning HTTP 500 since 10 minutes ago. Production is down for us.', cat: 'technical', pri: 'critical', sent: 'negative', conf: 0.91, kw: ['500', 'production down', '/v2/orders'], status: 'escalated' },
  { h: 5, src: 'email', name: 'Grace Lee', email: 'grace.lee@example.com', subject: 'Dashboard not loading on Safari', body: 'The analytics dashboard shows a blank page on Safari 17. Chrome works fine.', cat: 'technical', pri: 'medium', sent: 'neutral', conf: 0.83, kw: ['Safari', 'blank page'], status: 'new' },
  { h: 3.5, src: 'feedback', name: 'Lucas Silva', email: 'lucas.silva@example.br', subject: 'CSV export is empty', body: 'When I export tickets to CSV the file only has headers, no rows.', cat: 'technical', pri: 'high', sent: 'negative', conf: 0.79, kw: ['CSV', 'export', 'empty'], status: 'pending_approval' },
  { h: 40, src: 'email', name: 'Zara Ahmed', email: 'zara.ahmed@example.com', subject: 'Webhook signature mismatch', body: 'Our webhook verification fails since you rotated keys. Which secret should we use?', cat: 'technical', pri: 'high', sent: 'neutral', conf: 0.74, kw: ['webhook', 'signature'], status: 'resolved', corrected: { from: 'account' } },
  { h: 120, src: 'email', name: 'Ben Carter', email: 'ben.carter@example.com', subject: 'Mobile app crashes on launch', body: 'After updating to 4.2 the Android app crashes immediately on launch.', cat: 'technical', pri: 'high', sent: 'negative', conf: 0.87, kw: ['crash', 'Android', '4.2'], status: 'resolved' },

  // Shipping
  { h: 10, src: 'email', name: 'Emma Davis', email: 'emma.davis@example.com', subject: 'Order hasn\'t arrived', body: 'Order #55812 was due three days ago and tracking has not updated since Monday.', cat: 'shipping', pri: 'medium', sent: 'negative', conf: 0.92, kw: ['order', 'tracking'], status: 'pending_approval' },
  { h: 28, src: 'feedback', name: 'Arjun Patel', email: 'arjun.patel@example.in', subject: 'Change delivery address', body: 'Can I change the delivery address for order #55901? It hasn\'t shipped yet.', cat: 'shipping', pri: 'low', sent: 'neutral', conf: 0.96, kw: ['delivery address'], status: 'auto_resolved' },
  { h: 60, src: 'email', name: 'Isabella Garcia', email: 'isabella.garcia@example.es', subject: 'Package arrived damaged', body: 'The box was crushed and the device screen is cracked. Photos attached.', cat: 'shipping', pri: 'high', sent: 'negative', conf: 0.71, kw: ['damaged', 'cracked'], status: 'resolved', corrected: { from: 'refund' } },

  // Account
  { h: 12, src: 'email', name: 'Ryan Murphy', email: 'ryan.murphy@example.com', subject: 'How to add a teammate', body: 'How do I invite another person from my team to our workspace?', cat: 'account', pri: 'low', sent: 'neutral', conf: 0.98, kw: ['invite', 'teammate'], status: 'auto_resolved' },
  { h: 47, src: 'email', name: 'Fatima Hassan', email: 'fatima.hassan@example.com', subject: 'Delete my account', body: 'Please delete my account and all associated data under GDPR.', cat: 'account', pri: 'high', sent: 'neutral', conf: 0.69, kw: ['delete account', 'GDPR'], status: 'escalated' },

  // Feature requests / feedback
  { h: 20, src: 'feedback', name: 'Tom Becker', email: 'tom.becker@example.com', subject: 'Dark mode please', body: 'Love the product! Would be great to have a dark mode for late shifts.', cat: 'feature_request', pri: 'low', sent: 'positive', conf: 0.95, kw: ['dark mode'], status: 'auto_resolved' },
  { h: 33, src: 'feedback', name: 'Nina Petrova', email: 'nina.petrova@example.com', subject: 'Bulk edit tickets', body: 'It would save us hours if we could change status on many tickets at once.', cat: 'feature_request', pri: 'low', sent: 'positive', conf: 0.89, kw: ['bulk edit'], status: 'resolved' },
  { h: 15, src: 'feedback', name: 'Carlos Mendes', email: 'carlos.mendes@example.com', subject: 'Great support experience', body: 'Just wanted to say thanks to Sam for sorting out my issue so quickly!', cat: 'general', pri: 'low', sent: 'positive', conf: 0.94, kw: ['thanks'], status: 'auto_resolved' },

  // Unclassified (fresh, ML hasn't run yet)
  { h: 0.2, src: 'email', name: 'Leah Cohen', email: 'leah.cohen@example.com', subject: 'Question about my plan', body: 'Hi, quick question about what is included in the Team plan versus Pro.', status: 'new' },
  { h: 0.3, src: 'feedback', name: 'Victor Dubois', email: 'victor.dubois@example.fr', subject: 'Something is off with reports', body: 'The weekly numbers look lower than what I see in the dashboard.', status: 'new' },

  // SLA risk: open high ticket created 3.5h ago (due in ~30 min), and an overdue medium one
  { h: 3.6, src: 'email', name: 'Olivia Turner', email: 'olivia.turner@example.com', subject: 'Payment failing at checkout', body: 'Every customer payment fails with "card declined" even with valid cards.', cat: 'billing', pri: 'high', sent: 'negative', conf: 0.66, kw: ['payment failing', 'card declined'], status: 'escalated' },
  { h: 26, src: 'email', name: 'Henry Walker', email: 'henry.walker@example.com', subject: 'Password reset link expired', body: 'The reset link says expired as soon as I click it.', cat: 'account', pri: 'medium', sent: 'negative', conf: 0.82, kw: ['password reset', 'expired'], status: 'new' },
  { h: 7, src: 'email', name: 'Yuki Sato', email: 'yuki.sato@example.jp', subject: 'Integration with Slack stopped', body: 'Ticket notifications stopped posting to our Slack channel yesterday.', cat: 'technical', pri: 'medium', sent: 'neutral', conf: 0.8, kw: ['Slack', 'notifications'], status: 'pending_approval' },
];

const draftFor = (t) =>
  `Hi ${t.name.split(' ')[0]},\n\nThanks for reaching out about "${t.subject}". ` +
  `We're looking into this and will update you shortly.\n\nBest regards,\nSupportIQ Team`;

async function seed() {
  if (!seedPassword || seedPassword.length < 8) {
    throw new Error('Set SEED_PASSWORD (min 8 chars) in .env before seeding');
  }

  await connectDB();
  await Promise.all([User.deleteMany({}), Invite.deleteMany({}), Ticket.deleteMany({}), Counter.deleteMany({}), Team.deleteMany({})]);
  await Promise.all([User.syncIndexes(), Ticket.syncIndexes()]);
  await ensureAccessData(); // roles and the default teams

  const users = {};
  for (const u of USERS) {
    const user = new User({ name: u.name, email: u.email, roleId: (await roleByName(LEGACY_ROLE_NAMES[u.role]))._id });
    await user.setPassword(seedPassword);
    await user.save();
    users[u.role] = user;
    // This small demo has no real team structure: everyone is in every team
    await Team.updateMany({}, { $addToSet: u.role === 'agent' ? { memberIds: user._id } : { leadIds: user._id, memberIds: user._id } });
  }

  // Oldest first so ticket numbers follow creation time
  const ordered = [...TICKETS].sort((a, b) => b.h - a.h);
  const created = [];

  for (const [i, t] of ordered.entries()) {
    const createdAt = ago(t.h);
    const ticket = new Ticket({
      source: t.src,
      customerName: t.name,
      customerEmail: t.email,
      subject: t.subject,
      body: t.body,
      language: t.lang || 'en',
      messageId: t.src === 'email' ? `<seed-${i}-${createdAt.getTime()}@mail.example.com>` : undefined,
      category: t.cat,
      priority: t.pri || 'medium',
      sentiment: t.sent,
      confidence: t.conf,
      keywordsHighlighted: t.kw || [],
      status: t.status,
      team: (await teamForCategory(t.cat))?._id,
      conversation: [{ from: t.email, body: t.body, sentAt: createdAt }],
      createdAt,
      updatedAt: createdAt,
    });

    if (t.cat && t.status !== 'new') ticket.replyDraft = draftFor(t);
    if (['pending_approval', 'escalated'].includes(t.status)) ticket.assignedTo = users.agent._id;
    if (t.status === 'escalated') ticket.assignedTo = users.lead._id;

    // Closed tickets: reply sent and resolved some time after creation
    if (['auto_resolved', 'resolved'].includes(t.status)) {
      const respondedAt = new Date(createdAt.getTime() + (t.status === 'auto_resolved' ? 0.05 : 2) * HOUR);
      ticket.replySent = ticket.replyDraft;
      ticket.firstResponseAt = respondedAt;
      ticket.resolvedAt = respondedAt;
      ticket.conversation.push({ from: t.status === 'auto_resolved' ? 'ai' : 'agent', body: ticket.replySent, sentAt: respondedAt });
      if (t.status === 'resolved') ticket.assignedTo = users.agent._id;
    }

    if (t.corrected) {
      ticket.agentCorrection = {
        originalCategory: t.corrected.from,
        correctedCategory: t.cat,
        correctedBy: users.agent._id,
        correctedAt: new Date(createdAt.getTime() + HOUR),
      };
    }

    await ticket.save({ timestamps: false }); // keep backdated createdAt
    created.push(ticket);
  }

  // Link the 2FA cluster as similar tickets
  const cluster = created.filter((t) => t.keywordsHighlighted.some((k) => /2FA|code|two-factor|SMS/i.test(k)));
  for (const t of cluster) {
    t.similarTicketIds = cluster.filter((o) => !o._id.equals(t._id)).map((o) => o._id);
    await t.save({ timestamps: false });
  }

  console.log(`Seeded ${Object.keys(users).length} users and ${created.length} tickets.`);
  console.log('Login emails:', USERS.map((u) => `${u.email} (${u.role})`).join(', '));
  console.log('Password: the SEED_PASSWORD value from your .env');
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());
