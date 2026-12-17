const assert = require('node:assert/strict');
const http = require('node:http');
const { test } = require('node:test');
const { Sequelize } = require('sequelize');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';

test('Admin lọc trạng thái và danh sách tin theo ngày đăng ở múi giờ Việt Nam', async t => {
  const sequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false, define: { underscored: true } });
  const database = require('../src/config/database');
  const originalGetSequelize = database.getSequelize;
  database.getSequelize = () => sequelize;
  const app = require('../src/app');
  const server = http.createServer(app);
  try {
    const { User, Product, ProductImage, Category } = require('../src/models')(sequelize);
    await sequelize.sync();
    const seller = await User.create({ username: 'date_seller', email: 'date-seller@example.com', full_name: 'Người bán' });
    const admin = await User.create({ username: 'date_admin', email: 'date-admin@example.com', full_name: 'Quản trị viên', role: 'admin' });
    const category = await Category.create({ name: 'Kiểm thử ngày đăng', slug: 'date-test' });
    const createProduct = (status, createdAt) => Product.create({
      user_id: seller.id, category_id: category.id, title: `Tin ${status} ngày ${createdAt}`,
      description: 'Mô tả tin đăng kiểm thử khoảng ngày.', price: 12345, location: 'Hà Nội', status,
      createdAt: new Date(createdAt), updatedAt: new Date('2026-12-15T12:00:00.000+07:00')
    });
    const before = await createProduct('approved', '2026-12-01T23:59:59.999+07:00');
    const start = await createProduct('approved', '2026-12-02T00:00:00.000+07:00');
    const pending = await createProduct('pending', '2026-12-02T12:00:00.000+07:00');
    const sold = await createProduct('sold', '2026-12-03T08:00:00.000+07:00');
    const rejected = await createProduct('rejected', '2026-12-03T16:00:00.000+07:00');
    const end = await createProduct('hidden', '2026-12-03T23:59:59.999+07:00');
    const after = await createProduct('pending', '2026-12-04T00:00:00.000+07:00');
    const leapDay = await createProduct('approved', '2024-02-29T23:59:59.999+07:00');
    await ProductImage.bulkCreate([1, 2, 3].map(index => ({ product_id: start.id, image_url: `/uploads/products/test-date-${index}.jpg`, is_primary: index === 1 })));
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const token = user => jwt.sign({ id: user.id }, process.env.JWT_SECRET || 'patuhi_super_secret_jwt_key_2026_xyz!');
    const request = async (path, user = admin) => {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin${path}`, {
        headers: user ? { Authorization: `Bearer ${token(user)}` } : {}
      });
      return { status: response.status, ...await response.json() };
    };
    const statsPath = '/dashboard/product-status';
    const range = 'from_date=2026-12-02&to_date=2026-12-03';

    await t.test('Chỉ admin được xem dữ liệu thống kê', async () => {
      assert.equal((await request(statsPath, null)).status, 401);
      assert.equal((await request(statsPath, seller)).status, 403);
    });

    await t.test('Không chọn ngày trả về tất cả trạng thái, không đếm trùng tin nhiều ảnh', async () => {
      const result = await request(statsPath);
      assert.equal(result.status, 200);
      assert.deepEqual(result.data.products, { total: 8, approved: 3, pending: 2, sold: 1, rejected: 1, hidden: 1 });
      const dashboard = await request('/dashboard/stats');
      assert.equal(dashboard.data.products.total, result.data.products.total);
    });

    await t.test('Tính đủ đầu ngày và cuối ngày Việt Nam, bỏ đúng tin ngoài khoảng', async () => {
      const result = await request(`${statsPath}?${range}`);
      assert.equal(result.status, 200);
      assert.deepEqual(result.data.products, { total: 5, approved: 1, pending: 1, sold: 1, rejected: 1, hidden: 1 });
      const listed = await request(`/products?status=all&${range}`);
      assert.equal(listed.data.total, 5);
      assert.deepEqual(listed.data.products.map(item => item.id), [end.id, rejected.id, sold.id, pending.id, start.id]);
      assert.equal(listed.data.products.find(item => item.id === start.id).images.length, 3);
      assert.ok(listed.data.products.every(item => ![before.id, after.id, leapDay.id].includes(item.id)));
    });

    await t.test('Lọc một ngày, chỉ từ ngày, chỉ đến ngày và khoảng không có dữ liệu', async () => {
      const cases = [
        ['from_date=2026-12-02&to_date=2026-12-02', 2],
        ['from_date=2026-12-03', 4],
        ['to_date=2026-12-02', 4],
        ['from_date=2027-01-01&to_date=2027-01-31', 0],
        ['from_date=2024-02-29&to_date=2024-02-29', 1]
      ];
      for (const [query, count] of cases) {
        const result = await request(`${statsPath}?${query}`);
        assert.equal(result.status, 200, query);
        assert.equal(result.data.products.total, count, query);
        assert.equal((await request(`/products?status=all&${query}`)).data.total, count, query);
      }
    });

    await t.test('Lọc ngày kết hợp trạng thái, tìm kiếm và phân trang khớp biểu đồ', async () => {
      const approved = await request(`/products?status=approved&${range}`);
      assert.equal(approved.data.total, 1);
      assert.equal(approved.data.products[0].id, start.id);
      const searched = await request(`/products?status=all&q=${encodeURIComponent(seller.username)}&${range}&limit=2&page=2`);
      assert.equal(searched.status, 200);
      assert.equal(searched.data.total, 5);
      assert.equal(searched.data.totalPages, 3);
      assert.deepEqual(searched.data.products.map(item => item.id), [sold.id, pending.id]);
    });

    await t.test('Ngày không hợp lệ hoặc bị đảo ngược trả lỗi rõ ràng ở cả hai API', async () => {
      for (const query of [
        'from_date=2026-12-04&to_date=2026-12-02', 'from_date=2026-02-30', 'to_date=2025-02-29',
        'from_date=02/12/2026', 'from_date=2026-13-01', 'to_date=bad', 'from_date=0000-01-01',
        'from_date=2026-12-02&from_date=2026-12-03', 'to_date[bad]=2026-12-03'
      ]) {
        for (const path of [statsPath, '/products?status=all']) {
          const result = await request(`${path}${path.includes('?') ? '&' : '?'}${query}`);
          assert.equal(result.status, 400, `${path}: ${query}`);
          assert.match(result.message, /[Nn]gày/);
        }
      }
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
