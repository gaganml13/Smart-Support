// Strips quoted replies and signatures from plain-text email bodies.
// Heuristic: cut at the first quote header or signature marker.

const QUOTE_HEADERS = [
  /^On\s.+wrote:\s*$/i, // Gmail / Apple Mail
  /^Am\s.+schrieb.*:\s*$/i, // German
  /^Le\s.+a\s+écrit\s*:\s*$/i, // French
  /^El\s.+escribió:\s*$/i, // Spanish
  /^-{2,}\s*Original Message\s*-{2,}/i, // Outlook (older)
  /^_{10,}\s*$/, // Outlook separator line
];

const SIGNATURE_MARKERS = [
  /^--\s*$/, // standard "-- " delimiter
  /^Sent from my\s/i,
  /^Sent from (Mail|Outlook|Yahoo Mail|Gmail)/i,
  /^Get Outlook for\s/i,
];

// Outlook style: "From: X" followed within 3 lines by "Sent:" or "Date:"
function isOutlookHeader(lines, i) {
  if (!/^\*?From:\s/i.test(lines[i])) return false;
  return lines.slice(i + 1, i + 4).some((l) => /^\*?(Sent|Date):\s/i.test(l));
}

function stripReply(text) {
  if (!text) return '';
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let cut = lines.length;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    // Gmail sometimes wraps "On ... wrote:" across two lines
    const joined = `${line} ${(lines[i + 1] || '').trim()}`;

    if (
      QUOTE_HEADERS.some((re) => re.test(line) || (/^(On|Am|Le|El)\s/.test(line) && re.test(joined))) ||
      SIGNATURE_MARKERS.some((re) => re.test(line)) ||
      isOutlookHeader(lines, i)
    ) {
      cut = i;
      break;
    }
  }

  const cleaned = lines
    .slice(0, cut)
    .filter((l) => !/^\s*>/.test(l)) // drop inline quoted lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // Never return empty if the original had content
  return cleaned || text.trim();
}

module.exports = { stripReply };
