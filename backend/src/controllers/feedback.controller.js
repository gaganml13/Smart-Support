const { createFeedbackTicket } = require('../services/ticket.service');

// POST /api/feedback (public)  { name, email, subject, message }; validated and trimmed by the route
async function submit(req, res) {
  const { name, email, subject, message } = req.body;
  const ticket = await createFeedbackTicket({ name, email, subject, message });

  // Return only what the customer needs, not internal fields
  res.status(201).json({
    ticketNumber: ticket.ticketNumber,
    message: 'Thanks! Your feedback has been received.',
  });
}

module.exports = { submit };
