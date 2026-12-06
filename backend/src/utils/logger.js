// Tiny scoped logger: "2026-12-01T10:00:00.000Z INFO  [email-reader] message {meta}"
const fmt = (meta) => (meta && Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '');
const line = (level, scope, msg, meta) =>
  `${new Date().toISOString()} ${level.padEnd(5)} [${scope}] ${msg}${fmt(meta)}`;

module.exports = (scope) => ({
  info: (msg, meta) => console.log(line('INFO', scope, msg, meta)),
  warn: (msg, meta) => console.warn(line('WARN', scope, msg, meta)),
  error: (msg, meta) => console.error(line('ERROR', scope, msg, meta)),
});
