const { Router } = require('express');
const { requireAuth, requirePermission } = require('../middleware/auth');
const ctrl = require('../controllers/ml.controller');

const router = Router();

router.use(requireAuth, requirePermission('analytics.view'));
router.get('/model-history', ctrl.modelHistory);

module.exports = router;
