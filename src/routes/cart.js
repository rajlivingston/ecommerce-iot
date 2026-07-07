const express = require('express');
const router = express.Router();
const { verifyToken, ok, err } = require('../middleware/auth');
const cartService = require('../services/cartService');

// GET /cart
router.get('/', verifyToken, async (req, res) => {
  try {
    ok(res, await cartService.getCart(req.user.uid));
  } catch (e) { err(res, e.message); }
});

// POST /cart/items
router.post('/items', verifyToken, async (req, res) => {
  try {
    ok(res, await cartService.addToCart(req.user.uid, req.body), 'Item added to cart');
  } catch (e) { err(res, e.message); }
});

// PUT /cart/items/:itemId
router.put('/items/:itemId', verifyToken, async (req, res) => {
  try {
    ok(res, await cartService.updateCartItem(req.user.uid, req.params.itemId, req.body), 'Cart updated');
  } catch (e) { err(res, e.message); }
});

// DELETE /cart/items/:itemId
router.delete('/items/:itemId', verifyToken, async (req, res) => {
  try {
    ok(res, await cartService.removeFromCart(req.user.uid, req.params.itemId), 'Item removed from cart');
  } catch (e) { err(res, e.message); }
});

// DELETE /cart
router.delete('/', verifyToken, async (req, res) => {
  try {
    await cartService.clearCart(req.user.uid);
    ok(res, null, 'Cart cleared');
  } catch (e) { err(res, e.message); }
});

module.exports = router;
