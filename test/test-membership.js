const assert = require('node:assert/strict');
const http = require('node:http');
const { test } = require('node:test');
const { Sequelize } = require('sequelize');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.PAYMENT_MODE = 'sandbox';
process.env.PAYMENT_WEBHOOK_SECRET = 'membership-test-secret-only';

test('Hội viên, hạn mức, thanh toán đã xác minh và quảng bá tin', async t => {
  const sequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false, define: { underscored: true } });
  const database = require('../src/config/database');
  database.getSequelize = () => sequelize;
  const models = require('../src/models')(sequelize);
  const app = require('../src/app');
  const server = http.createServer(app);
  try {
    await sequelize.sync();
    await require('../src/utils/ensureMembershipData')(sequelize);
    const { User, Category, Product, MembershipPlan, ServicePackage, PaymentOrder, PaymentTransaction, UserQuota, UserSubscription, QuotaUsageLog } = models;
    const seller = await User.create({ username: 'membership_seller', email: 'membership-seller@example.com', full_name: 'Người bán hội viên' });
    const other = await User.create({ username: 'membership_other', email: 'membership-other@example.com', full_name: 'Người khác' });
    const admin = await User.create({ username: 'membership_admin', email: 'membership-admin@example.com', full_name: 'Admin', role: 'admin' });
    const category = await Category.create({ name: 'Danh mục hội viên', slug: 'membership-test' });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const token = user => jwt.sign({ id: user.id }, process.env.JWT_SECRET || 'patuhi_super_secret_jwt_key_2026_xyz!');
    const request = async (method, path, user, body, headers = {}) => {
      const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${token(user)}` } : {}), ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      return { status: response.status, ...await response.json() };
    };
    const sign = require('../src/controllers/paymentController').signWebhookPayload;
    const pay = async order => {
      const payload = { reference: order.reference, amount: Number(order.amount), transaction_id: `TX-${order.reference}` };
      return request('POST', '/payments/webhook', null, payload, { 'x-patuhi-signature': sign(payload) });
    };
    const newListing = () => request('POST', '/products', seller, { title: 'Sản phẩm kiểm thử hội viên', description: 'Mô tả sản phẩm kiểm thử đầy đủ', price: 50000, category_id: category.id, location: 'Hà Nội' });
    let product;

    await t.test('Bảng giá từ DB, FREE có 30 lượt và 15 tin; API hạn mức yêu cầu đăng nhập', async () => {
      assert.equal((await request('GET', '/membership/me')).status, 401);
      const plans = await request('GET', '/membership/plans');
      assert.equal(plans.status, 200);
      assert.deepEqual(plans.data.plans.map(plan => [plan.code, Number(plan.price), plan.listing_quota, plan.active_listing_limit]), [['free', 0, 30, 15], ['pro', 99000, 100, 50], ['vip', 199000, 300, 150]]);
      const state = await request('GET', '/membership/me', seller);
      assert.equal(state.status, 200, state.message);
      assert.equal(state.data.membership.plan.code, 'free');
      assert.equal(state.data.membership.quotas.listings.remaining, 30);
      assert.equal(state.data.membership.quotas.active_listings.limit, 15);
      assert.equal((await request('GET', '/services')).data.services.length, 6);
    });

    await t.test('Tin mới trừ lượt, sửa không trừ, xóa không hoàn; hết lượt và hạn mức hoạt động bị chặn', async () => {
      const created = await newListing();
      assert.equal(created.status, 201, created.message);
      product = await Product.findByPk(created.data.product.id);
      const quota = await UserQuota.findOne({ where: { user_id: seller.id } });
      assert.equal(quota.listing_used, 1);
      assert.equal((await request('PUT', `/products/${product.id}`, seller, { title: 'Sản phẩm sửa nội dung' })).status, 200);
      assert.equal((await quota.reload()).listing_used, 1);
      const another = await newListing();
      assert.equal(another.status, 201, another.message);
      assert.equal((await request('DELETE', `/products/${another.data.product.id}`, seller)).status, 200);
      assert.equal((await quota.reload()).listing_used, 2);
      await quota.update({ listing_used: quota.listing_limit });
      const exhausted = await newListing();
      assert.equal(exhausted.status, 429, exhausted.message);
      assert.equal(exhausted.code, 'LISTING_QUOTA_EXHAUSTED');
      await quota.update({ listing_used: 2, active_listing_limit: 1 });
      assert.equal((await newListing()).status, 409);
      await quota.update({ active_listing_limit: 15 });
      assert.equal(await QuotaUsageLog.count({ where: { user_id: seller.id, action: 'create_listing' } }), 2);
    });

    await t.test('Tạo đơn theo giá backend; chữ ký sai/số tiền sai không kích hoạt; callback lặp chỉ xử lý một lần', async () => {
      const created = await request('POST', '/payments/create', seller, { item_type: 'membership', item_code: 'pro', quantity: 1, amount: 1, listing_quota: 99999 });
      assert.equal(created.status, 201, created.message);
      const order = created.data.order;
      assert.equal(Number(order.amount), 99000);
      assert.equal((await request('GET', '/membership/me', seller)).data.membership.plan.code, 'free');
      const payload = { reference: order.reference, amount: 99000, transaction_id: `TX-${order.reference}` };
      assert.equal((await request('POST', '/payments/webhook', null, payload, { 'x-patuhi-signature': 'bad' })).status, 401);
      const wrongAmount = { ...payload, amount: 1 };
      assert.equal((await request('POST', '/payments/webhook', null, wrongAmount, { 'x-patuhi-signature': sign(wrongAmount) })).status, 409);
      assert.equal(await PaymentTransaction.count(), 0);
      assert.equal((await pay(order)).status, 200);
      const replay = await pay(order);
      assert.equal(replay.status, 200, replay.message);
      assert.equal(replay.data.duplicate, true);
      assert.equal(await PaymentTransaction.count(), 1);
      const state = (await request('GET', '/membership/me', seller)).data.membership;
      assert.equal(state.plan.code, 'pro');
      assert.equal(state.quotas.boosts.remaining, 20);
      assert.equal(state.quotas.vip.remaining, 3);
      assert.equal(state.quotas.listings.remaining, 100);
      assert.equal((await product.reload()).vip_until, null);
    });

    await t.test('Đẩy tin và VIP kiểm tra quyền, phê duyệt, lượt và cooldown; giữ nguyên ngày tạo', async () => {
      await product.update({ status: 'approved' });
      const createdAt = product.createdAt.toISOString();
      assert.equal((await request('POST', `/products/${product.id}/boost`, other)).status, 404);
      assert.equal((await request('POST', `/products/${product.id}/boost`, seller)).status, 200);
      assert.equal((await product.reload()).createdAt.toISOString(), createdAt);
      assert.ok(product.bumped_at);
      assert.equal((await request('POST', `/products/${product.id}/boost`, seller)).status, 429);
      assert.equal((await request('GET', '/membership/me', seller)).data.membership.quotas.boosts.remaining, 19);
      assert.equal((await request('POST', `/products/${product.id}/promote`, seller)).status, 200);
      const firstEnd = new Date((await product.reload()).vip_until).getTime();
      assert.equal((await request('POST', `/products/${product.id}/promote`, seller)).status, 200);
      assert.equal(new Date((await product.reload()).vip_until).getTime() - firstEnd, 3 * 86400000);
      assert.equal((await request('POST', `/products/${product.id}/promote`, seller)).status, 200);
      assert.equal((await request('POST', `/products/${product.id}/promote`, seller)).status, 409);
      const state = (await request('GET', '/membership/me', seller)).data.membership;
      assert.equal(state.quotas.vip.remaining, 0);
      assert.equal((await request('GET', '/membership/usage', seller)).status, 200);
    });

    await t.test('Mua lẻ cộng thời hạn VIP, thêm lượt đăng không tăng giới hạn tin hoạt động', async () => {
      const originalEnd = new Date((await product.reload()).vip_until).getTime();
      const vip = await request('POST', '/payments/create', seller, { item_type: 'service', item_code: 'vip_3d', product_id: product.id, quantity: 1, duration_days: 1000, amount: 1 });
      assert.equal(vip.status, 201, vip.message);
      assert.equal(Number(vip.data.order.amount), 25000);
      assert.equal((await pay(vip.data.order)).status, 200);
      assert.equal(new Date((await product.reload()).vip_until).getTime() - originalEnd, 3 * 86400000);
      const before = (await request('GET', '/membership/me', seller)).data.membership;
      const extra = await request('POST', '/payments/create', seller, { item_type: 'service', item_code: 'extra_listing', quantity: 2 });
      assert.equal(extra.status, 201, extra.message);
      assert.equal((await pay(extra.data.order)).status, 200);
      const after = (await request('GET', '/membership/me', seller)).data.membership;
      assert.equal(after.quotas.listings.extra, before.quotas.listings.extra + 2);
      assert.equal(after.quotas.active_listings.limit, before.quotas.active_listings.limit);
      assert.equal((await request('GET', '/payments/history', other)).data.orders.length, 0);
    });

    await t.test('Sandbox chỉ dùng ngoài production và chỉ chủ đơn được xác nhận', async () => {
      const created = await request('POST', '/payments/create', seller, { item_type: 'service', item_code: 'extra_listing', quantity: 1 });
      const id = created.data.order.id;
      assert.equal((await request('POST', `/payments/${id}/sandbox-confirm`, other)).status, 404);
      process.env.NODE_ENV = 'production';
      assert.equal((await request('POST', `/payments/${id}/sandbox-confirm`, seller)).status, 404);
      process.env.NODE_ENV = 'test';
      assert.equal((await request('POST', `/payments/${id}/sandbox-confirm`, seller)).status, 200);
      assert.equal((await request('POST', `/payments/${id}/sandbox-confirm`, seller)).status, 200);
      assert.equal(await PaymentTransaction.count({ where: { payment_order_id: id } }), 1);
    });

    await t.test('Admin sửa giá và quyền lợi, giới hạn quyền thành viên và ghi nhật ký', async () => {
      const pro = await MembershipPlan.findOne({ where: { code: 'pro' } });
      assert.equal((await request('PATCH', `/admin/membership/plans/${pro.id}`, seller, { price: 1 })).status, 403);
      assert.equal((await request('PATCH', `/admin/membership/plans/${pro.id}`, admin, { listing_quota: -1 })).status, 400);
      assert.equal((await request('PATCH', `/admin/membership/plans/${pro.id}`, admin, { price: 109000, listing_quota: 110 })).status, 200);
      const updated = (await request('GET', '/membership/plans')).data.plans.find(plan => plan.code === 'pro');
      assert.equal(Number(updated.price), 109000);
      assert.equal(updated.listing_quota, 110);
      assert.equal((await request('GET', '/membership/me', seller)).data.membership.quotas.listings.limit, 100);
      const service = await ServicePackage.findOne({ where: { code: 'extra_listing' } });
      assert.equal((await request('PATCH', `/admin/membership/services/${service.id}`, admin, { price: 6000 })).status, 200);
      assert.equal((await request('GET', '/admin/membership/overview', admin)).status, 200);
      assert.equal((await request('GET', '/admin/payments', admin)).status, 200);
      assert.equal((await request('GET', '/admin/quota-usage', admin)).status, 200);
      assert.equal((await request('PATCH', `/admin/users/${seller.id}/quotas`, admin, { extra_listings: 5, reason: 'Tặng lượt kiểm thử' })).status, 200);
      assert.ok(await QuotaUsageLog.count({ where: { action: 'admin_quota_adjustment' } }));
    });

    await t.test('Hết hạn về FREE; giữ VIP mua lẻ và tạm ẩn phần tin vượt hạn mức', async () => {
      const oldQuota = await UserQuota.findOne({ where: { user_id: seller.id }, order: [['period_start', 'DESC']] });
      await oldQuota.destroy();
      const now = Date.now();
      await UserSubscription.update({ starts_at: new Date(now - 40 * 86400000), ends_at: new Date(now - 86400000) }, { where: { user_id: seller.id } });
      const extra = await Product.bulkCreate(Array.from({ length: 17 }, (_, index) => ({ user_id: seller.id, category_id: category.id, title: `Tin dư hạn mức ${index}`, description: 'Mô tả tin đăng', price: 1000, location: 'Hà Nội', status: 'approved' })));
      const vipUntil = (await product.reload()).vip_until.toISOString();
      const result = await request('GET', '/membership/me', seller);
      assert.equal(result.status, 200, result.message);
      assert.equal(result.data.membership.plan.code, 'free');
      assert.equal(result.data.membership.quotas.listings.limit, 30);
      assert.equal(result.data.membership.quotas.active_listings.limit, 15);
      assert.equal(result.data.temporarily_hidden_listings.length, 3);
      assert.equal((await product.reload()).vip_until.toISOString(), vipUntil);
      const hiddenId = result.data.temporarily_hidden_listings[0].id;
      assert.equal((await request('GET', `/products/${hiddenId}`)).status, 403);
      assert.equal((await request('POST', '/membership/listings/restore', seller, { product_ids: [hiddenId] })).status, 409);
      await request('PATCH', `/products/${extra[0].id}/status`, seller, { status: 'sold' });
      const restored = await request('POST', '/membership/listings/restore', seller, { product_ids: [hiddenId] });
      assert.equal(restored.status, 200, restored.message);
      assert.equal(restored.data.products[0].quota_hidden, false);
    });
  } finally {
    if (server.listening) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    await sequelize.close();
  }
});
