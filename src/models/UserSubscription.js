const { DataTypes, Model } = require('sequelize');

module.exports = sequelize => {
  class UserSubscription extends Model {}
  UserSubscription.init({
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    plan_id: { type: DataTypes.INTEGER, allowNull: false },
    status: { type: DataTypes.ENUM('active', 'expired', 'cancelled'), allowNull: false, defaultValue: 'active' },
    starts_at: { type: DataTypes.DATE, allowNull: false },
    ends_at: { type: DataTypes.DATE, allowNull: false },
    plan_snapshot: { type: DataTypes.JSON, allowNull: false }
  }, { sequelize, modelName: 'UserSubscription', tableName: 'user_subscriptions', timestamps: true, underscored: true, indexes: [{ fields: ['user_id', 'status', 'ends_at'] }] });
  return UserSubscription;
};
