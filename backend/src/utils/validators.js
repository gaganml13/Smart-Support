const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isEmail = (v) => typeof v === 'string' && EMAIL_RE.test(v.trim());
const isNonEmptyString = (v, max = Infinity) =>
  typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max;

// Escape user input before using it in a RegExp
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = { isEmail, isNonEmptyString, escapeRegex };
