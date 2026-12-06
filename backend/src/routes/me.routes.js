const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/rateLimit');
const ctrl = require('../controllers/admin.controller');
const validate = require('../middleware/validate');
const rules = require('../validators');

const router = Router();
router.use(requireAuth);

router.get('/', ctrl.me);
router.patch('/', validate(rules.me.update), ctrl.updateMe);
router.post('/password', loginLimiter, validate(rules.me.password), ctrl.password);

module.exports = router;
