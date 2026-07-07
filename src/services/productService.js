const { db } = require('../config/firebase');
const { v4: uuidv4 } = require('uuid');

const COLLECTION = 'products';

// ── Helpers ───────────────────────────────────────────────────────────────────
function toProductResponse(doc) {
  return { id: doc.id, ...doc.data() };
}

function paginateArray(arr, page, size) {
  const total = arr.length;
  const totalPages = Math.ceil(total / size);
  const content = arr.slice(page * size, page * size + size);
  return { content, page, size, totalElements: total, totalPages };
}

// ── Get all products (paginated + filtered) ────────────────────────────────────
async function getProductsFiltered(page = 0, size = 12, sortBy = 'createdAt', category, minPrice, maxPrice) {
  let query = db.collection(COLLECTION).where('active', '==', true);

  if (category && category !== 'All') {
    query = query.where('category', '==', category);
  }

  const snap = await query.get();
  let products = snap.docs.map(toProductResponse);

  if (minPrice != null) products = products.filter(p => p.price >= Number(minPrice));
  if (maxPrice != null) products = products.filter(p => p.price <= Number(maxPrice));

  // Sort
  products.sort((a, b) => {
    if (sortBy === 'price') return a.price - b.price;
    if (sortBy === 'name') return (a.name || '').localeCompare(b.name || '');
    // default: createdAt descending
    const aTime = a.createdAt?._seconds || 0;
    const bTime = b.createdAt?._seconds || 0;
    return bTime - aTime;
  });

  return paginateArray(products, page, size);
}

// ── Search products ────────────────────────────────────────────────────────────
async function searchProducts(keyword, page = 0, size = 12) {
  const snap = await db.collection(COLLECTION).where('active', '==', true).get();
  const kw = keyword.toLowerCase();
  const products = snap.docs
    .map(toProductResponse)
    .filter(p =>
      p.name?.toLowerCase().includes(kw) ||
      p.description?.toLowerCase().includes(kw) ||
      p.category?.toLowerCase().includes(kw)
    );
  return paginateArray(products, page, size);
}

// ── Get by category ────────────────────────────────────────────────────────────
async function getByCategory(category, page = 0, size = 12) {
  const snap = await db.collection(COLLECTION)
    .where('active', '==', true)
    .where('category', '==', category)
    .get();
  const products = snap.docs.map(toProductResponse);
  return paginateArray(products, page, size);
}

// ── Get product by ID ──────────────────────────────────────────────────────────
async function getProductById(id) {
  const doc = await db.collection(COLLECTION).doc(id).get();
  if (!doc.exists) throw new Error('Product not found with id: ' + id);
  const product = toProductResponse(doc);
  if (!product.active) throw new Error('Product not available');
  return product;
}

// ── Get all categories ─────────────────────────────────────────────────────────
async function getAllCategories() {
  const snap = await db.collection(COLLECTION).where('active', '==', true).get();
  const cats = new Set(snap.docs.map(d => d.data().category).filter(Boolean));
  return [...cats].sort();
}

// ── Add product (admin) ────────────────────────────────────────────────────────
async function addProduct({ name, description, price, stockQuantity, category, imageUrl }) {
  const ref = db.collection(COLLECTION).doc();
  const product = {
    name,
    description: description || '',
    price: Number(price),
    stockQuantity: Number(stockQuantity),
    category,
    imageUrl: imageUrl || '',
    active: true,
    createdAt: new Date(),
  };
  await ref.set(product);
  return { id: ref.id, ...product };
}

// ── Update product (admin) ─────────────────────────────────────────────────────
async function updateProduct(id, updates) {
  const ref = db.collection(COLLECTION).doc(id);
  const doc = await ref.get();
  if (!doc.exists) throw new Error('Product not found with id: ' + id);

  const update = {};
  if (updates.name) update.name = updates.name;
  if (updates.description !== undefined) update.description = updates.description;
  if (updates.price !== undefined) update.price = Number(updates.price);
  if (updates.stockQuantity !== undefined) update.stockQuantity = Number(updates.stockQuantity);
  if (updates.category) update.category = updates.category;
  if (updates.imageUrl !== undefined) update.imageUrl = updates.imageUrl;
  if (updates.active !== undefined) update.active = updates.active;

  await ref.update(update);
  const updated = await ref.get();
  return { id, ...updated.data() };
}

// ── Delete (soft) product (admin) ──────────────────────────────────────────────
async function deleteProduct(id) {
  const ref = db.collection(COLLECTION).doc(id);
  const doc = await ref.get();
  if (!doc.exists) throw new Error('Product not found with id: ' + id);
  await ref.update({ active: false });
}

module.exports = { getProductsFiltered, searchProducts, getByCategory, getProductById, getAllCategories, addProduct, updateProduct, deleteProduct };
