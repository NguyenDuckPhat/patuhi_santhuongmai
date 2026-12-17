const express = require('express');
const router = express.Router();
const authController = require('../../controllers/authController');
const { authenticate } = require('../../middlewares/auth');
const { registerRules, loginRules, validate } = require('../../middlewares/validator');
const rateLimit = require('../../middlewares/rateLimit');
const { verifyRecaptcha, getPublicConfig } = require('../../middlewares/recaptcha');

const authRateLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });

router.get('/recaptcha-config', getPublicConfig);
router.post('/register', authRateLimit, verifyRecaptcha, registerRules, validate, authController.register);
router.post('/login', authRateLimit, verifyRecaptcha, loginRules, validate, authController.login);
router.post('/logout', authController.logout);
router.get('/me', authenticate, authController.getMe);

// Routes cho Đăng ký / Đăng nhập bằng Google
router.get('/google/client-id', authController.getGoogleClientId);
router.post('/google', authController.googleAuth);
router.get('/google/url', authController.getGoogleRedirectUrl);
router.get('/google/callback', authController.googleCallback);

module.exports = router;
