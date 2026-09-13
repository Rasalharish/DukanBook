/**
 * aiEngine.js — Phase 6: Conversational AI
 *
 * Hybrid approach:
 *   1. Local rule-based intent matching (works fully OFFLINE, instant)
 *   2. Gemini AI fallback via server proxy (for complex/unrecognized queries)
 *
 * Handles Hindi + English queries about the shop's data.
 */

import {
  getTodaySummary,
  getDateRangeSummary,
  getParties,
  getInventoryItems,
  getTopItems,
} from '../db/operations';

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmt(n) {
  return '₹' + (n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

function today() { return new Date().toISOString().slice(0, 10); }

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

function startOfMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function startOfWeek() { return daysAgo(6); }

// Fuzzy party name match (case-insensitive, partial)
function matchParty(parties, query) {
  const q = query.toLowerCase();
  return parties.find(p => q.includes(p.name.toLowerCase()) || p.name.toLowerCase().includes(q.split(' ').find(w => w.length > 2) || ''));
}

// ─── Intent Patterns ──────────────────────────────────────────────────────────
const INTENTS = [
  // ── Today summary ───────────────────────────────────────────────
  {
    name: 'today_summary',
    patterns: [
      /aaj.*(bika|sale|revenue|kamai|income|kitna|bikri|kama)/i,
      /today.*(sale|revenue|income|earn|profit|summary)/i,
      /aaj.*(summary|kya|hua|profit|total)/i,
      /today.*summary/i,
      /aaj ka (hisaab|account|total|report)/i,
      /daily.*summary/i,
      /aaj kitna/i,
    ],
  },
  // ── Monthly summary ─────────────────────────────────────────────
  {
    name: 'monthly_summary',
    patterns: [
      /(is|this).*(month|mahine|mahina)/i,
      /(pichle|last).*(month|mahine)/i,
      /monthly.*(report|summary|profit|sale)/i,
      /is mahine.*(kitna|sale|profit|kama)/i,
      /month.*profit/i,
    ],
  },
  // ── Weekly summary ──────────────────────────────────────────────
  {
    name: 'weekly_summary',
    patterns: [
      /(is|this|pichle|last).*(week|hafte|hafta)/i,
      /weekly.*(summary|report|sale)/i,
      /7.*(day|din).*(sale|summary)/i,
      /hafte.*kitna/i,
    ],
  },
  // ── Pending dues ─────────────────────────────────────────────────
  {
    name: 'pending_dues',
    patterns: [
      /pending.*(due|payment|amount|money|kitna)/i,
      /(kitna|kaun|who).*(baaki|udhar|due|pending)/i,
      /baaki.*hai/i,
      /outstanding.*(due|amount|balance)/i,
      /udhar.*(hai|list|kitna|kaun)/i,
      /who owes/i,
      /paise.*milne/i,
    ],
  },
  // ── Low stock ────────────────────────────────────────────────────
  {
    name: 'low_stock',
    patterns: [
      /(low|kam|khatam|khatm).*(stock|maal|item|saman)/i,
      /(stock|maal|item|saman).*(low|kam|khatam|khatm)/i,
      /stock.*(kam|khatam|low|alert)/i,
      /(kya|kaun).*(stock|maal).*(low|kam)/i,
      /reorder.*(alert|item|kya)/i,
      /kya.*(khatam|khatm).*(hone|ho)/i,
      /kaunsa maal/i,
    ],
  },
  // ── Top selling items ────────────────────────────────────────────
  {
    name: 'top_items',
    patterns: [
      /(top|best|sabse|zyada).*(bika|bikta|sell|item|product)/i,
      /(most|best).*(selling|sold|popular)/i,
      /(kya|kaun).*(zyada|best|top).*(bika|bikta|sell)/i,
      /top.*item/i,
      /best.*sell/i,
      /sabse zyada/i,
    ],
  },
  // ── Party balance (must check last, needs name extraction) ───────
  {
    name: 'party_balance',
    patterns: [
      /(.+).*(balance|baaki|dena|lena|kitna|udhar|owes?|owe)/i,
      /(.+).*(ka|ke|ki).*(kitna|balance|baaki|amount)/i,
    ],
  },
  // ── Help / capabilities ──────────────────────────────────────────
  {
    name: 'help',
    patterns: [
      /^(help|kya kar|what can|kya puchh|capabilities|features)$/i,
      /what.*(can|do|ask)/i,
      /kya.*puchh.*(sakta|sakti)/i,
    ],
  },
];

function detectIntent(query) {
  for (const intent of INTENTS) {
    for (const pattern of intent.patterns) {
      if (pattern.test(query)) return intent.name;
    }
  }
  return null;
}

// ─── Intent Handlers ──────────────────────────────────────────────────────────

async function handleTodaySummary() {
  const s = await getTodaySummary();
  if (s.count === 0) {
    return {
      text: `📊 **Aaj ka summary**\n\nKoi entry nahi aaj ki. Pehli entry add karo! 🙂\n\n_No entries today yet. Add your first entry!_`,
      data: s,
    };
  }
  return {
    text: `📊 **Aaj ka summary** (Today's Summary)\n\n💰 Sales: **${fmt(s.sales)}**\n🛒 Purchases: **${fmt(s.purchases)}**\n📈 Net: **${fmt(s.sales - s.purchases)}**\n\n💵 Cash: ${fmt(s.byMode.cash)} | 📱 UPI: ${fmt(s.byMode.upi)} | 💳 Card: ${fmt(s.byMode.card)}\n⏳ Pending dues: ${fmt(s.pendingDues)}\n\n_${s.count} entr${s.count === 1 ? 'y' : 'ies'} today_`,
    data: s,
  };
}

async function handleMonthlySummary() {
  const from = startOfMonth();
  const s = await getDateRangeSummary(from, today());
  const monthName = new Date().toLocaleString('en-IN', { month: 'long' });
  return {
    text: `📅 **${monthName} Summary**\n\n💰 Sales: **${fmt(s.sales)}**\n🛒 Purchases: **${fmt(s.purchases)}**\n📈 Net Profit: **${fmt(s.netProfit)}** ${s.netProfit >= 0 ? '🟢' : '🔴'}\n\n⏳ Pending: ${fmt(s.pendingDues)}\n📝 Total entries: ${s.txnCount}`,
    data: s,
  };
}

async function handleWeeklySummary() {
  const from = startOfWeek();
  const s = await getDateRangeSummary(from, today());
  return {
    text: `📅 **Pichle 7 din** (Last 7 Days)\n\n💰 Sales: **${fmt(s.sales)}**\n🛒 Purchases: **${fmt(s.purchases)}**\n📈 Net Profit: **${fmt(s.netProfit)}** ${s.netProfit >= 0 ? '🟢' : '🔴'}\n\n📝 ${s.txnCount} entries this week`,
    data: s,
  };
}

async function handlePendingDues() {
  const parties = await getParties();
  const withDues = parties.filter(p => (p.running_balance || 0) > 0)
    .sort((a, b) => b.running_balance - a.running_balance);

  if (withDues.length === 0) {
    return { text: `✅ **Koi pending nahi!** (No pending dues)\n\nSabka hisaab barabar hai. Shukriya! 🎉` };
  }

  const total = withDues.reduce((s, p) => s + p.running_balance, 0);
  const lines = withDues.slice(0, 8).map(p =>
    `• **${p.name}**: ${fmt(p.running_balance)}`
  );
  if (withDues.length > 8) lines.push(`_...and ${withDues.length - 8} more_`);

  return {
    text: `⏳ **Pending Dues** (${withDues.length} parties)\n\nTotal outstanding: **${fmt(total)}**\n\n${lines.join('\n')}`,
    data: withDues,
  };
}

async function handleLowStock() {
  const items = await getInventoryItems();
  const low = items.filter(i => i.reorder_threshold > 0 && i.current_stock <= i.reorder_threshold);
  const veryLow = items.filter(i => i.current_stock <= 0);

  if (low.length === 0 && veryLow.length === 0) {
    return { text: `✅ **Stock theek hai!** (Stock is fine)\n\nKoi bhi item low stock mein nahi hai. 📦` };
  }

  let text = `📦 **Low Stock Alert**\n\n`;
  if (veryLow.length > 0) {
    text += `🔴 **Out of stock:**\n${veryLow.map(i => `• ${i.item_name}`).join('\n')}\n\n`;
  }
  if (low.length > 0) {
    text += `🟡 **Low stock:**\n${low.map(i => `• ${i.item_name}: ${i.current_stock} ${i.unit || 'units'} (limit: ${i.reorder_threshold})`).join('\n')}`;
  }
  return { text, data: { low, veryLow } };
}

async function handleTopItems() {
  const from = daysAgo(30);
  const items = await getTopItems(from, today(), 7);
  if (items.length === 0) {
    return { text: `📊 Pichle 30 din mein koi sale nahi mili.\n\n_No sales recorded in last 30 days._` };
  }
  const lines = items.map((i, idx) =>
    `${idx + 1}. **${i.item_name}** — ${fmt(i.total)} (${i.count} sales)`
  );
  return {
    text: `🏆 **Top Selling Items** (Last 30 days)\n\n${lines.join('\n')}`,
    data: items,
  };
}

async function handlePartyBalance(query) {
  const parties = await getParties();
  const matched = matchParty(parties, query);
  if (!matched) {
    return {
      text: `🔍 Party nahi mili. Parties list mein check karo.\n\n_Party not found. Check the Parties tab for the exact name._`,
    };
  }
  const bal = matched.running_balance || 0;
  const emoji = bal > 0 ? '⏳' : bal < 0 ? '✅' : '⚖️';
  const status = bal > 0
    ? `**${matched.name}** ko **${fmt(bal)}** dena hai aapko.\n_${matched.name} owes you ${fmt(bal)}_`
    : bal < 0
    ? `**${matched.name}** ko aap **${fmt(Math.abs(bal))}** dete ho.\n_You owe ${matched.name} ${fmt(Math.abs(bal))}_`
    : `**${matched.name}** ka hisaab barabar hai. 🎉\n_${matched.name}'s account is settled._`;

  return { text: `${emoji} **${matched.name}** ka balance:\n\n${status}`, data: matched };
}

function handleHelp() {
  return {
    text: `🤖 **Bookyzy AI** — Main aapki madad kar sakta hoon!\n\nAap mujhse puchh sakte ho:\n\n📊 **Sales & Profit**\n• "Aaj kitna bika?"\n• "Is month ka profit kya hai?"\n• "Pichle hafte ka summary"\n\n👥 **Parties**\n• "Ramesh ka balance kya hai?"\n• "Kaun kaun pending hai?"\n\n📦 **Stock**\n• "Kaunsa maal khatam ho raha hai?"\n• "Low stock kya hai?"\n\n🏆 **Best Items**\n• "Sabse zyada kya bika?"\n• "Top items kya hain?"\n\n_I understand Hindi and English both! 🙂_`,
  };
}

// ─── Main Engine — run query ───────────────────────────────────────────────────
export async function runLocalQuery(query) {
  const intent = detectIntent(query);

  switch (intent) {
    case 'today_summary':   return handleTodaySummary();
    case 'monthly_summary': return handleMonthlySummary();
    case 'weekly_summary':  return handleWeeklySummary();
    case 'pending_dues':    return handlePendingDues();
    case 'low_stock':       return handleLowStock();
    case 'top_items':       return handleTopItems();
    case 'party_balance':   return handlePartyBalance(query);
    case 'help':            return handleHelp();
    default:                return null; // Unknown — caller should try LLM
  }
}

// ─── Server LLM fallback ───────────────────────────────────────────────────────
export async function runLLMQuery(query, token, shopContext, lang = 'en') {
  try {
    const langNames = { en: 'English', hi: 'Hindi', ta: 'Tamil', ml: 'Malayalam' };
    const targetLang = langNames[lang] || 'English';
    const enhancedQuery = `${query}\n\n[SYSTEM INSTRUCTION: You MUST reply exclusively in ${targetLang}.]`;

    const res = await fetch('/api/chat', {
      method:  'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ message: enhancedQuery, context: shopContext }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error('Server error');
    const data = await res.json();
    return { text: data.reply };
  } catch {
    return null; // Caller handles fallback
  }
}

// ─── Gather context for LLM ───────────────────────────────────────────────────
export async function gatherShopContext() {
  try {
    const [today_s, month_s, parties, items, topItems] = await Promise.all([
      getTodaySummary(),
      getDateRangeSummary(startOfMonth(), today()),
      getParties(),
      getInventoryItems(),
      getTopItems(daysAgo(30), today(), 3),
    ]);

    return {
      today:    { sales: today_s.sales, purchases: today_s.purchases, count: today_s.count, pendingDues: today_s.pendingDues },
      month:    { sales: month_s.sales, netProfit: month_s.netProfit },
      parties:  parties.slice(0, 20).map(p => ({ name: p.name, balance: p.running_balance || 0 })),
      lowStock: items.filter(i => i.reorder_threshold > 0 && i.current_stock <= i.reorder_threshold).map(i => i.item_name),
      topItems: topItems.map(i => ({ name: i.item_name, revenue: i.total })),
    };
  } catch {
    return {};
  }
}
