require('dotenv').config();
const express = require('express');
const cors = require('cors');

// Initialize DB (runs schema creation)
require('./db');

const authRoutes        = require('./routes/auth');
const partiesRoutes     = require('./routes/parties');
const transactionsRoutes = require('./routes/transactions');
const inventoryRoutes   = require('./routes/inventory');
const syncRoutes        = require('./routes/sync');
const smsIngestRoutes   = require('./routes/smsIngest');
const chatRoutes        = require('./routes/chat');
const whatsappRoutes    = require('./routes/whatsapp');

const app = express();
const PORT = process.env.PORT || 3001;

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors({ origin: 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '5mb' }));

// ─── Routes ──────────────────────────────────────────────────────────────────
app.use('/api/auth',         authRoutes);
app.use('/api/parties',      partiesRoutes);
app.use('/api/transactions', transactionsRoutes);
app.use('/api/inventory',    inventoryRoutes);
app.use('/api/sync',         syncRoutes);
app.use('/api/sms-ingest',   smsIngestRoutes);
app.use('/api/chat',         chatRoutes);
app.use('/api/whatsapp',     whatsappRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ─── 404 / Error handlers ────────────────────────────────────────────────────
app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`\n🚀 Khata server running at http://localhost:${PORT}`);
  console.log(`   Health: http://localhost:${PORT}/api/health\n`);
});
