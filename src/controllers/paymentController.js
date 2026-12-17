const crypto = require('crypto');
const { Op } = require('sequelize');
const { getModels, getCurrentQuota, transactionOptions, usageLog, dayMs } = require('../utils/membership');

const paymentReference = () => `PT${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

const getServices = async (req, res, next) => {
  try {
    const { ServicePackage } = getModels();
    const services = await ServicePackage.findAll({ where: { is_enabled: true }, order: [['display_order', 'ASC']] });
    res.json({ success: true, data: { services, sandbox_enabled: process.env.NODE_ENV !== 'production' && process.env.PAYMENT_MODE === 'sandbox' } });
  } catch (error) { next(error); }
};

const createPayment = async (req, res, next) => {
  try {
    const { item_type, item_code, product_id, quantity = 1 } = req.body || {};
    const units = Number(quantity);
    if (!['membership', 'service'].includes(item_type) || typeof item_code !== 'string' || !Number.isSafeInteger(units) || units < 1 || units > 30) {
      return res.status(400).json({ success: false, message: 'Thông tin đơn thanh toán không hợp lệ.' });
    }
    const { MembershipPlan, ServicePackage, Product, PaymentOrder } = getModels();
    let item;
    if (item_type === 'membership') {
      if (!['pro', 'vip'].includes(item_code) || units !== 1) return res.status(400).json({ success: false, message: 'Gói hội viên không hợp lệ.' });
      item = await MembershipPlan.findOne({ where: { code: item_code, is_enabled: true } });
    } else item = await ServicePackage.findOne({ where: { code: item_code, is_enabled: true } });
    if (!item) return res.status(404).json({ success: false, message: 'Gói hoặc dịch vụ hiện không khả dụng.' });

    let product = null;
    if (item_type === 'service' && ['boost', 'vip'].includes(item.service_type)) {
      const id = Number(product_id);
      if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ success: false, message: 'Chọn tin đăng cần quảng bá.' });
      product = await Product.findOne({ where: { id, user_id: req.user.id, status: 'approved', is_out_of_stock: false, quota_hidden: false } });
      if (!product) return res.status(404).json({ success: false, message: 'Không tìm thấy tin đang hoạt động của bạn.' });
    } else if (product_id != null) return res.status(400).json({ success: false, message: 'Dịch vụ này không nhận mã tin đăng.' });

    const amount = Number(item.price) * (item_type === 'service' ? units : 1);
    if (!Number.isSafeInteger(amount) || amount <= 0) return res.status(409).json({ success: false, message: 'Giá gói chưa được cấu hình hợp lệ.' });
    const order = await PaymentOrder.create({
      user_id: req.user.id, reference: paymentReference(), item_type,
      item_code, product_id: product?.id || null, quantity: units, amount,
      currency: 'VND', status: 'pending', provider: process.env.PAYMENT_PROVIDER || 'manual',
      metadata: item.toJSON()
    });
    return res.status(201).json({ success: true, message: 'Đã tạo đơn thanh toán. Quyền lợi sẽ được kích hoạt sau khi xác minh thanh toán.', data: { order, item, product: product ? { id: product.id, title: product.title } : null, sandbox_enabled: process.env.NODE_ENV !== 'production' && process.env.PAYMENT_MODE === 'sandbox' } });
  } catch (error) { next(error); }
};

const activatePayment = async (orderId, payment, transaction) => {
  const { User, PaymentOrder, PaymentTransaction, MembershipPlan, ServicePackage, UserSubscription, UserQuota, Product, ListingPromotion, QuotaUsageLog } = getModels();
  const initial = await PaymentOrder.findByPk(orderId, { transaction });
  if (!initial) throw Object.assign(new Error('Không tìm thấy đơn thanh toán.'), { status: 404 });
  await User.findByPk(initial.user_id, { transaction, lock: transaction.LOCK.UPDATE });
  const order = await PaymentOrder.findByPk(orderId, { transaction, lock: transaction.LOCK.UPDATE });
  if (!order) throw Object.assign(new Error('Không tìm thấy đơn thanh toán.'), { status: 404 });
  const duplicate = await PaymentTransaction.findOne({ where: { provider_transaction_id: payment.transaction_id }, transaction });
  if (duplicate) {
    if (Number(duplicate.payment_order_id) === Number(order.id) && order.status === 'paid') return { order, duplicate: true };
    throw Object.assign(new Error('Mã giao dịch đã được sử dụng cho đơn khác.'), { status: 409 });
  }
  if (Number(payment.amount) !== Number(order.amount)) throw Object.assign(new Error('Số tiền thanh toán không khớp đơn hàng.'), { status: 409 });
  if (order.status === 'paid') return { order, duplicate: true };
  if (order.status !== 'pending') throw Object.assign(new Error('Đơn thanh toán không còn chờ xử lý.'), { status: 409 });
  const now = new Date();

  if (order.item_type === 'membership') {
    const configuredPlan = await MembershipPlan.findOne({ where: { code: order.item_code }, transaction });
    const plan = configuredPlan && { ...configuredPlan.toJSON(), ...order.metadata };
    if (!plan) throw Object.assign(new Error('Gói hội viên đã ngừng kinh doanh.'), { status: 409 });
    const current = await UserSubscription.findOne({
      where: { user_id: order.user_id, status: 'active', ends_at: { [Op.gt]: now } },
      order: [['ends_at', 'DESC']], transaction, lock: transaction.LOCK.UPDATE
    });
    const startsAt = now;
    const samePlan = current && current.plan_id === configuredPlan.id;
    const endsAt = new Date((samePlan ? new Date(current.ends_at).getTime() : now.getTime()) + Number(plan.cycle_days) * dayMs);
    const { quota: oldQuota } = await getCurrentQuota(order.user_id, { transaction, lock: true });
    const carriedListings = oldQuota ? Math.max(0, Number(oldQuota.extra_listings)) : 0;
    await UserSubscription.update({ status: 'cancelled' }, { where: { user_id: order.user_id, status: 'active' }, transaction });
    const snapshot = {
      code: plan.code, name: plan.name, listing_quota: plan.listing_quota,
      active_listing_limit: plan.active_listing_limit, boost_quota: plan.boost_quota,
      vip_quota: plan.vip_quota, vip_days: plan.vip_days, seller_badge: plan.seller_badge,
      advanced_stats: plan.advanced_stats, private_store: plan.private_store
    };
    const subscription = await UserSubscription.create({ user_id: order.user_id, plan_id: plan.id, status: 'active', starts_at: startsAt, ends_at: endsAt, plan_snapshot: snapshot }, { transaction });
    if (startsAt <= now) {
      const quotaValues = {
        period_end: endsAt.toISOString().slice(0, 10), plan_code: plan.code,
        listing_limit: plan.listing_quota, listing_used: 0, extra_listings: carriedListings,
        active_listing_limit: plan.active_listing_limit, boost_limit: plan.boost_quota, boost_used: 0,
        vip_limit: plan.vip_quota, vip_used: 0
      };
      const samePeriod = await UserQuota.findOne({ where: { user_id: order.user_id, period_start: startsAt.toISOString().slice(0, 10) }, transaction, lock: transaction.LOCK.UPDATE });
      if (samePeriod) await samePeriod.update(quotaValues, { transaction });
      else await UserQuota.create({ user_id: order.user_id, period_start: startsAt.toISOString().slice(0, 10), ...quotaValues }, { transaction });
    }
    if (startsAt <= now) {
      const active = await Product.findAll({ where: { user_id: order.user_id, status: ['approved', 'pending'], quota_hidden: false }, order: [['created_at', 'DESC'], ['id', 'DESC']], transaction, lock: transaction.LOCK.UPDATE });
      for (const product of active.slice(Number(plan.active_listing_limit))) await product.update({ quota_hidden: true }, { transaction });
    }
    await usageLog(QuotaUsageLog, { user_id: order.user_id, actor_id: order.user_id, action: 'membership_activated', quantity: 1, details: { plan_code: plan.code, subscription_id: subscription.id, starts_at: startsAt, ends_at: endsAt } }, transaction);
  } else {
    const configuredService = await ServicePackage.findOne({ where: { code: order.item_code }, transaction });
    const service = configuredService && { ...configuredService.toJSON(), ...order.metadata };
    if (!service) throw Object.assign(new Error('Dịch vụ đã ngừng kinh doanh.'), { status: 409 });
    if (service.service_type === 'boost' && order.quantity !== 1) throw Object.assign(new Error('Mỗi đơn chỉ được mua một lượt đẩy tin.'), { status: 409 });
    const state = await getCurrentQuota(order.user_id, { transaction, lock: true });
    const product = order.product_id ? await Product.findOne({ where: { id: order.product_id, user_id: order.user_id, status: 'approved', is_out_of_stock: false, quota_hidden: false }, transaction, lock: transaction.LOCK.UPDATE }) : null;
    if (['boost', 'vip'].includes(service.service_type) && !product) throw Object.assign(new Error('Tin đăng không còn đủ điều kiện quảng bá.'), { status: 409 });
    if (service.service_type === 'extra_listing') {
      await state.quota.increment('extra_listings', { by: Number(service.quantity) * order.quantity, transaction });
    } else if (service.service_type === 'boost') {
      const recent = await ListingPromotion.findOne({ where: { product_id: product.id, promotion_type: 'boost', created_at: { [Op.gt]: new Date(Date.now() - 12 * 60 * 60 * 1000) } }, transaction });
      if (recent) throw Object.assign(new Error('Vui lòng đợi ít nhất 12 giờ giữa các lần đẩy tin.'), { status: 429 });
      await product.update({ bumped_at: now }, { transaction });
      await ListingPromotion.create({ user_id: order.user_id, product_id: product.id, payment_order_id: order.id, promotion_type: 'boost', starts_at: now, ends_at: new Date(now.getTime() + 12 * 60 * 60 * 1000), source: 'purchase' }, { transaction });
    } else if (service.service_type === 'vip') {
      const previousEnd = product.vip_until && new Date(product.vip_until) > now ? new Date(product.vip_until) : now;
      const startsAt = previousEnd > now ? previousEnd : now;
      const endsAt = new Date(startsAt.getTime() + Number(service.duration_days) * order.quantity * dayMs);
      await product.update({ vip_until: endsAt }, { transaction });
      await ListingPromotion.create({ user_id: order.user_id, product_id: product.id, payment_order_id: order.id, promotion_type: 'vip', starts_at: startsAt, ends_at: endsAt, source: 'purchase' }, { transaction });
    }
    await usageLog(QuotaUsageLog, { user_id: order.user_id, quota_id: state.quota.id, product_id: product?.id || null, actor_id: order.user_id, action: `purchase_${service.service_type}`, quantity: order.quantity, details: { item_code: service.code, payment_order_id: order.id } }, transaction);
  }

  await PaymentTransaction.create({ payment_order_id: order.id, provider: order.provider, provider_transaction_id: payment.transaction_id, amount: order.amount, signature_valid: true, payload: payment.payload || null }, { transaction });
  await order.update({ status: 'paid', paid_at: now }, { transaction });
  return { order, duplicate: false };
};

const signWebhookPayload = payload => crypto.createHmac('sha256', process.env.PAYMENT_WEBHOOK_SECRET || '').update(`${payload.reference}:${payload.amount}:${payload.transaction_id}`).digest('hex');

const webhook = async (req, res, next) => {
  try {
    const { reference, amount, transaction_id } = req.body || {};
    const signature = req.get('x-patuhi-signature') || '';
    if (!process.env.PAYMENT_WEBHOOK_SECRET || typeof reference !== 'string' || !Number.isSafeInteger(Number(amount)) || typeof transaction_id !== 'string' || transaction_id.length < 3 || transaction_id.length > 120) {
      return res.status(400).json({ success: false, message: 'Payload webhook không hợp lệ hoặc chưa cấu hình bí mật.' });
    }
    const expected = signWebhookPayload({ reference, amount: Number(amount), transaction_id });
    const received = Buffer.from(signature, 'hex');
    const expectedBuffer = Buffer.from(expected, 'hex');
    if (received.length !== expectedBuffer.length || !crypto.timingSafeEqual(received, expectedBuffer)) return res.status(401).json({ success: false, message: 'Chữ ký webhook không hợp lệ.' });
    const { PaymentOrder } = getModels();
    const order = await PaymentOrder.findOne({ where: { reference } });
    if (!order) return res.status(404).json({ success: false, message: 'Không tìm thấy đơn thanh toán.' });
    const result = await getModels().sequelize.transaction(transactionOptions(), transaction => activatePayment(order.id, { amount: Number(amount), transaction_id, payload: req.body }, transaction));
    res.json({ success: true, message: result.duplicate ? 'Giao dịch đã được xử lý trước đó.' : 'Đã xác minh và kích hoạt đơn thanh toán.', data: { order: result.order, duplicate: result.duplicate } });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ success: false, message: error.message });
    next(error);
  }
};

const confirmSandboxPayment = async (req, res, next) => {
  if (process.env.NODE_ENV === 'production' || process.env.PAYMENT_MODE !== 'sandbox') return res.status(404).json({ success: false, message: 'Không tìm thấy API này.' });
  try {
    const { PaymentOrder } = getModels();
    const order = await PaymentOrder.findOne({ where: { id: req.params.id, user_id: req.user.id } });
    if (!order) return res.status(404).json({ success: false, message: 'Không tìm thấy đơn thanh toán.' });
    const result = await getModels().sequelize.transaction(transactionOptions(), transaction => activatePayment(order.id, {
      amount: Number(order.amount), transaction_id: `SANDBOX-${order.reference}`, payload: { sandbox: true }
    }, transaction));
    res.json({ success: true, message: 'Thanh toán sandbox đã xác nhận.', data: { order: result.order } });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ success: false, message: error.message });
    next(error);
  }
};

const getHistory = async (req, res, next) => {
  try { const { PaymentOrder, PaymentTransaction } = getModels(); const orders = await PaymentOrder.findAll({ where: { user_id: req.user.id }, include: [{ model: PaymentTransaction, as: 'transactions', attributes: ['provider', 'provider_transaction_id', 'amount', 'created_at'] }], order: [['created_at', 'DESC']], limit: 200 }); res.json({ success: true, data: { orders } }); }
  catch (error) { next(error); }
};

const getPromotionHistory = async (req, res, next) => {
  try { const { ListingPromotion, Product } = getModels(); const promotions = await ListingPromotion.findAll({ where: { user_id: req.user.id }, include: [{ model: Product, as: 'product', attributes: ['id', 'title'] }], order: [['created_at', 'DESC']], limit: 200 }); res.json({ success: true, data: { promotions } }); }
  catch (error) { next(error); }
};

const getAdminPayments = async (req, res, next) => {
  try {
    const { PaymentOrder, User } = getModels();
    const status = req.query.status || 'all';
    if (!['all', 'pending', 'paid', 'failed', 'cancelled'].includes(status)) return res.status(400).json({ success: false, message: 'Trạng thái thanh toán không hợp lệ.' });
    const orders = await PaymentOrder.findAll({ where: status === 'all' ? {} : { status }, include: [{ model: User, as: 'user', attributes: ['id', 'username', 'full_name', 'email'] }], order: [['created_at', 'DESC']], limit: 300 });
    res.json({ success: true, data: { orders } });
  } catch (error) { next(error); }
};

const getAdminUsage = async (req, res, next) => {
  try { const { QuotaUsageLog, User, Product } = getModels(); const usage = await QuotaUsageLog.findAll({ include: [{ model: User, as: 'user', attributes: ['id', 'username', 'full_name'] }, { model: Product, as: 'product', attributes: ['id', 'title'] }], order: [['created_at', 'DESC']], limit: 300 }); res.json({ success: true, data: { usage } }); }
  catch (error) { next(error); }
};

const getAdminServices = async (req, res, next) => {
  try { const { ServicePackage } = getModels(); res.json({ success: true, data: { services: await ServicePackage.findAll({ order: [['display_order', 'ASC']] }) } }); }
  catch (error) { next(error); }
};

const updateAdminService = async (req, res, next) => {
  try {
    const { ServicePackage, QuotaUsageLog } = getModels();
    const service = await ServicePackage.findByPk(req.params.id);
    if (!service) return res.status(404).json({ success: false, message: 'Không tìm thấy dịch vụ.' });
    const body = req.body || {};
    if (['price', 'quantity', 'duration_days', 'display_order'].some(key => body[key] !== undefined && (!Number.isSafeInteger(Number(body[key])) || Number(body[key]) < 0)) ||
      (body.is_enabled !== undefined && typeof body.is_enabled !== 'boolean') ||
      (body.name !== undefined && (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 100))) return res.status(400).json({ success: false, message: 'Thông số dịch vụ không hợp lệ.' });
    const before = service.toJSON();
    const changes = Object.fromEntries(['name', 'price', 'quantity', 'duration_days', 'display_order', 'is_enabled'].filter(key => body[key] !== undefined).map(key => [key, body[key]]));
    await service.update(changes);
    await QuotaUsageLog.create({ user_id: req.user.id, actor_id: req.user.id, action: 'admin_service_update', quantity: 1, details: { service_code: service.code, before, after: service.toJSON() } });
    res.json({ success: true, message: 'Đã cập nhật dịch vụ.', data: { service } });
  } catch (error) { next(error); }
};

const adjustAdminQuota = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const body = req.body || {};
    const allowed = ['listing_limit', 'extra_listings', 'active_listing_limit', 'boost_limit', 'vip_limit'];
    if (!Number.isSafeInteger(id) || id < 1 || !allowed.some(key => body[key] !== undefined) || allowed.some(key => body[key] !== undefined && (!Number.isSafeInteger(Number(body[key])) || Number(body[key]) < 0)) || typeof body.reason !== 'string' || !body.reason.trim() || body.reason.length > 300) {
      return res.status(400).json({ success: false, message: 'Điều chỉnh cần chỉ tiêu không âm và lý do (tối đa 300 ký tự).' });
    }
    const { User, UserQuota, QuotaUsageLog } = getModels();
    if (!await User.findByPk(id)) return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản.' });
    const state = await getCurrentQuota(id);
    const before = state.quota.toJSON();
    const changes = Object.fromEntries(allowed.filter(key => body[key] !== undefined).map(key => [key, Number(body[key])]));
    await state.quota.update(changes);
    await QuotaUsageLog.create({ user_id: id, actor_id: req.user.id, quota_id: state.quota.id, action: 'admin_quota_adjustment', quantity: 1, details: { reason: body.reason.trim(), before, after: state.quota.toJSON() } });
    res.json({ success: true, message: 'Đã điều chỉnh quyền lợi và lưu nhật ký.', data: { quota: state.quota } });
  } catch (error) { next(error); }
};

const consumePromotionQuota = async (req, res, next, type) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ success: false, message: 'Mã tin đăng không hợp lệ.' });
  try {
    const { sequelize, Product, ListingPromotion, QuotaUsageLog } = getModels();
    const product = await sequelize.transaction(transactionOptions(), async transaction => {
      const state = await getCurrentQuota(req.user.id, { transaction, lock: true });
      const product = await Product.findOne({ where: { id, user_id: req.user.id, status: 'approved', is_out_of_stock: false, quota_hidden: false }, transaction, lock: transaction.LOCK.UPDATE });
      if (!product) throw Object.assign(new Error('Chỉ có thể quảng bá tin đã duyệt và đang hoạt động của bạn.'), { status: 404 });
      const field = type === 'boost' ? 'boost_used' : 'vip_used';
      const limit = type === 'boost' ? 'boost_limit' : 'vip_limit';
      if (Number(state.quota[field]) >= Number(state.quota[limit])) throw Object.assign(new Error(`Bạn đã hết lượt ${type === 'boost' ? 'đẩy tin' : 'nâng VIP'}. Có thể mua thêm trong trang dịch vụ.`), { status: 409 });
      const action = type === 'boost' ? 'boost' : 'vip';
      if (type === 'boost') {
        const recent = await ListingPromotion.findOne({ where: { product_id: product.id, promotion_type: 'boost', created_at: { [Op.gt]: new Date(Date.now() - 12 * 60 * 60 * 1000) } }, transaction });
        if (recent) throw Object.assign(new Error('Tin này vừa được đẩy. Vui lòng đợi ít nhất 12 giờ giữa các lần đẩy.'), { status: 429 });
        await product.update({ bumped_at: new Date() }, { transaction });
        await ListingPromotion.create({ user_id: req.user.id, product_id: product.id, promotion_type: 'boost', starts_at: new Date(), ends_at: new Date(Date.now() + 12 * 60 * 60 * 1000), source: 'membership' }, { transaction });
      } else {
        const startsAt = product.vip_until && new Date(product.vip_until) > new Date() ? new Date(product.vip_until) : new Date();
        const endsAt = new Date(startsAt.getTime() + Number(state.plan.vip_days) * dayMs);
        await product.update({ vip_until: endsAt }, { transaction });
        await ListingPromotion.create({ user_id: req.user.id, product_id: product.id, promotion_type: 'vip', starts_at: startsAt, ends_at: endsAt, source: 'membership' }, { transaction });
      }
      await state.quota.increment(field, { by: 1, transaction });
      await usageLog(QuotaUsageLog, { user_id: req.user.id, quota_id: state.quota.id, product_id: product.id, actor_id: req.user.id, action, quantity: 1 }, transaction);
      return product;
    });
    return res.json({ success: true, message: type === 'boost' ? 'Đã đẩy tin lên đầu danh sách.' : 'Đã nâng cấp tin VIP.', data: { product } });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ success: false, message: error.message });
    return next(error);
  }
};

module.exports = { getServices, createPayment, webhook, confirmSandboxPayment, getHistory, getPromotionHistory,
  getAdminPayments, getAdminUsage, getAdminServices, updateAdminService, adjustAdminQuota,
  boostProduct: (req, res, next) => consumePromotionQuota(req, res, next, 'boost'),
  promoteProduct: (req, res, next) => consumePromotionQuota(req, res, next, 'vip'),
  signWebhookPayload };
