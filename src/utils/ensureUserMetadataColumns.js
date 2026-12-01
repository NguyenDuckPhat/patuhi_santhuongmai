const { DataTypes } = require('sequelize');

const ensureUserMetadataColumns = async (sequelize) => {
  try {
    const queryInterface = sequelize.getQueryInterface();
    const columns = await queryInterface.describeTable('users');

    if (!columns['google_id']) {
      await queryInterface.addColumn('users', 'google_id', {
        type: DataTypes.STRING(100),
        allowNull: true
      });
      console.log('✅ Đã bổ sung cột google_id vào bảng users.');
    }

    if (!columns['removed_violations_count']) {
      await queryInterface.addColumn('users', 'removed_violations_count', {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0
      });
      console.log('✅ Đã bổ sung bộ đếm sản phẩm vi phạm vào bảng users.');
    }
  } catch (err) {
    console.warn('Lưu ý kiểm tra bảng users:', err.message);
  }
};

module.exports = ensureUserMetadataColumns;
