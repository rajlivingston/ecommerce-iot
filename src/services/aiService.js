const axios = require('axios');
const { db } = require('../config/firebase');

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = 'llama-3.3-70b-versatile';

const PRODUCTS = 'products';
const CARTS = 'carts';
const ORDERS = 'orders';
const USERS = 'users';

// ── Build system prompt with store context ─────────────────────────────────────
async function buildSystemPrompt(uid) {
  let prompt = `You are 'Livi AI', the friendly and expert virtual shopping assistant for a premium dark-themed E-commerce store.\n`;
  prompt += `Your job is to help customers discover products, check their cart, track orders, and answer store questions.\n`;
  prompt += `Rules:\n`;
  prompt += `- Be concise, warm, and professional. Use clean Markdown (bold, lists).\n`;
  prompt += `- Only recommend products that appear in the catalog below.\n`;
  prompt += `- If asked to add to cart or checkout, guide the user to do it on the website — you cannot perform those actions.\n\n`;

  // Product catalog (max 20 active products)
  const prodSnap = await db.collection(PRODUCTS).where('active', '==', true).limit(20).get();
  if (!prodSnap.empty) {
    prompt += `--- PRODUCT CATALOG ---\n`;
    prodSnap.docs.forEach(doc => {
      const p = doc.data();
      const desc = p.description ? p.description.substring(0, 60) : '';
      prompt += `• [${doc.id}] "${p.name}" | ${p.category} | ₹${p.price} | ${desc}\n`;
    });
    prompt += `-----------------------\n\n`;
  } else {
    prompt += `Note: No products are currently in the catalog.\n\n`;
  }

  // User-specific context
  if (uid) {
    const userSnap = await db.collection(USERS).doc(uid).get();
    if (userSnap.exists) {
      const user = userSnap.data();
      prompt += `--- CUSTOMER: ${user.firstName} ${user.lastName} ---\n`;

      // Cart
      const cartSnap = await db.collection(CARTS).doc(uid).get();
      const cartItems = cartSnap.exists ? (cartSnap.data().items || []) : [];
      if (cartItems.length > 0) {
        prompt += `Cart:\n`;
        for (const item of cartItems) {
          const p = prodSnap.docs.find(d => d.id === item.productId);
          const name = p ? p.data().name : 'Unknown Product';
          const price = p ? p.data().price : 0;
          prompt += `  - ${name} x${item.quantity} @ ₹${price}\n`;
        }
      } else {
        prompt += `Cart: Empty\n`;
      }

      // Recent 3 orders
      const orderSnap = await db.collection(ORDERS).where('userId', '==', uid).get();
      const orders = orderSnap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?._seconds || 0) - (a.createdAt?._seconds || 0))
        .slice(0, 3);

      if (orders.length > 0) {
        prompt += `Recent orders:\n`;
        orders.forEach(o => {
          const items = (o.items || []).map(i => `${i.productName} x${i.quantity}`).join(', ');
          prompt += `  - Order #${o.id.slice(0, 8)} | ${o.status} | ₹${o.totalAmount} | ${items}\n`;
        });
      } else {
        prompt += `Recent orders: None\n`;
      }
      prompt += `-----------------------\n`;
    }
  } else {
    prompt += `Note: The user is a guest. Encourage them to log in to view cart and orders.\n`;
  }

  return prompt;
}

// ── Main AI response handler ───────────────────────────────────────────────────
async function getAiResponse(uid, message, history = []) {
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey || apiKey.trim() === '') {
    return getFallbackResponse(uid, message);
  }

  try {
    const systemPrompt = await buildSystemPrompt(uid);

    const messages = [{ role: 'system', content: systemPrompt }];

    // Include last 10 history messages
    const trimmedHistory = (history || []).slice(-10);
    for (const msg of trimmedHistory) {
      const role = msg.role === 'model' ? 'assistant' : 'user';
      messages.push({ role, content: msg.message });
    }
    messages.push({ role: 'user', content: message });

    const response = await axios.post(
      GROQ_API_URL,
      { model: GROQ_MODEL, messages, temperature: 0.7, max_tokens: 800 },
      { headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' } }
    );

    return response.data?.choices?.[0]?.message?.content || 'I received an empty response. Please try again.';
  } catch (e) {
    console.error('[AI] Groq API error:', e.message);
    return `⚠️ Error connecting to the AI server: ${e.message}. Please try again later.`;
  }
}

// ── Fallback (no API key) ──────────────────────────────────────────────────────
async function getFallbackResponse(uid, message) {
  let response = `Hello! I am **Livi AI**, your shopping assistant.\n\n`;
  response += `> 💡 **Setup Required**: Add your Groq API key to \`.env\` as \`GROQ_API_KEY=gsk_...\`. Get one free at [console.groq.com](https://console.groq.com).\n\n`;

  const msg = message.toLowerCase();

  if (msg.includes('cart') || msg.includes('basket')) {
    if (uid) {
      const cartSnap = await db.collection(CARTS).doc(uid).get();
      const items = cartSnap.exists ? (cartSnap.data().items || []) : [];
      if (items.length > 0) {
        response += `**Your cart has ${items.length} item(s).** Visit the cart page to view details.`;
      } else {
        response += `Your cart is **empty**. Browse our products and add something!`;
      }
    } else {
      response += `Please **log in** to view your cart.`;
    }
  } else if (msg.includes('order') || msg.includes('track')) {
    if (uid) {
      const orderSnap = await db.collection(ORDERS).where('userId', '==', uid).get();
      if (!orderSnap.empty) {
        response += `You have **${orderSnap.size} order(s)**. Visit the Orders page to track them.`;
      } else {
        response += `You haven't placed any orders yet.`;
      }
    } else {
      response += `Please **log in** to track your orders.`;
    }
  } else if (msg.includes('product') || msg.includes('sell') || msg.includes('show') || msg.includes('recommend')) {
    const snap = await db.collection(PRODUCTS).where('active', '==', true).limit(4).get();
    if (!snap.empty) {
      response += `**Featured products:**\n\n`;
      snap.docs.forEach(d => {
        const p = d.data();
        response += `- **${p.name}** — ₹${p.price} (${p.category})\n`;
      });
      response += `\nVisit the **Products** page to see everything!`;
    } else {
      response += `No products are currently available. Check back soon!`;
    }
  } else {
    response += `I can help you with:\n`;
    response += `- 🏷️ **Products** — *"What do you sell?"*\n`;
    response += `- 🛒 **Cart** — *"What's in my cart?"*\n`;
    response += `- 📦 **Orders** — *"Where is my order?"*\n`;
  }

  return response;
}

module.exports = { getAiResponse };
