const { DataTypes } = require('sequelize');

const ensureProductMetadataColumns = async (sequelize) => {
  const queryInterface = sequelize.getQueryInterface();
  const columns = await queryInterface.describeTable('products');

  for (const [name, definition] of [
    ['brand', { type: DataTypes.STRING(100), allowNull: true }],
    ['product_model', { type: DataTypes.STRING(100), allowNull: true }],
    ['condition_detail', { type: DataTypes.STRING(100), allowNull: true }],
    ['violation_sanctioned', { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }]
  ]) {
    if (!columns[name]) await queryInterface.addColumn('products', name, definition);
  }

  if (sequelize.getDialect() === 'mysql' && !String(columns.condition?.type || '').includes('other')) {
    await queryInterface.changeColumn('products', 'condition', {
      type: DataTypes.ENUM('new', 'like_new', 'used', 'other'),
      defaultValue: 'used'
    });
  }
};

module.exports = ensureProductMetadataColumns;
