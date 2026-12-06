// Demo data for a reviewer: staff users in teams, ~700 tickets over the last 10 weeks with a
// believable mix and trend, one past spike, agent corrections, and weekly/monthly PDF reports.
//
//   npm run seed:demo -- --yes                 wipe users, teams, tickets, alerts, reports, then seed
//   npm run seed:demo -- --yes --tickets 800   600-800 tickets (default 700)
//   npm run seed:demo -- --yes --no-ml         don't call the ML service even if it is running
//   npm run seed:demo -- --yes --no-reports    skip the report PDFs
//
// With the ML service up, every ticket's text goes through the real classifier (the category it
// returns is what the ticket gets, or the agent-corrected one); otherwise the stored category is
// used. Confidence and outcomes are scripted so the mix is realistic either way.
// Settings, roles and the knowledge base are left alone. Data is the same on every run.
const fs = require('fs');
const path = require('path');
const { seedPassword, reports: reportsCfg } = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const User = require('../src/models/User');
const Team = require('../src/models/Team');
const Ticket = require('../src/models/Ticket');
const Alert = require('../src/models/Alert');
const Report = require('../src/models/Report');
const Invite = require('../src/models/Invite');
const Counter = require('../src/models/Counter');
const { ensureAccessData, roleByName } = require('../src/services/access.service');
const kb = require('../src/services/knowledgeBase');
const ml = require('../src/services/mlClient');
const { toCategory } = require('../src/services/pipeline');
const { generateReport } = require('../src/services/report.service');
const { firstName } = require('../src/services/knowledgeBase');
const { computeSlaDueAt } = require('../src/utils/sla');
const D = require('./demoData');

const flag = (n) => process.argv.includes(`--${n}`);
const value = (n) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const WEEKS = 10;
const SPIKE_WEEK = 5; // the 6th bar of the 10-week charts, counting from the oldest
const SPIKE_SIZE = 28;

// ---------------------------------------------------------------- helpers

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(2026);
const between = (a, b) => a + rand() * (b - a);
const pick = (list) => list[Math.floor(rand() * list.length)];
const chance = (p) => rand() < p;
const weighted = (entries) => {
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [value_, w] of entries) if ((r -= w) <= 0) return value_;
  return entries.at(-1)[0];
};
const fill = (text) =>
  text
    .replace(/\{n\}/g, () => String(Math.floor(between(40000, 99999))))
    .replace(/\{amt\}/g, () => `$${Math.floor(between(9, 400))}.00`)
    .replace(/\{plan\}/g, () => pick(D.PLANS))
    .replace(/\{day\}/g, () => pick(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']))
    .replace(/\{app\}/g, () => pick(D.AREAS));

// ---------------------------------------------------------------- the story

// Share of each category by week (0 = oldest .. 1 = newest): Billing climbs, Technical eases
function categoryWeights(p) {
  return [
    ['billing', 0.16 + 0.18 * p],
    ['refund', 0.06 + 0.04 * p],
    ['technical', 0.32 - 0.1 * p],
    ['account', 0.17],
    ['shipping', 0.12 - 0.03 * p],
    ['feature_request', 0.06],
    ['general', 0.09 - 0.02 * p],
  ];
}

const AUTO_CHANCE = { billing: 0.68, account: 0.68, shipping: 0.72, general: 0.42, feature_request: 0.15, refund: 0.06, technical: 0.06 };
const ESCALATE_CHANCE = { technical: 0.58, refund: 0.4, general: 0.36, account: 0.36, billing: 0.32, shipping: 0.28, feature_request: 0.15 };
const NEGATIVE = { billing: 0.45, refund: 0.65, technical: 0.5, account: 0.4, shipping: 0.45, feature_request: 0.08, general: 0.1 };
const POSITIVE = { feature_request: 0.35, general: 0.4 };

function pickOutcome(category) {
  if (chance(0.045)) return 'escalated'; // critical incidents are always escalated
  if (chance(AUTO_CHANCE[category])) return 'auto';
  return chance(ESCALATE_CHANCE[category]) ? 'escalated' : 'approved';
}

function pickPriority(outcome, forcedCritical) {
  if (forcedCritical) return 'critical';
  const table = {
    auto: [['low', 0.35], ['medium', 0.55], ['high', 0.1]],
    approved: [['low', 0.2], ['medium', 0.55], ['high', 0.25]],
    escalated: [['medium', 0.3], ['high', 0.55], ['low', 0.15]],
  };
  return weighted(table[outcome]);
}

function pickSentiment(category) {
  const neg = NEGATIVE[category];
  const pos = POSITIVE[category] ?? 0.08;
  const r = rand();
  return r < neg ? 'negative' : r < neg + pos ? 'positive' : 'neutral';
}

// Weekdays and office hours are busier
function timeIn(start, end) {
  for (let i = 0; i < 40; i++) {
    const t = new Date(between(start.getTime(), end.getTime()));
    const weekend = [0, 6].includes(t.getDay());
    const h = t.getHours();
    const hourWeight = h >= 9 && h < 18 ? 1 : h >= 7 && h < 22 ? 0.35 : 0.08;
    if (rand() < hourWeight * (weekend ? 0.2 : 1)) return t;
  }
  return new Date(between(start.getTime(), end.getTime()));
}

function makeCustomers(n) {
  const seen = new Set();
  const list = [];
  while (list.length < n) {
    const first = pick(D.FIRST);
    const last = pick(D.LAST);
    const email = `${first}.${last}@${pick(D.DOMAINS)}`.toLowerCase();
    if (seen.has(email)) continue;
    seen.add(email);
    list.push({ name: `${first} ${last}`, email });
  }
  return list;
}

// ---------------------------------------------------------------- build

async function seed() {
  if (!seedPassword || seedPassword.length < 8) throw new Error('Set SEED_PASSWORD (min 8 chars) in backend/.env first');
  const total = Math.min(800, Math.max(600, parseInt(value('tickets'), 10) || 700));
  const now = new Date();

  if (!flag('yes')) {
    console.log('This replaces the demo data. It DELETES all users, invites, teams, tickets, alerts and reports');
    console.log('(and their PDFs) in the database from MONGO_URI, then creates new ones.');
    console.log('Roles, settings and the knowledge base are kept. Run again with --yes to continue:');
    console.log('  npm run seed:demo -- --yes');
    process.exitCode = 1;
    return;
  }

  await connectDB();
  let mlUp = false;
  if (!flag('no-ml')) {
    try {
      mlUp = (await ml.health()).classifier_loaded !== false;
    } catch {
      mlUp = false;
    }
  }
  console.log(mlUp ? 'ML service is up: tickets are classified by the real model' : 'ML service not used: tickets keep their stored category');

  // ---- wipe
  const oldPdfs = (await Report.find().select('pdfPath').lean()).map((r) => r.pdfPath).filter(Boolean);
  await Promise.all([User.deleteMany({}), Invite.deleteMany({}), Team.deleteMany({}), Ticket.deleteMany({}), Alert.deleteMany({}), Report.deleteMany({}), Counter.deleteMany({})]);
  for (const f of oldPdfs) fs.rmSync(path.join(reportsCfg.dir, path.basename(f)), { force: true });
  await ensureAccessData(); // roles, default teams
  await kb.migrateJson();
  await kb.refresh();

  // ---- staff and teams
  const staffSpec = [
    ['Morgan Hale', 'morgan.hale', 'Manager', 'manager'],
    ['Marcus Reid', 'marcus.reid', 'Team Lead', 'billingLead'],
    ['Priya Nair', 'priya.nair', 'Agent', 'billingAgent'],
    ['Kenji Tanaka', 'kenji.tanaka', 'Agent', 'techAgent'],
    ['Amara Okafor', 'amara.okafor', 'Agent', 'accountsAgent'],
  ];
  const staff = {};
  for (const [name, handle, roleName, key] of staffSpec) {
    const user = new User({ name, email: `${handle}@supportiq.local`, roleId: (await roleByName(roleName))._id });
    await user.setPassword(seedPassword);
    staff[key] = await user.save();
  }
  const teams = Object.fromEntries((await Team.find()).map((t) => [t.name, t]));
  const setTeam = (name, fields) => Team.updateOne({ _id: teams[name]._id }, { $set: fields });
  await setTeam('Billing', { leadIds: [staff.billingLead._id], memberIds: [staff.billingAgent._id], notifyEmail: 'billing-team@supportiq.local' });
  await setTeam('Technical', { leadIds: [staff.manager._id], memberIds: [staff.techAgent._id] });
  await setTeam('Accounts', { leadIds: [staff.manager._id], memberIds: [staff.accountsAgent._id] });
  await setTeam('General', { leadIds: [staff.manager._id], memberIds: [] });
  const teamFor = (category) => Object.values(teams).find((t) => t.categories.includes(category)) || teams.General;
  const agentFor = (team) => ({ Billing: staff.billingAgent, Technical: staff.techAgent, Accounts: staff.accountsAgent }[team.name] || staff.manager);
  const leadFor = (team) => ({ Billing: staff.billingLead }[team.name] || staff.manager);

  // ---- ticket specs, week by week
  const customers = makeCustomers(260);
  const weekShare = [0.085, 0.088, 0.092, 0.095, 0.1, 0.108, 0.1, 0.105, 0.112, 0.115];
  const nonSpike = total - SPIKE_SIZE;
  const specs = [];
  for (let w = 0; w < WEEKS; w++) {
    const start = new Date(now.getTime() - (WEEKS - w) * 7 * DAY);
    const end = new Date(now.getTime() - (WEEKS - w - 1) * 7 * DAY - (w === WEEKS - 1 ? 10 * MIN : 0));
    const count = w === WEEKS - 1 ? nonSpike - specs.length : Math.round(nonSpike * weekShare[w]); // last week absorbs rounding
    for (let i = 0; i < count; i++) {
      const category = weighted(categoryWeights(w / (WEEKS - 1)));
      specs.push({ week: w, createdAt: timeIn(start, end), category, outcome: pickOutcome(category), template: pick(D.TEMPLATES[category]) });
    }
  }
  // The spike: one Tuesday late morning in the spike week, one failure told many times
  const spikeStart = new Date(now.getTime() - (WEEKS - SPIKE_WEEK) * 7 * DAY);
  spikeStart.setDate(spikeStart.getDate() + ((2 - spikeStart.getDay() + 7) % 7));
  spikeStart.setHours(10, 5, 0, 0);
  for (let i = 0; i < SPIKE_SIZE; i++) {
    const [subject, body] = pick(D.SPIKE);
    specs.push({
      week: SPIKE_WEEK,
      createdAt: new Date(spikeStart.getTime() + (i / SPIKE_SIZE) * 70 * MIN + between(0, 2 * MIN)),
      category: 'billing',
      outcome: 'spike',
      template: [subject, body, ['payment failed', 'card', 'checkout']],
    });
  }
  specs.sort((a, b) => a.createdAt - b.createdAt);

  // ---- real classifier on the text
  const textOf = (s) => `${s.template[0]}\n${fill(s.template[1])}`;
  specs.forEach((s) => (s.body = fill(s.template[1])));
  if (mlUp) {
    let next = 0;
    const worker = async () => {
      while (next < specs.length) {
        const s = specs[next++];
        if (s.outcome === 'spike') continue;
        try {
          const c = await ml.classify(`${s.template[0]}\n${s.body}`);
          s.mlCategory = toCategory(c.category);
          s.mlLabel = c.category;
        } catch {
          /* keep the stored category */
        }
      }
    };
    await Promise.all(Array.from({ length: 8 }, worker));
  }

  // ---- build documents
  const docs = [];
  const stats = { auto: 0, approved: 0, escalated: 0, corrected: 0, breached: 0, open: 0 };
  const correctionBudget = Math.round(total * 0.07);
  const confusable = { billing: 'refund', refund: 'billing', technical: 'account', account: 'technical', shipping: 'general', general: 'feature_request', feature_request: 'general' };
  const spikeDocs = [];

  for (const [index, s] of specs.entries()) {
    const customer = pick(customers);
    const createdAt = s.createdAt;
    const spike = s.outcome === 'spike';
    const age = now - createdAt;
    const intended = s.category;

    // Final category and (for human-reviewed tickets) an agent correction
    let category = intended;
    let originalCategory;
    let mlLabel = D.ML_LABEL[intended];
    const reviewedByHuman = s.outcome !== 'auto';
    if (!spike) {
      if (s.mlCategory && s.mlCategory !== intended) {
        if (reviewedByHuman && stats.corrected < correctionBudget && chance(0.7)) {
          originalCategory = s.mlCategory;
          mlLabel = s.mlLabel;
        } else {
          category = s.mlCategory; // the model's answer stands
          mlLabel = s.mlLabel;
        }
      } else if (!s.mlCategory && reviewedByHuman && stats.corrected < correctionBudget && chance(0.075)) {
        originalCategory = confusable[intended];
        mlLabel = D.ML_LABEL[originalCategory];
      }
    }
    const team = teamFor(category);

    // Outcome -> status and times
    let status;
    let priority;
    let confidence;
    let firstResponseAt;
    let resolvedAt;
    let escalatedAt;
    let reviewAction;
    let reviewedBy;
    let assignedTo;
    let replySent;
    let sender = 'ai';
    const out = s.outcome;

    if (out === 'auto') {
      status = 'auto_resolved';
      priority = pickPriority('auto');
      confidence = between(0.86, 0.99);
      firstResponseAt = resolvedAt = new Date(createdAt.getTime() + between(20, 180) * 1000);
      stats.auto++;
    } else if (out === 'spike') {
      status = 'resolved';
      priority = chance(0.25) ? 'critical' : 'high';
      confidence = between(0.88, 0.97);
      firstResponseAt = resolvedAt = new Date(spikeStart.getTime() + between(95, 140) * MIN); // one bulk reply from the Billing lead
      reviewAction = 'manual_reply';
      reviewedBy = staff.billingLead._id;
      assignedTo = staff.billingLead._id;
      sender = 'agent';
      stats.approved++;
    } else if (out === 'approved') {
      priority = pickPriority('approved');
      confidence = between(0.62, 0.92);
      const delay = chance(0.68) ? between(5, 60) * MIN : chance(0.75) ? between(1, 6) * HOUR : between(6, 30) * HOUR;
      assignedTo = agentFor(team)._id;
      if (age < 2 * DAY && chance(0.55)) {
        status = 'pending_approval';
        stats.open++;
      } else {
        status = 'resolved';
        firstResponseAt = resolvedAt = new Date(createdAt.getTime() + delay);
        reviewAction = weighted([['approved', 0.74], ['edited', 0.21], ['manual_reply', 0.05]]);
        reviewedBy = assignedTo;
        sender = 'agent';
      }
      stats.approved++;
    } else {
      const critical = chance(0.18);
      priority = pickPriority('escalated', critical);
      confidence = critical ? between(0.5, 0.95) : between(0.35, 0.68);
      escalatedAt = new Date(createdAt.getTime() + between(4, 9) * 1000);
      const lead = leadFor(team);
      if (age < 4 * DAY || chance(0.07)) {
        status = 'escalated';
        assignedTo = agentFor(team)._id;
        stats.open++;
      } else {
        status = 'resolved';
        firstResponseAt = new Date(createdAt.getTime() + between(0.5, 7) * HOUR);
        resolvedAt = new Date(firstResponseAt.getTime() + between(1, 38) * HOUR);
        reviewAction = 'manual_reply';
        reviewedBy = lead._id;
        assignedTo = lead._id;
        sender = 'agent';
      }
      stats.escalated++;
    }

    const first = firstName(customer.name);
    const answer = D.ANSWERS[category];
    const draft = out === 'escalated' ? undefined : `Hi ${first},\n\nThank you for contacting us.\n\n${answer}\n\nIf you have any other questions, just reply to this email.\n\nBest regards,\nSupportIQ Support`;
    if (resolvedAt) {
      replySent = reviewAction === 'edited' ? `${draft}\n\nP.S. I have also noted this on your account.` : out === 'escalated' ? `Hi ${first},\n\nI have taken over your case. ${answer}\n\nBest regards,\n${leadFor(team).name}` : draft;
    }

    const slaDueAt = computeSlaDueAt(priority, createdAt);
    if (resolvedAt && resolvedAt > slaDueAt) stats.breached++;

    const conversation = [{ from: 'customer', body: s.body, sentAt: createdAt }];
    if (assignedTo) {
      const assignee = [staff.manager, staff.billingLead, staff.billingAgent, staff.techAgent, staff.accountsAgent].find((u) => String(u._id) === String(assignedTo));
      conversation.push({ from: 'system', body: `Assigned to ${firstName(assignee.name)} (${team.name}) by ${out === 'spike' ? 'Marcus' : 'AI'}`, sentAt: new Date(createdAt.getTime() + 8000) });
    }
    if (replySent) conversation.push({ from: sender, body: replySent, sentAt: firstResponseAt });

    const doc = {
      ticketNumber: `TKT-${1001 + index}`,
      source: chance(0.22) ? 'feedback' : 'email',
      customerName: customer.name,
      customerEmail: customer.email,
      subject: s.template[0],
      body: s.body,
      language: 'en',
      category,
      priority,
      sentiment: out === 'spike' ? 'negative' : pickSentiment(category),
      confidence: Math.round(confidence * 100) / 100,
      keywordsHighlighted: s.template[2],
      status,
      team: team._id,
      assignedTo,
      replyDraft: draft,
      replySent,
      slaDueAt,
      firstResponseAt,
      escalatedAt,
      resolvedAt,
      conversation,
      automation: {
        state: 'done',
        startedAt: new Date(createdAt.getTime() + 1000),
        finishedAt: new Date(createdAt.getTime() + between(3, 9) * 1000),
        mlCategory: mlLabel,
        route: out === 'auto' ? 'auto_reply' : out === 'escalated' ? 'escalate' : 'review',
        reason: out === 'auto' ? `Confidence ${Math.round(confidence * 100)}%, auto-reply on for "${category}"` : out === 'escalated' ? (priority === 'critical' ? 'Critical priority' : `Confidence ${Math.round(confidence * 100)}% is below the review threshold (60%)`) : `Confidence ${Math.round(confidence * 100)}%; auto-reply is off for "${category}"`,
        draftSource: draft ? 'kb' : undefined,
        reviewAction,
        reviewedBy,
        reviewedAt: resolvedAt,
      },
      createdAt,
      updatedAt: resolvedAt || createdAt,
    };
    if (doc.source === 'email') doc.messageId = `<demo-${index}@mail.demo.example>`;
    if (originalCategory) {
      doc.agentCorrection = { originalCategory, correctedCategory: category, correctedBy: assignedTo || staff.billingAgent._id, correctedAt: new Date(createdAt.getTime() + 20 * MIN) };
      stats.corrected++;
    }
    if (spike) spikeDocs.push(doc);
    docs.push(doc);
  }

  for (let i = 0; i < docs.length; i += 200) await Ticket.insertMany(docs.slice(i, i + 200), { timestamps: false });
  await Counter.updateOne({ _id: 'ticketNumber' }, { $set: { seq: docs.length } }, { upsert: true });

  // ---- the past spike as a resolved alert
  const spikeTickets = await Ticket.find({ ticketNumber: { $in: spikeDocs.map((d) => d.ticketNumber) } }).select('_id createdAt').lean();
  const times = spikeTickets.map((t) => t.createdAt.getTime());
  const lastSeen = new Date(Math.max(...times));
  await new Alert({
    title: `Spike: ${spikeTickets.length} 'payment' tickets in last hour`,
    clusterKeyword: 'payment',
    keywords: ['payment', 'failed', 'card', 'checkout'],
    ticketIds: spikeTickets.map((t) => t._id),
    count: spikeTickets.length,
    lastWindowCount: spikeTickets.length,
    severity: 'critical',
    status: 'resolved',
    team: teams.Billing._id,
    firstSeenAt: new Date(Math.min(...times)),
    lastSeenAt: lastSeen,
    statusChangedBy: staff.billingLead._id,
    statusChangedAt: new Date(lastSeen.getTime() + 2 * HOUR),
    createdAt: new Date(Math.min(...times) + 15 * MIN),
    updatedAt: new Date(lastSeen.getTime() + 2 * HOUR),
  }).save({ timestamps: false });

  // ---- past reports (real analytics + PDFs), dated when they would have been sent
  let reports = 0;
  if (!flag('no-reports')) {
    const jobs = [];
    for (let k = 0; k < WEEKS - 1; k++) jobs.push({ type: 'weekly', at: new Date(now.getTime() - 7 * k * DAY) });
    jobs.push({ type: 'monthly', at: new Date(now.getFullYear(), now.getMonth(), 1) }, { type: 'monthly', at: new Date(now.getFullYear(), now.getMonth() - 1, 1) });
    for (const j of jobs) {
      const r = await generateReport({ type: j.type, now: j.at });
      const sentAt = new Date(r.periodEnd.getTime() + 9 * HOUR + 1); // Monday / 1st at 09:00
      await Report.collection.updateOne({ _id: r._id }, { $set: { createdAt: sentAt, updatedAt: sentAt, emailedTo: [staff.manager.email], emailedAt: sentAt } });
      reports++;
    }
  }

  const pct = (n) => `${Math.round((n / docs.length) * 100)}%`;
  console.log(`\nSeeded ${staffSpec.length} users, ${Object.keys(teams).length} teams, ${docs.length} tickets, 1 past spike (${SPIKE_SIZE} tickets), ${reports} reports.`);
  console.log(`Outcomes: auto-resolved ${pct(stats.auto)}, reviewed by an agent ${pct(stats.approved)}, escalated ${pct(stats.escalated)} (${stats.open} still open)`);
  console.log(`Agent corrections: ${stats.corrected}   SLA breaches: ${stats.breached}`);
  console.log('Weekly volume:', Array.from({ length: WEEKS }, (_, w) => specs.filter((s) => s.week === w).length).join(', '));
  console.log('Logins (password = SEED_PASSWORD):');
  for (const [name, handle, roleName] of staffSpec) console.log(`  ${handle}@supportiq.local   ${roleName.padEnd(10)} ${name}`);
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err.stack || err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB().catch(() => {});
    process.exit(); // background timers (settings/KB caches) would otherwise keep the process alive
  });
