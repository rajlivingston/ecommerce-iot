const express = require('express');
const router = express.Router();
const { optionalToken, ok, err } = require('../middleware/auth');
const aiService = require('../services/aiService');

// POST /ai/chat
router.post('/chat', optionalToken, async (req, res) => {
  try {
    const { message, history } = req.body;
    const uid = req.user?.uid || null;
    const responseText = await aiService.getAiResponse(uid, message, history);
    ok(res, { message: responseText });
  } catch (e) { err(res, e.message); }
});

module.exports = router;
