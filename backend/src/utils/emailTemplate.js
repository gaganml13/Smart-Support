// Simple, email-client-safe HTML layout (tables + inline styles).
// Colours follow the SupportIQ "Modern Focus" design system.
const BRAND = '#3525cd';
const TEXT = '#191c1e';
const MUTED = '#464555';
const BORDER = '#e0e3e5';
const BG = '#f7f9fb';
const FONT = "Inter, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const escapeHtml = (s = '') =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// Plain text -> paragraphs, keeping single line breaks
const textToHtml = (text = '') =>
  text
    .trim()
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 16px;">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');

// Rough HTML -> text fallback for internal mails
const htmlToText = (html = '') =>
  html
    .replace(/<(br|\/p|\/div|\/tr|\/h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/**
 * @param {object} o
 * @param {string} o.bodyHtml   main content (already safe HTML)
 * @param {string} [o.preheader] hidden preview text in inbox lists
 * @param {string} [o.label]     small tag above the content, e.g. "Internal"
 * @param {string} [o.footerHtml] content of the grey footer box
 */
function renderEmail({ bodyHtml, preheader = '', label = '', footerHtml = '' }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>SupportIQ</title>
</head>
<body style="margin:0;padding:0;background:${BG};">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG};">
  <tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${BORDER};border-radius:12px;">
      <tr><td style="padding:20px 32px;border-bottom:1px solid ${BORDER};font-family:${FONT};">
        <span style="font-size:18px;font-weight:700;color:${BRAND};letter-spacing:-0.02em;">SupportIQ</span>
        ${label ? `<span style="margin-left:8px;padding:2px 8px;border-radius:999px;background:#e2dfff;color:${BRAND};font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.04em;">${escapeHtml(label)}</span>` : ''}
      </td></tr>
      <tr><td style="padding:28px 32px 12px;font-family:${FONT};font-size:15px;line-height:1.6;color:${TEXT};">
        ${bodyHtml}
      </td></tr>
      ${footerHtml ? `<tr><td style="padding:0 32px 28px;font-family:${FONT};">
        <div style="padding:12px 16px;background:${BG};border-radius:8px;font-size:13px;line-height:1.5;color:${MUTED};">${footerHtml}</div>
      </td></tr>` : ''}
    </table>
    <p style="margin:16px 0 0;font-family:${FONT};font-size:12px;color:${MUTED};">Sent by SupportIQ</p>
  </td></tr>
</table>
</body>
</html>`;
}

// Customer-facing reply
function renderReplyEmail({ body, ticketNumber }) {
  return renderEmail({
    preheader: body.slice(0, 120),
    bodyHtml: textToHtml(body),
    footerHtml: `Ticket reference: <strong style="color:${TEXT};">${escapeHtml(ticketNumber)}</strong><br>Just reply to this email to continue the conversation.`,
  });
}

// Internal team notification; html is trusted content built by our code
function renderInternalEmail({ html, subject }) {
  return renderEmail({ preheader: subject, label: 'Internal', bodyHtml: html });
}

module.exports = { renderEmail, renderReplyEmail, renderInternalEmail, escapeHtml, textToHtml, htmlToText };
