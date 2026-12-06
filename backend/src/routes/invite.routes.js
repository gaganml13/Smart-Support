const { Router } = require('express');
const { requireAuth, requirePermission } = require('../middleware/auth');
const ctrl = require('../controllers/invite.controller');
const validate = require('../middleware/validate');
const rules = require('../validators');

const router = Router();
router.use(requireAuth, requirePermission('users.manage'));

router.post('/', validate(rules.invites.create), ctrl.create);
router.get('/', ctrl.list);
router.delete('/:id', validate(rules.invites.byId), ctrl.revoke);

module.exports = router;
