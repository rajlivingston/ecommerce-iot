const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');

// Load service account
let serviceAccount;

try {
  // Check if FIREBASE_SERVICE_ACCOUNT is provided as a JSON string
  if (process.env.FIREBASE_SERVICE_ACCOUNT && process.env.FIREBASE_SERVICE_ACCOUNT.trim().startsWith('{')) {
    serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  } 
  // Else, check if it's provided as a file path
  else if (process.env.FIREBASE_SERVICE_ACCOUNT && fs.existsSync(process.env.FIREBASE_SERVICE_ACCOUNT)) {
    serviceAccount = require(path.resolve(process.env.FIREBASE_SERVICE_ACCOUNT));
  } 
  // Fallback: try default file in the node-backend root directory
  else {
    const defaultPath = path.join(__dirname, '../../firebase-service-account.json');
    if (fs.existsSync(defaultPath)) {
      serviceAccount = require(defaultPath);
    }
  }
} catch (error) {
  console.error('⚠️  Error parsing Firebase credentials from environment:', error.message);
  process.exit(1);
}

if (!serviceAccount) {
  console.error('⚠️  Firebase service account file or environment variable not found!');
  console.error('    Provide the FIREBASE_SERVICE_ACCOUNT env var as a JSON string or file path,');
  console.error('    Or save as: node-backend/firebase-service-account.json');
  process.exit(1);
}

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

const db = admin.firestore();
const auth = admin.auth();

module.exports = { admin, db, auth };
