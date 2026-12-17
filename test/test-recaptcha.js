const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { verifyRecaptcha, getPublicConfig } = require('../src/middlewares/recaptcha');

test('reCAPTCHA protects authentication and keeps its secret private', async (t) => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;
  process.env.NODE_ENV = 'test';
  process.env.RECAPTCHA_SITE_KEY = 'public-site-key';
  process.env.RECAPTCHA_SECRET_KEY = 'private-secret-key';

  const { Sequelize } = require('sequelize');
  const database = require('../src/config/database');
  const originalGetSequelize = database.getSequelize;
  const sequelize = new Sequelize('sqlite::memory:', { logging: false });
  database.getSequelize = () => sequelize;
  const settings = require('../src/models/SiteSetting')(sequelize);
  await settings.sync();
  const { User } = require('../src/models')(sequelize);
  await User.sync();
  const jwt = require('jsonwebtoken');
  const { jwtSecret } = require('../src/config/security');
  const tokens = {};
  for (const role of ['admin', 'member']) {
    const user = await User.create({ username: `test_${role}`, email: `${role}@example.com`, full_name: role, role });
    tokens[role] = jwt.sign({ id: user.id }, jwtSecret());
  }

  const app = express();
  app.use(express.json());
  app.get('/config', getPublicConfig);
  app.post('/verify', verifyRecaptcha, (req, res) => res.json({ passed: true }));
  // Real routes must reject requests before accessing the database.
  app.use('/auth', require('../src/routes/api/auth.routes'));
  app.use('/admin', require('../src/routes/api/admin.routes'));
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body) => originalFetch(`${base}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const adminRequest = (method, body, role = 'admin') => originalFetch(`${base}/admin/settings/recaptcha`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(tokens[role] ? { Authorization: `Bearer ${tokens[role]}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });

  try {
    await t.test('public configuration never exposes the secret', async () => {
      const response = await originalFetch(`${base}/config`);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      const data = await response.json();
      assert.deepEqual(data.data, { siteKey: 'public-site-key', enabled: true, configured: true });
      assert.equal(JSON.stringify(data).includes('private-secret-key'), false);
    });

    await t.test('both real authentication routes reject missing tokens', async () => {
      for (const path of ['/auth/login', '/auth/register']) {
        const response = await post(path, {});
        assert.equal(response.status, 400);
        assert.match((await response.json()).message, /người máy/);
      }
    });

    await t.test('invalid token types are rejected without contacting Google', async () => {
      global.fetch = () => { throw new Error('Should not contact Google'); };
      for (const recaptchaToken of ['', '   ', {}, ['token'], 'x'.repeat(8193)]) {
        assert.equal((await post('/verify', { recaptchaToken })).status, 400);
      }
    });

    await t.test('verified tokens proceed and use the expected Google request', async () => {
      global.fetch = async (url, options) => {
        assert.equal(url, 'https://www.google.com/recaptcha/api/siteverify');
        assert.equal(options.method, 'POST');
        assert.equal(options.body.get('secret'), 'private-secret-key');
        assert.equal(options.body.get('response'), 'valid-token');
        assert.ok(options.signal);
        return { ok: true, json: async () => ({ success: true }) };
      };
      const response = await post('/verify', { recaptchaToken: 'valid-token' });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { passed: true });
    });

    await t.test('expired, reused and malformed verification results are rejected', async () => {
      for (const result of [{ success: false, 'error-codes': ['timeout-or-duplicate'] }, {}, { success: 'true' }]) {
        global.fetch = async () => ({ ok: true, json: async () => result });
        assert.equal((await post('/verify', { recaptchaToken: 'bad-token' })).status, 400);
      }
    });

    await t.test('Google outages and timeouts fail closed', async () => {
      for (const mock of [
        async () => { throw new Error('timeout'); },
        async () => ({ ok: false }),
        async () => ({ ok: true, json: async () => { throw new Error('Invalid JSON'); } })
      ]) {
        global.fetch = mock;
        assert.equal((await post('/verify', { recaptchaToken: 'token' })).status, 503);
      }
    });

    await t.test('partial configuration and production without keys fail closed', async () => {
      process.env.RECAPTCHA_SECRET_KEY = '';
      assert.equal((await post('/verify', {})).status, 503);
      process.env.RECAPTCHA_SITE_KEY = '';
      process.env.NODE_ENV = 'production';
      assert.equal((await post('/verify', {})).status, 503);
    });

    await t.test('development without keys allows local authentication', async () => {
      process.env.NODE_ENV = 'development';
      assert.equal((await post('/verify', {})).status, 200);
    });

    await t.test('settings endpoints require an administrator', async () => {
      for (const method of ['GET', 'PATCH']) {
        assert.equal((await adminRequest(method, method === 'PATCH' ? { enabled: false } : undefined, 'anonymous')).status, 401);
        assert.equal((await adminRequest(method, method === 'PATCH' ? { enabled: false } : undefined, 'member')).status, 403);
      }
      assert.equal(await settings.count(), 0);
    });

    await t.test('admin cannot enable without keys or save invalid values', async () => {
      assert.equal((await adminRequest('PATCH', { enabled: true })).status, 400);
      for (const enabled of ['false', 0, null, undefined]) {
        assert.equal((await adminRequest('PATCH', { enabled })).status, 400);
      }
      assert.equal(await settings.count(), 0);
    });

    await t.test('saved disable overrides production and configured keys for both authentication routes', async () => {
      process.env.NODE_ENV = 'production';
      process.env.RECAPTCHA_SITE_KEY = 'public-site-key';
      process.env.RECAPTCHA_SECRET_KEY = 'private-secret-key';
      const response = await adminRequest('PATCH', { enabled: false });
      assert.equal(response.status, 200);
      assert.equal((await settings.findByPk('recaptcha')).enabled, false);
      assert.equal((await (await adminRequest('GET')).json()).data.enabled, false);
      assert.equal((await (await originalFetch(`${base}/config`)).json()).data.enabled, false);
      assert.equal((await post('/verify', {})).status, 200);
      for (const path of ['/auth/login', '/auth/register']) {
        const result = await post(path, {});
        assert.equal(result.status, 400);
        assert.doesNotMatch((await result.json()).message, /người máy/);
      }
      // Recreating the model accessor reads the saved database value.
      assert.equal((await require('../src/models/SiteSetting')(sequelize).findByPk('recaptcha')).enabled, false);
    });

    await t.test('enabling again protects both routes immediately', async () => {
      assert.equal((await adminRequest('PATCH', { enabled: true })).status, 200);
      assert.equal((await (await originalFetch(`${base}/config`)).json()).data.enabled, true);
      for (const path of ['/auth/login', '/auth/register']) {
        const response = await post(path, {});
        assert.equal(response.status, 400);
        assert.match((await response.json()).message, /người máy/);
      }
      assert.equal(await settings.count(), 1);
    });
  } finally {
    global.fetch = originalFetch;
    for (const key of Object.keys(process.env)) {
      if (!(key in originalEnv)) delete process.env[key];
    }
    Object.assign(process.env, originalEnv);
    await new Promise(resolve => server.close(resolve));
    database.getSequelize = originalGetSequelize;
    await sequelize.close();
  }
});
