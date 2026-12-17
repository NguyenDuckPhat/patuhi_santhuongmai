const express = require('express');
const aiChatController = require('../../controllers/aiChatController');
const rateLimit = require('../../middlewares/rateLimit');

const router = express.Router();

router.post('/chat', rateLimit({ windowMs: 60 * 1000, max: 20 }), aiChatController.chat);

module.exports = router;
