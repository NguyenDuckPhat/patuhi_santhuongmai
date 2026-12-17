const express = require('express');
const router = express.Router();
const payment = require('../../controllers/paymentController');
const { authenticate, authorize } = require('../../middlewares/auth');

router.post('/webhook', payment.webhook);
router.post('/create', authenticate, authorize('member', 'admin'), payment.createPayment);
router.get('/history', authenticate, authorize('member', 'admin'), payment.getHistory);
router.post('/:id/sandbox-confirm', authenticate, authorize('member', 'admin'), payment.confirmSandboxPayment);

module.exports = router;
