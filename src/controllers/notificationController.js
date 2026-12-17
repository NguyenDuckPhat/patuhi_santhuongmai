const { getSequelize } = require('../config/database');
const initModels = require('../models');
const { emitNotificationsUpdated } = require('../utils/notifications');

const getModels = () => initModels(getSequelize());

const listNotifications = async (req, res, next) => {
  try {
    const page = Number(req.query.page ?? 1);
    const limit = 10;
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger((page - 1) * limit)) {
      return res.status(400).json({ success: false, message: 'Trang thông báo không hợp lệ.' });
    }

    const { Notification, User, Product, Comment } = getModels();
    const where = { recipient_id: req.user.id };
    const [{ count, rows }, unreadCount] = await Promise.all([
      Notification.findAndCountAll({
        where,
        include: [
          { model: User, as: 'actor', attributes: ['id', 'username', 'full_name', 'avatar'] },
          { model: Product, as: 'product', attributes: ['id', 'title'] },
          { model: Comment, as: 'comment', attributes: ['id', 'content', 'rating', 'parent_id'] }
        ],
        order: [['id', 'DESC']],
        limit,
        offset: (page - 1) * limit
      }),
      Notification.count({ where: { ...where, read_at: null } })
    ]);

    return res.json({ success: true, data: {
      notifications: rows, unreadCount, total: count, page, totalPages: Math.ceil(count / limit)
    } });
  } catch (error) {
    next(error);
  }
};

const getUnreadCount = async (req, res, next) => {
  try {
    const { Notification } = getModels();
    const unreadCount = await Notification.count({ where: { recipient_id: req.user.id, read_at: null } });
    return res.json({ success: true, data: { unreadCount } });
  } catch (error) {
    next(error);
  }
};

const markAsRead = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ success: false, message: 'ID thông báo không hợp lệ.' });
    }

    const { Notification } = getModels();
    const where = { id, recipient_id: req.user.id };
    const notification = await Notification.findOne({ where, attributes: ['id'] });
    if (!notification) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy thông báo.' });
    }
    const [changed] = await Notification.update({ read_at: new Date() }, { where: { ...where, read_at: null } });
    if (changed) emitNotificationsUpdated(req, req.user.id);
    return res.json({ success: true, message: 'Đã đọc thông báo.' });
  } catch (error) {
    next(error);
  }
};

const markAllAsRead = async (req, res, next) => {
  try {
    const { Notification } = getModels();
    const [changed] = await Notification.update({ read_at: new Date() }, {
      where: { recipient_id: req.user.id, read_at: null }
    });
    if (changed) emitNotificationsUpdated(req, req.user.id);
    return res.json({ success: true, message: 'Đã đọc tất cả thông báo.' });
  } catch (error) {
    next(error);
  }
};

module.exports = { listNotifications, getUnreadCount, markAsRead, markAllAsRead };
