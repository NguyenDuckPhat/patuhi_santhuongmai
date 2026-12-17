const { DataTypes, Model } = require('sequelize');

module.exports = sequelize => {
  class PaymentTransaction extends Model {}
  PaymentTransaction.init({
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    payment_order_id: { type: DataTypes.INTEGER, allowNull: false },
    provider: { type: DataTypes.STRING(40), allowNull: false },
    provider_transaction_id: { type: DataTypes.STRING(120), allowNull: false, unique: true },
    amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    signature_valid: { type: DataTypes.BOOLEAN, allowNull: false },
    payload: { type: DataTypes.JSON, allowNull: true }
  }, { sequelize, modelName: 'PaymentTransaction', tableName: 'payment_transactions', timestamps: true, underscored: true, indexes: [{ fields: ['payment_order_id', 'created_at'] }] });
  return PaymentTransaction;
};
