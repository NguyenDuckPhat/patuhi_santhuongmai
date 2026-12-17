const { testAndConnectDB } = require('../src/config/database');
const initModels = require('../src/models');
const ensureProductMetadataColumns = require('../src/utils/ensureProductMetadataColumns');
const ensureMembershipData = require('../src/utils/ensureMembershipData');

(async () => {
  const sequelize = await testAndConnectDB();
  try {
    initModels(sequelize);
    await sequelize.sync({ force: false, alter: false });
    await ensureProductMetadataColumns(sequelize);
    await ensureMembershipData(sequelize);
    console.log('Migration hội viên hoàn tất. Dữ liệu cũ được giữ nguyên.');
  } finally { await sequelize.close(); }
})().catch(error => { console.error('Migration hội viên thất bại:', error); process.exitCode = 1; });
