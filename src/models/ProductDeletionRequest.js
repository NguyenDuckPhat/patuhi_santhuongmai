const { DataTypes, Model } = require('sequelize');

module.exports = (sequelize) => {
  class ProductDeletionRequest extends Model {}

  ProductDeletionRequest.init({
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    product_id: { type: DataTypes.INTEGER, allowNull: true },
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    product_title: { type: DataTypes.STRING(255), allowNull: false },
    reason: { type: DataTypes.STRING(500), allowNull: false },
    status: { type: DataTypes.ENUM('pending', 'approved', 'rejected', 'cancelled'), allowNull: false, defaultValue: 'pending' },
    admin_note: { type: DataTypes.STRING(500), allowNull: true },
    reviewed_by: { type: DataTypes.INTEGER, allowNull: true },
    reviewed_at: { type: DataTypes.DATE, allowNull: true }
  }, {
    sequelize,
    modelName: 'ProductDeletionRequest',
    tableName: 'product_deletion_requests',
    timestamps: true,
    underscored: true,
    indexes: [
      { fields: ['product_id', 'status'] },
      { fields: ['user_id', 'created_at'] },
      { fields: ['status', 'created_at'] }
    ]
  });
  return ProductDeletionRequest;
};
