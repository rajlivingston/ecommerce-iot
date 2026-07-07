const { db } = require('../config/firebase');
const { v4: uuidv4 } = require('uuid');

const CARTS = 'carts';
const PRODUCTS = 'products';

async function getOrCreateCart(uid) {
  const ref = db.collection(CARTS).doc(uid);
  const snap = await ref.get();
  if (!snap.exists) {
    await ref.set({ userId: uid, items: [] });
    return { userId: uid, items: [] };
  }
  return snap.data();
}

async function buildCartResponse(uid, cartData) {
  const items = await Promise.all(
    (cartData.items || []).map(async item => {
      const prodSnap = await db.collection(PRODUCTS).doc(item.productId).get();
      const prod = prodSnap.exists ? { id: prodSnap.id, ...prodSnap.data() } : null;
      return {
        id: item.id,
        productId: item.productId,
        quantity: item.quantity,
        productName: prod?.name || 'Unknown',
        productImageUrl: prod?.imageUrl || '',
        unitPrice: prod?.price || 0,
        subtotal: (prod?.price || 0) * item.quantity,
      };
    })
  );
  const totalAmount = items.reduce((sum, i) => sum + i.subtotal, 0);
  return { userId: uid, items, totalAmount };
}

// ── Get cart ───────────────────────────────────────────────────────────────────
async function getCart(uid) {
  const cartData = await getOrCreateCart(uid);
  return buildCartResponse(uid, cartData);
}

// ── Add to cart ────────────────────────────────────────────────────────────────
async function addToCart(uid, { productId, quantity }) {
  const ref = db.collection(CARTS).doc(uid);
  const cartData = await getOrCreateCart(uid);

  const prodSnap = await db.collection(PRODUCTS).doc(productId).get();
  if (!prodSnap.exists) throw new Error('Product not found: ' + productId);
  const product = prodSnap.data();
  if (!product.active) throw new Error('Product is not available');
  if (product.stockQuantity < quantity) throw new Error(`Insufficient stock. Available: ${product.stockQuantity}`);

  const items = [...(cartData.items || [])];
  const existingIdx = items.findIndex(i => i.productId === productId);

  if (existingIdx >= 0) {
    const newQty = items[existingIdx].quantity + quantity;
    if (product.stockQuantity < newQty) throw new Error(`Insufficient stock. Available: ${product.stockQuantity}`);
    items[existingIdx].quantity = newQty;
  } else {
    items.push({ id: uuidv4(), productId, quantity });
  }

  await ref.set({ userId: uid, items });
  return buildCartResponse(uid, { items });
}

// ── Update cart item ───────────────────────────────────────────────────────────
async function updateCartItem(uid, itemId, { quantity }) {
  const ref = db.collection(CARTS).doc(uid);
  const cartData = await getOrCreateCart(uid);
  const items = [...(cartData.items || [])];
  const idx = items.findIndex(i => i.id === itemId);
  if (idx < 0) throw new Error('Cart item not found: ' + itemId);

  const prodSnap = await db.collection(PRODUCTS).doc(items[idx].productId).get();
  if (prodSnap.exists && prodSnap.data().stockQuantity < quantity) {
    throw new Error(`Insufficient stock. Available: ${prodSnap.data().stockQuantity}`);
  }

  items[idx].quantity = quantity;
  await ref.set({ userId: uid, items });
  return buildCartResponse(uid, { items });
}

// ── Remove from cart ───────────────────────────────────────────────────────────
async function removeFromCart(uid, itemId) {
  const ref = db.collection(CARTS).doc(uid);
  const cartData = await getOrCreateCart(uid);
  const items = (cartData.items || []).filter(i => i.id !== itemId);
  await ref.set({ userId: uid, items });
  return buildCartResponse(uid, { items });
}

// ── Clear cart ─────────────────────────────────────────────────────────────────
async function clearCart(uid) {
  const ref = db.collection(CARTS).doc(uid);
  await ref.set({ userId: uid, items: [] });
}

module.exports = { getCart, addToCart, updateCartItem, removeFromCart, clearCart };
