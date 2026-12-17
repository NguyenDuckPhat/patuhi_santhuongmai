const express = require('express');
const router = express.Router();

const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const productRoutes = require('./product.routes');
const categoryRoutes = require('./category.routes');
const favoriteRoutes = require('./favorite.routes');
const chatRoutes = require('./chat.routes');
const reportRoutes = require('./report.routes');
const adminRoutes = require('./admin.routes');
const orderRoutes = require('./order.routes');
const promotionRoutes = require('./promotion.routes');
const notificationRoutes = require('./notification.routes');
const membershipRoutes = require('./membership.routes');
const paymentRoutes = require('./payment.routes');
const aiRoutes = require('./ai.routes');
const serviceController = require('../../controllers/paymentController');

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/products', productRoutes);
router.use('/categories', categoryRoutes);
router.use('/favorites', favoriteRoutes);
router.use('/chat', chatRoutes);
router.use('/reports', reportRoutes);
router.use('/admin', adminRoutes);
router.use('/orders', orderRoutes);
router.use('/promotions', promotionRoutes);
router.use('/notifications', notificationRoutes);
router.use('/membership', membershipRoutes);
router.use('/payments', paymentRoutes);
router.use('/ai', aiRoutes);
router.get('/services', serviceController.getServices);

// Thông tin API & Healthcheck
router.get('/health', (req, res) => {
  res.status(200).json({
    status: 'online',
    timestamp: new Date().toISOString(),
    service: 'Patuhi Marketplace API'
  });
});

module.exports = router;
