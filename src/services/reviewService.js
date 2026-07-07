const { db } = require('../config/firebase');
const { v4: uuidv4 } = require('uuid');

const REVIEWS = 'reviews';
const PRODUCTS = 'products';
const ORDERS = 'orders';
const USERS = 'users';

function toReviewResponse(doc, userData) {
  const data = doc.data ? doc.data() : doc;
  const id = doc.id || data.id;
  return {
    id,
    ...data,
    userFirstName: userData?.firstName || 'Anonymous',
    userLastName: userData?.lastName || '',
  };
}

function paginateArray(arr, page, size) {
  return {
    content: arr.slice(page * size, page * size + size),
    page, size,
    totalElements: arr.length,
    totalPages: Math.ceil(arr.length / size),
  };
}

// ── Get product reviews ────────────────────────────────────────────────────────
async function getProductReviews(productId, page = 0, size = 10) {
  const snap = await db.collection(REVIEWS).where('productId', '==', productId).get();
  const reviews = await Promise.all(
    snap.docs.map(async doc => {
      const data = doc.data();
      const userSnap = await db.collection(USERS).doc(data.userId).get();
      const userData = userSnap.exists ? userSnap.data() : null;
      return toReviewResponse(doc, userData);
    })
  );
  // Sort by createdAt descending
  reviews.sort((a, b) => {
    const at = a.createdAt?._seconds || 0;
    const bt = b.createdAt?._seconds || 0;
    return bt - at;
  });
  return paginateArray(reviews, page, size);
}

// ── Get rating summary ─────────────────────────────────────────────────────────
async function getProductRatingSummary(productId, userUid) {
  const snap = await db.collection(REVIEWS).where('productId', '==', productId).get();
  const reviews = snap.docs.map(d => d.data());
  const count = reviews.length;
  const avg = count > 0 ? reviews.reduce((s, r) => s + r.rating, 0) / count : 0;

  let canReview = false;
  let hasReviewed = false;

  if (userUid) {
    hasReviewed = snap.docs.some(d => d.data().userId === userUid);

    if (!hasReviewed) {
      // Check if user has purchased this product
      const orderSnap = await db.collection(ORDERS).where('userId', '==', userUid).get();
      canReview = orderSnap.docs.some(d => {
        const order = d.data();
        return (order.status === 'DELIVERED') &&
          (order.items || []).some(i => i.productId === productId);
      });
    }
  }

  return { averageRating: avg, reviewCount: count, canReview, hasReviewed };
}

// ── Submit review ──────────────────────────────────────────────────────────────
async function submitReview(uid, productId, { rating, comment }) {
  // Check not already reviewed
  const existing = await db.collection(REVIEWS)
    .where('productId', '==', productId)
    .where('userId', '==', uid)
    .get();
  if (!existing.empty) throw new Error('You have already reviewed this product.');

  const ref = db.collection(REVIEWS).doc();
  const review = {
    userId: uid,
    productId,
    rating: Number(rating),
    comment: comment || '',
    createdAt: new Date(),
  };
  await ref.set(review);

  const userSnap = await db.collection(USERS).doc(uid).get();
  const userData = userSnap.exists ? userSnap.data() : null;
  return toReviewResponse({ id: ref.id, data: () => review }, userData);
}

// ── Delete review ──────────────────────────────────────────────────────────────
async function deleteReview(uid, reviewId) {
  const ref = db.collection(REVIEWS).doc(reviewId);
  const doc = await ref.get();
  if (!doc.exists) throw new Error('Review not found');
  if (doc.data().userId !== uid) throw new Error('Not authorized to delete this review');
  await ref.delete();
}

module.exports = { getProductReviews, getProductRatingSummary, submitReview, deleteReview };
