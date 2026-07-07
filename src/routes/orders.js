const express = require('express');
const router = express.Router();
const { verifyToken, requireAdmin, ok, err } = require('../middleware/auth');
const orderService = require('../services/orderService');

// POST /orders
router.post('/', verifyToken, async (req, res) => {
  try {
    ok(res, await orderService.placeOrder(req.user.uid, req.body), 'Order placed successfully');
  } catch (e) { err(res, e.message); }
});

// GET /orders/my
router.get('/my', verifyToken, async (req, res) => {
  try {
    ok(res, await orderService.getMyOrders(req.user.uid));
  } catch (e) { err(res, e.message); }
});

// GET /orders (admin)
router.get('/', verifyToken, requireAdmin, async (req, res) => {
  try {
    const { page = 0, size = 20 } = req.query;
    ok(res, await orderService.getAllOrders(Number(page), Number(size)));
  } catch (e) { err(res, e.message); }
});

// GET /orders/:id
router.get('/:id', verifyToken, async (req, res) => {
  try {
    const isAdmin = req.user.role === 'ADMIN';
    ok(res, await orderService.getOrderById(req.user.uid, req.params.id, isAdmin));
  } catch (e) { err(res, e.message); }
});

// PUT /orders/:id/status (admin)
router.put('/:id/status', verifyToken, requireAdmin, async (req, res) => {
  try {
    ok(res, await orderService.updateOrderStatus(req.params.id, req.body.status), 'Status updated');
  } catch (e) { err(res, e.message); }
});

// PUT /orders/:id/cancel
router.put('/:id/cancel', verifyToken, async (req, res) => {
  try {
    ok(res, await orderService.cancelOrder(req.user.uid, req.params.id), 'Order cancelled successfully');
  } catch (e) { err(res, e.message); }
});

// DELETE /orders/:orderId/items/:itemId
router.delete('/:orderId/items/:itemId', verifyToken, async (req, res) => {
  try {
    ok(res, await orderService.cancelOrderItem(req.user.uid, req.params.orderId, req.params.itemId), 'Item removed from order successfully');
  } catch (e) { err(res, e.message); }
});

module.exports = router;
