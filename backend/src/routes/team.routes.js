const { Router } = require('express');
const { requireAuth, requirePermission } = require('../middleware/auth');
const ctrl = require('../controllers/admin.controller');
const validate = require('../middleware/validate');
const rules = require('../validators');

const router = Router();
router.use(requireAuth);

router.get('/', requirePermission('settings.manage', 'users.manage', 'tickets.assign'), ctrl.listTeams);
router.post('/', requirePermission('settings.manage'), validate(rules.teams.create), ctrl.createTeam);
router.patch('/:id', requirePermission('settings.manage'), validate(rules.teams.update), ctrl.updateTeam);

module.exports = router;
