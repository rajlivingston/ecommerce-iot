const { db, auth } = require('../config/firebase');
const nodemailer = require('nodemailer');
const { v4: uuidv4 } = require('uuid');

// In-memory OTP store: email -> { otp, expiresAt, verified }
const otpStore = new Map();

const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes

// ── Get or create user profile in Firestore ────────────────────────────────────
async function getOrCreateUserProfile(uid, email, extraData = {}) {
  const userRef = db.collection('users').doc(uid);
  const snap = await userRef.get();
  if (!snap.exists) {
    const userData = {
      uid,
      email,
      firstName: extraData.firstName || email.split('@')[0],
      lastName: extraData.lastName || '',
      phone: extraData.phone || '',
      address: extraData.address || '',
      role: 'CUSTOMER',
      authProvider: extraData.authProvider || 'LOCAL',
      createdAt: new Date(),
    };
    await userRef.set(userData);
    // Create empty cart document
    await db.collection('carts').doc(uid).set({ userId: uid, items: [] });
    return userData;
  }
  return { uid, ...snap.data() };
}

// ── Register (saves extra profile fields, Firebase Auth done on client) ────────
async function register(uid, email, { firstName, lastName, phone, address }) {
  const existing = await db.collection('users').doc(uid).get();
  if (existing.exists) {
    throw new Error('User already registered');
  }
  return getOrCreateUserProfile(uid, email, { firstName, lastName, phone, address, authProvider: 'LOCAL' });
}

// ── Get profile ────────────────────────────────────────────────────────────────
async function getProfile(uid, email) {
  return getOrCreateUserProfile(uid, email);
}

// ── Update profile ─────────────────────────────────────────────────────────────
async function updateProfile(uid, { firstName, lastName, phone, address }) {
  const userRef = db.collection('users').doc(uid);
  const snap = await userRef.get();
  if (!snap.exists) throw new Error('User not found');

  const update = {};
  if (firstName) update.firstName = firstName;
  if (lastName !== undefined) update.lastName = lastName;
  if (phone !== undefined) update.phone = phone;
  if (address !== undefined) update.address = address;

  await userRef.update(update);
  const updated = await userRef.get();
  return { uid, ...updated.data() };
}

// ── Google Login sync (sync profile to Firestore after client-side Google auth) ─
async function syncGoogleUser(uid, email, displayName) {
  let firstName = displayName || email.split('@')[0];
  let lastName = '';
  if (displayName && displayName.includes(' ')) {
    const parts = displayName.split(' ');
    firstName = parts[0];
    lastName = parts.slice(1).join(' ');
  }
  return getOrCreateUserProfile(uid, email, { firstName, lastName, authProvider: 'GOOGLE' });
}

// ── Forgot Password OTP ────────────────────────────────────────────────────────
function generateOtp() {
  return String(100000 + Math.floor(Math.random() * 900000));
}

async function sendOtp(email) {
  // Check user exists
  const snap = await db.collection('users').where('email', '==', email).limit(1).get();
  if (snap.empty) return; // Don't reveal if email exists

  const otp = generateOtp();
  otpStore.set(email.toLowerCase(), { otp, expiresAt: Date.now() + OTP_EXPIRY_MS, verified: false });

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.MAIL_USERNAME, pass: process.env.MAIL_PASSWORD },
  });

  const html = `
<!DOCTYPE html><html><head><meta charset="UTF-8"/>
<style>
body{font-family:'Segoe UI',Arial,sans-serif;background:#0f0f1a;margin:0;padding:20px}
.container{max-width:480px;margin:0 auto;background:#1a1a2e;border-radius:16px;overflow:hidden}
.header{background:linear-gradient(135deg,#7c3aed,#4f46e5);padding:32px;text-align:center}
.header h1{color:#fff;margin:0;font-size:28px}
.header p{color:rgba(255,255,255,.8);margin:4px 0 0;font-size:14px}
.body{padding:32px}.body p{color:#a0a0b8;font-size:15px;line-height:1.6;margin:0 0 24px}
.otp-box{background:#0f0f1a;border:2px solid #7c3aed;border-radius:12px;text-align:center;padding:24px;margin:0 0 24px}
.otp-code{font-size:42px;font-weight:700;letter-spacing:12px;color:#a78bfa;font-family:monospace}
.expire{color:#6b6b8a;font-size:13px;margin:0}
.footer{background:#0f0f1a;padding:20px 32px;text-align:center}
.footer p{color:#4a4a6a;font-size:12px;margin:0}
</style></head><body>
<div class="container">
  <div class="header"><h1>⚡ ShopVibe</h1><p>Password Reset Request</p></div>
  <div class="body">
    <p>We received a request to reset your ShopVibe password. Use the OTP below. <strong style="color:#fff">Do not share this code.</strong></p>
    <div class="otp-box"><div class="otp-code">${otp}</div></div>
    <p class="expire">⏱ This OTP expires in <strong style="color:#a78bfa">10 minutes</strong>. If you didn't request this, ignore this email.</p>
  </div>
  <div class="footer"><p>© 2025 ShopVibe · All rights reserved</p></div>
</div></body></html>`;

  await transporter.sendMail({
    from: process.env.MAIL_USERNAME,
    to: email,
    subject: 'ShopVibe – Your Password Reset OTP',
    html,
  });
}

function verifyOtp(email, otp) {
  const entry = otpStore.get(email.toLowerCase());
  if (!entry) throw new Error('No OTP found. Please request a new one.');
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(email.toLowerCase());
    throw new Error('OTP has expired. Please request a new one.');
  }
  if (entry.otp !== otp) throw new Error('Invalid OTP. Please check and try again.');
  entry.verified = true;
}

async function resetPassword(email, otp, newPassword) {
  const entry = otpStore.get(email.toLowerCase());
  if (!entry) throw new Error('No OTP found. Please request a new one.');
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(email.toLowerCase());
    throw new Error('OTP has expired.');
  }
  if (entry.otp !== otp) throw new Error('Invalid OTP.');
  if (!entry.verified) throw new Error('OTP has not been verified.');

  // Update password via Firebase Admin
  const userRecord = await auth.getUserByEmail(email);
  await auth.updateUser(userRecord.uid, { password: newPassword });
  otpStore.delete(email.toLowerCase());
}

module.exports = { register, getProfile, updateProfile, syncGoogleUser, sendOtp, verifyOtp, resetPassword };
