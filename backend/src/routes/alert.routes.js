const { Router } = require('express');
const { requireAuth, requirePermission } = require('../middleware/auth');
const ctrl = require('../controllers/alert.controller');
const validate = require('../middleware/validate');
const rules = require('../validators');
const access = require('../services/access.service');
const ApiError = require('../utils/ApiError');
const Alert = require('../models/Alert');

const router = Router();

router.use(requireAuth, requirePermission('tickets.view_all', 'tickets.view_team', 'alerts.manage'));

// People without alerts.manage / tickets.view_all only see alerts of their own teams
router.param('id', async (req, _res, next, id) => {
  if (!access.validObjectId(id)) return next();
  const scope = await access.alertScope(req.user);
  const alert = await Alert.findOne({ _id: id, ...scope }).select('_id').lean();
  if (!alert) return next(ApiError.notFound('Alert not found'));
  next();
});

router.get('/', validate(rules.alerts.list), ctrl.list);
router.get('/:id', validate(rules.alerts.byId), ctrl.getOne);
router.get('/:id/timeline', validate(rules.alerts.timeline), ctrl.timeline);
// Changing alert state or emailing every affected customer
router.patch('/:id', requirePermission('alerts.manage'), validate(rules.alerts.update), ctrl.update);
router.post('/:id/bulk-reply', requirePermission('alerts.manage'), validate(rules.alerts.bulkReply), ctrl.bulkReply);

module.exports = router;
