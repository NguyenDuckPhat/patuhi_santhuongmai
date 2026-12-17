const { DataTypes } = require('sequelize');

module.exports = sequelize => sequelize.models.SiteSetting || sequelize.define('SiteSetting', {
  key: { type: DataTypes.STRING(80), primaryKey: true },
  enabled: { type: DataTypes.BOOLEAN, allowNull: false }
}, { tableName: 'site_settings', timestamps: true, underscored: true });
