const { DataTypes, Model } = require('sequelize');

module.exports = sequelize => {
  class QuotaUsageLog extends Model {}
  QuotaUsageLog.init({
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    quota_id: { type: DataTypes.INTEGER, allowNull: true },
    product_id: { type: DataTypes.INTEGER, allowNull: true },
    actor_id: { type: DataTypes.INTEGER, allowNull: true },
    action: { type: DataTypes.STRING(40), allowNull: false },
    quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    details: { type: DataTypes.JSON, allowNull: true }
  }, { sequelize, modelName: 'QuotaUsageLog', tableName: 'quota_usage_logs', timestamps: true, underscored: true, indexes: [{ fields: ['user_id', 'created_at'] }, { fields: ['action', 'created_at'] }] });
  return QuotaUsageLog;
};
