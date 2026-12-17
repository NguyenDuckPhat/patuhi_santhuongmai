const { DataTypes, Model } = require('sequelize');

module.exports = sequelize => {
  class ListingPromotion extends Model {}
  ListingPromotion.init({
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    product_id: { type: DataTypes.INTEGER, allowNull: false },
    payment_order_id: { type: DataTypes.INTEGER, allowNull: true },
    promotion_type: { type: DataTypes.ENUM('boost', 'vip'), allowNull: false },
    starts_at: { type: DataTypes.DATE, allowNull: false },
    ends_at: { type: DataTypes.DATE, allowNull: false },
    source: { type: DataTypes.ENUM('membership', 'purchase'), allowNull: false }
  }, { sequelize, modelName: 'ListingPromotion', tableName: 'listing_promotions', timestamps: true, underscored: true, indexes: [{ fields: ['product_id', 'promotion_type', 'ends_at'] }, { fields: ['user_id', 'created_at'] }] });
  return ListingPromotion;
};
