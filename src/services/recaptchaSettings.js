const getModel = () => require('../models/SiteSetting')(require('../config/database').getSequelize());

const getRecaptchaConfig = async () => {
  const siteKey = (process.env.RECAPTCHA_SITE_KEY || '').trim();
  const secretKey = (process.env.RECAPTCHA_SECRET_KEY || '').trim();
  const setting = await getModel().findByPk('recaptcha');
  const enabled = setting ? setting.enabled : Boolean(siteKey || secretKey || process.env.NODE_ENV === 'production');
  return { siteKey, secretKey, enabled, configured: Boolean(siteKey && secretKey) };
};

const saveRecaptchaEnabled = async enabled => {
  await getModel().upsert({ key: 'recaptcha', enabled });
};

module.exports = { getRecaptchaConfig, saveRecaptchaEnabled };
