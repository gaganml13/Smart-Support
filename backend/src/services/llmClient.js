// Minimal text-generation client for Gemini or Groq (provider picked in config/env.js).
// Throws on any failure; callers fall back to the plain knowledge-base answer.
const axios = require('axios');
const { llm } = require('../config/env');
const log = require('../utils/logger')('llm');

const isEnabled = () => Boolean(llm.provider && llm.apiKey);

async function callGemini({ system, prompt, maxTokens }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(llm.model)}:generateContent`;
  const { data } = await axios.post(
    url,
    {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: maxTokens },
    },
    { headers: { 'x-goog-api-key': llm.apiKey }, timeout: llm.timeoutMs }
  );
  const candidate = data?.candidates?.[0];
  const text = (candidate?.content?.parts || []).map((p) => p.text || '').join('');
  if (!text.trim()) throw new Error(`Gemini returned no text (finishReason: ${candidate?.finishReason || 'none'})`);
  return text;
}

async function callGroq({ system, prompt, maxTokens }) {
  const { data } = await axios.post(
    'https://api.groq.com/openai/v1/chat/completions',
    {
      model: llm.model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: prompt },
      ],
      temperature: 0.2,
      max_tokens: maxTokens,
    },
    { headers: { Authorization: `Bearer ${llm.apiKey}` }, timeout: llm.timeoutMs }
  );
  const text = data?.choices?.[0]?.message?.content || '';
  if (!text.trim()) throw new Error('Groq returned no text');
  return text;
}

/**
 * @param {{system: string, prompt: string, maxTokens?: number}} opts
 * @returns {Promise<string>}
 */
async function generate({ system, prompt, maxTokens = 1024 }) {
  if (!isEnabled()) throw new Error('No LLM configured');
  const started = Date.now();
  try {
    const call = llm.provider === 'gemini' ? callGemini : callGroq;
    return await call({ system, prompt, maxTokens });
  } catch (err) {
    // Never log the request (API key in headers); status + API message is enough
    const status = err.response?.status;
    const apiMsg = err.response?.data?.error?.message;
    const message = `${llm.provider} ${status ? `HTTP ${status}` : err.code || 'error'}: ${apiMsg || err.message}`;
    log.warn('LLM request failed', { provider: llm.provider, model: llm.model, ms: Date.now() - started, error: message });
    throw new Error(message);
  }
}

module.exports = { generate, isEnabled };
