const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Sequelize } = require('sequelize');

test('Newest feed uses publication time while the default feed keeps promotion priority', async () => {
  const sequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false, define: { underscored: true } });
  const database = require('../src/config/database');
  const originalGetSequelize = database.getSequelize;
  database.getSequelize = () => sequelize;
  try {
    const { User, Category, Product } = require('../src/models')(sequelize);
    await sequelize.sync();
    const seller = await User.create({ username: 'feed_seller', email: 'feed@example.com', full_name: 'Feed seller' });
    const category = await Category.create({ name: 'Feed test', slug: 'feed-test' });
    const create = values => Product.create({
      user_id: seller.id, category_id: category.id, title: 'Feed test product',
      description: 'Product used to verify feed sorting.', price: 1000, location: 'Hà Nội', status: 'approved', ...values
    });
    const old = new Date(Date.now() - 86400000);
    const promoted = await create({ createdAt: old, vip_until: new Date(Date.now() + 86400000) });
    const recent = await create({ createdAt: new Date() });
    await create({ status: 'pending', createdAt: new Date(Date.now() + 1000) });
    const { getProducts } = require('../src/controllers/productController');
    const list = async query => {
      let result;
      const response = { status(code) { assert.equal(code, 200); return this; }, json(body) { result = body; return this; } };
      await getProducts({ query }, response);
      assert.equal(result.success, true);
      return result.data;
    };
    const recommended = await list({ sort: 'newest' });
    assert.equal(recommended.products[0].id, promoted.id);
    const newest = await list({ sort: 'recent' });
    assert.deepEqual(newest.products.map(product => product.id), [recent.id, promoted.id]);
    assert.equal(newest.total, 2);
    const secondPage = await list({ sort: 'recent', limit: '1', page: '2' });
    assert.equal(secondPage.products[0].id, promoted.id);
    assert.equal(secondPage.totalPages, 2);
  } finally {
    database.getSequelize = originalGetSequelize;
    await sequelize.close();
  }
});
