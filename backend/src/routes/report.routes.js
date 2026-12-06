const { Router } = require('express');
const { requireAuth, requirePermission } = require('../middleware/auth');
const ctrl = require('../controllers/report.controller');
const validate = require('../middleware/validate');
const rules = require('../validators');

const router = Router();

router.use(requireAuth, requirePermission('reports.view'));
router.get('/', validate(rules.reports.list), ctrl.list);
router.post('/generate', validate(rules.reports.generate), ctrl.generate);
router.get('/:id/download', validate(rules.reports.byId), ctrl.download);

module.exports = router;
