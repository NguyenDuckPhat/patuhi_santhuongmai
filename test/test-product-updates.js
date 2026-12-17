const assert = require('node:assert/strict');
const http = require('node:http');
const { test } = require('node:test');
const { Sequelize } = require('sequelize');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';

test('Nội dung cập nhật tin đăng chỉ công khai sau khi admin duyệt', async (t) => {
  const sequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false, define: { underscored: true } });
  const database = require('../src/config/database');
  const originalGetSequelize = database.getSequelize;
  database.getSequelize = () => sequelize;
  const app = require('../src/app');
  const server = http.createServer(app);

  try {
    const { User, Product, ProductImage, Category, Favorite, Conversation, Message, Report } = require('../src/models')(sequelize);
    await sequelize.sync();
    const seller = await User.create({ username: 'update_seller', email: 'update-seller@example.com', full_name: 'Người bán' });
    const buyer = await User.create({ username: 'update_buyer', email: 'update-buyer@example.com', full_name: 'Người mua' });
    const admin = await User.create({ username: 'update_admin', email: 'update-admin@example.com', full_name: 'Quản trị viên', role: 'admin' });
    const category = await Category.create({ name: 'Kiểm thử cập nhật', slug: 'product-updates-test' });
    let productNumber = 0;
    const createProduct = (status = 'approved', userId = seller.id) => Product.create({
      user_id: userId, category_id: category.id, title: `Tin kiểm thử cập nhật ${++productNumber}`,
      description: 'Mô tả sản phẩm trước khi cập nhật', price: 10000, location: 'Hà Nội', status,
      rejection_reason: status === 'rejected' ? 'Cần bổ sung thông tin sản phẩm.' : null
    });
    const token = user => jwt.sign({ id: user.id }, process.env.JWT_SECRET || 'patuhi_super_secret_jwt_key_2026_xyz!');
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const request = async (method, path, body = null, user = null) => {
      const isForm = body instanceof FormData;
      const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
        method,
        headers: {
          ...(!isForm ? { 'Content-Type': 'application/json' } : {}),
          ...(user ? { Authorization: `Bearer ${token(user)}` } : {})
        },
        ...(body ? { body: isForm ? body : JSON.stringify(body) } : {})
      });
      return { status: response.status, ...await response.json() };
    };
    const review = (product, action = 'approve', user = admin) =>
      request('PATCH', `/api/admin/products/${product.id}/review`, { action, rejection_reason: 'Cần sửa mô tả.' }, user);

    await t.test('Sửa tin đã duyệt, chờ duyệt, bị từ chối, đã ẩn hoặc đã bán đều gửi lại cho admin', async () => {
      for (const status of ['approved', 'pending', 'rejected', 'hidden', 'sold']) {
        const product = await createProduct(status);
        const result = await request('PUT', `/api/products/${product.id}`, {
          price: 20000, status: 'approved', rejection_reason: 'Giả mạo lý do duyệt'
        }, seller);
        assert.equal(result.status, 200, status);
        assert.equal(result.data.product.status, 'pending', status);
        assert.equal(result.data.product.rejection_reason, null, status);
        assert.match(result.message, /chờ Quản trị viên duyệt/);
        const saved = await product.reload();
        assert.equal(saved.status, 'pending');
        assert.equal(Number(saved.price), 20000);
        assert.equal((await request('GET', `/api/products/${product.id}`)).status, 403);
        assert.equal((await request('GET', `/api/products/${product.id}`, null, buyer)).status, 403);
        for (const user of [seller, admin]) {
          const detail = await request('GET', `/api/products/${product.id}`, null, user);
          assert.equal(detail.status, 200);
          assert.equal(Number(detail.data.product.price), 20000);
        }
        const queue = await request('GET', `/api/admin/products?status=pending&q=${encodeURIComponent(product.title)}`, null, admin);
        assert.ok(queue.data.products.some(item => item.id === product.id));
      }
    });

    await t.test('Ẩn nội dung mới ở tìm kiếm, hồ sơ, yêu thích, chat và báo cáo cho đến khi duyệt', async () => {
      const product = await createProduct();
      await Favorite.create({ user_id: buyer.id, product_id: product.id });
      const conversation = await Conversation.create({ product_id: product.id, buyer_id: buyer.id, seller_id: seller.id });
      const message = await Message.create({ conversation_id: conversation.id, sender_id: buyer.id, content: 'Tin nhắn trước khi sửa tin đăng' });
      const report = await Report.create({ product_id: product.id, reporter_id: buyer.id, reason: 'wrong_category' });
      const chatPath = `/api/chat/conversations/${conversation.id}/messages`;
      const reportPath = '/api/reports/my-reports';
      const assertBuyerVisibility = async visible => {
        const favorites = await request('GET', '/api/favorites', null, buyer);
        assert.equal(favorites.data.favorites.some(item => item.id === product.id), visible);
        const conversations = await request('GET', '/api/chat/conversations', null, buyer);
        const chat = conversations.data.conversations.find(item => item.id === conversation.id);
        assert.ok(chat, 'Hội thoại vẫn tồn tại khi tin chờ duyệt');
        assert.equal(chat.product?.id ?? null, visible ? product.id : null);
        const messages = await request('GET', chatPath, null, buyer);
        assert.equal(messages.data.conversation.product?.id ?? null, visible ? product.id : null);
        assert.ok(messages.data.messages.some(item => item.id === message.id));
        const reports = await request('GET', reportPath, null, buyer);
        const savedReport = reports.data.reports.find(item => item.id === report.id);
        assert.ok(savedReport, 'Lịch sử báo cáo vẫn tồn tại khi tin chờ duyệt');
        assert.equal(savedReport.product?.id ?? null, visible ? product.id : null);
      };
      await assertBuyerVisibility(true);

      const title = `Nội dung cập nhật chưa duyệt ${product.id}`;
      const updated = await request('PUT', `/api/products/${product.id}`, { title, description: 'Mô tả mới cần admin duyệt', price: 30000 }, seller);
      assert.equal(updated.status, 200);
      await assertBuyerVisibility(false);
      const search = await request('GET', `/api/products?q=${encodeURIComponent(title)}`);
      assert.equal(search.data.products.length, 0);
      const publicListings = await request('GET', `/api/users/${seller.id}/seller/listings`);
      assert.equal(publicListings.data.products.length, 0);
      const ownListings = await request('GET', '/api/users/my-listings?status=pending', null, seller);
      assert.ok(ownListings.data.products.some(item => item.id === product.id && item.title === title));
      for (const user of [seller, admin]) {
        const ownerChat = await request('GET', chatPath, null, user);
        assert.equal(ownerChat.data.conversation.product.title, title);
      }

      assert.equal((await review(product, 'reject')).data.product.status, 'rejected');
      await assertBuyerVisibility(false);
      const resubmitted = await request('PUT', `/api/products/${product.id}`, { description: 'Đã bổ sung mô tả theo yêu cầu kiểm duyệt.' }, seller);
      assert.equal(resubmitted.data.product.status, 'pending');
      assert.equal(resubmitted.data.product.rejection_reason, null);
      const approved = await review(product);
      assert.equal(approved.status, 200);
      assert.equal(approved.data.product.status, 'approved');
      await assertBuyerVisibility(true);
      const publicDetail = await request('GET', `/api/products/${product.id}`);
      assert.equal(publicDetail.status, 200);
      assert.equal(publicDetail.data.product.title, title);
      assert.equal(Number(publicDetail.data.product.price), 30000);
      const visibleSearch = await request('GET', `/api/products?q=${encodeURIComponent(title)}`);
      assert.equal(visibleSearch.data.products[0].id, product.id);
    });

    await t.test('Không thể bỏ qua duyệt bằng API đổi trạng thái hoặc đánh dấu đã bán', async () => {
      const product = await createProduct('pending');
      const statusPath = `/api/products/${product.id}/status`;
      for (const status of ['approved', 'rejected', 'sold']) {
        assert.equal((await request('PATCH', statusPath, { status }, seller)).status, 403);
        assert.equal((await product.reload()).status, 'pending');
      }
      assert.equal((await review(product, 'approve', seller)).status, 403);
      assert.equal((await request('PATCH', statusPath, { status: 'hidden' }, seller)).status, 200);
      assert.equal((await request('PATCH', statusPath, { status: 'sold' }, seller)).status, 403);
      assert.equal((await request('PATCH', statusPath, { status: 'pending' }, seller)).status, 200);
      assert.equal((await review(product)).status, 200);
      assert.equal((await request('PATCH', statusPath, { status: 'sold' }, seller)).status, 200);
      const edited = await request('PUT', `/api/products/${product.id}`, { price: 40000 }, seller);
      assert.equal(edited.data.product.status, 'pending');
      assert.equal((await request('PATCH', statusPath, { status: 'sold' }, seller)).status, 403);
      const publicListings = await request('GET', `/api/users/${seller.id}/seller/listings?status=sold`);
      assert.ok(!publicListings.data.products.some(item => item.id === product.id));
    });

    await t.test('Chỉ thay ảnh bằng multipart cũng phải chờ duyệt lại', async () => {
      const product = await createProduct();
      const image = await ProductImage.create({ product_id: product.id, image_url: '/uploads/products/update-test-old.jpg', is_primary: true });
      try {
        const form = new FormData();
        form.append('remove_image_ids', String(image.id));
        form.append('images', new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS1sAAAAASUVORK5CYII=', 'base64')], { type: 'image/png' }), 'update-test.png');
        const updated = await request('PUT', `/api/products/${product.id}`, form, seller);
        assert.equal(updated.status, 200);
        assert.equal(updated.data.product.status, 'pending');
        assert.equal(updated.data.product.images.length, 1);
        assert.notEqual(updated.data.product.images[0].id, image.id);
        assert.equal(updated.data.product.images[0].is_primary, true);
        assert.equal((await request('GET', `/api/products/${product.id}`)).status, 403);
        assert.equal((await review(product)).status, 200);
        const detail = await request('GET', `/api/products/${product.id}`);
        assert.equal(detail.status, 200);
        assert.equal(detail.data.product.images[0].id, updated.data.product.images[0].id);
      } finally {
        assert.equal((await request('DELETE', `/api/products/${product.id}`, null, seller)).status, 200);
      }
    });

    await t.test('Cập nhật không hợp lệ hoặc không có quyền giữ nguyên tin hiện tại', async () => {
      const product = await createProduct();
      for (const body of [{ price: -1000 }, { price: '' }, { price: 'abc' }, { price: null }, { price: true }, { category_id: 2147483647 }]) {
        const result = await request('PUT', `/api/products/${product.id}`, body, seller);
        assert.equal(result.status, 400);
        await product.reload();
        assert.equal(product.status, 'approved');
        assert.equal(Number(product.price), 10000);
      }
      assert.equal((await request('PUT', `/api/products/${product.id}`, { price: 20000 }, buyer)).status, 403);
      assert.equal((await request('PUT', `/api/products/${product.id}`, { price: 20000 })).status, 401);
      assert.equal((await product.reload()).status, 'approved');
      assert.equal(Number(product.price), 10000);
    });

    await t.test('Đăng và sửa tin nhận giá bất kỳ qua JSON và form, không bắt buộc bội số 1.000', async () => {
      for (const multipart of [false, true]) {
        for (const price of [0, 1, 999, 1001, 12345, 1000.5]) {
          const fields = {
            title: 'Tin kiểm thử giá bán bất kỳ', category_id: category.id, price,
            description: 'Sản phẩm có giá không bị giới hạn theo bước 1.000 đồng.', location: 'Hà Nội'
          };
          const body = multipart ? new FormData() : fields;
          if (multipart) Object.entries(fields).forEach(([key, value]) => body.append(key, String(value)));
          const created = await request('POST', '/api/products', body, seller);
          assert.equal(created.status, 201, `Đăng tin giá ${price}: ${created.message}`);
          const productId = created.data.product.id;
          assert.equal(Number((await Product.findByPk(productId)).price), price);

          const updatedPrice = price + 17;
          const updateBody = multipart ? new FormData() : { price: updatedPrice };
          if (multipart) updateBody.append('price', String(updatedPrice));
          const updated = await request('PUT', `/api/products/${productId}`, updateBody, seller);
          assert.equal(updated.status, 200, `Sửa tin giá ${updatedPrice}: ${updated.message}`);
          assert.equal(Number((await Product.findByPk(productId)).price), updatedPrice);
        }
      }
    });

    await t.test('Admin sửa tin giữ trạng thái duyệt và vẫn có thể duyệt qua API trạng thái', async () => {
      for (const status of ['approved', 'pending', 'rejected', 'hidden', 'sold']) {
        const product = await createProduct(status);
        const result = await request('PUT', `/api/products/${product.id}`, { price: 50000 }, admin);
        assert.equal(result.status, 200);
        assert.equal(result.data.product.status, status);
        assert.equal(Number(result.data.product.price), 50000);
      }
      const product = await createProduct('rejected');
      const approved = await request('PATCH', `/api/products/${product.id}/status`, { status: 'approved' }, admin);
      assert.equal(approved.status, 200);
      assert.equal(approved.data.product.rejection_reason, null);
      assert.equal((await request('GET', `/api/products/${product.id}`)).status, 200);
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
