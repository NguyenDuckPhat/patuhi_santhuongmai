const express = require('express');
const router = express.Router();
const promotionController = require('../../controllers/promotionController');
const { authenticate, authorize } = require('../../middlewares/auth');

router.get('/services', promotionController.getCatalog);
router.get('/banners', promotionController.getActiveBanners);
router.get('/mine', authenticate, promotionController.getMyPurchases);
router.post('/purchases', authenticate, authorize('member', 'admin'), promotionController.createPurchase);
router.post('/purchases/:id/confirm-payment', authenticate, authorize('member', 'admin'), promotionController.confirmPayment);

module.exports = router;
