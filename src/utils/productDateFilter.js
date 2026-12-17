const { Op } = require('sequelize');

// Ngày trên giao diện được tính theo giờ Việt Nam, không phụ thuộc múi giờ máy chủ.
const getProductDateWhere = ({ from_date: fromDate, to_date: toDate }) => {
  const parseDate = (value, label) => {
    if (value === undefined || value === '') return null;
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) {
      throw Object.assign(new Error(`${label} không hợp lệ. Vui lòng nhập ngày, tháng, năm đầy đủ.`), { status: 400 });
    }
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
      throw Object.assign(new Error(`${label} không tồn tại. Vui lòng kiểm tra lại.`), { status: 400 });
    }
    return new Date(date.getTime() - 7 * 60 * 60 * 1000);
  };

  const start = parseDate(fromDate, 'Ngày bắt đầu');
  const end = parseDate(toDate, 'Ngày kết thúc');
  if (start && end && start > end) {
    throw Object.assign(new Error('Ngày kết thúc phải từ ngày bắt đầu trở đi.'), { status: 400 });
  }
  if (!start && !end) return {};

  return { createdAt: {
    ...(start ? { [Op.gte]: start } : {}),
    ...(end ? { [Op.lt]: new Date(end.getTime() + 24 * 60 * 60 * 1000) } : {})
  } };
};

module.exports = { getProductDateWhere };
