const { Router } = require('express');
const ctrl = require('../controllers/feedback.controller');
const validate = require('../middleware/validate');
const rules = require('../validators');
const { feedbackLimiter } = require('../middleware/rateLimit');

const router = Router();

// Public: no auth
router.post('/', feedbackLimiter, validate(rules.feedback.submit), ctrl.submit);

module.exports = router;
