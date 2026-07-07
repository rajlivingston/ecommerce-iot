const express = require('express');
const router = express.Router();
const { verifyToken, requireAdmin, ok, err } = require('../middleware/auth');
const adminService = require('../services/adminService');

// GET /admin/stats
router.get('/stats', verifyToken, requireAdmin, async (req, res) => {
  try {
    ok(res, await adminService.getDashboardStats());
  } catch (e) { err(res, e.message); }
});

// GET /admin/orders
router.get('/orders', verifyToken, requireAdmin, async (req, res) => {
  try {
    const { page = 0, size = 15 } = req.query;
    ok(res, await adminService.getAllOrders(Number(page), Number(size)));
  } catch (e) { err(res, e.message); }
});

// PUT /admin/orders/:id/status
router.put('/orders/:id/status', verifyToken, requireAdmin, async (req, res) => {
  try {
    ok(res, await adminService.updateOrderStatus(req.params.id, req.body.status), 'Status updated');
  } catch (e) { err(res, e.message); }
});

module.exports = router;
