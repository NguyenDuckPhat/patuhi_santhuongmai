const assert = require('node:assert/strict');
const http = require('node:http');
const { Sequelize } = require('sequelize');
const jwt = require('jsonwebtoken');
const { chromium } = require('C:/Users/ASUS/AppData/Local/Temp/opencode/notification-browser/node_modules/playwright');
process.env.NODE_ENV = 'test';

(async () => {
  const sequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false, define: { underscored: true } });
  require('../src/config/database').getSequelize = () => sequelize;
  const app = require('../src/app');
  const server = http.createServer(app);
  let browser;
  try {
    const { User, Category, Product, ProductImage, Favorite, Order } = require('../src/models')(sequelize);
    await sequelize.sync();
    const seller = await User.create({ username: 'stock_browser_seller', email: 'stock-browser-seller@example.com', full_name: 'Người bán kiểm thử' });
    const buyer = await User.create({ username: 'stock_browser_buyer', email: 'stock-browser-buyer@example.com', full_name: 'Người mua kiểm thử', phone: '0901234567' });
    const category = await Category.create({ name: 'Sản phẩm kiểm thử', slug: 'browser-stock-test' });
    const product = await Product.create({ user_id: seller.id, category_id: category.id, title: 'Sản phẩm ngừng bán vẫn hiển thị', description: 'Mô tả giữ nguyên khi hết hàng.', location: 'Hà Nội', price: 12345, status: 'approved' });
    await ProductImage.create({ product_id: product.id, image_url: '/images/product-placeholder.svg', is_primary: true });
    await Favorite.create({ product_id: product.id, user_id: buyer.id });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({ channel: 'chrome', headless: true, timeout: 15000 });
    const createPage = async user => {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
      await context.route('**/*', route => {
        if (['image', 'font'].includes(route.request().resourceType()) && !route.request().url().startsWith(base)) return route.abort();
        return route.continue();
      });
      if (user) await context.addInitScript(token => localStorage.setItem('token', token), jwt.sign({ id: user.id }, process.env.JWT_SECRET || 'patuhi_super_secret_jwt_key_2026_xyz!'));
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.setDefaultNavigationTimeout(15000);
      page.on('pageerror', error => { errors.push(error.message); console.log('PAGE ERROR:', error.message); });
      page.on('console', message => { if (message.type() === 'error' && !message.text().includes('Failed to load resource')) console.log('CONSOLE:', message.text()); });
      return page;
    };
    const errors = [];
    const sellerPage = await createPage(seller);
    const buyerPage = await createPage(buyer);
    const guestPage = await createPage();
    await buyerPage.goto(`${base}/product/${product.id}`, { waitUntil: 'domcontentloaded' });
    await buyerPage.getByRole('button', { name: 'Đặt hàng', exact: true }).click();
    await buyerPage.locator('#realOrderModal.show').waitFor();
    await buyerPage.fill('#real-order-address', 'Hà Nội');

    await sellerPage.goto(`${base}/profile`, { waitUntil: 'domcontentloaded' });
    await sellerPage.locator('#my-listings-container tbody tr').waitFor();
    await sellerPage.locator('#my-listings-container .dropdown-toggle').click();
    await sellerPage.getByRole('button', { name: 'Ngừng bán · Đã hết hàng', exact: true }).click();
    await sellerPage.waitForFunction(() => document.querySelector('#my-listings-container tbody tr td:nth-child(3)')?.textContent === 'Đã hết hàng');
    assert.equal((await product.reload()).is_out_of_stock, true);
    assert.equal(product.status, 'approved');
    console.log('PASS: người bán ngừng bán từ Tin đăng của tôi, tin giữ trạng thái đã duyệt');

    const blockedResponse = buyerPage.waitForResponse(res => res.url() === `${base}/api/orders` && res.request().method() === 'POST');
    await buyerPage.click('#btn-confirm-real-order');
    assert.equal((await blockedResponse).status(), 409);
    await buyerPage.waitForFunction(() => document.getElementById('detail-order-unavailable')?.disabled);
    await buyerPage.locator('#realOrderModal').waitFor({ state: 'hidden' });
    assert.equal(await Order.count(), 0);
    console.log('PASS: khách đang mở form cũ không tạo được đơn và được cập nhật Đã hết hàng');

    await guestPage.goto(base, { waitUntil: 'domcontentloaded' });
    await guestPage.locator('#product-list .product-stock-badge').waitFor();
    assert.equal(await guestPage.locator('#product-list .product-card').count(), 1);
    assert.equal(await guestPage.locator('#product-list .product-stock-badge').innerText(), 'Đã hết hàng');
    await guestPage.fill('#search-input', product.title);
    await guestPage.getByRole('button', { name: 'Tìm', exact: true }).click();
    await guestPage.locator('#product-list .product-stock-badge').waitFor();
    await guestPage.setViewportSize({ width: 390, height: 844 });
    await guestPage.locator('#product-list .product-card').scrollIntoViewIfNeeded();
    await guestPage.locator('#product-list .product-card').screenshot({ path: 'test/.stock-home-mobile.png' });
    const badgeBounds = await guestPage.locator('.product-stock-badge').boundingBox();
    assert.ok(badgeBounds.x >= 0 && badgeBounds.x + badgeBounds.width < 390);
    console.log('PASS: tin hết hàng vẫn xuất hiện trên trang chủ/tìm kiếm và có nhãn trên điện thoại');

    await guestPage.goto(`${base}/product/${product.id}`, { waitUntil: 'domcontentloaded' });
    await guestPage.locator('#detail-order-unavailable').waitFor();
    assert.equal(await guestPage.locator('#detail-order-unavailable').isDisabled(), true);
    assert.equal(await guestPage.locator('#detail-status').innerText(), 'Đã hết hàng');
    assert.equal(await guestPage.locator('#price-negotiation').isVisible(), false);
    assert.equal(await guestPage.getByRole('button', { name: 'Tạo đơn đặt (trải nghiệm)', exact: true }).count(), 0);
    await guestPage.locator('#col-right').screenshot({ path: 'test/.stock-detail-mobile.png' });
    console.log('PASS: khách xem chi tiết được, thấy Đã hết hàng và không thể đặt đơn');

    await buyerPage.goto(`${base}/favorites`, { waitUntil: 'domcontentloaded' });
    await buyerPage.locator('#favorites-list .product-stock-badge').waitFor();
    await guestPage.goto(`${base}/profile?profile=${seller.id}`, { waitUntil: 'domcontentloaded' });
    await guestPage.getByRole('button', { name: 'Đã hết hàng ( 1 )', exact: true }).click();
    await guestPage.locator('#seller-listings .seller-ad .badge').waitFor();
    assert.equal(await guestPage.locator('#seller-listings .seller-ad .badge').innerText(), 'Đã hết hàng');
    console.log('PASS: tin lưu yêu thích và mục Đã hết hàng trên hồ sơ vẫn xem được');

    await sellerPage.selectOption('#my-listings-status-filter', 'out_of_stock');
    await sellerPage.locator('#my-listings-container tbody tr').waitFor();
    await sellerPage.reload({ waitUntil: 'domcontentloaded' });
    await sellerPage.locator('#my-listings-container tbody tr').waitFor();
    assert.match(await sellerPage.locator('#my-listings-container tbody tr').innerText(), /Đã hết hàng/);
    await sellerPage.locator('#my-listings-container .dropdown-toggle').click();
    await sellerPage.getByRole('button', { name: 'Mở bán lại', exact: true }).click();
    await sellerPage.waitForFunction(() => document.querySelector('#my-listings-container tbody tr td:nth-child(3)')?.textContent === 'Đang bán');
    await sellerPage.goto(`${base}/product/${product.id}`, { waitUntil: 'domcontentloaded' });
    await sellerPage.locator('#detail-availability-button').waitFor();
    await sellerPage.click('#detail-availability-button');
    await sellerPage.getByRole('button', { name: 'Mở bán lại', exact: true }).waitFor();
    await sellerPage.click('#detail-availability-button');
    await sellerPage.getByRole('button', { name: 'Ngừng bán · Đã hết hàng', exact: true }).waitFor();
    console.log('PASS: mở bán lại trong hồ sơ và chuyển tình trạng ngay trên chi tiết');

    await buyerPage.goto(`${base}/product/${product.id}`, { waitUntil: 'domcontentloaded' });
    await buyerPage.getByRole('button', { name: 'Đặt hàng', exact: true }).click();
    await buyerPage.locator('#realOrderModal.show').waitFor();
    await buyerPage.fill('#real-order-address', 'Hà Nội');
    const orderResponse = buyerPage.waitForResponse(res => res.url() === `${base}/api/orders` && res.request().method() === 'POST');
    await buyerPage.click('#btn-confirm-real-order');
    assert.equal((await orderResponse).status(), 201);
    assert.equal(await Order.count(), 1);
    console.log('PASS: khách đặt hàng thành công sau khi người bán mở bán lại');
    assert.deepEqual(errors, []);
    console.log('PASS: không có lỗi JavaScript');
  } finally {
    if (browser) await browser.close();
    if (server.listening) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    await sequelize.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
