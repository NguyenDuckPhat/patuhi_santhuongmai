const { Op } = require('sequelize');
const { getModels, getCurrentQuota, quotaSummary, countActiveListings, transactionOptions, usageLog } = require('../utils/membership');

const getPlans = async (req, res, next) => {
  try {
    const { MembershipPlan } = getModels();
    const plans = await MembershipPlan.findAll({ where: { is_enabled: true }, order: [['display_order', 'ASC'], ['id', 'ASC']] });
    res.json({ success: true, data: { plans } });
  } catch (error) { next(error); }
};

const getMine = async (req, res, next) => {
  try {
    const { UserQuota, Product } = getModels();
    const state = await getCurrentQuota(req.user.id);
    const active = await countActiveListings(Product, req.user.id);
    const quota = quotaSummary(state, active);
    const pendingHidden = await Product.findAll({ where: { user_id: req.user.id, quota_hidden: true }, attributes: ['id', 'title', 'status'], order: [['created_at', 'DESC']] });
    const history = await UserQuota.findAll({ where: { user_id: req.user.id }, order: [['period_start', 'DESC']], limit: 12 });
    res.json({ success: true, data: { membership: quota, quotas: quota, temporarily_hidden_listings: pendingHidden, quota_history: history, sandbox_enabled: process.env.NODE_ENV !== 'production' && process.env.PAYMENT_MODE === 'sandbox' } });
  } catch (error) { next(error); }
};

const purchasePlan = async (req, res, next) => {
  try {
    const code = typeof req.body?.plan_code === 'string' ? req.body.plan_code.trim().toLowerCase() : '';
    if (!/^(pro|vip)$/.test(code)) return res.status(400).json({ success: false, message: 'Chọn gói PRO hoặc VIP hợp lệ.' });
    const { MembershipPlan, PaymentOrder } = getModels();
    const plan = await MembershipPlan.findOne({ where: { code, is_enabled: true } });
    if (!plan || Number(plan.price) <= 0) return res.status(404).json({ success: false, message: 'Gói hội viên hiện không khả dụng.' });
    const order = await PaymentOrder.create({
      user_id: req.user.id, reference: `PTM${Date.now().toString(36).toUpperCase()}${require('crypto').randomBytes(4).toString('hex').toUpperCase()}`,
      item_type: 'membership', item_code: plan.code, quantity: 1, amount: Number(plan.price), currency: 'VND',
      status: 'pending', provider: process.env.PAYMENT_PROVIDER || 'manual', metadata: { plan_name: plan.name, cycle_days: plan.cycle_days }
    });
    return res.status(201).json({ success: true, message: 'Đã tạo đơn nâng cấp. Gói được kích hoạt sau khi cổng thanh toán xác nhận.', data: { order } });
  } catch (error) { next(error); }
};

const restoreListings = async (req, res, next) => {
  try {
    const ids = req.body?.product_ids;
    if (!Array.isArray(ids) || !ids.length || ids.length > 150 || ids.some(id => !Number.isSafeInteger(Number(id)) || Number(id) < 1)) {
      return res.status(400).json({ success: false, message: 'Chọn từ 1 đến 150 tin đăng hợp lệ.' });
    }
    const uniqueIds = [...new Set(ids.map(Number))];
    const { sequelize, Product, QuotaUsageLog } = getModels();
    const result = await sequelize.transaction(transactionOptions(), async transaction => {
      const state = await getCurrentQuota(req.user.id, { transaction, lock: true });
      const activeCount = await countActiveListings(Product, req.user.id, transaction);
      if (activeCount + uniqueIds.length > state.quota.active_listing_limit) {
        throw Object.assign(new Error(`Có thể khôi phục tối đa ${Math.max(0, state.quota.active_listing_limit - activeCount)} tin theo hạn mức ${state.quota.active_listing_limit}.`), { status: 409 });
      }
      const products = await Product.findAll({ where: { id: uniqueIds, user_id: req.user.id, quota_hidden: true }, transaction, lock: transaction.LOCK.UPDATE });
      if (products.length !== uniqueIds.length) throw Object.assign(new Error('Một số tin không thuộc tài khoản hoặc không còn chờ chọn lại.'), { status: 404 });
      for (const product of products) await product.update({ status: 'approved', quota_hidden: false }, { transaction });
      await usageLog(QuotaUsageLog, { user_id: req.user.id, quota_id: state.quota.id, actor_id: req.user.id, action: 'restore_listings', quantity: products.length, details: { product_ids: uniqueIds } }, transaction);
      return products;
    });
    res.json({ success: true, message: 'Đã khôi phục các tin đã chọn.', data: { products: result } });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ success: false, message: error.message });
    next(error);
  }
};

const getUsageHistory = async (req, res, next) => {
  try {
    const { QuotaUsageLog, Product } = getModels();
    const rows = await QuotaUsageLog.findAll({ where: { user_id: req.user.id }, include: [{ model: Product, as: 'product', attributes: ['id', 'title'] }], order: [['created_at', 'DESC']], limit: 200 });
    res.json({ success: true, data: { usage: rows } });
  } catch (error) { next(error); }
};

const getAdminPlans = async (req, res, next) => {
  try { const { MembershipPlan } = getModels(); res.json({ success: true, data: { plans: await MembershipPlan.findAll({ order: [['display_order', 'ASC']] }) } }); }
  catch (error) { next(error); }
};

const saveAdminPlan = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = req.body || {};
    const numeric = ['price', 'cycle_days', 'listing_quota', 'active_listing_limit', 'boost_quota', 'vip_quota', 'vip_days', 'display_order'];
    if (numeric.some(key => body[key] !== undefined && (!Number.isSafeInteger(Number(body[key])) || Number(body[key]) < 0)) ||
      (body.price !== undefined && !Number.isSafeInteger(Number(body.price))) ||
      ['advanced_stats', 'private_store', 'is_enabled'].some(key => body[key] !== undefined && typeof body[key] !== 'boolean') ||
      (body.name !== undefined && (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 60))) {
      return res.status(400).json({ success: false, message: 'Thông số gói hội viên không hợp lệ.' });
    }
    const { MembershipPlan, QuotaUsageLog } = getModels();
    const plan = await MembershipPlan.findByPk(id);
    if (!plan) return res.status(404).json({ success: false, message: 'Không tìm thấy gói hội viên.' });
    const before = plan.toJSON();
    const allowed = ['name', ...numeric, 'seller_badge', 'advanced_stats', 'private_store', 'is_enabled'];
    const changes = Object.fromEntries(allowed.filter(key => body[key] !== undefined).map(key => [key, body[key]]));
    if (changes.seller_badge !== undefined && (typeof changes.seller_badge !== 'string' || changes.seller_badge.length > 24)) return res.status(400).json({ success: false, message: 'Huy hiệu không hợp lệ.' });
    await plan.update(changes);
    await QuotaUsageLog.create({ user_id: req.user.id, actor_id: req.user.id, action: 'admin_plan_update', quantity: 1, details: { plan_code: plan.code, before, after: plan.toJSON() } });
    res.json({ success: true, message: 'Đã cập nhật cấu hình gói.', data: { plan } });
  } catch (error) { next(error); }
};

const getAdminOverview = async (req, res, next) => {
  try {
    const { sequelize, User, UserSubscription, MembershipPlan, PaymentOrder } = getModels();
    const now = new Date();
    const subscriptions = await UserSubscription.findAll({ where: { status: 'active', ends_at: { [Op.gt]: now } }, attributes: ['plan_id', [sequelize.fn('COUNT', sequelize.col('id')), 'count']], group: ['plan_id'], raw: true });
    const revenue = await PaymentOrder.findOne({ attributes: [[sequelize.fn('COALESCE', sequelize.fn('SUM', sequelize.col('amount')), 0), 'total']], where: { status: 'paid' }, raw: true });
    const revenueByDay = await PaymentOrder.findAll({ attributes: [[sequelize.fn('date', sequelize.col('paid_at')), 'date'], [sequelize.fn('SUM', sequelize.col('amount')), 'amount']], where: { status: 'paid', paid_at: { [Op.gte]: new Date(Date.now() - 30 * 86400000) } }, group: [sequelize.fn('date', sequelize.col('paid_at'))], order: [[sequelize.fn('date', sequelize.col('paid_at')), 'ASC']], raw: true });
    const activeSubscriptions = await UserSubscription.findAll({ where: { status: 'active', starts_at: { [Op.lte]: now }, ends_at: { [Op.gt]: now } }, include: [{ model: MembershipPlan, as: 'plan', attributes: ['code', 'name'] }, { model: User, as: 'user', attributes: ['id', 'username', 'full_name', 'email'] }], order: [['ends_at', 'ASC']], limit: 300 });
    const plans = await MembershipPlan.findAll({ attributes: ['id', 'code', 'name'] });
    const counts = Object.fromEntries(plans.map(plan => [plan.code, Number(subscriptions.find(row => Number(row.plan_id) === plan.id)?.count || 0)]));
    const memberCount = await User.count({ where: { role: 'member', status: 'active' } });
    counts.free = Math.max(0, memberCount - Object.values(counts).reduce((sum, count) => sum + count, 0));
    res.json({ success: true, data: { membership_counts: counts, active_subscriptions: activeSubscriptions, revenue_total: Number(revenue.total), revenue_by_day: revenueByDay, currency: 'VND' } });
  } catch (error) { next(error); }
};

module.exports = { getPlans, getMine, purchasePlan, restoreListings, getUsageHistory, getAdminPlans, saveAdminPlan, getAdminOverview };
