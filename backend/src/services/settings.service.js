// Automation settings: values an admin changed in the UI (Settings collection) over the .env defaults.
// current() is synchronous and cached, so hooks and the pipeline can read it anywhere.
const Settings = require('../models/Settings');
const ApiError = require('../utils/ApiError');
const { pipeline, spike } = require('../config/env');
const { CATEGORIES, PRIORITIES, SLA_HOURS } = require('../utils/constants');

const defaults = () => ({
  autoThreshold: pipeline.autoThreshold,
  reviewThreshold: pipeline.reviewThreshold,
  // .env: AUTO_REPLY_ENABLED turns auto-reply on for the SIMPLE_CATEGORIES
  autoReply: Object.fromEntries(CATEGORIES.map((c) => [c, pipeline.autoReplyEnabled && pipeline.simpleCategories.includes(c)])),
  spikeThreshold: spike.threshold,
  slaHours: { ...SLA_HOURS },
});

let cache = defaults();

const plain = (m) => (m instanceof Map ? Object.fromEntries(m) : m || {});

function merge(doc) {
  const base = defaults();
  if (!doc) return base;
  return {
    autoThreshold: doc.autoThreshold ?? base.autoThreshold,
    reviewThreshold: doc.reviewThreshold ?? base.reviewThreshold,
    spikeThreshold: doc.spikeThreshold ?? base.spikeThreshold,
    autoReply: { ...base.autoReply, ...plain(doc.autoReply) },
    slaHours: { ...base.slaHours, ...plain(doc.slaHours) },
  };
}

/** Effective settings (cached copy; call load() at startup and after changes). */
const current = () => cache;

async function load() {
  cache = merge(await Settings.findOne({ key: 'global' }));
  return cache;
}

const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);

/** Validate a partial update and return the fields to store. */
function validate(patch) {
  const set = {};
  const bad = (msg) => {
    throw ApiError.badRequest(msg);
  };
  for (const key of ['autoThreshold', 'reviewThreshold']) {
    if (patch[key] === undefined) continue;
    if (!isNumber(patch[key]) || patch[key] < 0 || patch[key] > 1) bad(`${key} must be between 0 and 1`);
    set[key] = patch[key];
  }
  if (patch.spikeThreshold !== undefined) {
    if (!Number.isInteger(patch.spikeThreshold) || patch.spikeThreshold < 2 || patch.spikeThreshold > 1000) bad('spikeThreshold must be a whole number from 2 to 1000');
    set.spikeThreshold = patch.spikeThreshold;
  }
  if (patch.autoReply !== undefined) {
    for (const [c, on] of Object.entries(patch.autoReply || {})) {
      if (!CATEGORIES.includes(c) || typeof on !== 'boolean') bad(`autoReply must map categories (${CATEGORIES.join(', ')}) to true or false`);
      set[`autoReply.${c}`] = on;
    }
  }
  if (patch.slaHours !== undefined) {
    for (const [p, h] of Object.entries(patch.slaHours || {})) {
      if (!PRIORITIES.includes(p) || !isNumber(h) || h <= 0 || h > 24 * 30) bad(`slaHours must map priorities (${PRIORITIES.join(', ')}) to hours between 0 and 720`);
      set[`slaHours.${p}`] = h;
    }
  }
  return set;
}

async function update(patch) {
  const set = validate(patch || {});
  if (!Object.keys(set).length) throw ApiError.badRequest('Nothing to update');
  // Thresholds are checked together with the values that stay as they are
  const auto = set.autoThreshold ?? cache.autoThreshold;
  const review = set.reviewThreshold ?? cache.reviewThreshold;
  if (auto < review) throw ApiError.badRequest('The auto threshold must not be below the review threshold');
  await Settings.findOneAndUpdate({ key: 'global' }, { $set: set }, { upsert: true, new: true, setDefaultsOnInsert: true });
  return load();
}

/** Back to the .env defaults. */
async function reset() {
  await Settings.updateOne({ key: 'global' }, { $unset: { autoThreshold: 1, reviewThreshold: 1, spikeThreshold: 1, autoReply: 1, slaHours: 1 } });
  return load();
}

module.exports = { current, load, update, reset, defaults };
