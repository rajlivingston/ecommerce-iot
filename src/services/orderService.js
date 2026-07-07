const { db } = require('../config/firebase');
const { v4: uuidv4 } = require('uuid');

const ORDERS = 'orders';
const CARTS = 'carts';
const PRODUCTS = 'products';

function toOrderResponse(doc) {
  return { id: doc.id, ...doc.data() };
}

function paginateArray(arr, page, size) {
  return {
    content: arr.slice(page * size, page * size + size),
    page, size,
    totalElements: arr.length,
    totalPages: Math.ceil(arr.length / size),
  };
}

// ── Place order ────────────────────────────────────────────────────────────────
async function placeOrder(uid, { shippingAddress, paymentMethod, orderNote }) {
  // Get cart
  const cartSnap = await db.collection(CARTS).doc(uid).get();
  if (!cartSnap.exists || !cartSnap.data().items?.length) {
    throw new Error('Cannot place order with empty cart');
  }
  const cartItems = cartSnap.data().items;

  let totalAmount = 0;
  const orderItems = [];

  // Use a batch for stock updates
  const batch = db.batch();

  for (const cartItem of cartItems) {
    const prodSnap = await db.collection(PRODUCTS).doc(cartItem.productId).get();
    if (!prodSnap.exists) throw new Error('Product not found: ' + cartItem.productId);
    const product = prodSnap.data();

    if (product.stockQuantity < cartItem.quantity) {
      throw new Error(`Insufficient stock for: ${product.name}`);
    }

    const subtotal = product.price * cartItem.quantity;
    orderItems.push({
      id: uuidv4(),
      productId: cartItem.productId,
      productName: product.name,
      productImageUrl: product.imageUrl || '',
      quantity: cartItem.quantity,
      unitPrice: product.price,
      subtotal,
    });

    totalAmount += subtotal;

    // Deduct stock
    batch.update(db.collection(PRODUCTS).doc(cartItem.productId), {
      stockQuantity: product.stockQuantity - cartItem.quantity,
    });
  }

  // Create order
  const orderRef = db.collection(ORDERS).doc();
  batch.set(orderRef, {
    userId: uid,
    items: orderItems,
    totalAmount,
    shippingAddress: shippingAddress || '',
    paymentMethod: paymentMethod || 'COD',
    orderNote: orderNote || '',
    status: 'PENDING',
    paymentStatus: 'PENDING',
    createdAt: new Date(),
  });

  // Clear cart
  batch.set(db.collection(CARTS).doc(uid), { userId: uid, items: [] });

  await batch.commit();

  const saved = await orderRef.get();
  return { id: orderRef.id, ...saved.data() };
}

// ── Get my orders ──────────────────────────────────────────────────────────────
async function getMyOrders(uid) {
  const snap = await db.collection(ORDERS).where('userId', '==', uid).get();
  const orders = snap.docs.map(toOrderResponse);
  orders.sort((a, b) => {
    const at = a.createdAt?._seconds || 0;
    const bt = b.createdAt?._seconds || 0;
    return bt - at;
  });
  return orders;
}

// ── Get single order ───────────────────────────────────────────────────────────
async function getOrderById(uid, orderId, isAdmin = false) {
  const doc = await db.collection(ORDERS).doc(orderId).get();
  if (!doc.exists) throw new Error('Order not found: ' + orderId);
  const order = toOrderResponse(doc);
  if (!isAdmin && order.userId !== uid) throw new Error('Access denied');
  return order;
}

// ── Get all orders (admin, paginated) ─────────────────────────────────────────
async function getAllOrders(page = 0, size = 20) {
  const snap = await db.collection(ORDERS).get();
  const orders = snap.docs.map(toOrderResponse);
  orders.sort((a, b) => {
    const at = a.createdAt?._seconds || 0;
    const bt = b.createdAt?._seconds || 0;
    return bt - at;
  });
  return paginateArray(orders, page, size);
}

// ── Update order status (admin) ────────────────────────────────────────────────
async function updateOrderStatus(orderId, status) {
  const ref = db.collection(ORDERS).doc(orderId);
  const doc = await ref.get();
  if (!doc.exists) throw new Error('Order not found: ' + orderId);
  await ref.update({ status });
  const updated = await ref.get();
  return { id: orderId, ...updated.data() };
}

// ── Cancel entire order ────────────────────────────────────────────────────────
async function cancelOrder(uid, orderId) {
  const ref = db.collection(ORDERS).doc(orderId);
  const doc = await ref.get();
  if (!doc.exists) throw new Error('Order not found: ' + orderId);
  const order = doc.data();
  if (order.userId !== uid) throw new Error('You are not authorized to cancel this order.');
  if (order.status?.toUpperCase() !== 'PENDING') throw new Error('Only PENDING orders can be cancelled.');

  const batch = db.batch();
  // Restore stock
  for (const item of order.items || []) {
    const prodRef = db.collection(PRODUCTS).doc(item.productId);
    const prodSnap = await prodRef.get();
    if (prodSnap.exists) {
      batch.update(prodRef, { stockQuantity: prodSnap.data().stockQuantity + item.quantity });
    }
  }
  batch.update(ref, { status: 'CANCELLED' });
  await batch.commit();

  const updated = await ref.get();
  return { id: orderId, ...updated.data() };
}

// ── Cancel single order item ───────────────────────────────────────────────────
async function cancelOrderItem(uid, orderId, itemId) {
  const ref = db.collection(ORDERS).doc(orderId);
  const doc = await ref.get();
  if (!doc.exists) throw new Error('Order not found: ' + orderId);
  const order = doc.data();
  if (order.userId !== uid) throw new Error('You are not authorized to modify this order.');
  if (order.status?.toUpperCase() !== 'PENDING') throw new Error('Items can only be removed from PENDING orders.');

  const item = (order.items || []).find(i => i.id === itemId);
  if (!item) throw new Error('Item not found in this order.');

  const batch = db.batch();

  // Restore stock
  const prodRef = db.collection(PRODUCTS).doc(item.productId);
  const prodSnap = await prodRef.get();
  if (prodSnap.exists) {
    batch.update(prodRef, { stockQuantity: prodSnap.data().stockQuantity + item.quantity });
  }

  const newItems = order.items.filter(i => i.id !== itemId);
  const newTotal = newItems.reduce((sum, i) => sum + i.subtotal, 0);
  const newStatus = newItems.length === 0 ? 'CANCELLED' : order.status;

  batch.update(ref, { items: newItems, totalAmount: newTotal, status: newStatus });
  await batch.commit();

  const updated = await ref.get();
  return { id: orderId, ...updated.data() };
}

module.exports = { placeOrder, getMyOrders, getOrderById, getAllOrders, updateOrderStatus, cancelOrder, cancelOrderItem };
