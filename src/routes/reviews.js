const express = require('express');
const router = express.Router();
const { verifyToken, optionalToken, ok, err } = require('../middleware/auth');
const reviewService = require('../services/reviewService');

// GET /products/:productId/reviews
router.get('/:productId/reviews', async (req, res) => {
  try {
    const { page = 0, size = 10 } = req.query;
    ok(res, await reviewService.getProductReviews(req.params.productId, Number(page), Number(size)));
  } catch (e) { err(res, e.message); }
});

// GET /products/:productId/reviews/summary
router.get('/:productId/reviews/summary', optionalToken, async (req, res) => {
  try {
    const uid = req.user?.uid || null;
    ok(res, await reviewService.getProductRatingSummary(req.params.productId, uid));
  } catch (e) { err(res, e.message); }
});

// POST /products/:productId/reviews
router.post('/:productId/reviews', verifyToken, async (req, res) => {
  try {
    ok(res, await reviewService.submitReview(req.user.uid, req.params.productId, req.body), 'Review submitted');
  } catch (e) { err(res, e.message); }
});

// DELETE /products/:productId/reviews/:reviewId
router.delete('/:productId/reviews/:reviewId', verifyToken, async (req, res) => {
  try {
    await reviewService.deleteReview(req.user.uid, req.params.reviewId);
    ok(res, null, 'Review deleted');
  } catch (e) { err(res, e.message); }
});

module.exports = router;
