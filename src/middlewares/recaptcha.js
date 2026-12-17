const { getRecaptchaConfig } = require('../services/recaptchaSettings');

const getPublicConfig = async (req, res, next) => {
  try {
    const { siteKey, enabled, configured } = await getRecaptchaConfig();
    res.set('Cache-Control', 'no-store');
    res.json({ success: true, data: { siteKey, enabled, configured } });
  } catch (error) { next(error); }
};

const verifyRecaptcha = async (req, res, next) => {
  let config;
  try {
    config = await getRecaptchaConfig();
  } catch (error) {
    return res.status(503).json({ success: false, message: 'Không thể tải cấu hình xác minh. Vui lòng thử lại sau.' });
  }
  const { enabled, configured, secretKey } = config;
  if (!enabled) return next();
  if (!configured) {
    return res.status(503).json({ success: false, message: 'Xác minh reCAPTCHA chưa được cấu hình đầy đủ. Vui lòng liên hệ quản trị viên.' });
  }

  const token = req.body?.recaptchaToken;
  if (typeof token !== 'string' || !token.trim() || token.length > 8192) {
    return res.status(400).json({ success: false, message: 'Vui lòng xác nhận bạn không phải người máy.' });
  }

  try {
    const response = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: secretKey, response: token }),
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error('reCAPTCHA unavailable');
    const result = await response.json();
    if (result.success !== true) {
      return res.status(400).json({ success: false, message: 'Xác minh reCAPTCHA không hợp lệ hoặc đã hết hạn. Vui lòng xác minh lại.' });
    }
    return next();
  } catch (error) {
    return res.status(503).json({ success: false, message: 'Không thể kết nối dịch vụ reCAPTCHA. Vui lòng thử lại sau.' });
  }
};

module.exports = { verifyRecaptcha, getPublicConfig };
