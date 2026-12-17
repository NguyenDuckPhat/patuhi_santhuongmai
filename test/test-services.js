const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const { Sequelize } = require('sequelize');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';

const catalog = [
  { code: 'seller_pro', name: 'Gói người bán PRO', price: 99000, unit: 'tháng', durationDays: 30, icon: 'bi-patch-check-fill' },
  { code: 'professional_store', name: 'Gian hàng chuyên nghiệp', price: 199000, unit: 'tháng', durationDays: 30, icon: 'bi-shop-window' },
  { code: 'bump_listing', name: 'Đẩy tin lên đầu', price: 5000, unit: 'lượt', durationDays: 0 }
];

function servicesPage() {
  const elements = new Map();
  const context = vm.createContext({
    Intl, Date, URLSearchParams,
    location: { search: '', pathname: '/services', href: '' },
    document: {
      addEventListener() {},
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, { innerHTML: '', querySelectorAll: () => [] });
        return elements.get(id);
      }
    },
    localStorage: { getItem: () => 'test-token' }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/js/services.js'), 'utf8'), context);
  context.catalog = catalog;
  vm.runInContext('promotionServices = catalog; serviceUser = { id: 1 };', context);
  return { context, elements };
}

test('Gói chỉ được đánh dấu đang sử dụng trong đúng thời gian hiệu lực và đúng loại dịch vụ', () => {
  const { context, elements } = servicesPage();
  const now = Date.now();
  const active = { service_code: 'seller_pro', status: 'approved', starts_at: new Date(now - 60000).toISOString(), ends_at: new Date(now + 60000).toISOString() };
  context.purchase = active;
  context.now = now;
  for (const [purchase, expected] of [
    [active, 'Đang sử dụng'],
    [{ ...active, status: 'pending' }, 'Chờ thanh toán'],
    [{ ...active, status: 'rejected' }, 'Từ chối'],
    [{ ...active, starts_at: new Date(now + 30000).toISOString() }, 'Sắp có hiệu lực'],
    [{ ...active, ends_at: new Date(now).toISOString() }, 'Đã hết hạn'],
    [{ ...active, starts_at: null, ends_at: null }, 'Đã xác nhận']
  ]) {
    context.purchase = purchase;
    assert.equal(vm.runInContext('getPurchaseStatus(purchase, catalog[0], now)[0]', context), expected);
  }
  context.purchase = { ...active, service_code: 'bump_listing', ends_at: null };
  assert.equal(vm.runInContext('getPurchaseStatus(purchase, catalog[2], now)[0]', context), 'Đã thực hiện');
  context.purchase = active;
  assert.equal(vm.runInContext('isActivePurchase(purchase, catalog[1], now)', context), false);
  vm.runInContext('activePromotionPurchases = [purchase]; renderPromotionCatalog(); renderActiveServices();', context);
  const cards = elements.get('services-grid').innerHTML;
  assert.equal((cards.match(/Đang sử dụng/g) || []).length, 1);
  assert.match(elements.get('active-services-list').innerHTML, /Gói người bán PRO/);
  assert.match(elements.get('active-services-list').innerHTML, /Có hiệu lực đến/);
  vm.runInContext('activePromotionPurchases = []; renderActiveServices();', context);
  assert.match(elements.get('active-services-list').innerHTML, /Đăng tin miễn phí/);
});

test('Làm mới cập nhật gói hiện tại, lịch sử và thông báo lỗi tải dữ liệu', async () => {
  const { context, elements } = servicesPage();
  const now = Date.now();
  const active = { service_code: 'seller_pro', status: 'approved', starts_at: new Date(now - 60000).toISOString(), ends_at: new Date(now + 60000).toISOString() };
  context.fetch = async () => ({ ok: true, json: async () => ({ data: { services: catalog, purchases: [{ service_code: 'professional_store', status: 'pending', reference: 'PTTEST', amount: 199000 }], activePurchases: [active] } }) });
  await vm.runInContext('loadPromotionPurchases()', context);
  assert.match(elements.get('active-services-list').innerHTML, /Gói người bán PRO/);
  assert.match(elements.get('purchase-history').innerHTML, /Chờ thanh toán/);
  context.fetch = async () => { throw new Error('Mất kết nối'); };
  await vm.runInContext('loadPromotionPurchases()', context);
  assert.match(elements.get('active-services-list').innerHTML, /Chưa thể kiểm tra/);
  assert.doesNotMatch(elements.get('active-services-list').innerHTML, /Đăng tin miễn phí/);
  assert.doesNotMatch(elements.get('services-grid').innerHTML, /Đang sử dụng/);
});

test('Chọn tin đăng trước, mở sẵn tin từ liên kết và yêu cầu chọn tin trước khi chọn quảng cáo', async () => {
  const elements = new Map();
  const makeElement = id => {
    let innerHTML = '';
    const element = { id, value: '', textContent: '', required: false, disabled: false, max: '', focused: false,
      classList: { toggle() {}, remove() {}, add() {} }, querySelectorAll: () => [], scrollIntoView() {}, focus() { this.focused = true; } };
    Object.defineProperty(element, 'innerHTML', {
      get: () => innerHTML,
      set: value => {
        innerHTML = value;
        const firstOption = String(value).match(/<option value="([^"]+)"/);
        if (firstOption && !element.value) element.value = firstOption[1];
      }
    });
    elements.set(id, element);
    return element;
  };
  for (const id of [
    'selected-service-code', 'selected-service-description', 'promotion-product-select',
    'service-product-summary-group', 'service-product-summary', 'service-quantity-group',
    'service-quantity', 'service-quantity-hint', 'banner-fields', 'campaign-title',
    'campaign-image', 'campaign-target', 'purchase-section', 'service-total'
  ]) makeElement(id);
  const toastMessages = [];
  const context = vm.createContext({
    Intl, Date, URLSearchParams,
    location: { search: '?product_id=31', pathname: '/services', href: '' },
    document: { addEventListener() {}, getElementById: id => elements.get(id) || makeElement(id) },
    localStorage: { getItem: () => 'test-token' },
    PatuhiApp: { showToast: (message) => toastMessages.push(message) }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/js/services.js'), 'utf8'), context);
  context.catalog = [{ code: 'featured_listing', name: 'Tin nổi bật', packageName: 'Pro', packageGroup: 'listing', price: 10000, unit: 'ngày', maxUnits: 30, requiresProduct: true }];
  context.products = [{ id: 31, title: 'Bài cần quảng bá', status: 'approved' }, { id: 45, title: 'Bài khác', status: 'approved' }];
  context.fetch = async () => ({ ok: true, json: async () => ({ data: { products: context.products } }) });
  vm.runInContext('promotionServices = catalog; serviceUser = { id: 1 };', context);
  assert.equal(vm.runInContext('requestedPromotionProductId', context), '31');
  await vm.runInContext('loadSellerProducts()', context);
  assert.equal(elements.get('promotion-product-select').value, '31');
  vm.runInContext('serviceProducts = products; document.getElementById("promotion-product-select").value = ""; selectPromotionService("featured_listing");', context);
  assert.equal(elements.get('selected-service-code').value, '');
  assert.equal(elements.get('promotion-product-select').focused, true);
  assert.match(toastMessages[0], /chọn một tin đăng/);
  vm.runInContext('document.getElementById("promotion-product-select").value = "31"; selectPromotionService("featured_listing");', context);
  assert.equal(elements.get('selected-service-code').value, 'featured_listing');
  assert.equal(elements.get('service-product-summary').textContent, 'Bài cần quảng bá');
  assert.match(elements.get('selected-service-description').textContent, /Gói Pro · Tin nổi bật/);
});

test('API dịch vụ: lịch sử, thanh toán demo và kích hoạt gói', async (t) => {
  const temporaryDirectory = fs.mkdtempSync(path.join(__dirname, '.tmp-services-'));
  const sequelize = new Sequelize({ dialect: 'sqlite', storage: path.join(temporaryDirectory, 'services.sqlite'), logging: false, define: { underscored: true } });
  const database = require('../src/config/database');
  const originalGetSequelize = database.getSequelize;
  database.getSequelize = () => sequelize;
  const initModels = require('../src/models');
  const app = require('../src/app');
  const server = http.createServer(app);
  try {
    const { User, PromotionPurchase, Product, Category } = initModels(sequelize);
    await sequelize.sync();
    const user = await User.create({ username: 'services_seller', email: 'services-seller@example.com', full_name: 'Người bán kiểm thử' });
    const otherUser = await User.create({ username: 'services_other', email: 'services-other@example.com', full_name: 'Người bán khác' });
    const admin = await User.create({ username: 'services_admin', email: 'services-admin@example.com', full_name: 'Quản trị viên', role: 'admin' });
    const now = Date.now();
    const active = await PromotionPurchase.create({ user_id: user.id, service_code: 'seller_pro', amount: 99000, reference: 'PTACTIVE', status: 'approved', starts_at: new Date(now - 86400000), ends_at: new Date(now + 86400000), createdAt: new Date(now - 86400000) });
    await PromotionPurchase.bulkCreate([
      { user_id: user.id, service_code: 'professional_store', amount: 199000, reference: 'PTSCHEDULED', status: 'approved', starts_at: new Date(now + 86400000), ends_at: new Date(now + 172800000) },
      { user_id: user.id, service_code: 'seller_pro', amount: 99000, reference: 'PTEXPIRED', status: 'approved', starts_at: new Date(now - 172800000), ends_at: new Date(now - 86400000) },
      { user_id: otherUser.id, service_code: 'professional_store', amount: 199000, reference: 'PTOTHER', status: 'approved', starts_at: new Date(now - 86400000), ends_at: new Date(now + 86400000) },
      ...Array.from({ length: 101 }, (_, index) => ({ user_id: user.id, service_code: 'professional_store', amount: 199000, reference: `PTPENDING${index}`, status: 'pending' }))
    ]);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET || 'patuhi_super_secret_jwt_key_2026_xyz!');
    const otherToken = jwt.sign({ id: otherUser.id }, process.env.JWT_SECRET || 'patuhi_super_secret_jwt_key_2026_xyz!');
    const adminToken = jwt.sign({ id: admin.id }, process.env.JWT_SECRET || 'patuhi_super_secret_jwt_key_2026_xyz!');
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const url = `${baseUrl}/api/promotions/mine`;
    const api = async (method, endpoint, body, authToken = token) => {
      const response = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      return { status: response.status, ...await response.json() };
    };
    const create = async (payload, authToken = token) => {
      const result = await api('POST', '/api/promotions/purchases', payload, authToken);
      assert.equal(result.status, 201, result.message);
      return result.data.purchase;
    };
    const confirm = (id, authToken = token, body) => api('POST', `/api/promotions/purchases/${id}/confirm-payment`, body, authToken);
    const catalogResponse = await fetch(`${baseUrl}/api/promotions/services`);
    const { data: catalogData } = await catalogResponse.json();
    assert.equal(catalogResponse.status, 200);
    assert.equal(catalogData.payment.mode, 'demo');
    assert.match(catalogData.payment.accountNumber, /DEMO/);
    assert.deepEqual(catalogData.services.filter(service => service.packageGroup === 'listing').map(service => [service.packageName, service.code, service.price, service.requiresProduct]), [
      ['Basic', 'bump_listing', 5000, true],
      ['Pro', 'featured_listing', 10000, true],
      ['Pro Max', 'vip_listing', 30000, true]
    ]);
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(response.status, 200);
    const { data } = await response.json();
    assert.equal(data.purchases.length, 100);
    assert.equal(data.purchases.some(purchase => purchase.id === active.id), false);
    assert.deepEqual(data.activePurchases.map(purchase => purchase.id), [active.id]);
    assert.ok(data.activePurchases.every(purchase => purchase.user_id === user.id));
    assert.equal((await fetch(url)).status, 401);

    const category = await Category.create({ name: 'Dịch vụ kiểm thử', slug: 'services-test' });
    const product = await Product.create({ user_id: user.id, category_id: category.id, title: 'Tin kiểm tra thanh toán VIP', description: 'Mô tả tin kiểm thử', location: 'Hà Nội', status: 'approved' });
    const day = 86400000;
    let vip;

    await t.test('Tạo đơn chưa kích hoạt; máy chủ tự tính giá và lưu đúng chủ giao dịch', async () => {
      vip = await create({ service_code: 'vip_listing', product_id: product.id, quantity: 2, amount: 1, status: 'approved', user_id: otherUser.id });
      assert.equal(vip.status, 'pending');
      assert.equal(vip.user_id, user.id);
      assert.equal(Number(vip.amount), 60000);
      assert.equal(vip.duration_units, 2);
      assert.equal(vip.starts_at, null);
      assert.equal(vip.ends_at, null);
      assert.equal(vip.product.title, product.title);
      assert.equal((await product.reload()).vip_until, null);
    });

    await t.test('Chỉ chủ giao dịch được xác nhận; từ chối mã sai, khách và tài khoản khác', async () => {
      assert.equal((await confirm(vip.id, null)).status, 401);
      assert.equal((await confirm(vip.id, otherToken)).status, 404);
      assert.equal((await confirm(vip.id, adminToken)).status, 404);
      assert.equal((await confirm('not-an-id')).status, 400);
      assert.equal((await confirm(999999)).status, 404);
      assert.equal((await PromotionPurchase.findByPk(vip.id)).status, 'pending');
    });

    await t.test('Tôi đã chuyển khoản tự xác nhận và kích hoạt VIP, không cần admin', async () => {
      const result = await confirm(vip.id, token, { amount: 1, quantity: 99, service_code: 'seller_pro' });
      assert.equal(result.status, 200, result.message);
      vip = result.data.purchase;
      assert.equal(vip.status, 'approved');
      assert.equal(Number(vip.amount), 60000);
      assert.equal(vip.service_code, 'vip_listing');
      assert.equal(new Date(vip.ends_at) - new Date(vip.starts_at), 14 * day);
      assert.ok(Math.abs(Date.now() - new Date(vip.starts_at)) < 5000);
      assert.equal(vip.reviewed_by, null);
      assert.match(vip.admin_note, /Thanh toán demo/);
      assert.equal(result.data.payment.mode, 'demo');
      assert.equal((await product.reload()).vip_until.toISOString(), vip.ends_at);
      const refreshed = await api('GET', '/api/promotions/mine');
      assert.ok(refreshed.data.activePurchases.some(purchase => purchase.id === vip.id));
      assert.equal(refreshed.data.purchases.find(purchase => purchase.id === vip.id).status, 'approved');
    });

    await t.test('Xác nhận lặp hoặc đồng thời chỉ kích hoạt một lần', async () => {
      const results = await Promise.all([confirm(vip.id), confirm(vip.id)]);
      for (const result of results) {
        assert.equal(result.status, 200, result.message);
        assert.equal(result.data.alreadyConfirmed, true);
        assert.equal(result.data.purchase.ends_at, vip.ends_at);
      }
      const secondOrder = await create({ service_code: 'vip_listing', product_id: product.id });
      const concurrent = await Promise.all([confirm(secondOrder.id), confirm(secondOrder.id)]);
      assert.ok(concurrent.every(result => result.status === 200), JSON.stringify(concurrent));
      assert.equal(concurrent.filter(result => result.data.alreadyConfirmed).length, 1);
      for (const result of concurrent) {
        assert.equal(result.data.purchase.starts_at, vip.ends_at);
        assert.equal(new Date(result.data.purchase.ends_at) - new Date(vip.ends_at), 7 * day);
      }
      assert.equal((await product.reload()).vip_until.toISOString(), concurrent[0].data.purchase.ends_at);
      const beforeRenewals = product.vip_until.getTime();
      const renewals = await Promise.all([
        create({ service_code: 'vip_listing', product_id: product.id }),
        create({ service_code: 'vip_listing', product_id: product.id, quantity: 2 })
      ]);
      const renewed = await Promise.all(renewals.map(purchase => confirm(purchase.id)));
      assert.ok(renewed.every(result => result.status === 200), JSON.stringify(renewed));
      const periods = renewed.map(result => result.data.purchase).sort((first, second) => new Date(first.starts_at) - new Date(second.starts_at));
      assert.equal(new Date(periods[0].starts_at).getTime(), beforeRenewals);
      assert.equal(periods[1].starts_at, periods[0].ends_at);
      assert.equal((await product.reload()).vip_until.getTime(), beforeRenewals + 21 * day);
    });

    await t.test('Basic, Pro, huy hiệu người bán, gian hàng và banner đều tự kích hoạt đúng thời hạn', async () => {
      for (const code of ['bump_listing', 'featured_listing', 'seller_pro', 'professional_store', 'banner_ad']) {
        const service = catalogData.services.find(item => item.code === code);
        const purchase = await create({
          service_code: code,
          quantity: code === 'bump_listing' ? 1 : 2,
          ...(service.requiresProduct ? { product_id: product.id } : {}),
          ...(code === 'banner_ad' ? { campaign_title: 'Banner demo', campaign_image_url: 'https://example.com/banner.png', campaign_target_url: 'https://example.com' } : {})
        });
        const result = await confirm(purchase.id);
        assert.equal(result.status, 200, `${code}: ${result.message}`);
        const activated = result.data.purchase;
        assert.equal(activated.status, 'approved');
        if (code === 'bump_listing') {
          assert.equal(activated.ends_at, null);
          assert.equal((await product.reload()).bumped_at.toISOString(), activated.starts_at);
          await confirm(purchase.id);
          assert.equal((await product.reload()).bumped_at.toISOString(), activated.starts_at);
        } else {
          assert.equal(new Date(activated.ends_at) - new Date(activated.starts_at), service.durationDays * 2 * day);
          if (code === 'featured_listing') assert.equal((await product.reload()).featured_until.toISOString(), activated.ends_at);
          if (code === 'banner_ad') assert.ok((await api('GET', '/api/promotions/banners')).data.banners.some(banner => banner.id === purchase.id));
        }
      }
    });

    await t.test('Không kích hoạt đơn từ chối hoặc tin đã ẩn, đã xóa; giữ nguyên đơn chờ khi lỗi', async () => {
      const blocked = await create({ service_code: 'featured_listing', product_id: product.id });
      await product.update({ status: 'hidden' });
      assert.equal((await confirm(blocked.id)).status, 409);
      const untouched = await PromotionPurchase.findByPk(blocked.id);
      assert.equal(untouched.status, 'pending');
      assert.equal(untouched.starts_at, null);
      await product.update({ status: 'approved' });
      const removed = await Product.create({ user_id: user.id, category_id: category.id, title: 'Tin sắp xóa', description: 'Tin kiểm thử', location: 'Hà Nội', status: 'approved' });
      const orphan = await create({ service_code: 'vip_listing', product_id: removed.id });
      await removed.destroy();
      assert.equal((await confirm(orphan.id)).status, 409);
      assert.equal((await PromotionPurchase.findByPk(orphan.id)).status, 'pending');
      await PromotionPurchase.update({ status: 'rejected' }, { where: { id: blocked.id } });
      assert.equal((await confirm(blocked.id)).status, 409);
      assert.equal((await api('POST', '/api/promotions/purchases', { service_code: 'vip_listing', product_id: product.id, quantity: 0 })).status, 400);
      assert.equal((await api('POST', '/api/promotions/purchases', { service_code: 'vip_listing', product_id: product.id }, otherToken)).status, 404);
    });

    await t.test('Xử lý thủ công của admin vẫn dùng chung logic kích hoạt và không cộng thời hạn lần hai', async () => {
      const purchase = await create({ service_code: 'featured_listing', product_id: product.id });
      const result = await api('PATCH', `/api/admin/promotions/${purchase.id}/review`, { action: 'approve', admin_note: 'Kiểm tra thủ công' }, adminToken);
      assert.equal(result.status, 200, result.message);
      assert.equal(result.data.purchase.reviewed_by, admin.id);
      const repeated = await confirm(purchase.id);
      assert.equal(repeated.data.alreadyConfirmed, true);
      assert.equal(repeated.data.purchase.ends_at, result.data.purchase.ends_at);
      assert.equal((await api('PATCH', `/api/admin/promotions/${purchase.id}/review`, { action: 'approve' }, adminToken)).status, 409);
    });
  } finally {
    if (server.listening) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    await sequelize.close();
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
    database.getSequelize = originalGetSequelize;
  }
});
