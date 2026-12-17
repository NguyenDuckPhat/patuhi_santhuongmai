const assert = require('node:assert/strict');
const http = require('node:http');
const { test } = require('node:test');
const { Sequelize } = require('sequelize');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';

test('Thông báo theo dõi, bình luận và trạng thái đã đọc thuộc đúng tài khoản', async (t) => {
  const sequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false, define: { underscored: true } });
  const database = require('../src/config/database');
  const originalGetSequelize = database.getSequelize;
  database.getSequelize = () => sequelize;
  const app = require('../src/app');
  const server = http.createServer(app);
  const events = [];
  app.set('io', { to: room => ({ emit: event => events.push({ room, event }) }) });
  try {
    const { User, Category, Product, Comment, Notification } = require('../src/models')(sequelize);
    await sequelize.sync();
    const createUser = (name, role = 'member') => User.create({ username: name, email: `${name}@example.com`, full_name: name, role });
    const seller = await createUser('notification_seller');
    const buyer = await createUser('notification_buyer');
    const otherSeller = await createUser('notification_other');
    const admin = await createUser('notification_admin', 'admin');
    const category = await Category.create({ name: 'Kiểm thử thông báo', slug: 'notifications-test' });
    const product = await Product.create({
      user_id: seller.id, category_id: category.id, title: 'Bài viết của người bán',
      description: 'Mô tả sản phẩm', location: 'Hà Nội', status: 'approved'
    });
    const token = user => jwt.sign({ id: user.id }, process.env.JWT_SECRET || 'patuhi_super_secret_jwt_key_2026_xyz!');
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const request = async (method, path, user, body) => {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${token(user)}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      return { status: response.status, ...await response.json() };
    };
    let followId;
    let commentId;
    let commentNotificationId;

    await t.test('Khách phải đăng nhập; danh sách ban đầu rỗng và phân trang được kiểm tra', async () => {
      for (const [method, path] of [
        ['GET', '/notifications'], ['GET', '/notifications/unread-count'],
        ['PATCH', '/notifications/read-all'], ['PATCH', '/notifications/1/read']
      ]) {
        assert.equal((await request(method, path)).status, 401);
      }
      const initial = await request('GET', '/notifications', seller);
      assert.equal(initial.status, 200);
      assert.equal(initial.data.total, 0);
      assert.equal(initial.data.unreadCount, 0);
      assert.deepEqual(initial.data.notifications, []);
      for (const page of ['0', '-1', '1.5', 'bad', '9007199254740991']) {
        assert.equal((await request('GET', `/notifications?page=${page}`, seller)).status, 400);
      }
    });

    await t.test('Theo dõi tạo thông báo đúng người nhận, lặp PUT không tạo trùng', async () => {
      assert.equal((await request('PUT', `/users/${seller.id}/follow`, seller)).status, 400);
      for (let i = 0; i < 2; i++) {
        const result = await request('PUT', `/users/${seller.id}/follow`, buyer);
        assert.equal(result.status, 200, result.message);
        assert.equal(result.data.followers, 1);
      }
      const result = await request('GET', '/notifications', seller);
      assert.equal(result.data.total, 1);
      assert.equal(result.data.unreadCount, 1);
      const notification = result.data.notifications[0];
      followId = notification.id;
      assert.equal(notification.type, 'follow');
      assert.equal(notification.actor.id, buyer.id);
      assert.equal(notification.recipient_id, seller.id);
      assert.equal(notification.read_at, null);
      assert.ok(notification.createdAt);
      assert.equal(notification.actor.email, undefined);
      assert.equal(notification.actor.password, undefined);
      assert.equal((await request('GET', '/notifications', buyer)).data.total, 0);
      assert.deepEqual(events, [{ room: `user_${seller.id}`, event: 'notifications_updated' }]);
    });

    await t.test('Chỉ bình luận được duyệt mới thông báo; duyệt lặp không tạo trùng', async () => {
      const created = await request('POST', `/products/${product.id}/comments`, buyer, { content: 'Sản phẩm còn không?', rating: 4 });
      assert.equal(created.status, 201, created.message);
      commentId = created.data.comment.id;
      assert.equal((await request('GET', '/notifications', seller)).data.total, 1);
      assert.equal((await request('PATCH', `/admin/comments/${commentId}/review`, buyer, { action: 'approve' })).status, 403);
      for (let i = 0; i < 2; i++) {
        const reviewed = await request('PATCH', `/admin/comments/${commentId}/review`, admin, { action: 'approve' });
        assert.equal(reviewed.status, 200, reviewed.message);
      }
      const result = await request('GET', '/notifications', seller);
      assert.equal(result.data.total, 2);
      assert.equal(result.data.unreadCount, 2);
      const notification = result.data.notifications[0];
      commentNotificationId = notification.id;
      assert.equal(notification.type, 'comment');
      assert.equal(notification.actor.id, buyer.id);
      assert.equal(notification.product.id, product.id);
      assert.equal(notification.product.title, product.title);
      assert.equal(notification.comment.id, commentId);
      assert.equal(notification.comment.content, 'Sản phẩm còn không?');
      assert.equal(notification.comment.rating, 4);
    });

    await t.test('Không đọc hộ thông báo người khác; đọc lại giữ nguyên thời điểm đã đọc', async () => {
      assert.equal((await request('PATCH', `/notifications/${followId}/read`, buyer)).status, 404);
      assert.equal((await request('PATCH', '/notifications/0/read', seller)).status, 400);
      assert.equal((await request('PATCH', '/notifications/999999/read', seller)).status, 404);
      assert.equal((await request('GET', '/notifications/unread-count', seller)).data.unreadCount, 2);
      assert.equal((await request('PATCH', `/notifications/${commentNotificationId}/read`, seller)).status, 200);
      const readAt = (await Notification.findByPk(commentNotificationId)).read_at.toISOString();
      assert.equal((await request('PATCH', `/notifications/${commentNotificationId}/read`, seller)).status, 200);
      assert.equal((await Notification.findByPk(commentNotificationId)).read_at.toISOString(), readAt);
      await request('PATCH', `/admin/comments/${commentId}/review`, admin, { action: 'approve' });
      assert.equal((await Notification.findByPk(commentNotificationId)).read_at.toISOString(), readAt);
      assert.equal((await request('GET', '/notifications/unread-count', seller)).data.unreadCount, 1);
    });

    await t.test('Đọc tất cả chỉ tác động tài khoản hiện tại, lần theo dõi mới vẫn chưa đọc', async () => {
      await request('PUT', `/users/${otherSeller.id}/follow`, buyer);
      assert.equal((await request('PATCH', '/notifications/read-all', seller)).status, 200);
      assert.equal((await request('GET', '/notifications/unread-count', seller)).data.unreadCount, 0);
      assert.equal((await request('GET', '/notifications/unread-count', otherSeller)).data.unreadCount, 1);
      await request('DELETE', `/users/${seller.id}/follow`, buyer);
      await request('PUT', `/users/${seller.id}/follow`, buyer);
      assert.equal((await request('GET', '/notifications/unread-count', seller)).data.unreadCount, 1);
      assert.equal(await Notification.count({ where: { recipient_id: seller.id, type: 'follow' } }), 2);
      assert.ok(events.every(event => event.event === 'notifications_updated' && [seller.id, otherSeller.id].some(id => event.room === `user_${id}`)));
    });

    await t.test('Từ chối hoặc xóa bình luận dọn thông báo và số chưa đọc tương ứng', async () => {
      await request('PATCH', `/admin/comments/${commentId}/review`, admin, { action: 'reject' });
      assert.equal(await Notification.count({ where: { comment_id: commentId } }), 0);
      const rejected = await request('POST', `/products/${product.id}/comments`, buyer, { content: 'Bình luận không được duyệt' });
      await request('PATCH', `/admin/comments/${rejected.data.comment.id}/review`, admin, { action: 'reject' });
      assert.equal(await Notification.count({ where: { type: 'comment' } }), 0);
      await request('PATCH', `/admin/comments/${commentId}/review`, admin, { action: 'approve' });
      assert.equal((await request('GET', '/notifications/unread-count', seller)).data.unreadCount, 2);
      assert.equal((await request('DELETE', `/admin/comments/${commentId}`, admin)).status, 200);
      assert.equal(await Comment.findByPk(commentId), null);
      assert.equal(await Notification.count({ where: { comment_id: commentId } }), 0);
      assert.equal((await request('GET', '/notifications/unread-count', seller)).data.unreadCount, 1);
    });

    await t.test('Danh sách phân trang từ mới tới cũ, thông báo không lẫn giữa tài khoản', async () => {
      await Notification.bulkCreate(Array.from({ length: 12 }, () => ({ recipient_id: seller.id, actor_id: buyer.id, type: 'follow' })));
      const first = (await request('GET', '/notifications?page=1', seller)).data;
      const second = (await request('GET', '/notifications?page=2', seller)).data;
      assert.equal(first.total, 14);
      assert.equal(first.totalPages, 2);
      assert.equal(first.notifications.length, 10);
      assert.equal(second.notifications.length, 4);
      const ids = [...first.notifications, ...second.notifications].map(item => item.id);
      assert.equal(new Set(ids).size, 14);
      assert.deepEqual(ids, [...ids].sort((a, b) => b - a));
      assert.equal(first.unreadCount, 13);
      assert.equal((await request('GET', '/notifications', otherSeller)).data.total, 1);
    });

    await t.test('Xóa tin đăng dọn thông báo bình luận nhưng giữ lịch sử theo dõi', async () => {
      const comment = await Comment.create({ product_id: product.id, user_id: buyer.id, content: 'Bình luận trước khi xóa tin', status: 'PENDING' });
      await request('PATCH', `/admin/comments/${comment.id}/review`, admin, { action: 'approve' });
      assert.equal(await Notification.count({ where: { product_id: product.id } }), 1);
      await product.destroy();
      assert.equal(await Notification.count({ where: { product_id: product.id } }), 0);
      assert.equal(await Notification.count({ where: { recipient_id: seller.id, type: 'follow' } }), 14);
    });
  } finally {
    if (server.listening) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    app.set('io', null);
    await sequelize.close();
    database.getSequelize = originalGetSequelize;
  }
});
