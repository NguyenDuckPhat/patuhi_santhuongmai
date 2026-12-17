const parseProductSaleDetails = body => {
  const result = {};
  const invalid = (field, message) => {
    throw Object.assign(new Error(message), { status: 400, field });
  };
  for (const [field, max, label] of [
    ['defect_details', 1000, 'Lỗi và lịch sử sửa chữa'],
    ['accessories', 500, 'Phụ kiện đi kèm'],
    ['delivery_details', 500, 'Chi tiết giao nhận'],
    ['return_policy', 1000, 'Chính sách kiểm tra và đổi trả']
  ]) {
    const value = body[field];
    if (value === undefined) continue;
    if (value !== null && (typeof value !== 'string' || value.trim().length > max)) {
      invalid(field, `${label} phải là văn bản, tối đa ${max} ký tự.`);
    }
    result[field] = value?.trim() || null;
  }
  if (body.delivery_method !== undefined) {
    const value = body.delivery_method;
    if (![null, '', 'pickup', 'shipping', 'both'].includes(value)) {
      invalid('delivery_method', 'Vui lòng chọn hình thức giao nhận hợp lệ.');
    }
    result.delivery_method = value || null;
  }
  if (body.is_negotiable !== undefined) {
    if (![true, false, 'true', 'false'].includes(body.is_negotiable)) {
      invalid('is_negotiable', 'Trạng thái thương lượng phải là có hoặc không.');
    }
    result.is_negotiable = body.is_negotiable === true || body.is_negotiable === 'true';
  }
  return result;
};

module.exports = parseProductSaleDetails;
