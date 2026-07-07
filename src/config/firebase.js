const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');

// Load service account
const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;

let serviceAccount;
if (serviceAccountPath && fs.existsSync(serviceAccountPath)) {
  serviceAccount = require(path.resolve(serviceAccountPath));
} else {
  // Fallback: try default file in same directory
  const defaultPath = path.join(__dirname, '../../firebase-service-account.json');
  if (fs.existsSync(defaultPath)) {
    serviceAccount = require(defaultPath);
  } else {
    console.error('⚠️  Firebase service account file not found!');
    console.error('    Download it from: Firebase Console > Project Settings > Service Accounts');
    console.error('    Save as: node-backend/firebase-service-account.json');
    process.exit(1);
  }
}

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

const db = admin.firestore();
const auth = admin.auth();

module.exports = { admin, db, auth };
