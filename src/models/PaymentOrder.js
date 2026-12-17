const { DataTypes, Model } = require('sequelize');

module.exports = sequelize => {
  class PaymentOrder extends Model {}
  PaymentOrder.init({
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    reference: { type: DataTypes.STRING(48), allowNull: false, unique: true },
    item_type: { type: DataTypes.ENUM('membership', 'service', 'legacy_promotion'), allowNull: false },
    item_code: { type: DataTypes.STRING(40), allowNull: false },
    product_id: { type: DataTypes.INTEGER, allowNull: true },
    quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'VND' },
    status: { type: DataTypes.ENUM('pending', 'paid', 'failed', 'cancelled'), allowNull: false, defaultValue: 'pending' },
    provider: { type: DataTypes.STRING(40), allowNull: false, defaultValue: 'manual' },
    paid_at: { type: DataTypes.DATE, allowNull: true },
    metadata: { type: DataTypes.JSON, allowNull: true }
  }, { sequelize, modelName: 'PaymentOrder', tableName: 'payment_orders', timestamps: true, underscored: true, indexes: [{ fields: ['user_id', 'created_at'] }, { fields: ['status', 'created_at'] }] });
  return PaymentOrder;
};
