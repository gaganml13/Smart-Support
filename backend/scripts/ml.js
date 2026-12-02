// Manual ML service checks (start ml-service first). Usage:
//   npm run ml -- health
//   npm run ml -- classify "I was charged twice, refund me ASAP"
//   npm run ml -- embed "first text" "second text"
//   npm run ml -- similar "can't log in" "password reset not arriving" "where is my parcel" "login error"
const { classify, embed, similar, health } = require('../src/services/mlClient');
const { ml } = require('../src/config/env');

const [command, ...args] = process.argv.slice(2);
const show = (value) => console.log(JSON.stringify(value, null, 2));

const commands = {
  async health() {
    show(await health());
  },

  async classify(...words) {
    const text = words.join(' ');
    if (!text) throw new Error('Usage: npm run ml -- classify "ticket text"');
    show(await classify(text));
  },

  async embed(...texts) {
    if (!texts.length) throw new Error('Usage: npm run ml -- embed "text one" "text two"');
    const vectors = await embed(texts);
    vectors.forEach((v, i) => console.log(`${i}: ${v.length} dims [${v.slice(0, 4).map((n) => n.toFixed(3)).join(', ')}, ...]`));
  },

  async similar(text, ...others) {
    if (!text || !others.length) throw new Error('Usage: npm run ml -- similar "query" "candidate 1" "candidate 2" ...');
    const candidates = others.map((t, i) => ({ id: `c${i + 1}`, text: t }));
    const results = await similar(text, candidates);
    results.forEach((r) => console.log(`${r.score.toFixed(3)}  ${r.id}  ${candidates.find((c) => c.id === r.id).text}`));
  },
};

(async () => {
  const run = commands[command];
  if (!run) {
    console.log('Commands: health | classify "<text>" | embed "<text>" ... | similar "<query>" "<candidate>" ...');
    process.exitCode = 1;
    return;
  }
  try {
    console.log(`ML service: ${ml.url}`);
    await run(...args);
  } catch (err) {
    console.error(`Failed [${err.code || 'error'}]: ${err.message}`);
    process.exitCode = 1;
  }
})();
