const { Op, Transaction } = require('sequelize');
const { getSequelize } = require('../config/database');
const initModels = require('../models');

const SERVICES = [
  {
    code: 'bump_listing', name: 'Đẩy tin lên đầu', packageName: 'Basic', packageGroup: 'listing',
    packageDescription: 'Làm mới tin đăng với chi phí nhỏ, thực hiện một lần sau thanh toán demo.',
    packageFeatures: ['Đẩy tin một lượt khi kích hoạt', 'Làm mới vị trí trong danh sách tin mới nhất', 'Áp dụng cho một tin đăng đã duyệt'],
    description: 'Làm mới vị trí tin đăng một lượt trong danh sách mới nhất.',
    price: 5000, unit: 'lượt', durationDays: 0, requiresProduct: true, maxUnits: 1, icon: 'bi-arrow-up-circle', tone: 'primary'
  },
  {
    code: 'featured_listing', name: 'Tin nổi bật', packageName: 'Pro', packageGroup: 'listing', recommended: true,
    packageDescription: 'Giúp bài đăng dễ nhận ra hơn, linh hoạt chọn số ngày quảng cáo.',
    packageFeatures: ['Gắn nhãn Nổi bật trên tin đăng', 'Ưu tiên hiển thị so với tin thông thường', 'Chọn từ 1 đến 30 ngày mỗi yêu cầu'],
    description: 'Gắn nhãn nổi bật và ưu tiên hiển thị trong thời hạn đã chọn.',
    price: 10000, unit: 'ngày', durationDays: 1, requiresProduct: true, maxUnits: 30, icon: 'bi-star-fill', tone: 'warning'
  },
  {
    code: 'vip_listing', name: 'Tin VIP', packageName: 'Pro Max', packageGroup: 'listing',
    packageDescription: 'Quảng bá theo tuần với nhãn VIP và thứ tự hiển thị ưu tiên cao.',
    packageFeatures: ['Gắn nhãn VIP trên tin đăng', 'Ưu tiên hiển thị trước tin Nổi bật', 'Mỗi đơn vị quảng cáo có thời hạn 7 ngày'],
    description: 'Nhãn VIP và ưu tiên hiển thị trong 7 ngày.',
    price: 30000, unit: '7 ngày', durationDays: 7, requiresProduct: true, maxUnits: 12, icon: 'bi-gem', tone: 'danger'
  },
  { code: 'seller_pro', name: 'Gói người bán PRO', packageGroup: 'seller', description: 'Huy hiệu PRO trên hồ sơ người bán trong một tháng.', price: 99000, unit: 'tháng', durationDays: 30, requiresProduct: false, maxUnits: 12, icon: 'bi-patch-check-fill', tone: 'success' },
  { code: 'professional_store', name: 'Gian hàng chuyên nghiệp', packageGroup: 'seller', description: 'Huy hiệu gian hàng chuyên nghiệp trên hồ sơ trong một tháng.', price: 199000, unit: 'tháng', durationDays: 30, requiresProduct: false, maxUnits: 12, icon: 'bi-shop-window', tone: 'info' },
  { code: 'banner_ad', name: 'Banner quảng cáo', packageGroup: 'extra', description: 'Hiển thị banner trên trang chủ trong một tháng.', price: 500000, unit: 'tháng', durationDays: 30, requiresProduct: false, maxUnits: 6, icon: 'bi-badge-ad-fill', tone: 'dark' }
];
const serviceMap = new Map(SERVICES.map(service => [service.code, service]));
const getModels = () => initModels(getSequelize());
const DEMO_PAYMENT = {
  mode: 'demo',
  bankName: 'Ngân hàng mô phỏng Patuhi',
  accountName: 'PATUHI DEMO',
  accountNumber: 'DEMO-PATUHI-8888'
};

const getCatalog = (req, res) => res.json({
  success: true,
  data: {
    freeListing: { name: 'Đăng tin thông thường', price: 0, description: 'Đăng tin cơ bản miễn phí.' },
    services: SERVICES,
    payment: DEMO_PAYMENT
  }
});

const isSafeUrl = (value) => {
  if (typeof value !== 'string' || value.length > 500) return false;
  try { return ['http:', 'https:'].includes(new URL(value).protocol); }
  catch (error) { return false; }
};

const createPurchase = async (req, res, next) => {
  try {
    const { service_code, product_id, quantity = 1, campaign_title, campaign_image_url, campaign_target_url } = req.body;
    const service = serviceMap.get(service_code);
    const units = Number(quantity);
    if (!service) return res.status(400).json({ success: false, message: 'Dịch vụ không hợp lệ.' });
    if (!Number.isSafeInteger(units) || units < 1 || units > service.maxUnits) {
      return res.status(400).json({ success: false, message: `Số lượng phải từ 1 đến ${service.maxUnits}.` });
    }

    let product = null;
    if (service.requiresProduct) {
      const id = Number(product_id);
      if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ success: false, message: 'Vui lòng chọn tin đăng cần quảng bá.' });
      product = await getModels().Product.findByPk(id);
      if (!product || product.user_id !== req.user.id) return res.status(404).json({ success: false, message: 'Không tìm thấy tin đăng của bạn.' });
      if (product.status !== 'approved') return res.status(400).json({ success: false, message: 'Chỉ có thể quảng bá tin đăng đã được duyệt.' });
    }

    const campaign = {};
    if (service.code === 'banner_ad') {
      const title = typeof campaign_title === 'string' ? campaign_title.trim() : '';
      if (!title || title.length > 120 || !isSafeUrl(campaign_image_url) || !isSafeUrl(campaign_target_url)) {
        return res.status(400).json({ success: false, message: 'Banner cần tiêu đề, URL ảnh và liên kết đích hợp lệ (HTTP/HTTPS).' });
      }
      Object.assign(campaign, {
        campaign_title: title,
        campaign_image_url: campaign_image_url.trim(),
        campaign_target_url: campaign_target_url.trim()
      });
    }

    const { PromotionPurchase } = getModels();
    const purchase = await PromotionPurchase.create({
      user_id: req.user.id,
      product_id: product?.id || null,
      service_code,
      duration_units: units,
      amount: service.price * units,
      reference: `PT${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      status: 'pending',
      starts_at: null,
      ends_at: null,
      ...campaign
    });

    return res.status(201).json({
      success: true,
      message: 'Đã tạo đơn thanh toán demo. Nhấn “Tôi đã chuyển khoản” để kích hoạt dịch vụ.',
      data: {
        purchase: { ...purchase.toJSON(), product: product ? { id: product.id, title: product.title } : null },
        service,
        payment: DEMO_PAYMENT
      }
    });
  } catch (error) { next(error); }
};

const getMyPurchases = async (req, res, next) => {
  try {
    const { PromotionPurchase, Product } = getModels();
    const now = new Date();
    const include = [{ model: Product, as: 'product', attributes: ['id', 'title'] }];
    const [purchases, activePurchases] = await Promise.all([
      PromotionPurchase.findAll({
        where: { user_id: req.user.id },
        include,
        order: [['created_at', 'DESC']],
        limit: 100
      }),
      PromotionPurchase.findAll({
        where: { user_id: req.user.id, status: 'approved', starts_at: { [Op.lte]: now }, ends_at: { [Op.gt]: now } },
        include,
        order: [['ends_at', 'ASC']]
      })
    ]);
    return res.json({ success: true, data: { purchases, activePurchases, services: SERVICES } });
  } catch (error) { next(error); }
};

const getActiveBanners = async (req, res, next) => {
  try {
    const { PromotionPurchase } = getModels();
    const now = new Date();
    const banners = await PromotionPurchase.findAll({
      where: { service_code: 'banner_ad', status: 'approved', starts_at: { [Op.lte]: now }, ends_at: { [Op.gt]: now } },
      attributes: ['id', 'campaign_title', 'campaign_image_url', 'campaign_target_url', 'starts_at', 'ends_at'],
      order: [['starts_at', 'DESC']],
      limit: 10
    });
    return res.json({ success: true, data: { banners } });
  } catch (error) { next(error); }
};

const getPurchasesForAdmin = async (req, res, next) => {
  try {
    const { PromotionPurchase, User, Product } = getModels();
    const status = req.query.status || 'pending';
    if (!['pending', 'approved', 'rejected', 'all'].includes(status)) return res.status(400).json({ success: false, message: 'Trạng thái yêu cầu không hợp lệ.' });
    const purchases = await PromotionPurchase.findAll({
      where: status === 'all' ? {} : { status },
      include: [
        { model: User, as: 'buyer', attributes: ['id', 'username', 'full_name', 'email', 'phone'] },
        { model: Product, as: 'product', attributes: ['id', 'title', 'status'] }
      ],
      order: [['created_at', 'DESC']],
      limit: 200
    });
    return res.json({ success: true, data: { purchases, services: SERVICES } });
  } catch (error) { next(error); }
};

const purchaseError = (message, status) => Object.assign(new Error(message), { status });

const processPurchase = async (id, { actorId, action, adminNote = '', demo = false }) => {
  const purchaseId = Number(id);
  if (!Number.isSafeInteger(purchaseId) || purchaseId < 1) throw purchaseError('Mã giao dịch không hợp lệ.', 400);
  const { sequelize, PromotionPurchase, Product, User } = getModels();
  const options = sequelize.getDialect() === 'sqlite' ? { type: Transaction.TYPES.IMMEDIATE } : {};
  return sequelize.transaction(options, async (transaction) => {
    const ownerId = demo ? actorId : (await PromotionPurchase.findByPk(purchaseId, { attributes: ['user_id'], transaction }))?.user_id;
    if (!ownerId) throw purchaseError('Không tìm thấy giao dịch của bạn.', 404);
    // Lock the seller before individual orders so concurrent renewals stay in order.
    await User.findByPk(ownerId, { transaction, lock: transaction.LOCK.UPDATE });
    const purchase = await PromotionPurchase.findOne({
      where: { id: purchaseId, ...(demo ? { user_id: actorId } : {}) },
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!purchase) throw purchaseError('Không tìm thấy giao dịch của bạn.', 404);
    // Retrying a completed demo payment must never extend or activate it twice.
    if (demo && purchase.status === 'approved') return { purchase, alreadyConfirmed: true };
    if (purchase.status !== 'pending') throw purchaseError('Giao dịch này đã được xử lý trước đó.', 409);
    const now = new Date();
    const service = serviceMap.get(purchase.service_code);
    let startsAt = null;
    let endsAt = null;
    let product = null;
    if (action === 'approve') {
      if (!service) throw purchaseError('Dịch vụ của giao dịch không còn được hỗ trợ.', 409);
      startsAt = now;
      if (service.requiresProduct) {
        product = await Product.findOne({
          where: { id: purchase.product_id, user_id: purchase.user_id, status: 'approved' },
          transaction,
          lock: transaction.LOCK.UPDATE
        });
        if (!product) throw purchaseError('Tin đã bị gỡ hoặc không còn được duyệt; giao dịch chưa được xác nhận.', 409);
      }
      if (purchase.service_code !== 'bump_listing') {
        if (purchase.product_id && ['featured_listing', 'vip_listing'].includes(purchase.service_code)) {
          const field = purchase.service_code === 'featured_listing' ? 'featured_until' : 'vip_until';
          if (product[field] && new Date(product[field]) > startsAt) startsAt = new Date(product[field]);
        } else {
          const previous = await PromotionPurchase.findOne({
            where: { user_id: purchase.user_id, service_code: purchase.service_code, status: 'approved', ends_at: { [Op.gt]: now } },
            order: [['ends_at', 'DESC']], transaction, lock: transaction.LOCK.UPDATE
          });
          if (previous?.ends_at && new Date(previous.ends_at) > startsAt) startsAt = new Date(previous.ends_at);
        }
        endsAt = new Date(startsAt.getTime() + service.durationDays * purchase.duration_units * 24 * 60 * 60 * 1000);
      }
      if (purchase.service_code === 'bump_listing' && purchase.product_id) {
        await product.update({ bumped_at: now }, { transaction });
      } else if (purchase.product_id && purchase.service_code === 'featured_listing') {
        await product.update({ featured_until: endsAt }, { transaction });
      } else if (purchase.product_id && purchase.service_code === 'vip_listing') {
        await product.update({ vip_until: endsAt }, { transaction });
      }
    }
    await purchase.update({
      status: action === 'approve' ? 'approved' : 'rejected',
      starts_at: startsAt,
      ends_at: endsAt,
      admin_note: demo ? 'Thanh toán demo: người bán tự xác nhận đã chuyển khoản.' : (adminNote.trim() || null),
      reviewed_by: demo ? null : actorId
    }, { transaction });
    return { purchase, alreadyConfirmed: false };
  });
};

const confirmPayment = async (req, res, next) => {
  if (process.env.NODE_ENV === 'production' || (process.env.NODE_ENV !== 'test' && process.env.PAYMENT_MODE !== 'sandbox')) {
    return res.status(403).json({ success: false, message: 'Thanh toán cần được xác minh từ cổng thanh toán. Vui lòng sử dụng trang Hội viên & dịch vụ.' });
  }
  try {
    const { purchase, alreadyConfirmed } = await processPurchase(req.params.id, { actorId: req.user.id, action: 'approve', demo: true });
    return res.json({
      success: true,
      message: alreadyConfirmed ? 'Giao dịch đã được xác nhận trước đó.' : 'Thanh toán demo thành công! Dịch vụ đã được kích hoạt.',
      data: { purchase, service: serviceMap.get(purchase.service_code), payment: DEMO_PAYMENT, alreadyConfirmed }
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ success: false, message: error.message });
    next(error);
  }
};

const reviewPurchase = async (req, res, next) => {
  try {
    const { action, admin_note = '' } = req.body;
    if (!['approve', 'reject'].includes(action)) return res.status(400).json({ success: false, message: 'Thao tác duyệt không hợp lệ.' });
    if (typeof admin_note !== 'string' || admin_note.length > 500) return res.status(400).json({ success: false, message: 'Ghi chú tối đa 500 ký tự.' });
    const { purchase } = await processPurchase(req.params.id, { actorId: req.user.id, action, adminNote: admin_note });
    return res.json({
      success: true,
      message: action === 'approve' ? 'Đã xác nhận thanh toán và kích hoạt dịch vụ.' : 'Đã từ chối yêu cầu dịch vụ.',
      data: { purchase }
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ success: false, message: error.message });
    next(error);
  }
};

module.exports = { getCatalog, createPurchase, confirmPayment, getMyPurchases, getActiveBanners, getPurchasesForAdmin, reviewPurchase };
