const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Sequelize, DataTypes } = require('sequelize');

test('Warranty data survives create/edit and cannot bypass review or ownership', async () => {
  const sequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false, define: { underscored: true } });
  const database = require('../src/config/database');
  const original = database.getSequelize;
  database.getSequelize = () => sequelize;
  const express = require('express');
  const app = express();
  app.use(express.json());
  const controller = require('../src/controllers/productController');
  let actor;
  app.use((req, res, next) => { req.user = actor; next(); });
  app.post('/products', require('../src/middlewares/upload').uploadProductImages, controller.createProduct);
  app.put('/products/:id', require('../src/middlewares/upload').uploadProductImages, controller.updateProduct);
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const { User, Category, Product } = require('../src/models')(sequelize);
    await sequelize.sync();
    const admin = await User.create({ username: 'warranty_admin', email: 'wa@example.com', full_name: 'Admin', role: 'admin' });
    const seller = await User.create({ username: 'warranty_seller', email: 'ws@example.com', full_name: 'Seller' });
    const other = await User.create({ username: 'warranty_other', email: 'wo@example.com', full_name: 'Other' });
    const category = await Category.create({ name: 'Warranty test', slug: 'warranty-test' });
    actor = admin;
    const request = async (method, path, body) => {
      const multipart = body instanceof FormData;
      const response = await fetch(base + path, { method, headers: multipart ? {} : { 'Content-Type': 'application/json' }, body: multipart ? body : JSON.stringify(body) });
      return { status: response.status, ...await response.json() };
    };
    const values = { title: 'Sản phẩm bảo hành', description: 'Mô tả sản phẩm bảo hành.', price: 100000, category_id: category.id, location: 'Hà Nội', has_warranty: true, warranty_duration: ' 3 tháng ', warranty_policy: ' Người bán bảo hành lỗi phần cứng. ' };
    const created = await request('POST', '/products', values);
    assert.equal(created.status, 201, created.message);
    const id = created.data.product.id;
    assert.equal(created.data.product.warranty_duration, '3 tháng');
    assert.equal(created.data.product.has_warranty, true);
    const saleDetails = {
      defect_details: 'Xước nhẹ, đã thay pin.', accessories: 'Hộp và sạc.',
      delivery_method: 'both', delivery_details: 'Người mua trả phí giao hàng.',
      return_policy: 'Đổi trả trong 3 ngày nếu sai mô tả.', is_negotiable: true
    };
    const withDetails = await request('POST', '/products', { ...values, ...saleDetails });
    assert.equal(withDetails.status, 201, withDetails.message);
    for (const [field, value] of Object.entries(saleDetails)) assert.equal(withDetails.data.product[field], value);
    const plain = await request('POST', '/products', { ...values, has_warranty: false });
    assert.equal(plain.status, 201);
    assert.equal(plain.data.product.warranty_policy, null);
    const multipart = new FormData();
    multipart.append('has_warranty', 'true');
    multipart.append('warranty_duration', '6 tháng');
    multipart.append('warranty_policy', 'Bảo hành tại cửa hàng.');
    for (const [field, value] of Object.entries(saleDetails)) multipart.append(field, String(value));
    assert.equal((await request('PUT', `/products/${id}`, multipart)).status, 200);
    assert.equal((await Product.findByPk(id)).warranty_duration, '6 tháng');
    assert.equal((await request('PUT', `/products/${id}`, { title: 'Tiêu đề được sửa' })).status, 200);
    assert.equal((await Product.findByPk(id)).has_warranty, true);
    for (const [field, value] of Object.entries(saleDetails)) assert.equal((await Product.findByPk(id))[field], value);
    for (const invalid of [
      { defect_details: {} }, { defect_details: 'a'.repeat(1001) }, { accessories: 'a'.repeat(501) },
      { delivery_method: 'unknown' }, { delivery_details: [] }, { delivery_details: 'a'.repeat(501) },
      { return_policy: 'a'.repeat(1001) }, { is_negotiable: 'yes' }, { is_negotiable: null }
    ]) {
      assert.equal((await request('PUT', `/products/${id}`, invalid)).status, 400);
      assert.equal((await Product.findByPk(id)).defect_details, saleDetails.defect_details);
    }
    assert.equal((await request('POST', '/products', { ...values, delivery_method: 'unknown' })).status, 400);
    for (const invalid of [{ has_warranty: 'yes' }, { warranty_duration: '' }, { warranty_policy: ' ' }, { warranty_policy: {} }, { warranty_duration: 'a'.repeat(101) }, { warranty_policy: 'a'.repeat(1001) }]) {
      const response = await request('PUT', `/products/${id}`, invalid);
      assert.equal(response.status, 400, JSON.stringify(invalid));
      assert.equal((await Product.findByPk(id)).warranty_duration, '6 tháng');
    }
    assert.equal((await request('POST', '/products', { ...values, warranty_policy: '' })).status, 400);
    actor = other;
    assert.equal((await request('PUT', `/products/${id}`, { has_warranty: false, accessories: 'Changed by another user' })).status, 403);
    assert.equal((await Product.findByPk(id)).accessories, saleDetails.accessories);
    await Product.update({ user_id: seller.id }, { where: { id } });
    actor = seller;
    assert.equal((await request('PUT', `/products/${id}`, { warranty_duration: '1 năm' })).status, 200);
    assert.equal((await Product.findByPk(id)).status, 'pending');
    assert.equal((await request('PUT', `/products/${id}`, { has_warranty: false })).status, 200);
    const cleared = await Product.findByPk(id);
    assert.equal(cleared.has_warranty, false);
    assert.equal(cleared.warranty_duration, null);
    assert.equal(cleared.warranty_policy, null);
    assert.equal((await request('PUT', `/products/${id}`, {
      defect_details: '', accessories: '', delivery_method: '', delivery_details: '', return_policy: '', is_negotiable: 'false'
    })).status, 200);
    const clearedDetails = await Product.findByPk(id);
    for (const field of ['defect_details', 'accessories', 'delivery_method', 'delivery_details', 'return_policy']) assert.equal(clearedDetails[field], null);
    assert.equal(clearedDetails.is_negotiable, false);
  } finally {
    await new Promise(resolve => server.close(resolve));
    database.getSequelize = original;
    await sequelize.close();
  }
});

test('Existing product tables receive warranty columns without losing data', async () => {
  const sequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false });
  try {
    const qi = sequelize.getQueryInterface();
    await qi.createTable('products', { id: { type: DataTypes.INTEGER, primaryKey: true } });
    await qi.bulkInsert('products', [{ id: 1 }]);
    const migrate = require('../src/utils/ensureProductMetadataColumns');
    await migrate(sequelize);
    await migrate(sequelize);
    const [rows] = await sequelize.query('SELECT * FROM products');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].has_warranty, 0);
    assert.equal(rows[0].warranty_policy, null);
    assert.equal(rows[0].is_negotiable, 0);
    for (const field of ['defect_details', 'accessories', 'delivery_method', 'delivery_details', 'return_policy']) assert.equal(rows[0][field], null);
  } finally { await sequelize.close(); }
});
