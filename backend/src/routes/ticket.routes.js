const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const ctrl = require('../controllers/ticket.controller');

const router = Router();

// All ticket routes need a logged-in user (any role)
router.use(requireAuth);

// Static paths must come before /:id
router.get('/', ctrl.list);
router.get('/summary', ctrl.summary);
router.get('/sla-risk', ctrl.slaRisk);
router.get('/:id', ctrl.getOne);
router.patch('/:id', ctrl.update);
router.post('/:id/correct-category', ctrl.correctCategory);

module.exports = router;
