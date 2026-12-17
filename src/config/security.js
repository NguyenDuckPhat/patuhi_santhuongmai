const jwtSecret = () => process.env.JWT_SECRET || 'patuhi_super_secret_jwt_key_2026_xyz!';

const allowedOrigins = () => (process.env.FRONTEND_URL || 'http://localhost:3000')
  .split(',').map(origin => origin.trim()).filter(Boolean);

const isAllowedOrigin = origin => !origin || allowedOrigins().includes(origin);

const assertProductionSecrets = () => {
  if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET bắt buộc phải được cấu hình trong môi trường production.');
  }
};

module.exports = { jwtSecret, allowedOrigins, isAllowedOrigin, assertProductionSecrets };
