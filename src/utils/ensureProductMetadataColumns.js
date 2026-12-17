const { DataTypes } = require('sequelize');

const ensureProductMetadataColumns = async (sequelize) => {
  const queryInterface = sequelize.getQueryInterface();
  const columns = await queryInterface.describeTable('products');

  for (const [name, definition] of [
    ['brand', { type: DataTypes.STRING(100), allowNull: true }],
    ['product_model', { type: DataTypes.STRING(100), allowNull: true }],
    ['condition_detail', { type: DataTypes.STRING(100), allowNull: true }],
    ['has_warranty', { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }],
    ['warranty_duration', { type: DataTypes.STRING(100), allowNull: true }],
    ['warranty_policy', { type: DataTypes.TEXT, allowNull: true }],
    ['defect_details', { type: DataTypes.TEXT, allowNull: true }],
    ['accessories', { type: DataTypes.STRING(500), allowNull: true }],
    ['delivery_method', { type: DataTypes.STRING(20), allowNull: true }],
    ['delivery_details', { type: DataTypes.STRING(500), allowNull: true }],
    ['return_policy', { type: DataTypes.TEXT, allowNull: true }],
    ['is_negotiable', { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }],
    ['is_out_of_stock', { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }],
    ['quota_hidden', { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }],
    ['violation_sanctioned', { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }],
    ['bumped_at', { type: DataTypes.DATE, allowNull: true }],
    ['featured_until', { type: DataTypes.DATE, allowNull: true }],
    ['vip_until', { type: DataTypes.DATE, allowNull: true }]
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
