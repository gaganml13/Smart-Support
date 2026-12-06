const { Router } = require('express');
const { requireAuth, requirePermission } = require('../middleware/auth');
const ctrl = require('../controllers/admin.controller');
const validate = require('../middleware/validate');
const rules = require('../validators');

const router = Router();
router.use(requireAuth);

router.get('/', requirePermission('users.manage', 'settings.manage'), ctrl.listRoles);
router.post('/', requirePermission('users.manage'), validate(rules.roles.create), ctrl.createRole);
router.patch('/:id', requirePermission('users.manage'), validate(rules.roles.update), ctrl.updateRole);
router.delete('/:id', requirePermission('users.manage'), validate(rules.roles.byId), ctrl.deleteRole);

module.exports = router;
