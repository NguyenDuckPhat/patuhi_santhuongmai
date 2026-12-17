const { DataTypes, Model } = require('sequelize');

module.exports = sequelize => {
  class ServicePackage extends Model {}
  ServicePackage.init({
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    code: { type: DataTypes.STRING(40), allowNull: false, unique: true },
    name: { type: DataTypes.STRING(100), allowNull: false },
    service_type: { type: DataTypes.ENUM('extra_listing', 'boost', 'vip', 'store', 'banner'), allowNull: false },
    price: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    duration_days: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    is_enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    display_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
  }, { sequelize, modelName: 'ServicePackage', tableName: 'service_packages', timestamps: true, underscored: true });
  return ServicePackage;
};
