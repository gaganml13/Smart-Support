const { Router } = require('express');
const ctrl = require('../controllers/feedback.controller');

const router = Router();

// Public: no auth
router.post('/', ctrl.submit);

module.exports = router;
