const { getRecaptchaConfig, saveRecaptchaEnabled } = require('../services/recaptchaSettings');

const getSettings = async (req, res, next) => {
  try {
    const { enabled, configured } = await getRecaptchaConfig();
    res.set('Cache-Control', 'no-store');
    res.json({ success: true, data: { enabled, configured } });
  } catch (error) { next(error); }
};

const updateSettings = async (req, res, next) => {
  try {
    const enabled = req.body?.enabled;
    if (typeof enabled !== 'boolean') {
      return res.status(400).json({ success: false, message: 'Trạng thái reCAPTCHA phải là bật hoặc tắt.' });
    }
    const { configured } = await getRecaptchaConfig();
    if (enabled && !configured) {
      return res.status(400).json({ success: false, message: 'Cần cấu hình đủ RECAPTCHA_SITE_KEY và RECAPTCHA_SECRET_KEY trước khi bật.' });
    }
    await saveRecaptchaEnabled(enabled);
    res.json({ success: true, message: enabled ? 'Đã bật reCAPTCHA.' : 'Đã tắt reCAPTCHA.', data: { enabled, configured } });
  } catch (error) { next(error); }
};

module.exports = { getSettings, updateSettings };
