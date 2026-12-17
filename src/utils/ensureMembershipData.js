const DEFAULT_PLANS = [
  { code: 'free', name: 'FREE', price: 0, cycle_days: 30, listing_quota: 30, active_listing_limit: 15, boost_quota: 0, vip_quota: 0, vip_days: 0, seller_badge: 'Thường', advanced_stats: false, private_store: false, is_enabled: true, display_order: 0 },
  { code: 'pro', name: 'PRO', price: 99000, cycle_days: 30, listing_quota: 100, active_listing_limit: 50, boost_quota: 20, vip_quota: 3, vip_days: 3, seller_badge: 'PRO', advanced_stats: true, private_store: true, is_enabled: true, display_order: 1 },
  { code: 'vip', name: 'VIP', price: 199000, cycle_days: 30, listing_quota: 300, active_listing_limit: 150, boost_quota: 50, vip_quota: 10, vip_days: 3, seller_badge: 'VIP', advanced_stats: true, private_store: true, is_enabled: true, display_order: 2 }
];

const DEFAULT_SERVICES = [
  { code: 'extra_listing', name: 'Mua thêm 1 lượt đăng', service_type: 'extra_listing', price: 5000, quantity: 1, duration_days: 0, is_enabled: true, display_order: 0 },
  { code: 'boost_once', name: 'Đẩy tin 1 lần', service_type: 'boost', price: 5000, quantity: 1, duration_days: 0, is_enabled: true, display_order: 1 },
  { code: 'vip_1d', name: 'Tin VIP 1 ngày', service_type: 'vip', price: 10000, quantity: 1, duration_days: 1, is_enabled: true, display_order: 2 },
  { code: 'vip_3d', name: 'Tin VIP 3 ngày', service_type: 'vip', price: 25000, quantity: 1, duration_days: 3, is_enabled: true, display_order: 3 },
  { code: 'vip_7d', name: 'Tin VIP 7 ngày', service_type: 'vip', price: 50000, quantity: 1, duration_days: 7, is_enabled: true, display_order: 4 },
  { code: 'vip_30d', name: 'Tin VIP 30 ngày', service_type: 'vip', price: 150000, quantity: 1, duration_days: 30, is_enabled: true, display_order: 5 }
];

module.exports = async sequelize => {
  const { MembershipPlan, ServicePackage } = require('../models')(sequelize);
  for (const plan of DEFAULT_PLANS) await MembershipPlan.findOrCreate({ where: { code: plan.code }, defaults: plan });
  for (const service of DEFAULT_SERVICES) await ServicePackage.findOrCreate({ where: { code: service.code }, defaults: service });
};

module.exports.DEFAULT_PLANS = DEFAULT_PLANS;
module.exports.DEFAULT_SERVICES = DEFAULT_SERVICES;
