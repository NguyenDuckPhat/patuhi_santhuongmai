const assert = require('node:assert/strict');
const http = require('node:http');
const { test } = require('node:test');
const { Sequelize } = require('sequelize');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';

test('Ngừng bán giữ tin trên trang chủ, hết hàng chặn đơn mới và có thể mở bán lại', async t => {
  const sequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false, define: { underscored: true } });
  const database = require('../src/config/database');
  const originalGetSequelize = database.getSequelize;
  database.getSequelize = () => sequelize;
  const app = require('../src/app');
  const server = http.createServer(app);
  try {
    const { User, Category, Product, ProductImage, Favorite, Comment, Order } = require('../src/models')(sequelize);
    await sequelize.sync();
    const user = name => User.create({ username: `stock_${name}`, email: `stock-${name}@example.com`, full_name: name });
    const seller = await user('seller');
    const buyer = await user('buyer');
    const admin = await user('admin');
    await admin.update({ role: 'admin' });
    const category = await Category.create({ name: 'Kiểm thử ngừng bán', slug: 'availability-test' });
    const createProduct = (status = 'approved', is_out_of_stock = false) => Product.create({
      user_id: seller.id, category_id: category.id, title: 'Sản phẩm kiểm thử còn hàng',
      description: 'Mô tả và hình ảnh cần được giữ nguyên khi ngừng bán.', price: 12345, location: 'Hà Nội', status, is_out_of_stock
    });
    const product = await createProduct();
    const image = await ProductImage.create({ product_id: product.id, image_url: '/uploads/products/availability-test.jpg', is_primary: true });
    const comment = await Comment.create({ product_id: product.id, user_id: buyer.id, content: 'Sản phẩm tốt', status: 'APPROVED' });
    await Favorite.create({ product_id: product.id, user_id: buyer.id });
    const createdAt = product.createdAt.toISOString();
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const token = user => jwt.sign({ id: user.id }, process.env.JWT_SECRET || 'patuhi_super_secret_jwt_key_2026_xyz!');
    const request = async (method, path, user, body) => {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${token(user)}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      return { status: response.status, ...await response.json() };
    };
    const availability = (outOfStock, actor = seller, listing = product) =>
      request('PATCH', `/products/${listing.id}/availability`, actor, { is_out_of_stock: outOfStock });
    const orderBody = {
      product_id: product.id, quantity: 1, receiver_name: 'Người mua', receiver_phone: '0901234567', shipping_address: 'Hà Nội'
    };
    const existingOrder = await request('POST', '/orders', buyer, orderBody);
    assert.equal(existingOrder.status, 201, existingOrder.message);

    await t.test('Chỉ chủ tin và admin được đổi tình trạng hàng, kiểm tra kiểu dữ liệu', async () => {
      assert.equal((await availability(true, null)).status, 401);
      assert.equal((await availability(true, buyer)).status, 403);
      for (const value of ['false', 1, null]) {
        assert.equal((await availability(value)).status, 400);
      }
      assert.equal((await request('PATCH', '/products/0/availability', seller, { is_out_of_stock: true })).status, 400);
      assert.equal((await request('PATCH', '/products/2147483647/availability', seller, { is_out_of_stock: true })).status, 404);
      assert.equal((await product.reload()).is_out_of_stock, false);
    });

    await t.test('Ngừng bán giữ trạng thái duyệt, hình ảnh, bình luận và thông tin tin đăng', async () => {
      for (let i = 0; i < 2; i++) {
        const result = await availability(true);
        assert.equal(result.status, 200, result.message);
        assert.equal(result.data.product.status, 'approved');
        assert.equal(result.data.product.is_out_of_stock, true);
      }
      await product.reload();
      assert.equal(product.title, 'Sản phẩm kiểm thử còn hàng');
      assert.equal(product.createdAt.toISOString(), createdAt);
      assert.equal(Number(product.price), 12345);
      assert.equal(await ProductImage.count({ where: { product_id: product.id } }), 1);
      assert.equal(await Comment.count({ where: { product_id: product.id } }), 1);
      for (const viewer of [null, buyer, seller]) {
        const detail = await request('GET', `/products/${product.id}`, viewer);
        assert.equal(detail.status, 200);
        assert.equal(detail.data.product.is_out_of_stock, true);
        assert.equal(detail.data.product.images[0].id, image.id);
        const comments = await request('GET', `/products/${product.id}/comments`, viewer);
        assert.equal(comments.data.comments[0].id, comment.id);
      }
    });

    await t.test('Trang chủ, tìm kiếm, hồ sơ và yêu thích vẫn hiển thị tin hết hàng', async () => {
      const home = await request('GET', '/products');
      assert.ok(home.data.products.some(item => item.id === product.id && item.is_out_of_stock));
      const search = await request('GET', `/products?q=${encodeURIComponent(product.title)}&category_id=${category.id}`);
      assert.equal(search.data.products[0].id, product.id);
      const favorites = await request('GET', '/favorites', buyer);
      assert.ok(favorites.data.favorites.some(item => item.id === product.id && item.is_out_of_stock));
      const sellerInfo = await request('GET', `/users/${seller.id}/seller`);
      assert.deepEqual(sellerInfo.data.listings, { all: 1, approved: 0, sold: 0, out_of_stock: 1 });
      for (const path of [`/users/${seller.id}/seller/listings?status=all`, `/users/${seller.id}/seller/listings?status=out_of_stock`, '/users/my-listings?status=out_of_stock']) {
        const listed = await request('GET', path, seller);
        assert.equal(listed.data.products[0].id, product.id);
        assert.equal(listed.data.products[0].is_out_of_stock, true);
      }
      assert.equal((await request('GET', '/users/my-listings?status=approved', seller)).data.products.length, 0);
      assert.equal((await request('GET', `/users/${seller.id}/seller/listings?status=approved`)).data.products.length, 0);
    });

    await t.test('Đơn mới bị chặn từ API kể cả trang cũ còn mở; đơn đã tạo được giữ nguyên', async () => {
      const count = await Order.count();
      const rejected = await request('POST', '/orders', buyer, { ...orderBody, is_out_of_stock: false, status: 'approved' });
      assert.equal(rejected.status, 409);
      assert.match(rejected.message, /hết hàng/);
      assert.equal(await Order.count(), count);
      const saved = await Order.findByPk(existingOrder.data.order.id);
      assert.equal(saved.status, 'pending');
      assert.equal(saved.product_id, product.id);
      const updated = await request('PATCH', `/orders/${saved.id}/status`, seller, { status: 'confirmed' });
      assert.equal(updated.status, 200, updated.message);
    });

    await t.test('Mở bán lại nhận đơn bình thường, không cần duyệt lại nội dung', async () => {
      const reopened = await availability(false);
      assert.equal(reopened.status, 200);
      assert.equal(reopened.data.product.status, 'approved');
      assert.equal(reopened.data.product.is_out_of_stock, false);
      const newOrder = await request('POST', '/orders', buyer, orderBody);
      assert.equal(newOrder.status, 201, newOrder.message);
      const available = await request('GET', '/users/my-listings?status=approved', seller);
      assert.equal(available.data.products[0].id, product.id);
      assert.equal((await request('GET', '/users/my-listings?status=out_of_stock', seller)).data.products.length, 0);
      assert.equal((await availability(true, admin)).status, 200);
      assert.equal((await availability(false, admin)).status, 200);
    });

    await t.test('Tình trạng hàng không cho phép vượt qua kiểm duyệt hoặc mở lại tin bị admin gỡ', async () => {
      for (const status of ['pending', 'rejected', 'hidden', 'sold']) {
        const listing = await createProduct(status, true);
        for (const outOfStock of [false, true]) {
          const result = await availability(outOfStock, seller, listing);
          assert.equal(result.status, 409, status);
          assert.equal((await listing.reload()).status, status);
        }
        assert.equal((await request('GET', `/products/${listing.id}`)).status, 403);
        assert.ok(!(await request('GET', '/products')).data.products.some(item => item.id === listing.id));
      }
      await availability(true);
      const edited = await request('PUT', `/products/${product.id}`, seller, { description: 'Nội dung mới bắt buộc phải được admin duyệt.', is_out_of_stock: false });
      assert.equal(edited.status, 200);
      assert.equal(edited.data.product.status, 'pending');
      assert.equal(edited.data.product.is_out_of_stock, true);
      assert.equal((await availability(false)).status, 409);
      await request('PATCH', `/admin/products/${product.id}/review`, admin, { action: 'approve' });
      const detail = await request('GET', `/products/${product.id}`, buyer);
      assert.equal(detail.data.product.is_out_of_stock, true);
      assert.equal((await request('POST', '/orders', buyer, orderBody)).status, 409);
      assert.equal((await availability(false)).status, 200);
    });
  } finally {
    if (server.listening) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    await sequelize.close();
    database.getSequelize = originalGetSequelize;
  }
});
