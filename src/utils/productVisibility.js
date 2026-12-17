const { Op } = require('sequelize');

// Nội dung chưa duyệt chỉ được trả về cho chủ tin hoặc quản trị viên.
const getVisibleProductWhere = (user) => {
  if (user?.role === 'admin') return {};
  return {
    [Op.or]: [
      { status: ['approved', 'sold'], quota_hidden: false },
      ...(user ? [{ user_id: user.id }] : [])
    ]
  };
};

module.exports = { getVisibleProductWhere };
