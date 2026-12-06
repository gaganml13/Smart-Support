const { Router } = require('express');

const router = Router();

router.get('/health', (_req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));
router.use('/auth', require('./auth.routes'));
router.use('/tickets', require('./ticket.routes'));
router.use('/feedback', require('./feedback.routes'));
router.use('/alerts', require('./alert.routes'));
router.use('/analytics', require('./analytics.routes'));
router.use('/reports', require('./report.routes'));
router.use('/ml', require('./ml.routes'));
router.use('/invites', require('./invite.routes'));
router.use('/users', require('./user.routes'));
router.use('/teams', require('./team.routes'));
router.use('/roles', require('./role.routes'));
router.use('/settings', require('./settings.routes'));
router.use('/kb', require('./kb.routes'));
router.use('/me', require('./me.routes'));

module.exports = router;
