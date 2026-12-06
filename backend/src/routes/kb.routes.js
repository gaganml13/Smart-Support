const { Router } = require('express');
const { requireAuth, requirePermission } = require('../middleware/auth');
const ctrl = require('../controllers/admin.controller');
const validate = require('../middleware/validate');
const rules = require('../validators');

const router = Router();
router.use(requireAuth, requirePermission('settings.manage'));

router.get('/', validate(rules.kb.list), ctrl.listKb);
router.post('/', validate(rules.kb.create), ctrl.createKb);
router.patch('/:id', validate(rules.kb.update), ctrl.updateKb);
router.delete('/:id', validate(rules.kb.byId), ctrl.deleteKb);

module.exports = router;
