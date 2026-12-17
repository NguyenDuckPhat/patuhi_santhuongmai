const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Sequelize } = require('sequelize');
const jwt = require('jsonwebtoken');
const { chromium } = require('C:/Users/ASUS/AppData/Local/Temp/opencode/notification-browser/node_modules/playwright');
process.env.NODE_ENV = 'test';

(async () => {
  const sequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false, define: { underscored: true } });
  require('../src/config/database').getSequelize = () => sequelize;
  const server = http.createServer(require('../src/app'));
  let browser;
  let uploaded = [];
  try {
    const { User, Category } = require('../src/models')(sequelize);
    await sequelize.sync();
    const user = await User.create({ username: 'video_browser', email: 'video-browser@example.com', full_name: 'Video Browser', role: 'admin' });
    const category = await Category.create({ name: 'Video browser', slug: 'video-browser' });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({ channel: 'chrome', headless: true, timeout: 15000 });
    const page = await browser.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(token => localStorage.setItem('token', token), jwt.sign({ id: user.id }, process.env.JWT_SECRET || 'patuhi_super_secret_jwt_key_2026_xyz!'));
    await page.goto(`${base}/post`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => postDraftReady);
    const sample = await fetch('https://www.w3schools.com/html/mov_bbb.mp4', { signal: AbortSignal.timeout(15000) });
    assert.equal(sample.ok, true);
    const video = Buffer.from(await sample.arrayBuffer());
    await page.locator('#image-input').setInputFiles([
      { name: 'demo.mp4', mimeType: 'video/mp4', buffer: video },
      { name: 'cover.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS1sAAAAASUVORK5CYII=', 'base64') }
    ]);
    assert.equal(await page.locator('#new-images-preview video').count(), 1);
    assert.equal(await page.locator('#new-images-preview img').count(), 1);
    assert.equal(await page.evaluate(() => validatePostImages()), true);
    await page.evaluate(async () => { await savePostDraftImages(); updatePostPreview(); });
    assert.equal(await page.locator('#post-preview-images video').count(), 1);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => postDraftReady);
    assert.equal(await page.locator('#new-images-preview video').count(), 1);
    console.log('PASS: chọn ảnh/video, xem trước và khôi phục bản nháp sau reload');

    const result = await page.evaluate(async categoryId => {
      const body = new FormData();
      Object.entries({ title: 'Sản phẩm video trình duyệt', description: 'Video ghi từ canvas để kiểm tra phát thật.', category_id: categoryId, price: 10000, location: 'Hà Nội' }).forEach(([key, value]) => body.append(key, value));
      selectedFiles.forEach(file => body.append('images', file));
      const response = await fetch('/api/products', { method: 'POST', headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }, body });
      return { status: response.status, ...await response.json() };
    }, category.id);
    assert.equal(result.status, 201, result.message);
    const product = result.data.product;
    uploaded = product.images.map(media => path.join(__dirname, '../public', media.image_url));
    await page.goto(`${base}/product/${product.id}`, { waitUntil: 'networkidle' });
    await page.locator('#detail-thumbnails video').waitFor();
    assert.equal(await page.locator('#detail-thumbnails img').count(), 1);
    const thumbs = await page.locator('#detail-thumbnails .gallery-thumbnail').evaluateAll(elements => elements.map(element => element.getBoundingClientRect().top));
    assert.equal(thumbs[0], thumbs[1]);
    await page.locator('#detail-thumbnails .gallery-thumbnail').filter({ has: page.locator('video') }).click();
    await page.locator('#detail-main-video').evaluate(async element => {
      try { await element.play(); }
      catch (error) {
        const response = await fetch(element.src);
        throw new Error(JSON.stringify({ message: error.message, mediaError: element.error?.message, src: element.src, bytes: (await response.arrayBuffer()).byteLength, type: response.headers.get('content-type') }));
      }
    });
    assert.equal(await page.locator('#detail-main-video').evaluate(element => element.paused), false);
    await page.locator('#detail-media-expand').click();
    await page.locator('#productImageViewer.show').waitFor();
    await page.locator('#viewer-video').evaluate(element => element.play());
    assert.equal(await page.locator('#detail-main-video').evaluate(element => element.paused), true);
    await page.locator('.image-viewer-prev').click();
    assert.equal(await page.locator('#viewer-video').isVisible(), false);
    assert.equal(await page.locator('#viewer-video').evaluate(element => element.paused), true);
    assert.equal(await page.locator('#viewer-image').isVisible(), true);
    await page.locator('.image-viewer-close').click();
    await page.locator('#productImageViewer').waitFor({ state: 'hidden' });
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.locator('#detail-thumbnails .gallery-thumbnail').filter({ has: page.locator('video') }).click();
      await page.locator('#detail-thumbnails .gallery-thumbnail').filter({ has: page.locator('img') }).click();
      assert.equal(await page.locator('#detail-main-video').isVisible(), false);
      assert.equal(await page.locator('#detail-main-img').isVisible(), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    }
    console.log('PASS: ảnh/video cùng hàng; phát trong khung chính và modal; chuyển ảnh dừng video; desktop/mobile vừa màn hình');
    await page.goto(`${base}/post?edit=${product.id}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => postDraftReady);
    assert.equal(await page.locator('#existing-images-container video').count(), 1);
    await page.evaluate(() => document.querySelector('#existing-images-container video').parentElement.querySelector('button').click());
    assert.equal(await page.locator('#existing-images-container video').count(), 0);
    assert.equal(await page.locator('#existing-images-container img').count(), 1);
    console.log('PASS: sửa tin hiển thị và xóa được video đã đăng');
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close();
    server.closeAllConnections();
    if (server.listening) await new Promise(resolve => server.close(resolve));
    await Promise.all(uploaded.map(file => fs.unlink(file).catch(() => {})));
    await sequelize.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
