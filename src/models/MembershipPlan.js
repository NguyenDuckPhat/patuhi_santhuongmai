const { DataTypes, Model } = require('sequelize');

module.exports = sequelize => {
  class MembershipPlan extends Model {}
  MembershipPlan.init({
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    code: { type: DataTypes.STRING(24), allowNull: false, unique: true },
    name: { type: DataTypes.STRING(60), allowNull: false },
    price: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
    cycle_days: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 30 },
    listing_quota: { type: DataTypes.INTEGER, allowNull: false },
    active_listing_limit: { type: DataTypes.INTEGER, allowNull: false },
    boost_quota: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    vip_quota: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    vip_days: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    seller_badge: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'Thường' },
    advanced_stats: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    private_store: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    is_enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    display_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
  }, { sequelize, modelName: 'MembershipPlan', tableName: 'membership_plans', timestamps: true, underscored: true });
  return MembershipPlan;
};
