const { Op, Transaction } = require('sequelize');
const fs = require('node:fs');
const path = require('node:path');
const { recordProductViolation } = require('./recordProductViolation');

const transactionOptions = sequelize => sequelize.getDialect() === 'sqlite' ? { type: Transaction.TYPES.IMMEDIATE } : {};

const hasPendingDeletion = (models, productId, transaction) => models.ProductDeletionRequest.findOne({
  where: { product_id: productId, status: 'pending' }, transaction
});

const attachDeletionRequests = async (models, products) => {
  const rows = products.map(product => typeof product.toJSON === 'function' ? product.toJSON() : product);
  if (!rows.length) return rows;
  const requests = await models.ProductDeletionRequest.findAll({
    where: { product_id: { [Op.in]: rows.map(product => product.id) } },
    order: [['id', 'DESC']]
  });
  const latest = new Map();
  for (const request of requests) if (!latest.has(request.product_id)) latest.set(request.product_id, request.toJSON());
  return rows.map(product => ({ ...product, deletion_request: latest.get(product.id) || null }));
};

const deletionBlockers = async (models, productId, transaction) => {
  const [activeOrders, unresolvedReports] = await Promise.all([
    models.Order.count({ where: { product_id: productId, status: { [Op.in]: ['pending', 'confirmed', 'shipping'] } }, transaction }),
    models.Report.count({ where: { product_id: productId, status: { [Op.in]: ['pending', 'reviewed'] } }, transaction })
  ]);
  return { activeOrders, unresolvedReports };
};

// Remove files only after commit; histories keep their snapshots when the product is removed.
const destroyProduct = async ({ models, product, transaction, adminId, moderation = false }) => {
  const images = await models.ProductImage.findAll({ where: { product_id: product.id }, transaction });
  let sanction = null;
  if (moderation && await models.Report.count({ where: { product_id: product.id, status: { [Op.in]: ['pending', 'reviewed', 'resolved'] } }, transaction })) {
    sanction = await recordProductViolation({ Product: models.Product, User: models.User, productId: product.id, userId: product.user_id, transaction });
  }
  await models.ProductDeletionRequest.update({
    status: 'approved', reviewed_by: adminId, reviewed_at: new Date(),
    admin_note: moderation ? 'Tin đăng đã được quản trị viên xóa trực tiếp.' : null
  }, { where: { product_id: product.id, status: 'pending' }, transaction });
  await models.PromotionPurchase.update({ status: 'rejected', admin_note: 'Tin đăng đã được xóa; dịch vụ chưa được kích hoạt.' }, {
    where: { product_id: product.id, status: 'pending' }, transaction
  });
  await product.destroy({ transaction });
  transaction.afterCommit(() => {
    const directory = path.resolve(__dirname, '../../public/uploads/products');
    for (const image of images) {
      if (!image.image_url?.startsWith('/uploads/products/')) continue;
      const file = path.resolve(directory, image.image_url.slice('/uploads/products/'.length));
      if (!file.startsWith(directory + path.sep)) continue;
      try { fs.unlinkSync(file); }
      catch (error) { if (error.code !== 'ENOENT') console.error('Lỗi xóa ảnh tin đăng:', error.message); }
    }
  });
  return sanction;
};

module.exports = { transactionOptions, hasPendingDeletion, attachDeletionRequests, deletionBlockers, destroyProduct };
