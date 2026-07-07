const { db } = require('../config/firebase');

const ORDERS = 'orders';
const PRODUCTS = 'products';
const USERS = 'users';

function paginateArray(arr, page, size) {
  return {
    content: arr.slice(page * size, page * size + size),
    page, size,
    totalElements: arr.length,
    totalPages: Math.ceil(arr.length / size),
  };
}

// ── Dashboard stats ────────────────────────────────────────────────────────────
async function getDashboardStats() {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const todayStart = now - (now % dayMs);
  const weekStart = now - 7 * dayMs;
  const monthStart = now - 30 * dayMs;

  const [ordersSnap, usersSnap, productsSnap] = await Promise.all([
    db.collection(ORDERS).get(),
    db.collection(USERS).get(),
    db.collection(PRODUCTS).get(),
  ]);

  const orders = ordersSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const products = productsSnap.docs.map(d => ({ id: d.id, ...d.data() }));

  function tsToMs(ts) {
    if (!ts) return 0;
    if (ts._seconds) return ts._seconds * 1000;
    if (ts.toDate) return ts.toDate().getTime();
    return new Date(ts).getTime();
  }

  const totalRevenue = orders
    .filter(o => o.status !== 'CANCELLED')
    .reduce((s, o) => s + (o.totalAmount || 0), 0);

  const weekRevenue = orders
    .filter(o => o.status !== 'CANCELLED' && tsToMs(o.createdAt) >= weekStart)
    .reduce((s, o) => s + (o.totalAmount || 0), 0);

  const monthRevenue = orders
    .filter(o => o.status !== 'CANCELLED' && tsToMs(o.createdAt) >= monthStart)
    .reduce((s, o) => s + (o.totalAmount || 0), 0);

  return {
    totalOrders: orders.length,
    ordersToday: orders.filter(o => tsToMs(o.createdAt) >= todayStart).length,
    ordersThisWeek: orders.filter(o => tsToMs(o.createdAt) >= weekStart).length,
    pendingOrders: orders.filter(o => o.status === 'PENDING').length,
    shippedOrders: orders.filter(o => o.status === 'SHIPPED').length,
    deliveredOrders: orders.filter(o => o.status === 'DELIVERED').length,
    cancelledOrders: orders.filter(o => o.status === 'CANCELLED').length,
    totalRevenue,
    weekRevenue,
    monthRevenue,
    totalUsers: usersSnap.size,
    totalProducts: products.filter(p => p.active).length,
    lowStockProducts: products.filter(p => p.active && p.stockQuantity <= 5).length,
  };
}

// ── Admin: get all orders ──────────────────────────────────────────────────────
async function getAllOrders(page = 0, size = 15) {
  const snap = await db.collection(ORDERS).get();
  const orders = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  orders.sort((a, b) => {
    const at = a.createdAt?._seconds || 0;
    const bt = b.createdAt?._seconds || 0;
    return bt - at;
  });
  return paginateArray(orders, page, size);
}

// ── Admin: update order status ─────────────────────────────────────────────────
async function updateOrderStatus(orderId, status) {
  const ref = db.collection(ORDERS).doc(orderId);
  const doc = await ref.get();
  if (!doc.exists) throw new Error('Order not found: ' + orderId);
  await ref.update({ status });
  const updated = await ref.get();
  return { id: orderId, ...updated.data() };
}

module.exports = { getDashboardStats, getAllOrders, updateOrderStatus };
