const assert = require('node:assert/strict');
const http = require('node:http');
const { test } = require('node:test');
const { Sequelize, DataTypes, QueryTypes } = require('sequelize');

process.env.NODE_ENV = 'test';

const initModels = require('../src/models');
const ensureUserMetadataColumns = require('../src/utils/ensureUserMetadataColumns');
const ensureProductMetadataColumns = require('../src/utils/ensureProductMetadataColumns');
const { getViolationBanThreshold } = require('../src/utils/recordProductViolation');

test('Nâng cấp dữ liệu cũ giữ nguyên tài khoản và khởi tạo bộ đếm bằng 0', async () => {
  const sequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false });
  try {
    const queryInterface = sequelize.getQueryInterface();
    await queryInterface.createTable('users', { id: { type: DataTypes.INTEGER, primaryKey: true } });
    await queryInterface.createTable('products', { id: { type: DataTypes.INTEGER, primaryKey: true } });
    await queryInterface.bulkInsert('users', [{ id: 12 }]);
    await queryInterface.bulkInsert('products', [{ id: 34 }]);
    await ensureUserMetadataColumns(sequelize);
    await ensureProductMetadataColumns(sequelize);
    // Chạy lại migration khi khởi động lần sau vẫn phải an toàn.
    await ensureUserMetadataColumns(sequelize);
    await ensureProductMetadataColumns(sequelize);
    assert.deepEqual(await sequelize.query('SELECT id, removed_violations_count FROM users', { type: QueryTypes.SELECT }), [
      { id: 12, removed_violations_count: 0 }
    ]);
    assert.deepEqual(await sequelize.query('SELECT id, violation_sanctioned, is_out_of_stock FROM products', { type: QueryTypes.SELECT }), [
      { id: 34, violation_sanctioned: 0, is_out_of_stock: 0 }
    ]);
  } finally {
    await sequelize.close();
  }
});

test('Khóa người bán sau các lần admin gỡ/xóa sản phẩm bị báo cáo', async (t) => {
  const previousThreshold = process.env.PRODUCT_VIOLATION_BAN_THRESHOLD;
  delete process.env.PRODUCT_VIOLATION_BAN_THRESHOLD;
  const sequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false, define: { underscored: true } });
  // API kiểm thử dùng DB riêng trong bộ nhớ, không chạm vào dữ liệu đang sử dụng.
  const database = require('../src/config/database');
  const originalGetSequelize = database.getSequelize;
  database.getSequelize = () => sequelize;
  const app = require('../src/app');
  const initSocketIO = require('../src/config/socket');
  const server = http.createServer(app);
  const io = initSocketIO(server);
  app.set('io', io);
  let chatSocket;

  try {
    const models = initModels(sequelize);
    await sequelize.sync();
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const request = async (method, path, body, token) => {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      return { status: response.status, ...(await response.json()) };
    };
    const register = async (username) => {
      const result = await request('POST', '/api/auth/register', {
        username, email: `${username}@example.com`, full_name: username, password: 'TestPassword123@'
      });
      assert.equal(result.status, 201);
      return result.data;
    };
    const admin = await register('moderation_admin');
    const seller = await register('moderation_seller');
    const reporter = await register('moderation_reporter');
    const category = await models.Category.create({ name: 'Kiểm thử vi phạm', slug: 'moderation-test' });
    const createProduct = (userId = seller.user.id) => models.Product.create({
      user_id: userId, category_id: category.id, title: 'Sản phẩm kiểm thử vi phạm',
      description: 'Mô tả sản phẩm kiểm thử', price: 1000, location: 'Hà Nội', status: 'approved'
    });
    const reportProduct = async (product, token = reporter.token) => {
      const result = await request('POST', '/api/reports', { product_id: product.id, reason: 'fake' }, token);
      assert.equal(result.status, 201);
      return result.data.report;
    };
    const processReport = (report, status = 'resolved', hide = true, token = admin.token) =>
      request('PATCH', `/api/admin/reports/${report.id}/process`, { status, hide_product: hide }, token);
    const sellerState = () => models.User.findByPk(seller.user.id);

    const firstProduct = await createProduct();
    const firstReport = await reportProduct(firstProduct);
    const secondReport = await reportProduct(firstProduct, admin.token);
    const firstReportPath = `/api/admin/reports/${firstReport.id}/process`;

    await t.test('Nhiều báo cáo, báo cáo bị bác bỏ và xử lý không gỡ tin đều không cộng vi phạm', async () => {
      for (const [status, hide] of [['reviewed', false], ['resolved', false], ['dismissed', false]]) {
        assert.equal((await processReport(firstReport, status, hide)).status, 200);
      }
      assert.equal((await sellerState()).removed_violations_count, 0);
      assert.equal((await models.Product.findByPk(firstProduct.id)).status, 'approved');
      assert.equal((await processReport(firstReport, 'dismissed', true)).status, 400);
      assert.equal((await request('PATCH', firstReportPath, { status: 'resolved', hide_product: 'false' }, admin.token)).status, 400);
      assert.equal((await processReport(firstReport, 'resolved', true, seller.token)).status, 403);
      assert.equal((await request('PATCH', firstReportPath, { status: 'resolved', hide_product: true })).status, 401);
    });

    await t.test('Một sản phẩm chỉ tính một vi phạm dù có nhiều báo cáo, gỡ lại và xóa tiếp', async () => {
      const removed = await processReport(firstReport);
      assert.equal(removed.status, 200);
      assert.equal(removed.data.report.product.status, 'rejected');
      assert.equal(removed.data.sanction.counted, true);
      assert.equal(removed.data.sanction.violationCount, 1);
      assert.equal(removed.data.sanction.threshold, 5);
      assert.equal(removed.data.sanction.newlyLocked, false);
      assert.equal((await processReport(firstReport)).data.sanction.counted, false);
      assert.equal((await processReport(secondReport)).data.sanction.counted, false);
      const deleted = await request('DELETE', `/api/products/${firstProduct.id}`, null, admin.token);
      assert.equal(deleted.status, 200);
      assert.equal(deleted.data.sanction.counted, false);
      assert.equal(await models.Product.findByPk(firstProduct.id), null);
      assert.equal((await sellerState()).removed_violations_count, 1);
    });

    await t.test('Người bán tự xóa, admin xóa tin không bị báo cáo/báo cáo bị bác bỏ không tăng bộ đếm', async () => {
      const ownProduct = await createProduct();
      await reportProduct(ownProduct);
      assert.equal((await request('DELETE', `/api/products/${ownProduct.id}`, null, seller.token)).status, 200);
      const cleanProduct = await createProduct();
      assert.equal((await request('DELETE', `/api/products/${cleanProduct.id}`, null, admin.token)).status, 200);
      const dismissedProduct = await createProduct();
      await processReport(await reportProduct(dismissedProduct), 'dismissed', false);
      assert.equal((await request('DELETE', `/api/products/${dismissedProduct.id}`, null, admin.token)).status, 200);
      assert.equal((await sellerState()).removed_violations_count, 1);
    });

    await t.test('Giao dịch lỗi không xóa tin hoặc ghi nhận vi phạm một phần', async () => {
      const product = await createProduct();
      await reportProduct(product);
      await sequelize.query(`CREATE TRIGGER prevent_test_product_delete BEFORE DELETE ON products WHEN OLD.id = ${product.id} BEGIN SELECT RAISE(ABORT, 'test rollback'); END`);
      try {
        assert.equal((await request('DELETE', `/api/products/${product.id}`, null, admin.token)).status, 500);
        assert.ok(await models.Product.findByPk(product.id));
        assert.equal((await models.Product.findByPk(product.id)).violation_sanctioned, false);
        assert.equal((await sellerState()).removed_violations_count, 1);
      } finally {
        await sequelize.query('DROP TRIGGER prevent_test_product_delete');
      }
    });

    let lastReport;
    await t.test('Cộng dồn gỡ/xóa các tin khác nhau và tự khóa đúng sản phẩm thứ 5', async () => {
      // Kết nối Socket.IO thật bằng giao thức Engine.IO để kiểm tra tài khoản bị ngắt chat.
      chatSocket = new WebSocket(`ws://127.0.0.1:${server.address().port}/socket.io/?EIO=4&transport=websocket`);
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Chat connection timed out')), 5000);
        chatSocket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Chat connection failed')); }, { once: true });
        chatSocket.addEventListener('message', (event) => {
          const packet = String(event.data);
          if (packet.startsWith('0')) chatSocket.send(`40${JSON.stringify({ token: seller.token })}`);
          if (packet.startsWith('40')) { clearTimeout(timer); resolve(); }
          if (packet === '2') chatSocket.send('3');
        });
      });
      const chatDisconnected = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Locked account remained connected to chat')), 5000);
        chatSocket.addEventListener('close', () => { clearTimeout(timer); resolve(); }, { once: true });
      });
      for (let count = 2; count <= 5; count++) {
        const product = await createProduct();
        const report = await reportProduct(product);
        const result = count % 2 === 0
          ? await request('DELETE', `/api/products/${product.id}`, null, admin.token)
          : await processReport(report);
        assert.equal(result.status, 200);
        assert.equal(result.data.sanction.violationCount, count);
        assert.equal(result.data.sanction.newlyLocked, count === 5);
        assert.equal((await sellerState()).status, count === 5 ? 'locked' : 'active');
        if (count === 5) lastReport = report;
      }
      await chatDisconnected;
      assert.equal((await request('POST', '/api/auth/login', { username: seller.user.username, password: 'TestPassword123@' })).status, 403);
      assert.equal((await request('POST', '/api/auth/google', { email: seller.user.email, sub: 'locked-google' })).status, 403);
      assert.equal((await request('GET', '/api/auth/me', null, seller.token)).status, 403);
      assert.equal((await request('POST', '/api/products', { title: 'Không được đăng' }, seller.token)).status, 403);
      const users = await request('GET', `/api/admin/users?q=${seller.user.username}`, null, admin.token);
      assert.equal(users.data.users[0].removed_violations_count, 5);
      assert.equal(users.data.violationBanThreshold, 5);
      const profile = await request('GET', `/api/admin/users/${seller.user.id}/profile`, null, admin.token);
      assert.equal(profile.data.user.removed_violations_count, 5);
      assert.equal(profile.data.violationBanThreshold, 5);
    });

    await t.test('Mở khóa thủ công giữ bộ đếm; xử lý trùng không khóa lại, vi phạm mới sẽ khóa lại', async () => {
      assert.equal((await request('PATCH', `/api/admin/users/${seller.user.id}/status`, { status: 'active' }, admin.token)).status, 200);
      const repeated = await processReport(lastReport);
      assert.equal(repeated.data.sanction.counted, false);
      assert.equal(repeated.data.sanction.newlyLocked, false);
      assert.equal((await sellerState()).status, 'active');
      const product = await createProduct();
      const result = await processReport(await reportProduct(product));
      assert.equal(result.data.sanction.violationCount, 6);
      assert.equal(result.data.sanction.newlyLocked, true);
    });

    await t.test('Đổi ngưỡng sang 10, kiểm tra cấu hình sai và bảo vệ tài khoản admin', async () => {
      process.env.PRODUCT_VIOLATION_BAN_THRESHOLD = '10';
      await request('PATCH', `/api/admin/users/${seller.user.id}/status`, { status: 'active' }, admin.token);
      for (let count = 7; count <= 10; count++) {
        const product = await createProduct();
        const result = await processReport(await reportProduct(product));
        assert.equal(result.data.sanction.threshold, 10);
        assert.equal(result.data.sanction.violationCount, count);
        assert.equal(result.data.sanction.newlyLocked, count === 10);
      }
      for (const value of ['', '0', '-1', 'abc', '5abc', '2.5']) {
        process.env.PRODUCT_VIOLATION_BAN_THRESHOLD = value;
        assert.equal(getViolationBanThreshold(), 5);
      }
      process.env.PRODUCT_VIOLATION_BAN_THRESHOLD = '1';
      const adminProduct = await createProduct(admin.user.id);
      const result = await processReport(await reportProduct(adminProduct));
      assert.equal(result.data.sanction.counted, false);
      assert.equal((await models.User.findByPk(admin.user.id)).status, 'active');
    });
  } finally {
    chatSocket?.close();
    server.closeAllConnections();
    await new Promise(resolve => io.close(resolve));
    await sequelize.close();
    database.getSequelize = originalGetSequelize;
    if (previousThreshold === undefined) delete process.env.PRODUCT_VIOLATION_BAN_THRESHOLD;
    else process.env.PRODUCT_VIOLATION_BAN_THRESHOLD = previousThreshold;
  }
});
