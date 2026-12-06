const { Router } = require('express');
const { requireAuth, requirePermission } = require('../middleware/auth');
const ctrl = require('../controllers/admin.controller');
const validate = require('../middleware/validate');
const rules = require('../validators');

const router = Router();
router.use(requireAuth);

// The list also feeds assignee pickers and the team editor
router.get('/', requirePermission('users.manage', 'settings.manage', 'tickets.assign'), ctrl.listUsers);
router.patch('/:id', requirePermission('users.manage'), validate(rules.users.update), ctrl.updateUser);

module.exports = router;
