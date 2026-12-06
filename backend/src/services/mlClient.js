// HTTP client for the Python ML service (ml-service/app.py).
// Every function throws MlServiceError on failure, with a `code` callers can branch on
// (e.g. send the ticket to a human when the service is down) instead of crashing.
const axios = require('axios');
const { ml } = require('../config/env');
const log = require('../utils/logger')('ml-client');

class MlServiceError extends Error {
  /**
   * @param {string} message
   * @param {{code: 'ML_UNAVAILABLE'|'ML_TIMEOUT'|'ML_BAD_REQUEST'|'ML_ERROR'|'ML_BAD_RESPONSE', status?: number}} info
   */
  constructor(message, { code, status } = {}) {
    super(message);
    this.name = 'MlServiceError';
    this.code = code;
    this.status = status; // HTTP status from the ML service, when it answered
  }
}

const http = axios.create({ baseURL: ml.url, timeout: ml.timeoutMs });

// FastAPI errors look like {detail: "..."} or {detail: [{loc, msg}, ...]}
function detailOf(data) {
  const detail = data?.detail;
  if (Array.isArray(detail)) return detail.map((d) => `${(d.loc || []).join('.')}: ${d.msg}`).join('; ');
  return typeof detail === 'string' ? detail : '';
}

function toMlError(err, path) {
  if (err instanceof MlServiceError) return err;
  if (err.response) {
    const { status, data } = err.response;
    const code = status === 503 ? 'ML_UNAVAILABLE' : status < 500 ? 'ML_BAD_REQUEST' : 'ML_ERROR';
    return new MlServiceError(`ML ${path} returned ${status}: ${detailOf(data) || err.message}`, { code, status });
  }
  if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
    return new MlServiceError(`ML ${path} timed out`, { code: 'ML_TIMEOUT' });
  }
  // ECONNREFUSED, ENOTFOUND, ECONNRESET...: service not running or unreachable
  return new MlServiceError(`ML service unreachable at ${ml.url} (${err.code || err.message})`, {
    code: 'ML_UNAVAILABLE',
  });
}

async function request(method, path, body, timeout) {
  const started = Date.now();
  try {
    const { data } = await http.request({ method, url: path, data: body, ...(timeout && { timeout }) });
    return data;
  } catch (err) {
    const mlErr = toMlError(err, path);
    log.warn('request failed', { path, code: mlErr.code, status: mlErr.status, ms: Date.now() - started });
    throw mlErr;
  }
}

function badInput(message) {
  return new MlServiceError(message, { code: 'ML_BAD_REQUEST' });
}

function badResponse(path) {
  return new MlServiceError(`ML ${path} returned an unexpected response`, { code: 'ML_BAD_RESPONSE' });
}

/**
 * Classify ticket text.
 * @param {string} text  e.g. `${subject}\n${body}`
 * @returns {Promise<{category: string, confidence: number, priority: 'low'|'medium'|'high'|'critical',
 *   sentiment: 'positive'|'neutral'|'negative', sentiment_score: number, keywords: string[],
 *   priority_reasons: string[], model_version: number}>}
 */
async function classify(text) {
  if (typeof text !== 'string' || !text.trim()) throw badInput('classify: text is required');
  const data = await request('post', '/classify', { text });
  if (typeof data?.category !== 'string' || typeof data?.confidence !== 'number') throw badResponse('/classify');
  return data;
}

/**
 * Sentence embeddings (all-MiniLM-L6-v2, 384 numbers each, unit length).
 * @param {string[]} texts  1-256 texts
 * @returns {Promise<number[][]>} one vector per text, same order
 */
async function embed(texts) {
  if (!Array.isArray(texts) || !texts.length) throw badInput('embed: texts must be a non-empty array');
  const data = await request('post', '/embed', { texts: texts.map(String) }, ml.embedTimeoutMs);
  if (!Array.isArray(data?.embeddings) || data.embeddings.length !== texts.length) throw badResponse('/embed');
  return data.embeddings;
}

/**
 * Most similar candidates to `text`, best first.
 * @param {string} text
 * @param {Array<{id?: string, _id?: any, text: string}>} candidates  e.g. past tickets
 * @param {number} [topK=3]
 * @returns {Promise<Array<{id: string, score: number}>>}  score = cosine similarity (-1..1)
 */
async function similar(text, candidates, topK = 3) {
  if (typeof text !== 'string' || !text.trim()) throw badInput('similar: text is required');
  if (!Array.isArray(candidates)) throw badInput('similar: candidates must be an array');
  if (!candidates.length) return [];
  const payload = candidates.map((c) => ({ id: String(c.id ?? c._id), text: String(c.text ?? '') }));
  const data = await request('post', '/similar', { text, candidates: payload, top_k: topK }, ml.embedTimeoutMs);
  if (!Array.isArray(data?.results)) throw badResponse('/similar');
  return data.results;
}

/** @returns {Promise<{status: 'ok'|'degraded', classifier_loaded: boolean, embedder_loaded: boolean, model_version: number|null}>} */
async function health() {
  return request('get', '/health', undefined, 2000);
}

/**
 * Retrain with agent corrections. The ML service keeps the new model only if it is more accurate.
 * @param {Array<{text: string, category: string}>} corrections
 * @returns {Promise<{accepted: boolean, version: number, accuracy: number, previous_accuracy: number,
 *   n_corrections: number, n_skipped: number}>}
 */
async function retrain(corrections) {
  if (!Array.isArray(corrections) || !corrections.length) throw badInput('retrain: corrections must be a non-empty array');
  const data = await request('post', '/retrain', { corrections }, ml.retrainTimeoutMs);
  if (typeof data?.accepted !== 'boolean' || typeof data?.accuracy !== 'number') throw badResponse('/retrain');
  return data;
}

/** @returns {Promise<{current_version: number|null, versions: object[], runs: object[]}>} */
async function modelHistory() {
  const data = await request('get', '/model-history');
  if (!Array.isArray(data?.versions)) throw badResponse('/model-history');
  return data;
}

module.exports = { classify, embed, similar, health, retrain, modelHistory, MlServiceError };
