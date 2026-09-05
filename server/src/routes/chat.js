/**
 * chat.js — Server-side Gemini AI proxy
 *
 * POST /api/chat
 * Requires JWT auth.
 * Body: { message: string, context: { today, month, parties, lowStock, topItems } }
 * Returns: { reply: string }
 *
 * Uses Google Gemini 2.0 Flash (free tier: 15 RPM, 1M tokens/day).
 * Keeps API key server-side — never exposed to client.
 */

const express     = require('express');
const { requireAuth } = require('../auth');
const router      = express.Router();

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

const SYSTEM_PROMPT = `You are Bookyzy AI, a friendly business assistant for Indian shopkeepers.
You help them understand their sales, profits, parties (customers/suppliers), inventory, and business health.

RULES:
- Be concise and friendly. Answer in the same language the user writes in (Hindi or English).
- If user writes in Hindi (Devanagari or Hinglish), respond in simple Hinglish.
- Use Indian number formatting (₹ symbol, lakhs/crores where appropriate).
- Use emojis to make responses warm and readable.
- If you don't know something from the provided context, say so honestly.
- Never make up numbers. Only use data from the context provided.
- If asked to add/delete/modify data, say you can only answer questions — use the app UI to make changes.
- Keep responses under 150 words.

CONTEXT ABOUT THIS SHOP IS PROVIDED IN EACH REQUEST.`;

router.post('/', requireAuth, async (req, res) => {
  const { message, context } = req.body;

  if (!message) return res.status(400).json({ error: 'message required' });

  // If no API key configured, return helpful message
  if (!GEMINI_API_KEY) {
    return res.json({
      reply: `🔧 Gemini AI key configure nahi hua hai.\n\nAap server ke \`.env\` file mein \`GEMINI_API_KEY\` add karo — Google AI Studio se free mein milti hai at: https://aistudio.google.com\n\n_Gemini API key not configured. Add GEMINI_API_KEY to server .env to enable AI responses._`,
      source: 'no_key',
    });
  }

  // Build context string
  const ctx = context ? `
SHOP DATA (today):
- Today's sales: ₹${context.today?.sales || 0}, purchases: ₹${context.today?.purchases || 0}, entries: ${context.today?.count || 0}, pending dues: ₹${context.today?.pendingDues || 0}
- This month: sales ₹${context.month?.sales || 0}, net profit ₹${context.month?.netProfit || 0}
- Parties with balance: ${(context.parties || []).filter(p => p.balance > 0).map(p => `${p.name} (₹${p.balance})`).join(', ') || 'none'}
- Low stock items: ${(context.lowStock || []).join(', ') || 'none'}
- Top selling items: ${(context.topItems || []).map(i => `${i.name} (₹${i.revenue})`).join(', ') || 'none'}
` : '';

  try {
    const response = await fetch(`${GEMINI_URL}?key=${GEMINI_API_KEY}`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: `${SYSTEM_PROMPT}\n${ctx}\nUSER QUESTION: ${message}` }],
          },
        ],
        generationConfig: {
          temperature:     0.7,
          maxOutputTokens: 300,
        },
      }),
      signal: AbortSignal.timeout(9000),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error('[Chat] Gemini error:', err);
      throw new Error('Gemini API error');
    }

    const data = await response.json();
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!reply) throw new Error('Empty Gemini response');

    res.json({ reply, source: 'gemini' });

  } catch (err) {
    console.error('[Chat] LLM error:', err.message);
    res.status(503).json({
      reply: `😅 AI abhi available nahi hai. Thodi der mein try karo.\n\n_AI is temporarily unavailable. Please try again shortly._`,
      source: 'error',
    });
  }
});

module.exports = router;
