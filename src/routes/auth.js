const express = require('express');
const router = express.Router();
const { verifyToken, ok, err } = require('../middleware/auth');
const authService = require('../services/authService');

// POST /auth/register — saves extra profile data after Firebase Auth account creation
router.post('/register', verifyToken, async (req, res) => {
  try {
    const { firstName, lastName, phone, address } = req.body;
    const user = await authService.register(req.user.uid, req.user.email, { firstName, lastName, phone, address });
    ok(res, { token: null, user }, 'Registration successful');
  } catch (e) {
    err(res, e.message);
  }
});

// POST /auth/login — Not needed: Firebase Auth handles login client-side.
// This endpoint is kept for compatibility; client sends token, we return profile.
router.post('/login', verifyToken, async (req, res) => {
  try {
    const user = await authService.getProfile(req.user.uid, req.user.email);
    ok(res, { token: null, user }, 'Login successful');
  } catch (e) {
    err(res, e.message);
  }
});

// POST /auth/google — Sync Google-authenticated user profile to Firestore
router.post('/google', verifyToken, async (req, res) => {
  try {
    const { displayName } = req.body;
    const user = await authService.syncGoogleUser(req.user.uid, req.user.email, displayName);
    ok(res, { token: null, user }, 'Google login successful');
  } catch (e) {
    err(res, e.message);
  }
});

// GET /auth/profile
router.get('/profile', verifyToken, async (req, res) => {
  try {
    const user = await authService.getProfile(req.user.uid, req.user.email);
    ok(res, user);
  } catch (e) {
    err(res, e.message);
  }
});

// PUT /auth/profile
router.put('/profile', verifyToken, async (req, res) => {
  try {
    const user = await authService.updateProfile(req.user.uid, req.body);
    ok(res, user, 'Profile updated successfully');
  } catch (e) {
    err(res, e.message);
  }
});

// POST /auth/forgot-password
router.post('/forgot-password', async (req, res) => {
  try {
    await authService.sendOtp(req.body.email);
    ok(res, null, 'If that email exists, an OTP has been sent.');
  } catch (e) {
    err(res, e.message);
  }
});

// POST /auth/verify-otp
router.post('/verify-otp', async (req, res) => {
  try {
    authService.verifyOtp(req.body.email, req.body.otp);
    ok(res, null, 'OTP verified successfully.');
  } catch (e) {
    err(res, e.message);
  }
});

// POST /auth/reset-password
router.post('/reset-password', async (req, res) => {
  try {
    await authService.resetPassword(req.body.email, req.body.otp, req.body.newPassword);
    ok(res, null, 'Password reset successfully. Please log in.');
  } catch (e) {
    err(res, e.message);
  }
});

module.exports = router;
