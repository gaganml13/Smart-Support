const { Router } = require('express');
const { requireAuth, requirePermission } = require('../middleware/auth');
const ctrl = require('../controllers/analytics.controller');
const validate = require('../middleware/validate');
const rules = require('../validators');

const router = Router();

router.use(requireAuth, requirePermission('analytics.view'));
router.get('/', validate(rules.analytics.get), ctrl.get);

module.exports = router;
