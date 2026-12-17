const express = require('express');
const router = express.Router();
const membership = require('../../controllers/membershipController');
const { authenticate, authorize } = require('../../middlewares/auth');

router.get('/plans', membership.getPlans);
router.get('/me', authenticate, authorize('member', 'admin'), membership.getMine);
router.get('/quotas', authenticate, authorize('member', 'admin'), membership.getMine);
router.post('/purchase', authenticate, authorize('member', 'admin'), membership.purchasePlan);
router.post('/listings/restore', authenticate, authorize('member', 'admin'), membership.restoreListings);
router.get('/usage', authenticate, authorize('member', 'admin'), membership.getUsageHistory);

module.exports = router;
