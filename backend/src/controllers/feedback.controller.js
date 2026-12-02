const ApiError = require('../utils/ApiError');
const { isEmail, isNonEmptyString } = require('../utils/validators');
const { createFeedbackTicket } = require('../services/ticket.service');

// POST /api/feedback (public)  { name, email, subject, message }
async function submit(req, res) {
  const { name, email, subject, message } = req.body || {};

  const errors = {};
  if (!isNonEmptyString(name, 120)) errors.name = 'Name is required (max 120 chars)';
  if (!isEmail(email)) errors.email = 'A valid email is required';
  if (!isNonEmptyString(subject, 300)) errors.subject = 'Subject is required (max 300 chars)';
  if (!isNonEmptyString(message, 5000)) errors.message = 'Message is required (max 5000 chars)';
  if (Object.keys(errors).length) throw ApiError.badRequest('Validation failed', errors);

  const ticket = await createFeedbackTicket({
    name: name.trim(),
    email: email.trim(),
    subject: subject.trim(),
    message: message.trim(),
  });

  // Return only what the customer needs, not internal fields
  res.status(201).json({
    ticketNumber: ticket.ticketNumber,
    message: 'Thanks! Your feedback has been received.',
  });
}

module.exports = { submit };
