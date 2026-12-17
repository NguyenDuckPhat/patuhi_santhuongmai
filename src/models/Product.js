const { DataTypes, Model } = require('sequelize');

module.exports = (sequelize) => {
  class Product extends Model {}

  Product.init(
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
      },
      user_id: {
        type: DataTypes.INTEGER,
        allowNull: false
      },
      category_id: {
        type: DataTypes.INTEGER,
        allowNull: false
      },
      brand: {
        type: DataTypes.STRING(100),
        allowNull: true
      },
      model: {
        type: DataTypes.STRING(100),
        allowNull: true,
        field: 'product_model'
      },
      title: {
        type: DataTypes.STRING(255),
        allowNull: false
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: false
      },
      price: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false,
        defaultValue: 0
      },
      condition: {
        type: DataTypes.ENUM('new', 'like_new', 'used', 'other'),
        defaultValue: 'used'
      },
      condition_detail: {
        type: DataTypes.STRING(100),
        allowNull: true
      },
      location: {
        type: DataTypes.STRING(150),
        allowNull: false
      },
      phone_contact: {
        type: DataTypes.STRING(20),
        allowNull: true
      },
      has_warranty: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      warranty_duration: { type: DataTypes.STRING(100), allowNull: true },
      warranty_policy: { type: DataTypes.TEXT, allowNull: true },
      defect_details: { type: DataTypes.TEXT, allowNull: true },
      accessories: { type: DataTypes.STRING(500), allowNull: true },
      delivery_method: { type: DataTypes.STRING(20), allowNull: true },
      delivery_details: { type: DataTypes.STRING(500), allowNull: true },
      return_policy: { type: DataTypes.TEXT, allowNull: true },
      is_negotiable: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      status: {
        type: DataTypes.ENUM('pending', 'approved', 'rejected', 'sold', 'hidden'),
        defaultValue: 'pending'
      },
      is_out_of_stock: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false
      },
      quota_hidden: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false
      },
      rejection_reason: {
        type: DataTypes.STRING(255),
        allowNull: true
      },
      violation_sanctioned: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false
      },
      bumped_at: {
        type: DataTypes.DATE,
        allowNull: true
      },
      featured_until: {
        type: DataTypes.DATE,
        allowNull: true
      },
      vip_until: {
        type: DataTypes.DATE,
        allowNull: true
      },
      views: {
        type: DataTypes.INTEGER,
        defaultValue: 0
      }
    },
    {
      sequelize,
      modelName: 'Product',
      tableName: 'products'
    }
  );

  return Product;
};
