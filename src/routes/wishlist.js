const express = require('express');
const router = express.Router();
const { verifyToken, ok, err } = require('../middleware/auth');
const wishlistService = require('../services/wishlistService');

// GET /wishlist
router.get('/', verifyToken, async (req, res) => {
  try {
    ok(res, await wishlistService.getWishlist(req.user.uid));
  } catch (e) { err(res, e.message); }
});

// POST /wishlist/:productId
router.post('/:productId', verifyToken, async (req, res) => {
  try {
    const result = await wishlistService.toggle(req.user.uid, req.params.productId);
    ok(res, { wishlisted: result.wishlisted }, result.message);
  } catch (e) { err(res, e.message); }
});

// GET /wishlist/:productId/check
router.get('/:productId/check', verifyToken, async (req, res) => {
  try {
    ok(res, await wishlistService.isWishlisted(req.user.uid, req.params.productId));
  } catch (e) { err(res, e.message); }
});

// GET /wishlist/ids
router.get('/ids', verifyToken, async (req, res) => {
  try {
    ok(res, await wishlistService.getWishlistedProductIds(req.user.uid));
  } catch (e) { err(res, e.message); }
});

module.exports = router;
