const express = require('express');
const router = express.Router();
const adminController = require('../../controllers/adminController');
const promotionController = require('../../controllers/promotionController');
const membershipController = require('../../controllers/membershipController');
const paymentController = require('../../controllers/paymentController');
const { authenticate, authorize } = require('../../middlewares/auth');
const recaptchaSettingsController = require('../../controllers/recaptchaSettingsController');

// Toàn bộ route admin yêu cầu đăng nhập và có role admin
router.use(authenticate, authorize('admin'));
router.get('/settings/recaptcha', recaptchaSettingsController.getSettings);
router.patch('/settings/recaptcha', recaptchaSettingsController.updateSettings);

// 1. Thống kê tổng quan (Dashboard)
router.get('/dashboard/stats', adminController.getDashboardStats);
router.get('/dashboard/product-status', adminController.getProductStatusStats);

// 2. Duyệt tin đăng
router.get('/products', adminController.getProductsForAdmin);
router.patch('/products/:id/review', adminController.reviewProduct);

// 3. Quản lý người dùng
router.get('/users', adminController.getUsers);
router.get('/users/:id/profile', adminController.getUserProfile);
router.patch('/users/:id/status', adminController.toggleUserStatus);
router.put('/users/:id/role', adminController.changeUserRole);

// 4. Quản lý danh mục
router.post('/categories', adminController.createCategory);
router.put('/categories/:id', adminController.updateCategory);
router.delete('/categories/:id', adminController.deleteCategory);

// 5. Xử lý báo cáo vi phạm
router.get('/reports', adminController.getReports);
router.patch('/reports/:id/process', adminController.processReport);

// 6. Duyệt và quản lý bình luận
router.get('/comments', adminController.getCommentsForAdmin);
router.patch('/comments/:id/review', adminController.reviewComment);
router.delete('/comments/:id', adminController.deleteComment);

// 7. Quản lý yêu cầu quảng bá và gói dịch vụ
router.get('/promotions', promotionController.getPurchasesForAdmin);
router.patch('/promotions/:id/review', promotionController.reviewPurchase);
router.get('/membership/plans', membershipController.getAdminPlans);
router.patch('/membership/plans/:id', membershipController.saveAdminPlan);
router.get('/membership/overview', membershipController.getAdminOverview);
router.get('/membership/services', paymentController.getAdminServices);
router.patch('/membership/services/:id', paymentController.updateAdminService);
router.patch('/users/:id/quotas', paymentController.adjustAdminQuota);
router.get('/payments', paymentController.getAdminPayments);
router.get('/quota-usage', paymentController.getAdminUsage);

module.exports = router;
