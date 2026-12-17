const express = require('express');
const { authenticate } = require('../../middlewares/auth');
const controller = require('../../controllers/notificationController');

const router = express.Router();
router.use(authenticate);
router.get('/', controller.listNotifications);
router.get('/unread-count', controller.getUnreadCount);
router.patch('/read-all', controller.markAllAsRead);
router.patch('/:id/read', controller.markAsRead);

module.exports = router;
