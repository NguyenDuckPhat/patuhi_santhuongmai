const assert = require('node:assert/strict');
const http = require('node:http');
const { test } = require('node:test');
const { Sequelize, DataTypes } = require('sequelize');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';

test('Bình luận, đánh giá và trả lời đúng quyền, đúng luồng kiểm duyệt', async (t) => {
  const sequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false, define: { underscored: true } });
  const database = require('../src/config/database');
  const originalGetSequelize = database.getSequelize;
  database.getSequelize = () => sequelize;
  const app = require('../src/app');
  const server = http.createServer(app);
  const events = [];
  app.set('io', { to: room => ({ emit: event => events.push({ room, event }) }) });
  try {
    const { User, Product, Category, Comment, Order, Notification } = require('../src/models')(sequelize);
    await sequelize.sync();
    const seller = await User.create({ username: 'comment_seller', email: 'comment-seller@example.com', full_name: 'Người bán' });
    const buyer = await User.create({ username: 'comment_buyer', email: 'comment-buyer@example.com', full_name: 'Người mua' });
    const admin = await User.create({ username: 'comment_admin', email: 'comment-admin@example.com', full_name: 'Quản trị viên', role: 'admin' });
    const category = await Category.create({ name: 'Kiểm thử bình luận', slug: 'comments-test' });
    const createProduct = userId => Product.create({ user_id: userId, category_id: category.id, title: 'Tin kiểm tra bình luận', description: 'Mô tả sản phẩm', location: 'Hà Nội', status: 'approved' });
    const product = await createProduct(seller.id);
    const adminProduct = await createProduct(admin.id);
    const token = user => jwt.sign({ id: user.id }, process.env.JWT_SECRET || 'patuhi_super_secret_jwt_key_2026_xyz!');
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const request = async (method, productId, body, user) => {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/products/${productId}/comments`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${token(user)}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      return { status: response.status, ...await response.json() };
    };
    const adminRequest = async (method, path, body) => {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token(admin)}` },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      return { status: response.status, ...await response.json() };
    };

    await t.test('Chủ tin không gửi được bình luận thường, điểm sao hoặc dữ liệu giả mạo', async () => {
      for (const body of [
        { content: 'Tự bình luận' },
        { content: 'Bình luận không có sao', rating: null },
        { content: 'Tự đánh giá', rating: 5 },
        { content: 'Giả người mua', user_id: buyer.id, product_id: adminProduct.id, status: 'APPROVED', order_id: 1 }
      ]) {
        const result = await request('POST', product.id, body, seller);
        assert.equal(result.status, 403);
        assert.match(result.message, /không thể bình luận hoặc đánh giá tin đăng của mình/);
      }
      assert.equal(await Comment.count(), 0);
    });

    await t.test('Chặn trên mọi trạng thái tin và cả khi chủ tin là admin', async () => {
      for (const [owner, listing] of [[seller, product], [admin, adminProduct]]) {
        for (const status of ['approved', 'pending', 'hidden', 'sold', 'rejected']) {
          await listing.update({ status });
          const result = await request('POST', listing.id, { content: 'Tự bình luận tin của mình' }, owner);
          assert.equal(result.status, 403, `${owner.role}: ${status}`);
          assert.match(result.message, /tin đăng của mình/);
        }
        await listing.update({ status: 'approved' });
      }
      assert.equal(await Comment.count(), 0);
    });

    await t.test('Người mua và admin bình luận tin người khác vẫn chờ duyệt; khách cần đăng nhập', async () => {
      assert.equal((await request('POST', product.id, { content: 'Bình luận của khách' })).status, 401);
      for (const user of [buyer, admin]) {
        const result = await request('POST', product.id, { content: 'Cần thêm thông tin sản phẩm', user_id: seller.id, status: 'APPROVED' }, user);
        assert.equal(result.status, 201, result.message);
        const saved = await Comment.findByPk(result.data.comment.id);
        assert.equal(saved.user_id, user.id);
        assert.equal(saved.product_id, product.id);
        assert.equal(saved.status, 'PENDING');
        assert.equal(saved.rating, null);
      }
    });

    await t.test('Người mua đánh giá đơn hoàn thành và chủ tin vẫn đọc được bình luận đã duyệt', async () => {
      const order = await Order.create({
        order_code: 'COMMENTTEST001', buyer_id: buyer.id, seller_id: seller.id, product_id: product.id,
        product_title: product.title, quantity: 1, unit_price: 1000, total_amount: 1000,
        receiver_name: buyer.full_name, receiver_phone: '0901234567', shipping_address: 'Hà Nội', status: 'completed'
      });
      const result = await request('POST', product.id, { content: 'Sản phẩm đúng mô tả', rating: 4, order_id: order.id }, buyer);
      assert.equal(result.status, 201, result.message);
      const review = await Comment.findByPk(result.data.comment.id);
      assert.equal(review.user_id, buyer.id);
      assert.equal(review.order_id, order.id);
      assert.equal(review.rating, 4);
      assert.equal(review.status, 'PENDING');
      await review.update({ status: 'APPROVED' });
      for (const user of [seller, buyer, null]) {
        const listed = await request('GET', product.id, null, user);
        assert.equal(listed.status, 200);
        assert.equal(listed.data.total, 1);
        assert.equal(listed.data.comments[0].id, review.id);
      }
      const duplicate = await request('POST', product.id, { content: 'Đánh giá lần nữa', rating: 5, order_id: order.id }, buyer);
      assert.equal(duplicate.status, 400);
      assert.equal(await Comment.count({ where: { user_id: seller.id } }), 0);
    });

    let parent;
    let sellerReply;
    let buyerReply;

    await t.test('Người bán và thành viên trả lời bình luận đã duyệt, phản hồi luôn chờ duyệt', async () => {
      parent = await Comment.findOne({ where: { product_id: product.id, status: 'APPROVED', parent_id: null } });
      assert.equal((await request('POST', product.id, { content: 'Khách trả lời', parent_id: parent.id })).status, 401);
      const reply = await request('POST', product.id, {
        content: ' <b>Cảm ơn bạn đã mua hàng!</b>\u0007 ', parent_id: parent.id,
        user_id: buyer.id, product_id: adminProduct.id, status: 'APPROVED'
      }, seller);
      assert.equal(reply.status, 201, reply.message);
      assert.match(reply.message, /Câu trả lời.*chờ quản trị viên/);
      assert.equal(reply.data.comment.parent_id, parent.id);
      assert.ok(reply.data.comment.created_at);
      sellerReply = await Comment.findByPk(reply.data.comment.id);
      assert.equal(sellerReply.user_id, seller.id);
      assert.equal(sellerReply.product_id, product.id);
      assert.equal(sellerReply.content, 'Cảm ơn bạn đã mua hàng!');
      assert.equal(sellerReply.rating, null);
      assert.equal(sellerReply.order_id, null);
      assert.equal(sellerReply.status, 'PENDING');
      const anotherReply = await request('POST', product.id, { content: 'Tôi cũng quan tâm sản phẩm này.', parent_id: parent.id }, buyer);
      assert.equal(anotherReply.status, 201, anotherReply.message);
      buyerReply = await Comment.findByPk(anotherReply.data.comment.id);
      const listed = await request('GET', product.id);
      assert.equal(listed.data.total, 1);
      assert.deepEqual(listed.data.comments[0].replies, []);
    });

    await t.test('Kiểm tra bình luận gốc, sản phẩm, nội dung và chặn dùng câu trả lời để tự đánh giá', async () => {
      const before = await Comment.count();
      for (const parent_id of [0, -1, 1.5, true, [], {}, '', 'bad', Number.MAX_SAFE_INTEGER + 1]) {
        const result = await request('POST', product.id, { content: 'Không hợp lệ', parent_id }, seller);
        assert.equal(result.status, 400, JSON.stringify(parent_id));
      }
      const pending = await Comment.findOne({ where: { product_id: product.id, status: 'PENDING', parent_id: null } });
      const rejected = await Comment.create({ product_id: product.id, user_id: buyer.id, content: 'Bị từ chối', status: 'REJECTED' });
      const otherParent = await Comment.create({ product_id: adminProduct.id, user_id: buyer.id, content: 'Bình luận tin khác', status: 'APPROVED' });
      for (const parent_id of [999999, pending.id, rejected.id, otherParent.id, sellerReply.id]) {
        const result = await request('POST', product.id, { content: 'Không hợp lệ', parent_id }, seller);
        assert.equal(result.status, 404, `${parent_id}: ${result.message}`);
      }
      for (const content of ['   ', '<b></b>', 'a'.repeat(1001)]) {
        assert.equal((await request('POST', product.id, { content, parent_id: parent.id }, seller)).status, 400);
      }
      for (const extra of [{ rating: 5 }, { order_id: 1 }, { rating: 0 }, { order_id: 'bad' }]) {
        const result = await request('POST', product.id, { content: 'Tự đánh giá qua trả lời', parent_id: parent.id, ...extra }, seller);
        assert.equal(result.status, 400);
        assert.match(result.message, /không kèm điểm đánh giá hoặc đơn hàng/);
      }
      for (const status of ['pending', 'hidden', 'sold', 'rejected']) {
        await product.update({ status });
        for (const user of [seller, buyer]) {
          assert.equal((await request('POST', product.id, { content: 'Tin chưa công khai', parent_id: parent.id }, user)).status, 403);
        }
      }
      await product.update({ status: 'approved' });
      assert.equal(await Comment.count(), before + 2);
    });

    await t.test('Admin xem được bình luận gốc khi duyệt; phản hồi đã duyệt nằm đúng luồng và đúng thứ tự', async () => {
      const pending = await adminRequest('GET', 'comments?status=PENDING');
      assert.equal(pending.status, 200, pending.message);
      const pendingReply = pending.data.comments.find(comment => comment.id === sellerReply.id);
      assert.equal(pendingReply.parent.id, parent.id);
      assert.equal(pendingReply.parent.content, parent.content);
      assert.equal(pendingReply.parent.status, 'APPROVED');
      for (const reply of [sellerReply, buyerReply]) {
        const approved = await adminRequest('PATCH', `comments/${reply.id}/review`, { action: 'approve' });
        assert.equal(approved.status, 200, approved.message);
      }
      for (const user of [seller, buyer, null]) {
        const listed = await request('GET', product.id, null, user);
        assert.equal(listed.status, 200);
        assert.equal(listed.data.total, 1);
        assert.equal(listed.data.comments[0].id, parent.id);
        assert.equal(listed.data.comments[0].rating, 4);
        assert.deepEqual(listed.data.comments[0].replies.map(reply => reply.id), [sellerReply.id, buyerReply.id]);
        assert.equal(listed.data.comments[0].replies[0].user.id, seller.id);
        assert.equal(listed.data.comments[0].replies[0].user.email, undefined);
        assert.equal(listed.data.comments[0].replies[0].user.password, undefined);
      }
      events.length = 0;
      await adminRequest('PATCH', `comments/${parent.id}/review`, { action: 'reject' });
      const hidden = await request('GET', product.id);
      assert.equal(hidden.data.total, 0);
      assert.deepEqual(hidden.data.comments, []);
      assert.equal(await Notification.count({ where: { comment_id: sellerReply.id } }), 0);
      assert.ok(events.some(event => event.room === `user_${buyer.id}` && event.event === 'notifications_updated'));
      const blockedApproval = await adminRequest('PATCH', `comments/${sellerReply.id}/review`, { action: 'approve' });
      assert.equal(blockedApproval.status, 400);
      assert.match(blockedApproval.message, /duyệt bình luận gốc/);
      await adminRequest('PATCH', `comments/${parent.id}/review`, { action: 'approve' });
      await adminRequest('PATCH', `comments/${sellerReply.id}/review`, { action: 'approve' });
      assert.equal((await request('GET', product.id)).data.comments[0].replies.length, 2);
    });

    await t.test('Phản hồi của người bán thông báo cho người bình luận; từ chối và xóa phản hồi dọn thông báo', async () => {
      let notification = await Notification.findOne({ where: { comment_id: sellerReply.id } });
      assert.ok(notification);
      assert.equal(notification.recipient_id, buyer.id);
      assert.equal(notification.actor_id, seller.id);
      const readAt = new Date();
      await notification.update({ read_at: readAt });
      await adminRequest('PATCH', `comments/${sellerReply.id}/review`, { action: 'approve' });
      assert.equal(await Notification.count({ where: { comment_id: sellerReply.id } }), 1);
      assert.equal((await notification.reload()).read_at.toISOString(), readAt.toISOString());
      assert.equal(await Notification.count({ where: { comment_id: buyerReply.id } }), 0);
      await adminRequest('PATCH', `comments/${sellerReply.id}/review`, { action: 'reject' });
      assert.equal(await Notification.count({ where: { comment_id: sellerReply.id } }), 0);
      assert.deepEqual((await request('GET', product.id)).data.comments[0].replies.map(reply => reply.id), [buyerReply.id]);
      await adminRequest('PATCH', `comments/${sellerReply.id}/review`, { action: 'approve' });
      events.length = 0;
      assert.equal((await adminRequest('DELETE', `comments/${sellerReply.id}`)).status, 200);
      assert.equal(await Notification.count({ where: { comment_id: sellerReply.id } }), 0);
      assert.equal((await request('GET', product.id)).data.comments[0].replies.length, 1);
      assert.ok(events.some(event => event.room === `user_${buyer.id}` && event.event === 'notifications_updated'));
    });

    await t.test('Xóa bình luận gốc xóa cả phản hồi chờ duyệt, đã duyệt và thông báo liên quan', async () => {
      const pending = await request('POST', product.id, { content: 'Phản hồi trước khi xóa', parent_id: parent.id }, seller);
      assert.equal(pending.status, 201);
      const approved = await request('POST', product.id, { content: 'Phản hồi đã duyệt trước khi xóa', parent_id: parent.id }, seller);
      assert.equal(approved.status, 201);
      await adminRequest('PATCH', `comments/${approved.data.comment.id}/review`, { action: 'approve' });
      assert.equal(await Notification.count({ where: { comment_id: approved.data.comment.id } }), 1);
      events.length = 0;
      assert.equal((await adminRequest('DELETE', `comments/${parent.id}`)).status, 200);
      assert.equal(await Comment.findByPk(parent.id), null);
      assert.equal(await Comment.findByPk(buyerReply.id), null);
      assert.equal(await Comment.findByPk(pending.data.comment.id), null);
      assert.equal(await Comment.findByPk(approved.data.comment.id), null);
      assert.equal(await Notification.count({ where: { product_id: product.id } }), 0);
      assert.equal((await request('GET', product.id)).data.total, 0);
      assert.deepEqual(new Set(events.map(event => event.room)), new Set([`user_${seller.id}`, `user_${buyer.id}`]));
    });
  } finally {
    if (server.listening) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    await sequelize.close();
    app.set('io', null);
    database.getSequelize = originalGetSequelize;
  }
});

test('Bổ sung cấu trúc trả lời cho dữ liệu cũ và chạy lại cập nhật an toàn', async () => {
  const sequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false });
  try {
    const queryInterface = sequelize.getQueryInterface();
    await queryInterface.createTable('users', {
      id: { type: DataTypes.INTEGER, primaryKey: true },
      last_active_at: { type: DataTypes.DATE }
    });
    await queryInterface.createTable('comments', {
      id: { type: DataTypes.INTEGER, primaryKey: true },
      content: { type: DataTypes.TEXT, allowNull: false },
      rating: { type: DataTypes.INTEGER },
      order_id: { type: DataTypes.INTEGER }
    });
    await queryInterface.bulkInsert('comments', [{ id: 1, content: 'Bình luận đã có từ trước', rating: 4 }]);
    const ensureSellerColumns = require('../src/utils/ensureSellerColumns');
    for (let i = 0; i < 2; i++) await ensureSellerColumns(sequelize);
    const columns = await queryInterface.describeTable('comments');
    assert.equal(columns.parent_id.allowNull, true);
    const [comments] = await sequelize.query('SELECT * FROM comments');
    assert.equal(comments.length, 1);
    assert.equal(comments[0].content, 'Bình luận đã có từ trước');
    assert.equal(comments[0].rating, 4);
    assert.equal(comments[0].parent_id, null);
    assert.equal((await queryInterface.showIndex('comments')).filter(index => index.name === 'idx_comments_parent').length, 1);
    await queryInterface.bulkInsert('comments', [{ id: 2, content: 'Trả lời mới', parent_id: 1 }]);
    await sequelize.query('DELETE FROM comments WHERE id = 1');
    assert.deepEqual((await sequelize.query('SELECT * FROM comments'))[0], []);
  } finally {
    await sequelize.close();
  }
});
