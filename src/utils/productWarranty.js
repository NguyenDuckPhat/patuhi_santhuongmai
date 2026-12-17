const parseProductWarranty = (body, current = {}) => {
  const fields = ['has_warranty', 'warranty_duration', 'warranty_policy'];
  if (!fields.some(field => body[field] !== undefined)) return {};
  const flag = body.has_warranty ?? current.has_warranty ?? false;
  if (![true, false, 'true', 'false'].includes(flag)) {
    throw Object.assign(new Error('Trạng thái bảo hành phải là có hoặc không.'), { status: 400, field: 'has_warranty' });
  }
  const enabled = flag === true || flag === 'true';
  if (!enabled) return { has_warranty: false, warranty_duration: null, warranty_policy: null };
  const result = { has_warranty: true };
  for (const [field, max, label] of [
    ['warranty_duration', 100, 'Thời hạn bảo hành'],
    ['warranty_policy', 1000, 'Điều kiện bảo hành']
  ]) {
    const value = body[field] === undefined ? current[field] : body[field];
    if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
      throw Object.assign(new Error(`${label} cần được nhập và không quá ${max} ký tự.`), { status: 400, field });
    }
    result[field] = value.trim();
  }
  return result;
};

module.exports = parseProductWarranty;
