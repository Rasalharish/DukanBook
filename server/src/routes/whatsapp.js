const express = require('express');
const { requireAuth } = require('../auth');
const db = require('../db');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();

/**
 * GET /api/whatsapp/webhook
 * Meta verification challenge
 */
router.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode && token) {
    if (mode === 'subscribe' && token === (process.env.WA_VERIFY_TOKEN || 'khata_wa_test')) {
      console.log('✅ WhatsApp Webhook Verified');
      res.status(200).send(challenge);
    } else {
      res.sendStatus(403);
    }
  } else {
    res.status(400).json({ error: 'Invalid verification request' });
  }
});

/**
 * POST /api/whatsapp/webhook
 * Receive incoming WhatsApp messages.
 * MOCK: We simulate parsing a message and adding it to sync_queue.
 */
router.post('/webhook', (req, res) => {
  console.log('📥 Received WhatsApp Webhook payload:', JSON.stringify(req.body, null, 2));

  // Extract message and sender (Assuming standard Meta WhatsApp payload)
  try {
    const entry = req.body.entry?.[0];
    const changes = entry?.changes?.[0];
    const value = changes?.value;
    const messages = value?.messages;

    if (messages && messages.length > 0) {
      const message = messages[0];
      const from = message.from; // Sender's phone number
      const text = message.text?.body;

      console.log(`💬 Message from ${from}: ${text}`);

      // Lookup user by wa_phone or phone — NO fallback to first user
      const user = db.prepare(`SELECT * FROM users WHERE wa_phone = ? OR phone = ?`).get(from, from);

      if (!user) {
        console.warn(`[WA Webhook] Unrecognised sender: ${from} — ignoring message`);
        return res.sendStatus(200);
      }

      if (user && text) {
        // MOCK NLP Parsing: "Sold 2 milk for 100"
        let parsedType = 'sale';
        let parsedItem = 'Item';
        let parsedQty = 1;
        let parsedTotal = 0;

        const lowerText = text.toLowerCase();
        if (lowerText.includes('purchase') || lowerText.includes('bought')) {
          parsedType = 'purchase';
        }

        const matchTotal = text.match(/for\s+(\d+)/i) || text.match(/(?:rs|₹)\s*(\d+)/i);
        if (matchTotal) parsedTotal = parseFloat(matchTotal[1]);

        const matchQty = text.match(/(?:sold|bought)\s+(\d+)\s+(.+?)\s+(?:for|rs)/i);
        if (matchQty) {
          parsedQty = parseFloat(matchQty[1]);
          parsedItem = matchQty[2].trim();
        } else if (text.split(' ').length >= 2 && parsedTotal > 0) {
          parsedItem = text.split(' ')[1]; // fallback heuristic
        }

        if (parsedTotal > 0) {
          const transactionId = uuidv4();
          const payload = {
            id: transactionId,
            item_name: parsedItem,
            quantity: parsedQty,
            unit_price: parsedTotal / parsedQty,
            total: parsedTotal,
            date: new Date().toISOString(),
            type: parsedType,
            created_at: new Date().toISOString()
          };

          // Ingest into sync_queue so it syncs to client DB
          db.prepare(`
            INSERT INTO sync_queue (table_name, record_id, operation, payload)
            VALUES (?, ?, ?, ?)
          `).run('transactions', transactionId, 'create', JSON.stringify(payload));
          
          console.log(`✅ Parsed and queued WhatsApp entry: ${JSON.stringify(payload)}`);
        }
      }
    }
  } catch (e) {
    console.error('❌ Error processing webhook:', e);
  }

  // Always return 200 OK to Meta
  res.sendStatus(200);
});

/**
 * POST /api/whatsapp/send-summary
 * MOCK: Send Daily P&L Summary to the shop owner
 */
router.post('/send-summary', requireAuth, (req, res) => {
  const { summaryText } = req.body;
  
  if (!summaryText) {
    return res.status(400).json({ error: 'summaryText is required' });
  }

  // MOCK: Simulate sending to WhatsApp Business API
  console.log(`\n======================================`);
  console.log(`🚀 [MOCK WHATSAPP API] Sending Daily Summary:`);
  console.log(`======================================\n${summaryText}\n======================================`);
  
  res.json({ success: true, message: 'Summary sent successfully (mock).' });
});

/**
 * POST /api/whatsapp/send-reminder
 * MOCK: Send Payment Reminder
 */
router.post('/send-reminder', requireAuth, (req, res) => {
  const { phone, message } = req.body;
  
  if (!phone || !message) {
    return res.status(400).json({ error: 'phone and message are required' });
  }

  // MOCK: Simulate sending to WhatsApp Business API
  console.log(`\n======================================`);
  console.log(`🚀 [MOCK WHATSAPP API] Sending Reminder to ${phone}:`);
  console.log(`======================================\n${message}\n======================================`);

  res.json({ success: true, message: 'Reminder sent successfully (mock).' });
});

module.exports = router;
