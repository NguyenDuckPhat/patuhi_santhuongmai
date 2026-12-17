const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');
const { Sequelize } = require('sequelize');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';

test('Đăng và sửa ảnh/video sản phẩm qua multipart', async t => {
  const sequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false, define: { underscored: true } });
  const database = require('../src/config/database');
  const original = database.getSequelize;
  database.getSequelize = () => sequelize;
  const server = http.createServer(require('../src/app'));
  const savedPaths = new Set();
  try {
    const { User, Category, ProductImage } = require('../src/models')(sequelize);
    await sequelize.sync();
    const admin = await User.create({ username: 'media_admin', email: 'media-admin@example.com', full_name: 'Media Admin', role: 'admin' });
    const category = await Category.create({ name: 'Media', slug: 'media-test' });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const token = jwt.sign({ id: admin.id }, process.env.JWT_SECRET || 'patuhi_super_secret_jwt_key_2026_xyz!');
    const request = async (method, route, body) => {
      const response = await fetch(`${base}${route}`, { method, headers: { Authorization: `Bearer ${token}` }, body });
      const result = await response.json();
      for (const media of result.data?.product?.images || []) savedPaths.add(path.join(__dirname, '../public', media.image_url));
      return { status: response.status, ...result };
    };
    const form = () => {
      const body = new FormData();
      Object.entries({ title: 'Sản phẩm có video', description: 'Mô tả sản phẩm có video kiểm thử.', category_id: category.id, price: 10000, location: 'Hà Nội' }).forEach(([key, value]) => body.append(key, value));
      return body;
    };
    const append = (body, name, type, size = 32) => body.append('images', new Blob([Buffer.alloc(size)], { type }), name);
    let product;

    await t.test('Lưu video cùng ảnh; ảnh làm bìa dù chọn video trước', async () => {
      const body = form();
      append(body, 'demo.mp4', 'video/mp4');
      append(body, 'cover.png', 'image/png');
      append(body, 'demo.webm', 'video/webm');
      const result = await request('POST', '/api/products', body);
      assert.equal(result.status, 201, result.message);
      product = result.data.product;
      assert.equal(product.images.length, 3);
      assert.match(product.images.find(media => media.is_primary).image_url, /\.png$/);
      const video = product.images.find(media => /\.mp4$/.test(media.image_url));
      const response = await fetch(`${base}${video.image_url}`, { headers: { Range: 'bytes=0-7' } });
      assert.equal(response.status, 206);
      assert.match(response.headers.get('content-type'), /video\/mp4/);
      assert.equal((await response.arrayBuffer()).byteLength, 8);
    });

    await t.test('Giới hạn tính cả video cũ; xóa và thay video khi sửa tin', async () => {
      const body = new FormData();
      append(body, 'third.mov', 'video/quicktime');
      assert.equal((await request('PUT', `/api/products/${product.id}`, body)).status, 400);
      assert.equal(await ProductImage.count({ where: { product_id: product.id } }), 3);
      const oldVideo = product.images.find(media => /\.mp4$/.test(media.image_url));
      body.append('remove_image_ids', String(oldVideo.id));
      const result = await request('PUT', `/api/products/${product.id}`, body);
      assert.equal(result.status, 200, result.message);
      product = result.data.product;
      assert.equal(product.images.length, 3);
      assert.ok(product.images.some(media => /\.mov$/.test(media.image_url)));
      assert.equal((await fetch(`${base}${oldVideo.image_url}`)).status, 404);
      assert.match(product.images.find(media => media.is_primary).image_url, /\.png$/);
    });

    await t.test('Thay ảnh bìa khi vẫn giữ video', async () => {
      const body = new FormData();
      body.append('remove_image_ids', String(product.images.find(media => media.is_primary).id));
      append(body, 'new-cover.jpg', 'image/jpeg');
      const result = await request('PUT', `/api/products/${product.id}`, body);
      assert.equal(result.status, 200, result.message);
      assert.match(result.data.product.images.find(media => media.is_primary).image_url, /\.jpg$/);
    });

    await t.test('Từ chối video thiếu ảnh bìa, quá số lượng, sai định dạng và ảnh quá 5 MB', async () => {
      for (const setup of [
        body => append(body, 'only.mp4', 'video/mp4'),
        body => { append(body, 'cover.png', 'image/png'); for (let i = 0; i < 3; i++) append(body, `${i}.mp4`, 'video/mp4'); },
        body => append(body, 'fake.mp4', 'image/png'),
        body => append(body, 'big.png', 'image/png', 5 * 1024 * 1024 + 1),
        body => { for (let i = 0; i < 6; i++) append(body, `${i}.png`, 'image/png'); }
      ]) {
        const body = form();
        setup(body);
        const result = await request('POST', '/api/products', body);
        assert.equal(result.status, 400, result.message);
      }
    });
  } finally {
    server.closeAllConnections();
    if (server.listening) await new Promise(resolve => server.close(resolve));
    await Promise.all([...savedPaths].map(file => fs.unlink(file).catch(() => {})));
    await sequelize.close();
    database.getSequelize = original;
  }
});
