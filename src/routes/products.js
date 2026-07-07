const express = require('express');
const router = express.Router();
const { verifyToken, optionalToken, requireAdmin, ok, err } = require('../middleware/auth');
const productService = require('../services/productService');

// GET /products
router.get('/', async (req, res) => {
  try {
    const { page = 0, size = 12, sortBy = 'createdAt', category, minPrice, maxPrice } = req.query;
    const data = await productService.getProductsFiltered(
      Number(page), Number(size), sortBy, category, minPrice, maxPrice
    );
    ok(res, data);
  } catch (e) { err(res, e.message); }
});

// GET /products/search
router.get('/search', async (req, res) => {
  try {
    const { keyword, page = 0, size = 12 } = req.query;
    ok(res, await productService.searchProducts(keyword, Number(page), Number(size)));
  } catch (e) { err(res, e.message); }
});

// GET /products/categories
router.get('/categories', async (req, res) => {
  try {
    ok(res, await productService.getAllCategories());
  } catch (e) { err(res, e.message); }
});

// GET /products/category/:category
router.get('/category/:category', async (req, res) => {
  try {
    const { page = 0, size = 12 } = req.query;
    ok(res, await productService.getByCategory(req.params.category, Number(page), Number(size)));
  } catch (e) { err(res, e.message); }
});

// GET /products/:id
router.get('/:id', async (req, res) => {
  try {
    ok(res, await productService.getProductById(req.params.id));
  } catch (e) { err(res, e.message); }
});

// POST /products (admin)
router.post('/', verifyToken, requireAdmin, async (req, res) => {
  try {
    ok(res, await productService.addProduct(req.body), 'Product created successfully');
  } catch (e) { err(res, e.message); }
});

// PUT /products/:id (admin)
router.put('/:id', verifyToken, requireAdmin, async (req, res) => {
  try {
    ok(res, await productService.updateProduct(req.params.id, req.body), 'Product updated successfully');
  } catch (e) { err(res, e.message); }
});

// DELETE /products/:id (admin)
router.delete('/:id', verifyToken, requireAdmin, async (req, res) => {
  try {
    await productService.deleteProduct(req.params.id);
    ok(res, null, 'Product deleted successfully');
  } catch (e) { err(res, e.message); }
});

module.exports = router;
