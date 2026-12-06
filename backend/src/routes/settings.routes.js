const { Router } = require('express');
const { requireAuth, requirePermission } = require('../middleware/auth');
const ctrl = require('../controllers/admin.controller');
const validate = require('../middleware/validate');
const rules = require('../validators');

const router = Router();
router.use(requireAuth, requirePermission('settings.manage'));

router.get('/', ctrl.getSettings);
router.patch('/', validate(rules.settings.update), ctrl.updateSettings);
router.post('/reset', ctrl.resetSettings); // back to the .env defaults

module.exports = router;
