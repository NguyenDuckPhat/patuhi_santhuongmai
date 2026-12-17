const { DataTypes, Model } = require('sequelize');

const PURCHASE_STATUSES = ['pending', 'approved', 'rejected'];

module.exports = (sequelize) => {
  class PromotionPurchase extends Model {}

  PromotionPurchase.init({
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    product_id: { type: DataTypes.INTEGER, allowNull: true },
    service_code: { type: DataTypes.STRING(40), allowNull: false },
    duration_units: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    reference: { type: DataTypes.STRING(40), allowNull: false, unique: true },
    status: { type: DataTypes.ENUM(...PURCHASE_STATUSES), allowNull: false, defaultValue: 'pending' },
    campaign_title: { type: DataTypes.STRING(120), allowNull: true },
    campaign_image_url: { type: DataTypes.STRING(500), allowNull: true },
    campaign_target_url: { type: DataTypes.STRING(500), allowNull: true },
    starts_at: { type: DataTypes.DATE, allowNull: true },
    ends_at: { type: DataTypes.DATE, allowNull: true },
    admin_note: { type: DataTypes.STRING(500), allowNull: true },
    reviewed_by: { type: DataTypes.INTEGER, allowNull: true }
  }, {
    sequelize,
    modelName: 'PromotionPurchase',
    tableName: 'promotion_purchases',
    timestamps: true,
    underscored: true,
    indexes: [
      { fields: ['user_id', 'created_at'] },
      { fields: ['status', 'created_at'] },
      { fields: ['service_code', 'status', 'ends_at'] }
    ]
  });

  PromotionPurchase.STATUSES = PURCHASE_STATUSES;
  return PromotionPurchase;
};
