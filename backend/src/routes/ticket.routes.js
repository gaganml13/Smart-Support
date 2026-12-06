const { Router } = require('express');
const { requireAuth, requirePermission } = require('../middleware/auth');
const ctrl = require('../controllers/ticket.controller');
const validate = require('../middleware/validate');
const rules = require('../validators');
const access = require('../services/access.service');
const ApiError = require('../utils/ApiError');
const Ticket = require('../models/Ticket');

const router = Router();

router.use(requireAuth, requirePermission('tickets.view_all', 'tickets.view_team'));

// Every :id route checks the ticket is one the user may see (their teams' tickets, or all)
router.param('id', async (req, _res, next, id) => {
  if (!access.validObjectId(id)) return next(); // validation answers with 400
  const ticket = await Ticket.findById(id).select('team assignedTo').lean();
  if (!ticket) return next(ApiError.notFound('Ticket not found'));
  if (!(await access.canSeeTicket(req.user, ticket))) return next(ApiError.forbidden('This ticket belongs to another team'));
  next();
});

const reply = requirePermission('tickets.reply');

// Static paths must come before /:id
router.get('/', validate(rules.tickets.list), ctrl.list);
router.get('/summary', ctrl.summary);
router.get('/sla-risk', ctrl.slaRisk);
router.get('/queue-counts', validate(rules.tickets.queueCounts), ctrl.queueCounts);
router.get('/:id', validate(rules.tickets.byId), ctrl.getOne);
router.patch('/:id', requirePermission('tickets.reply', 'tickets.assign'), validate(rules.tickets.update), ctrl.update);
router.post('/:id/correct-category', reply, validate(rules.tickets.correctCategory), ctrl.correctCategory);
router.post('/:id/approve', requirePermission('tickets.approve'), validate(rules.tickets.approve), ctrl.approve); // send AI draft (optionally edited)
router.post('/:id/reject', requirePermission('tickets.approve'), validate(rules.tickets.escalate), ctrl.reject); // reject draft -> escalate
router.post('/:id/escalate', reply, validate(rules.tickets.escalate), ctrl.escalate); // hand off to tier 2
router.post('/:id/reply', reply, validate(rules.tickets.reply), ctrl.reply); // agent-written reply

module.exports = router;
