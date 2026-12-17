const { DataTypes, Model } = require('sequelize');

module.exports = sequelize => {
  class UserQuota extends Model {}
  UserQuota.init({
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    period_start: { type: DataTypes.DATEONLY, allowNull: false },
    period_end: { type: DataTypes.DATEONLY, allowNull: false },
    plan_code: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'free' },
    listing_limit: { type: DataTypes.INTEGER, allowNull: false },
    listing_used: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    extra_listings: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    active_listing_limit: { type: DataTypes.INTEGER, allowNull: false },
    boost_limit: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    boost_used: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    vip_limit: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    vip_used: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
  }, { sequelize, modelName: 'UserQuota', tableName: 'user_quotas', timestamps: true, underscored: true, indexes: [{ unique: true, fields: ['user_id', 'period_start'] }, { fields: ['period_end'] }] });
  return UserQuota;
};
