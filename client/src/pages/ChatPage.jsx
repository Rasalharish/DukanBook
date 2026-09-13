/**
 * ChatPage.jsx — Phase 6: Conversational AI Interface
 *
 * Full-screen chat with DukanBook AI.
 * Features:
 *   - Local intent matching (works offline, instant)
 *   - Gemini AI fallback for complex queries
 *   - Voice input via useVoice hook
 *   - Markdown-ish message rendering (bold, bullets)
 *   - Quick suggestion chips
 *   - Typing indicator animation
 */

import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { useVoice } from '../hooks/useVoice';
import { runLocalQuery, runLLMQuery, gatherShopContext } from '../utils/aiEngine';

// ─── Suggestion chips ─────────────────────────────────────────────────────────
const SUGGESTIONS = [
  { label: '📊 Aaj ka summary', query: 'Aaj kitna bika?' },
  { label: '⏳ Pending dues', query: 'Kaun kaun pending hai?' },
  { label: '📦 Low stock', query: 'Kaunsa maal khatam ho raha hai?' },
  { label: '📅 This month', query: 'Is month ka profit kya hai?' },
  { label: '🏆 Top items', query: 'Sabse zyada kya bika?' },
  { label: '❓ Help', query: 'help' },
];

// ─── Message renderer — simple bold + bullet ──────────────────────────────────
function MessageText({ text }) {
  const lines = text.split('\n');
  return (
    <div style={{ lineHeight: 1.6, fontSize: 14 }}>
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} style={{ height: 6 }} />;
        // Bold: **text**
        const parts = line.split(/\*\*(.*?)\*\*/g);
        return (
          <div key={i} style={{ marginBottom: 2 }}>
            {parts.map((part, j) =>
              j % 2 === 1
                ? <strong key={j}>{part}</strong>
                : <span key={j}>{part}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Typing indicator ─────────────────────────────────────────────────────────
function TypingIndicator() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0' }}>
      <div style={S.aiAvatar}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
          <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2z"/>
          <path d="M12 6v6l4 2"/>
        </svg>
      </div>
      <div style={S.aiBubble}>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center', padding: '4px 2px' }}>
          {[0, 1, 2].map(i => (
            <div
              key={i}
              style={{
                width: 7, height: 7,
                borderRadius: '50%',
                background: 'hsl(247,72%,52%)',
                animation: `bounce 1.2s ease-in-out ${i * 0.2}s infinite`,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Main chat page ───────────────────────────────────────────────────────────
export default function ChatPage() {
  const { token } = useAuth();
  const { lang } = useI18n();
  
  const welcomeText = useMemo(() => {
    if (lang === 'ml') return '🙏 നമസ്കാരം! ഞാൻ Bookyzy AI ആണ്.\n\nനിങ്ങളുടെ ഷോപ്പിനെക്കുറിച്ച് എന്നോട് എന്തും ചോദിക്കാം!';
    if (lang === 'ta') return '🙏 வணக்கம்! நான் Bookyzy AI.\n\nஉங்கள் கடையைப் பற்றி என்னிடம் எதுவும் கேட்கலாம்!';
    if (lang === 'hi') return '🙏 नमस्ते! मैं Bookyzy AI हूँ.\n\nआप अपनी शॉप के बारे में कुछ भी पूछ सकते हैं!';
    return '🙏 Hello! I am Bookyzy AI.\n\nAsk me anything about your shop!';
  }, [lang]);

  const [messages, setMessages] = useState([
    {
      id:   'welcome',
      role: 'ai',
      text: welcomeText,
      time: new Date(),
    },
  ]);
  const [input,   setInput]   = useState('');
  const [loading, setLoading] = useState(false);
  const [context, setContext] = useState(null);
  const messagesEndRef = useRef(null);
  const inputRef       = useRef(null);

  // Pre-load shop context for LLM
  useEffect(() => {
    gatherShopContext().then(setContext);
  }, []);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  // Voice hook
  const { listening, toggleListening, supported: voiceSupported } = useVoice({
    lang:     'hi-IN',
    onResult: (text) => { setInput(text); sendMessage(text); },
  });

  const sendMessage = useCallback(async (queryOverride) => {
    const query = (queryOverride || input).trim();
    if (!query || loading) return;

    setInput('');
    setLoading(true);

    // Add user message
    const userMsg = { id: Date.now().toString(), role: 'user', text: query, time: new Date() };
    setMessages(prev => [...prev, userMsg]);

    // 1. Try local engine first (only for en/hi, others go straight to LLM for translation)
    let result = null;
    if (lang === 'en' || lang === 'hi') {
      result = await runLocalQuery(query);
    }

    // 2. Fallback to LLM if local didn't match
    if (!result) {
      result = await runLLMQuery(query, token, context, lang);
    }

    // 3. If both fail
    if (!result) {
      result = {
        text: `🤔 Yeh samajh nahi aaya.\n\nTry karo: "Aaj kitna bika?", "Ramesh ka balance?", "Low stock kya hai?"\n\n_I didn't understand that. Try the suggestion chips below!_`,
      };
    }

    const aiMsg = {
      id:   (Date.now() + 1).toString(),
      role: 'ai',
      text: result.text,
      time: new Date(),
    };
    setMessages(prev => [...prev, aiMsg]);
    setLoading(false);
    inputRef.current?.focus();
  }, [input, loading, token, context]);

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  }

  const timeStr = (d) => d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  return (
    <div style={S.page}>
      {/* Keyframe injection */}
      <style>{`
        @keyframes bounce {
          0%, 60%, 100% { transform: translateY(0); }
          30% { transform: translateY(-6px); }
        }
        @keyframes msg-in {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* ─── Header ─── */}
      <div style={S.header}>
        <div style={S.headerLeft}>
          <div style={S.headerAvatar}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
              <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2z"/>
              <path d="M9 12l2 2 4-4"/>
            </svg>
          </div>
          <div>
            <div style={S.headerTitle}>Bookyzy AI</div>
            <div style={S.headerSub}>
              <span style={S.onlineDot} />
              {loading ? 'Thinking...' : `Ready · ${lang.toUpperCase()}`}
            </div>
          </div>
        </div>
        <button style={S.clearBtn} onClick={() => setMessages([{
          id: 'welcome2', role: 'ai',
          text: '🙏 Chat clear hua! Phir se puchho.\n\n_Chat cleared. Ask me anything!_',
          time: new Date(),
        }])}>
          Clear
        </button>
      </div>

      {/* ─── Messages ─── */}
      <div style={S.messagesArea}>
        {messages.map(msg => (
          <div
            key={msg.id}
            style={{
              display: 'flex',
              flexDirection: msg.role === 'user' ? 'row-reverse' : 'row',
              alignItems: 'flex-end',
              gap: 8,
              marginBottom: 12,
              animation: 'msg-in 0.2s ease-out',
            }}
          >
            {msg.role === 'ai' && (
              <div style={S.aiAvatar}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
                  <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2z"/>
                  <path d="M9 12l2 2 4-4"/>
                </svg>
              </div>
            )}
            <div style={{ maxWidth: '78%' }}>
              <div style={msg.role === 'ai' ? S.aiBubble : S.userBubble}>
                <MessageText text={msg.text} />
              </div>
              <div style={{ ...S.msgTime, textAlign: msg.role === 'user' ? 'right' : 'left' }}>
                {timeStr(msg.time)}
              </div>
            </div>
          </div>
        ))}
        {loading && <TypingIndicator />}
        <div ref={messagesEndRef} />
      </div>

      {/* ─── Suggestion chips ─── */}
      {messages.length <= 2 && !loading && (
        <div style={S.suggestions}>
          {SUGGESTIONS.map(s => (
            <button
              key={s.query}
              style={S.chip}
              onClick={() => sendMessage(s.query)}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      {/* ─── Input area ─── */}
      <div style={S.inputArea}>
        <div style={S.inputRow}>
          <textarea
            ref={inputRef}
            style={S.input}
            placeholder="Kuch bhi puchho... (Ask anything)"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            disabled={loading}
          />

          {voiceSupported && (
            <button
              style={{ ...S.voiceBtn, ...(listening ? S.voiceBtnActive : {}) }}
              onClick={toggleListening}
              title="Voice input"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
                <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                <line x1="12" y1="19" x2="12" y2="23"/>
                <line x1="8" y1="23" x2="16" y2="23"/>
              </svg>
            </button>
          )}

          <button
            style={{ ...S.sendBtn, ...((!input.trim() || loading) ? S.sendBtnDisabled : {}) }}
            onClick={() => sendMessage()}
            disabled={!input.trim() || loading}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="22" y1="2" x2="11" y2="13"/>
              <polygon points="22 2 15 22 11 13 2 9 22 2"/>
            </svg>
          </button>
        </div>

        <div style={S.inputHint}>
          💡 Try: "Aaj kitna bika?", "Ramesh ka balance?", "Low stock kya hai?"
        </div>
      </div>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const S = {
  page: {
    display:       'flex',
    flexDirection: 'column',
    height:        '100dvh',
    background:    'hsl(240,15%,97%)',
    fontFamily:    'Outfit, Noto Sans Devanagari, sans-serif',
    overflow:      'hidden',
  },

  // Header
  header: {
    display:    'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding:    '14px 20px',
    background: 'linear-gradient(135deg, hsl(247,72%,32%), hsl(247,72%,44%))',
    flexShrink: 0,
    boxShadow:  '0 2px 12px rgba(0,0,0,0.15)',
  },
  headerLeft:   { display: 'flex', alignItems: 'center', gap: 12 },
  headerAvatar: {
    width: 44, height: 44, borderRadius: '50%',
    background: 'rgba(255,255,255,0.2)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
    border: '2px solid rgba(255,255,255,0.3)',
  },
  headerTitle: { color: 'white', fontSize: 16, fontWeight: 700 },
  headerSub: {
    color: 'rgba(255,255,255,0.8)', fontSize: 12,
    display: 'flex', alignItems: 'center', gap: 5, marginTop: 2,
  },
  onlineDot: {
    width: 7, height: 7, borderRadius: '50%',
    background: 'hsl(152,60%,60%)',
    boxShadow: '0 0 0 2px rgba(255,255,255,0.3)',
  },
  clearBtn: {
    padding: '6px 14px', border: 'none',
    background: 'rgba(255,255,255,0.15)',
    color: 'rgba(255,255,255,0.9)',
    borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: 'pointer',
  },

  // Messages
  messagesArea: {
    flex: 1,
    overflowY: 'auto',
    padding: '16px',
    display: 'flex',
    flexDirection: 'column',
  },
  aiAvatar: {
    width: 30, height: 30, borderRadius: '50%',
    background: 'linear-gradient(135deg, hsl(247,72%,38%), hsl(247,72%,52%))',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
    boxShadow: '0 2px 8px hsla(247,72%,38%,0.3)',
  },
  aiBubble: {
    background: 'white',
    border: '1px solid hsl(240,12%,90%)',
    borderRadius: '18px 18px 18px 4px',
    padding: '10px 14px',
    boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
    color: 'hsl(240,20%,12%)',
  },
  userBubble: {
    background: 'linear-gradient(135deg, hsl(247,72%,38%), hsl(247,72%,50%))',
    borderRadius: '18px 18px 4px 18px',
    padding: '10px 14px',
    boxShadow: '0 2px 8px hsla(247,72%,38%,0.25)',
    color: 'white',
  },
  msgTime: {
    fontSize: 10,
    color: 'hsl(240,10%,60%)',
    marginTop: 3,
    paddingLeft: 4, paddingRight: 4,
  },

  // Suggestions
  suggestions: {
    display: 'flex',
    gap: 8,
    padding: '8px 16px',
    overflowX: 'auto',
    flexShrink: 0,
    scrollbarWidth: 'none',
  },
  chip: {
    whiteSpace: 'nowrap',
    padding: '8px 14px',
    border: '1.5px solid hsl(247,72%,80%)',
    background: 'hsl(247,72%,97%)',
    color: 'hsl(247,72%,38%)',
    borderRadius: 20,
    fontSize: 13, fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.15s',
    fontFamily: 'inherit',
  },

  // Input
  inputArea: {
    flexShrink: 0,
    background: 'white',
    borderTop: '1px solid hsl(240,12%,90%)',
    padding: '12px 16px',
    paddingBottom: 'calc(12px + env(safe-area-inset-bottom))',
  },
  inputRow: {
    display: 'flex', gap: 8, alignItems: 'flex-end',
  },
  input: {
    flex: 1,
    border: '1.5px solid hsl(240,12%,88%)',
    borderRadius: 24,
    padding: '10px 16px',
    fontSize: 14,
    fontFamily: 'inherit',
    resize: 'none',
    outline: 'none',
    lineHeight: 1.5,
    maxHeight: 100,
    overflowY: 'auto',
    color: 'hsl(240,20%,12%)',
    background: 'hsl(240,15%,98%)',
  },
  voiceBtn: {
    width: 44, height: 44, borderRadius: '50%',
    border: '1.5px solid hsl(240,12%,88%)',
    background: 'white',
    color: 'hsl(240,10%,42%)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    cursor: 'pointer', flexShrink: 0,
  },
  voiceBtnActive: {
    background: 'hsl(0,72%,95%)',
    borderColor: 'hsl(0,72%,51%)',
    color: 'hsl(0,72%,51%)',
  },
  sendBtn: {
    width: 44, height: 44, borderRadius: '50%',
    border: 'none',
    background: 'linear-gradient(135deg, hsl(247,72%,38%), hsl(247,72%,52%))',
    color: 'white',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    cursor: 'pointer', flexShrink: 0,
    boxShadow: '0 4px 12px hsla(247,72%,38%,0.35)',
    transition: 'all 0.15s',
  },
  sendBtnDisabled: {
    background: 'hsl(240,10%,85%)',
    boxShadow: 'none',
    cursor: 'not-allowed',
  },
  inputHint: {
    fontSize: 11,
    color: 'hsl(240,10%,60%)',
    marginTop: 6,
    textAlign: 'center',
  },
};
