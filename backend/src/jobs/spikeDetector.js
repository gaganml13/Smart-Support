// Spike detector: every 15 minutes, cluster the last hour's tickets by meaning and raise an
// Alert when one cluster is large (SPIKE_THRESHOLD, default 10), e.g. a payment outage.
//   1. fetch tickets created in the last 60 minutes
//   2. embed them (ML /embed), group tickets whose cosine similarity to a cluster centre is > 0.8
//   3. for each big cluster: update the open alert for the same cluster, or create a new one
//   4. email the leads about new alerts (and alerts whose severity went up)
const cron = require('node-cron');
const Ticket = require('../models/Ticket');
const Alert = require('../models/Alert');
const routing = require('../services/routing.service');
const settings = require('../services/settings.service');
const ml = require('../services/mlClient');
const { sendInternal } = require('../services/emailSender');
const { spike } = require('../config/env');
const { OPEN_ALERT_STATUSES, ALERT_SEVERITIES } = require('../utils/constants');
const { escapeHtml } = require('../utils/emailTemplate');
const log = require('../utils/logger')('spike-detector');

const SCHEDULE = '*/15 * * * *';
const WINDOW_MINUTES = 60;
const SIMILARITY = 0.8;
const MAX_TICKETS = 1000; // per run; newest first
const EMBED_BATCH = 256; // ML /embed limit
const TEXT_MAX = 600; // chars per ticket sent for embedding

let task = null;
let running = false;

// ---------------------------------------------------------------- vectors

const dot = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

function normalise(v) {
  const len = Math.sqrt(dot(v, v)) || 1;
  return v.map((x) => x / len);
}

function centroidOf(vectors) {
  const sum = new Array(vectors[0].length).fill(0);
  for (const v of vectors) for (let i = 0; i < v.length; i++) sum[i] += v[i];
  return normalise(sum);
}

async function embedAll(texts) {
  const out = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH) {
    out.push(...(await ml.embed(texts.slice(i, i + EMBED_BATCH))));
  }
  return out;
}

/**
 * Group vectors (unit length) so every member has similarity > threshold to the group's
 * centre ticket. Greedy: the ticket with the most close neighbours founds the first group,
 * its unassigned neighbours join it, repeat. Unlike plain connected components this can't
 * chain unrelated tickets together through a series of near neighbours.
 * @returns {number[][]} groups of indexes, largest first
 */
function cluster(vectors, threshold = SIMILARITY) {
  const n = vectors.length;
  const neighbours = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (dot(vectors[i], vectors[j]) > threshold) {
        neighbours[i].push(j);
        neighbours[j].push(i);
      }
    }
  }

  const assigned = new Array(n).fill(false);
  const order = [...Array(n).keys()].sort((a, b) => neighbours[b].length - neighbours[a].length);
  const groups = [];
  for (const centre of order) {
    if (assigned[centre]) continue;
    const group = [centre, ...neighbours[centre].filter((j) => !assigned[j])];
    group.forEach((j) => (assigned[j] = true));
    groups.push(group);
  }
  return groups.sort((a, b) => b.length - a.length);
}

// ---------------------------------------------------------------- naming

const STOP_WORDS = new Set(
  ('the and for are but not you your with this that have has had was were can could would should will what when where which who how why from into our their they its about any all just only also very there here been being does did get got please help hello thanks thank regards dear team support issue problem today since still again keep keeps any one my me i im it is to of in on a an at be as or so if do no we us').split(' ')
);

const tokens = (text) =>
  (String(text).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => w.length > 2 && !STOP_WORDS.has(w));

/**
 * Most common phrases across the cluster: ML keywords plus two-word phrases from the text,
 * counted once per ticket. Prefers two-word phrases on ties ("payment failed" over "payment").
 */
function topKeywords(tickets, limit = 3) {
  const df = new Map();
  for (const t of tickets) {
    const phrases = new Set((t.keywordsHighlighted || []).map((k) => String(k).toLowerCase().trim()).filter(Boolean));
    const words = tokens(`${t.subject} ${t.body}`);
    words.forEach((w) => phrases.add(w));
    for (let i = 0; i + 1 < words.length; i++) phrases.add(`${words[i]} ${words[i + 1]}`);
    for (const p of phrases) df.set(p, (df.get(p) || 0) + 1);
  }
  const ranked = [...df.entries()].sort(
    (a, b) => b[1] - a[1] || b[0].split(' ').length - a[0].split(' ').length || a[0].localeCompare(b[0])
  );
  // Drop single words already covered by a chosen phrase
  const chosen = [];
  for (const [phrase] of ranked) {
    if (chosen.some((c) => c.split(' ').includes(phrase) || phrase.split(' ').every((w) => c.includes(w)))) continue;
    chosen.push(phrase);
    if (chosen.length === limit) break;
  }
  return chosen;
}

const titleFor = (count, keyword) => `Spike: ${count} '${keyword}' tickets in last hour`;

// medium at the threshold, high at 2x, critical at 3x (or when a critical ticket is in it)
function severityFor(count, tickets) {
  const ratio = count / settings.current().spikeThreshold;
  let level = ratio >= 3 ? 'critical' : ratio >= 2 ? 'high' : 'medium';
  if (tickets.some((t) => t.priority === 'critical')) level = 'critical';
  return level;
}

const maxSeverity = (a, b) => (ALERT_SEVERITIES.indexOf(a) >= ALERT_SEVERITIES.indexOf(b) ? a : b);

// ---------------------------------------------------------------- alerts

// Same cluster = shares a ticket with the open alert, or its centre is within the similarity threshold
function findOpenAlert(openAlerts, ticketIds, centroid) {
  const ids = new Set(ticketIds.map(String));
  return (
    openAlerts.find((a) => a.ticketIds.some((id) => ids.has(String(id)))) ||
    openAlerts.find((a) => a.centroid?.length === centroid.length && dot(a.centroid, centroid) > SIMILARITY)
  );
}

// The team most of the cluster's tickets belong to (its leads are told about the spike)
function dominantTeam(tickets) {
  const counts = new Map();
  for (const t of tickets) if (t.team) counts.set(String(t.team), (counts.get(String(t.team)) || 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : undefined;
}

async function emailLeads(alert, samples, { escalated = false } = {}) {
  const to = await routing.alertRecipients(alert.team);
  if (!to.length) {
    log.warn('Alert not emailed: no team leads, alert managers or SUPPORT_TEAM_EMAIL', { alert: String(alert._id) });
    return;
  }
  const link = `${spike.dashboardUrl}/alerts/${alert._id}`;
  const sampleRows = samples
    .slice(0, 3)
    .map(
      (t) => `<li style="margin:0 0 10px;"><strong>${escapeHtml(t.ticketNumber)}</strong> &middot; ${escapeHtml(t.subject)}<br>
        <span style="color:#464555;">${escapeHtml(String(t.body || '').slice(0, 160))}${String(t.body || '').length > 160 ? '&hellip;' : ''}</span></li>`
    )
    .join('');
  const html = `
    <p style="margin:0 0 12px;font-size:17px;font-weight:600;">${escapeHtml(alert.title)}</p>
    <p style="margin:0 0 16px;">${escapeHtml(
      escalated ? `This spike is growing and is now ${alert.severity} severity.` : 'A cluster of similar tickets was detected.'
    )}
      <strong>${alert.lastWindowCount}</strong> in the last hour, <strong>${alert.count}</strong> in total.
      Severity: <strong>${escapeHtml(alert.severity)}</strong>.</p>
    <p style="margin:0 0 8px;color:#464555;">Sample tickets:</p>
    <ul style="margin:0 0 20px;padding-left:20px;">${sampleRows}</ul>
    <p style="margin:0;"><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 18px;background:#3525cd;color:#ffffff;border-radius:8px;text-decoration:none;font-weight:600;">Open alert in dashboard</a></p>`;
  try {
    await sendInternal(to, `[${alert.severity.toUpperCase()}] ${alert.title}`, html);
  } catch (err) {
    log.error('Alert email failed', { alert: String(alert._id), error: err.message });
  }
}

// ---------------------------------------------------------------- run

/**
 * One detection run. Returns a summary, or null if skipped (already running / ML down).
 */
async function detectSpikes({ now = new Date() } = {}) {
  if (running) {
    log.warn('Previous run still in progress; skipping');
    return null;
  }
  running = true;
  const started = Date.now();
  const summary = { tickets: 0, clusters: 0, created: 0, updated: 0 };

  try {
    const since = new Date(now.getTime() - WINDOW_MINUTES * 60 * 1000);
    const tickets = await Ticket.find({ createdAt: { $gte: since, $lte: now } })
      .sort({ createdAt: -1 })
      .limit(MAX_TICKETS)
      .select('ticketNumber subject body keywordsHighlighted priority createdAt team')
      .lean();
    summary.tickets = tickets.length;
    const threshold = settings.current().spikeThreshold; // Settings > Automation
    if (tickets.length < threshold) return summary; // can't be a spike; skip the ML call

    let vectors;
    try {
      vectors = (await embedAll(tickets.map((t) => `${t.subject}\n${t.body}`.slice(0, TEXT_MAX)))).map(normalise);
    } catch (err) {
      log.warn('Skipping run: embeddings unavailable', { error: err.message });
      return null;
    }

    const groups = cluster(vectors).filter((g) => g.length >= threshold);
    summary.clusters = groups.length;
    if (!groups.length) return summary;

    const openAlerts = await Alert.find({ status: { $in: OPEN_ALERT_STATUSES } }).select('+centroid');

    for (const group of groups) {
      const members = group.map((i) => tickets[i]);
      const ids = members.map((t) => t._id);
      const centroid = centroidOf(group.map((i) => vectors[i]));
      const keywords = topKeywords(members);
      const keyword = keywords[0] || 'similar';
      const severity = severityFor(members.length, members);
      // Samples closest to the cluster centre read as the most typical
      const samples = group
        .map((i) => ({ t: tickets[i], score: dot(vectors[i], centroid) }))
        .sort((a, b) => b.score - a.score)
        .map((s) => s.t);

      const existing = findOpenAlert(openAlerts, ids, centroid);
      if (existing) {
        const before = existing.severity;
        const known = new Set(existing.ticketIds.map(String));
        existing.ticketIds.push(...ids.filter((id) => !known.has(String(id))));
        existing.count = existing.ticketIds.length;
        existing.lastWindowCount = members.length;
        existing.lastSeenAt = now;
        existing.title = titleFor(members.length, existing.clusterKeyword);
        existing.severity = maxSeverity(before, severity);
        existing.team ??= dominantTeam(members);
        existing.centroid = centroid;
        await existing.save();
        summary.updated += 1;
        log.info('Alert updated', { alert: String(existing._id), title: existing.title, count: existing.count });
        if (existing.severity !== before) await emailLeads(existing, samples, { escalated: true });
      } else {
        const alert = await Alert.create({
          title: titleFor(members.length, keyword),
          clusterKeyword: keyword,
          keywords,
          ticketIds: ids,
          count: ids.length,
          lastWindowCount: members.length,
          severity,
          team: dominantTeam(members),
          firstSeenAt: members.reduce((min, t) => (t.createdAt < min ? t.createdAt : min), now),
          lastSeenAt: now,
          centroid,
        });
        openAlerts.push(alert);
        summary.created += 1;
        log.info('Alert created', { alert: String(alert._id), title: alert.title, severity });
        await emailLeads(alert, samples);
      }
    }
    return summary;
  } catch (err) {
    log.error('Spike detection failed', { error: err.message });
    return null;
  } finally {
    running = false;
    log.info('Run finished', { ...summary, ms: Date.now() - started });
  }
}

function startSpikeDetector() {
  if (!spike.enabled) {
    log.info('Spike detector disabled (SPIKE_DETECTOR_ENABLED=false)');
    return;
  }
  task = cron.schedule(SCHEDULE, () => detectSpikes(), { name: 'spike-detector', noOverlap: true });
  log.info(`Spike detector started: every 15 min, threshold ${settings.current().spikeThreshold} tickets/hour`);
}

function stopSpikeDetector() {
  if (task) {
    task.stop();
    task = null;
  }
}

module.exports = { startSpikeDetector, stopSpikeDetector, detectSpikes, cluster, topKeywords };
