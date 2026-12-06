const nodemailer = require('nodemailer');
const Ticket = require('../models/Ticket');
const { email } = require('../config/env');
const { renderReplyEmail, renderInternalEmail, htmlToText } = require('../utils/emailTemplate');
const log = require('../utils/logger')('email-sender');

let transporter;

function getTransporter() {
  if (!email.user || !email.password) {
    throw new Error('Email sending not configured: set EMAIL_USER and EMAIL_APP_PASSWORD in .env');
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: email.smtpHost,
      port: email.smtpPort,
      secure: email.smtpPort === 465, // 465 = TLS, 587 = STARTTLS
      auth: { user: email.user, pass: email.password },
    });
  }
  return transporter;
}

const fromAddress = () => ({ name: email.fromName, address: email.user });

// Check SMTP login without sending anything
async function verifySmtp() {
  await getTransporter().verify();
  log.info('SMTP connection verified', { host: email.smtpHost, user: email.user });
}

// "Re: [TKT-1001] Original subject", without stacking Re:/Fwd:/ticket tags
function replySubject(ticket) {
  const base =
    String(ticket.subject || '')
      .replace(/\[TKT-\d+\]/gi, ' ')
      .replace(/^\s*((re|fwd?|aw|sv|antw)\s*:\s*)+/i, '')
      .replace(/\s+/g, ' ')
      .trim() || '(no subject)';
  return `Re: [${ticket.ticketNumber}] ${base}`;
}

// Message-IDs on this ticket, oldest first, for In-Reply-To / References
function threadIds(ticket) {
  const ids = [ticket.messageId, ...ticket.conversation.map((m) => m.messageId)].filter(Boolean);
  return [...new Set(ids)];
}

/**
 * Send a reply to the ticket's customer and record it on the ticket.
 * @param {Ticket|string} ticket  Ticket document or id
 * @param {string} body           plain-text reply
 * @param {{sentBy?: 'agent'|'ai'}} [opts]
 * @returns {Promise<{messageId: string, ticket: Ticket}>}
 */
async function sendReply(ticket, body, { sentBy = 'agent' } = {}) {
  if (typeof body !== 'string' || !body.trim()) throw new Error('Reply body is required');
  const text = body.trim();

  const doc = ticket instanceof Ticket ? ticket : await Ticket.findById(ticket?._id || ticket);
  if (!doc) throw new Error('Ticket not found');

  const subject = replySubject(doc);
  const ids = threadIds(doc);
  const headers = { 'X-SupportIQ-Ticket': doc.ticketNumber };
  if (sentBy === 'ai') headers['Auto-Submitted'] = 'auto-replied'; // RFC 3834: stops auto-reply loops

  let info;
  try {
    info = await getTransporter().sendMail({
      from: fromAddress(),
      to: doc.customerEmail,
      subject,
      text: `${text}\n\n--\nTicket reference: ${doc.ticketNumber}\nReply to this email to continue the conversation.`,
      html: renderReplyEmail({ body: text, ticketNumber: doc.ticketNumber }),
      inReplyTo: ids.at(-1),
      references: ids.slice(-10),
      headers,
    });
  } catch (err) {
    log.error('Reply send failed', { ticket: doc.ticketNumber, to: doc.customerEmail, error: err.message });
    throw err;
  }

  log.info('Reply sent', {
    ticket: doc.ticketNumber,
    to: doc.customerEmail,
    subject,
    messageId: info.messageId,
    sentBy,
  });

  // Record on the ticket; firstResponseAt only set once
  const now = new Date();
  doc.replySent = text;
  if (!doc.firstResponseAt) doc.firstResponseAt = now;
  doc.conversation.push({ from: sentBy, body: text, sentAt: now, messageId: info.messageId });
  try {
    await doc.save();
  } catch (err) {
    // Email already went out; surface clearly so it can be reconciled
    log.error('Reply sent but ticket update failed', {
      ticket: doc.ticketNumber,
      messageId: info.messageId,
      error: err.message,
    });
    throw err;
  }

  return { messageId: info.messageId, ticket: doc };
}

/**
 * Team notification (alerts, escalations, reports).
 * @param {string|string[]} to
 * @param {string} subject
 * @param {string} html  trusted HTML fragment, wrapped in the email layout
 */
async function sendInternal(to, subject, html, { attachments } = {}) {
  if (!to || (Array.isArray(to) && !to.length)) throw new Error('Recipient is required');
  if (!subject) throw new Error('Subject is required');

  try {
    const info = await getTransporter().sendMail({
      from: fromAddress(),
      to,
      subject,
      html: renderInternalEmail({ html, subject }),
      text: htmlToText(html),
      attachments,
      headers: { 'Auto-Submitted': 'auto-generated' },
    });
    log.info('Internal email sent', { to, subject, messageId: info.messageId });
    return { messageId: info.messageId };
  } catch (err) {
    log.error('Internal email send failed', { to, subject, error: err.message });
    throw err;
  }
}

module.exports = { sendReply, sendInternal, verifySmtp, replySubject };
