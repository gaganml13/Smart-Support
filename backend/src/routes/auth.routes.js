const { Router } = require('express');
const ctrl = require('../controllers/auth.controller');
const validate = require('../middleware/validate');
const { registerLimiter, loginLimiter, googleLimiter } = require('../middleware/rateLimit');
const rules = require('../validators');

const router = Router();

router.get('/setup-status', ctrl.setupStatus);
router.post('/register', registerLimiter, validate(rules.auth.register), ctrl.register);
router.post('/login', loginLimiter, validate(rules.auth.login), ctrl.login);
router.post('/google', googleLimiter, validate(rules.auth.google), ctrl.google);
router.post('/refresh', ctrl.refresh);
router.post('/logout', ctrl.logout);

module.exports = router;
