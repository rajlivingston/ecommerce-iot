const { db } = require('../config/firebase');
const { v4: uuidv4 } = require('uuid');

const WISHLIST = 'wishlist';
const PRODUCTS = 'products';

// ── Get wishlist ───────────────────────────────────────────────────────────────
async function getWishlist(uid) {
  const snap = await db.collection(WISHLIST).where('userId', '==', uid).get();
  const items = await Promise.all(
    snap.docs.map(async doc => {
      const data = doc.data();
      const prodSnap = await db.collection(PRODUCTS).doc(data.productId).get();
      const product = prodSnap.exists ? { id: prodSnap.id, ...prodSnap.data() } : null;
      return {
        id: doc.id,
        productId: data.productId,
        product,
        createdAt: data.createdAt,
      };
    })
  );
  items.sort((a, b) => {
    const at = a.createdAt?._seconds || 0;
    const bt = b.createdAt?._seconds || 0;
    return bt - at;
  });
  return items;
}

// ── Toggle wishlist ────────────────────────────────────────────────────────────
async function toggle(uid, productId) {
  // Check product exists
  const prodSnap = await db.collection(PRODUCTS).doc(productId).get();
  if (!prodSnap.exists) throw new Error('Product not found');

  const existing = await db.collection(WISHLIST)
    .where('userId', '==', uid)
    .where('productId', '==', productId)
    .limit(1)
    .get();

  if (!existing.empty) {
    await existing.docs[0].ref.delete();
    return { wishlisted: false, message: 'Removed from wishlist' };
  } else {
    await db.collection(WISHLIST).doc().set({
      userId: uid,
      productId,
      createdAt: new Date(),
    });
    return { wishlisted: true, message: 'Added to wishlist' };
  }
}

// ── Check if wishlisted ────────────────────────────────────────────────────────
async function isWishlisted(uid, productId) {
  const snap = await db.collection(WISHLIST)
    .where('userId', '==', uid)
    .where('productId', '==', productId)
    .limit(1)
    .get();
  return !snap.empty;
}

// ── Get wishlisted product IDs ─────────────────────────────────────────────────
async function getWishlistedProductIds(uid) {
  const snap = await db.collection(WISHLIST).where('userId', '==', uid).get();
  return snap.docs.map(d => d.data().productId);
}

module.exports = { getWishlist, toggle, isWishlisted, getWishlistedProductIds };
