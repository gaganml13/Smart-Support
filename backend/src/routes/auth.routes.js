const { Router } = require('express');
const { optionalAuth } = require('../middleware/auth');
const ctrl = require('../controllers/auth.controller');

const router = Router();

router.post('/register', optionalAuth, ctrl.register);
router.post('/login', ctrl.login);

module.exports = router;
