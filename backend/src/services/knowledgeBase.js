// Knowledge base: FAQ answers per category, stored in MongoDB (Settings > Knowledge base).
// Lookups use an in-memory copy that is rebuilt at startup and after every edit.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const KbEntry = require('../models/KbEntry');
const Settings = require('../models/Settings');
const ApiError = require('../utils/ApiError');
const { escapeRegex } = require('../utils/validators');
const log = require('../utils/logger')('knowledge-base');

const LEGACY_JSON = path.join(__dirname, '..', '..', 'data', 'knowledgeBase.json');
const MIN_SCORE = 2; // at least one keyword hit, or several question words

const STOP_WORDS = new Set(
  'the and for are but not you your yours with this that have has had was were can could would should will what when where which who how why from into out our ours their them they its it\'s about any all just only also very there here been being does did doing get got please hello thanks thank'.split(' ')
);

let cache = {}; // category -> compiled entries

const words = (text) =>
  (String(text).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => w.length > 2 && !STOP_WORDS.has(w));

function compile(entries) {
  const data = {};
  for (const e of entries) {
    (data[e.category] ||= []).push({
      id: e.entryId,
      question: e.question,
      answer: e.answer.trim(),
      // Whole-word / whole-phrase match, so "late" doesn't hit "translate"
      keywordRes: (e.keywords || []).map((k) => ({
        phrase: String(k),
        re: new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegex(String(k).toLowerCase())}($|[^\\p{L}\\p{N}])`, 'u'),
      })),
      questionWords: new Set(words(e.question)),
    });
  }
  return data;
}

/** Rebuild the lookup copy from MongoDB. */
async function refresh() {
  cache = compile(await KbEntry.find({ isActive: true }).lean());
  return cache;
}

/** One-time import of data/knowledgeBase.json (category -> [{id, question, keywords, answer}]). */
async function migrateJson() {
  const flag = await Settings.findOne({ key: 'global' }).select('kbMigrated').lean();
  if (flag?.kbMigrated) return 0;
  let imported = 0;
  if (!(await KbEntry.estimatedDocumentCount()) && fs.existsSync(LEGACY_JSON)) {
    try {
      const raw = JSON.parse(fs.readFileSync(LEGACY_JSON, 'utf8'));
      const docs = [];
      for (const [category, entries] of Object.entries(raw)) {
        for (const e of Array.isArray(entries) ? entries : []) {
          if (e && typeof e.id === 'string' && typeof e.answer === 'string' && e.answer.trim()) {
            docs.push({ entryId: e.id, category, question: String(e.question || e.id), keywords: (e.keywords || []).map(String), answer: e.answer.trim() });
          }
        }
      }
      if (docs.length) imported = (await KbEntry.insertMany(docs, { ordered: false })).length;
      log.info('Imported knowledgeBase.json into MongoDB', { entries: imported });
    } catch (err) {
      log.error('Could not import knowledgeBase.json', { error: err.message });
      return 0; // try again next start
    }
  }
  await Settings.updateOne({ key: 'global' }, { $set: { kbMigrated: true } }, { upsert: true });
  return imported;
}

/**
 * Best FAQ entry for a ticket in the given category.
 * Score: +2 per keyword phrase found (+1 extra for multi-word phrases), +0.5 per shared question word.
 * @returns {{id: string, question: string, answer: string, score: number} | null}
 */
function findAnswer(category, text) {
  const entries = cache[category];
  if (!entries?.length || !text) return null;

  const lower = String(text).toLowerCase();
  const ticketWords = new Set(words(text));

  let best = null;
  for (const entry of entries) {
    let score = 0;
    for (const { phrase, re } of entry.keywordRes) {
      if (re.test(lower)) score += phrase.includes(' ') ? 3 : 2;
    }
    for (const w of entry.questionWords) if (ticketWords.has(w)) score += 0.5;
    if (!best || score > best.score) best = { entry, score };
  }

  if (!best || best.score < MIN_SCORE) return null;
  const { id, question, answer } = best.entry;
  return { id, question, answer, score: best.score };
}

// ---------------------------------------------------------------- editing (Settings > Knowledge base)

const clean = ({ category, question, keywords, answer, isActive }) => ({
  ...(category !== undefined && { category }),
  ...(question !== undefined && { question: question.trim() }),
  ...(keywords !== undefined && { keywords: [...new Set(keywords.map((k) => k.trim().toLowerCase()).filter(Boolean))].slice(0, 30) }),
  ...(answer !== undefined && { answer: answer.trim() }),
  ...(isActive !== undefined && { isActive }),
});

const list = ({ category } = {}) => KbEntry.find(category ? { category } : {}).sort({ category: 1, createdAt: 1 });

async function create(fields) {
  const entry = await KbEntry.create({ ...clean(fields), entryId: `kb-${crypto.randomBytes(4).toString('hex')}` });
  await refresh();
  return entry;
}

async function update(id, fields) {
  const entry = await KbEntry.findByIdAndUpdate(id, { $set: clean(fields) }, { new: true, runValidators: true });
  if (!entry) throw ApiError.notFound('Knowledge base entry not found');
  await refresh();
  return entry;
}

async function remove(id) {
  const entry = await KbEntry.findByIdAndDelete(id);
  if (!entry) throw ApiError.notFound('Knowledge base entry not found');
  await refresh();
}

// "Marcus Vance" -> "Marcus"; ignores email-address-like or odd display names
function firstName(name) {
  const first = String(name || '').trim().split(/\s+/)[0] || '';
  return /^[\p{L}][\p{L}'.-]{0,39}$/u.test(first) ? first : '';
}

// Plain reply built from a KB answer: used as-is when no LLM is configured or it fails
function composeReply({ customerName, answer, signature }) {
  const name = firstName(customerName);
  return [
    name ? `Hi ${name},` : 'Hello,',
    'Thank you for contacting us.',
    answer.trim(),
    'If you have any other questions, just reply to this email.',
    `Best regards,\n${signature}`,
  ].join('\n\n');
}

module.exports = { findAnswer, composeReply, firstName, refresh, migrateJson, list, create, update, remove };
