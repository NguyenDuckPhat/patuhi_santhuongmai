const { Op } = require('sequelize');
const { getSequelize } = require('../config/database');
const initModels = require('../models');
const { transactionOptions, hasPendingDeletion, deletionBlockers, destroyProduct } = require('../utils/productDeletion');

const fail = (status, message) => Object.assign(new Error(message), { status });
const parseId = value => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw fail(400, 'Mã tin đăng hoặc yêu cầu không hợp lệ.');
  return id;
};
const text = (value, required = false) => {
  if (value != null && typeof value !== 'string') throw fail(400, 'Lý do phải là văn bản.');
  const result = (value || '').trim();
  if ((required && result.length < 5) || result.length > 500) throw fail(400, 'Vui lòng nhập lý do từ 5 đến 500 ký tự.');
  return result;
};
const respondError = (res, error) => {
  if (!error.status) console.error('Lỗi xử lý yêu cầu xóa tin:', error);
  return res.status(error.status || 500).json({ success: false, message: error.status ? error.message : 'Không thể xử lý yêu cầu xóa tin. Vui lòng thử lại.' });
};

const createRequest = async (req, res) => {
  try {
    const id = parseId(req.params.id);
    const reason = text(req.body?.reason, true);
    const models = initModels(getSequelize());
    const request = await models.sequelize.transaction(transactionOptions(models.sequelize), async transaction => {
      const product = await models.Product.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!product) throw fail(404, 'Không tìm thấy tin đăng.');
      if (product.user_id !== req.user.id) throw fail(403, 'Bạn chỉ được yêu cầu xóa tin đăng của mình.');
      if (await hasPendingDeletion(models, id, transaction)) throw fail(409, 'Tin đăng đã có yêu cầu xóa đang chờ duyệt.');
      return models.ProductDeletionRequest.create({ product_id: id, user_id: req.user.id, product_title: product.title, reason, status: 'pending' }, { transaction });
    });
    return res.status(201).json({ success: true, message: 'Đã gửi yêu cầu xóa. Tin chỉ được xóa sau khi quản trị viên duyệt.', data: { request } });
  } catch (error) { return respondError(res, error); }
};

const cancelRequest = async (req, res) => {
  try {
    const productId = parseId(req.params.id);
    const requestId = parseId(req.params.requestId);
    const models = initModels(getSequelize());
    const request = await models.sequelize.transaction(transactionOptions(models.sequelize), async transaction => {
      const product = await models.Product.findByPk(productId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!product) throw fail(404, 'Tin đăng đã được xóa hoặc không tồn tại.');
      if (product.user_id !== req.user.id) throw fail(403, 'Bạn chỉ được hủy yêu cầu xóa tin đăng của mình.');
      const request = await models.ProductDeletionRequest.findOne({ where: { id: requestId, product_id: productId, user_id: req.user.id }, transaction, lock: transaction.LOCK.UPDATE });
      if (!request) throw fail(404, 'Không tìm thấy yêu cầu xóa.');
      if (request.status !== 'pending') throw fail(409, 'Yêu cầu đã được xử lý, không thể hủy.');
      return request.update({ status: 'cancelled' }, { transaction });
    });
    return res.json({ success: true, message: 'Đã hủy yêu cầu xóa. Tin đăng được giữ lại.', data: { request } });
  } catch (error) { return respondError(res, error); }
};

const listRequests = async (req, res, own = false) => {
  try {
    const models = initModels(getSequelize());
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const status = req.query.status || (own ? 'all' : 'pending');
    if (!['all', 'pending', 'approved', 'rejected', 'cancelled'].includes(status)) throw fail(400, 'Trạng thái yêu cầu xóa không hợp lệ.');
    const where = own ? { user_id: req.user.id } : {};
    if (status !== 'all') where.status = status;
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    if (q) where[Op.or] = [
      { product_title: { [Op.like]: `%${q}%` } },
      { '$requester.username$': { [Op.like]: `%${q}%` } },
      { '$requester.full_name$': { [Op.like]: `%${q}%` } }
    ];
    const { count, rows } = await models.ProductDeletionRequest.findAndCountAll({
      where,
      include: [
        { model: models.Product, as: 'product', attributes: ['id', 'title', 'status'] },
        { model: models.User, as: 'requester', attributes: ['id', 'username', 'full_name'] },
        { model: models.User, as: 'reviewer', attributes: ['id', 'full_name'] }
      ],
      order: [['created_at', 'DESC'], ['id', 'DESC']], limit, offset: (page - 1) * limit, subQuery: false
    });
    const requests = await Promise.all(rows.map(async row => ({
      ...row.toJSON(),
      ...(!own && row.status === 'pending' && row.product_id ? { blockers: await deletionBlockers(models, row.product_id) } : {})
    })));
    return res.json({ success: true, data: { requests, total: count, page, totalPages: Math.ceil(count / limit) } });
  } catch (error) { return respondError(res, error); }
};

const reviewRequest = async (req, res) => {
  try {
    const id = parseId(req.params.id);
    const action = req.body?.action;
    if (!['approve', 'reject'].includes(action)) throw fail(400, 'Chọn duyệt xóa hoặc từ chối.');
    const note = text(req.body?.admin_note, action === 'reject');
    const models = initModels(getSequelize());
    const request = await models.sequelize.transaction(transactionOptions(models.sequelize), async transaction => {
      const initial = await models.ProductDeletionRequest.findByPk(id, { transaction });
      if (!initial) throw fail(404, 'Không tìm thấy yêu cầu xóa.');
      const product = initial.product_id ? await models.Product.findByPk(initial.product_id, { transaction, lock: transaction.LOCK.UPDATE }) : null;
      const request = await models.ProductDeletionRequest.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (request.status !== 'pending') throw fail(409, 'Yêu cầu đã được xử lý. Vui lòng làm mới danh sách.');
      if (!product) throw fail(409, 'Tin đăng không còn tồn tại. Vui lòng làm mới danh sách.');
      if (action === 'approve') {
        const blockers = await deletionBlockers(models, product.id, transaction);
        if (blockers.activeOrders) throw fail(409, 'Tin còn đơn hàng chưa hoàn tất. Hãy hoàn tất hoặc hủy đơn trước khi duyệt xóa.');
        if (blockers.unresolvedReports) throw fail(409, 'Tin còn báo cáo chưa xử lý. Hãy xử lý báo cáo trước khi duyệt xóa.');
      }
      await request.update({ status: action === 'approve' ? 'approved' : 'rejected', admin_note: note || null, reviewed_by: req.user.id, reviewed_at: new Date() }, { transaction });
      if (action === 'approve') {
        await destroyProduct({ models, product, transaction, adminId: req.user.id });
        request.product_id = null;
      }
      return request;
    });
    return res.json({ success: true, message: action === 'approve' ? 'Đã duyệt yêu cầu và xóa tin đăng thành công.' : 'Đã từ chối yêu cầu xóa. Tin đăng được giữ lại.', data: { request } });
  } catch (error) { return respondError(res, error); }
};

module.exports = { createRequest, cancelRequest, reviewRequest, listAdmin: (req, res) => listRequests(req, res), listMine: (req, res) => listRequests(req, res, true) };
