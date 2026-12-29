'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import Icon from './Icon';

const STORAGE_KEY = 'bardasht_support_chat';

function loadStored() {
  if (typeof window === 'undefined') return null;
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch { return null; }
}

// آدرس‌های داخل پیام را به لینک قابل کلیک تبدیل می‌کند.
// عمداً بدون dangerouslySetInnerHTML نوشته شده: متن کاربر یا مدیر هرگز به‌عنوان
// HTML اجرا نمی‌شود. هر تکهٔ متن به‌صورت رشتهٔ ساده رندر می‌شود و فقط بخشی که
// واقعاً یک نشانی معتبر است در <a> می‌نشیند.
const URL_RE = /((?:https?:\/\/)?(?:www\.)?bardashtt\.(?:com|ir)(?:\/[^\s،,؛;)]*)?)/g;

function linkify(text) {
  const value = String(text || '');
  const parts = [];
  let last = 0;
  let match;
  URL_RE.lastIndex = 0;
  while ((match = URL_RE.exec(value)) !== null) {
    if (match.index > last) parts.push(value.slice(last, match.index));
    const raw = match[1].replace(/[.,؛،]+$/, '');
    const href = /^https?:\/\//.test(raw) ? raw : `https://${raw}`;
    parts.push(
      <a key={`${match.index}-${raw}`} href={href} target="_blank" rel="noopener noreferrer" className="chat-msg__link">
        {raw.replace(/^https?:\/\/(www\.)?/, '')}
      </a>,
    );
    last = match.index + raw.length;
  }
  if (last < value.length) parts.push(value.slice(last));
  return parts.length ? parts : value;
}

export default function SupportChat({ isOpen, onClose }) {
  // پنل، نوار سایت (ClientChrome) را ندارد؛ پس خودِ چت باید رویداد باز شدن را
  // بشنود، وگرنه دکمهٔ «پشتیبانی آنلاین» در پنل هیچ کاری نمی‌کرد.
  const [selfOpen, setSelfOpen] = useState(false);
  const open = Boolean(isOpen || selfOpen);
  useEffect(() => {
    const handler = () => setSelfOpen(true);
    window.addEventListener('bardasht:open-chat', handler);
    return () => window.removeEventListener('bardasht:open-chat', handler);
  }, []);
  const close = () => { setSelfOpen(false); onClose?.(); };

  const [step, setStep] = useState('name'); // 'name' | 'chat'
  const [userName, setUserName] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [conversationId, setConversationId] = useState(null);
  // رازِ گفت‌وگو؛ بدون آن، شناسهٔ گفت‌وگو به‌تنهایی اجازهٔ خواندن پیام‌ها را نمی‌دهد.
  const [visitorToken, setVisitorToken] = useState('');
  const [messages, setMessages] = useState([]);
  const [inputVal, setInputVal] = useState('');
  const [sending, setSending] = useState(false);
  const msgsRef = useRef(null);
  const nameRef = useRef(null);
  const inputRef = useRef(null);
  const lastAtRef = useRef(null);
  const convIdRef = useRef(null);
  const tokenRef = useRef('');

  convIdRef.current = conversationId;
  tokenRef.current = visitorToken;

  // بازیابی گفتگوی قبلی از localStorage
  useEffect(() => {
    const stored = loadStored();
    // گفت‌وگوهای ذخیره‌شده از نسخهٔ قدیمی (قبل از افزودن visitorToken) دیگر
    // قابل خواندن نیستند و هر بار ۴۰۴ می‌گیرند؛ پاک‌شان می‌کنیم تا کاربر از
    // فرم نام شروع کند.
    if (stored?.conversationId && stored.visitorToken) {
      setUserName(stored.name || '');
      setUserPhone(stored.phone || '');
      setConversationId(stored.conversationId);
      setVisitorToken(stored.visitorToken);
      setStep('chat');
    } else if (stored) {
      try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    }
  }, []);

  useEffect(() => {
    if (open && step === 'name') setTimeout(() => nameRef.current?.focus(), 100);
    if (open && step === 'chat') setTimeout(() => inputRef.current?.focus(), 100);
  }, [open, step]);

  useEffect(() => {
    if (msgsRef.current) msgsRef.current.scrollTop = msgsRef.current.scrollHeight;
  }, [messages]);

  const poll = useCallback(async () => {
    const id = convIdRef.current;
    if (!id) return;
    try {
      const url = `/api/support-chat?conversationId=${encodeURIComponent(id)}&visitorToken=${encodeURIComponent(tokenRef.current || '')}${lastAtRef.current ? `&after=${encodeURIComponent(lastAtRef.current)}` : ''}`;
      const res = await fetch(url);
      if (res.status === 404) {
        // گفت‌وگوی ذخیره‌شده دیگر معتبر نیست (حذف شده یا توکنش نمی‌خواند)؛
        // به‌جای درخواست‌های بی‌پایان ۴۰۴، چت را به شروع تازه برمی‌گردانیم.
        try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
        lastAtRef.current = null;
        setMessages([]);
        setConversationId(null);
        setVisitorToken('');
        setStep('name');
        return;
      }
      const data = await res.json();
      if (data.ok && data.messages?.length) {
        setMessages((prev) => {
          const seen = new Set(prev.map((m) => m.id).filter(Boolean));
          const incoming = data.messages.filter((m) => !seen.has(m.id));
          return incoming.length ? [...prev, ...incoming] : prev;
        });
        lastAtRef.current = data.messages[data.messages.length - 1].createdAt;
      }
    } catch { /* silent */ }
  }, []);

  // polling برای پاسخ‌های پشتیبانی
  useEffect(() => {
    if (step !== 'chat' || !conversationId) return;
    poll();
    const t = setInterval(poll, 4000);
    return () => clearInterval(t);
  }, [step, conversationId, poll]);

  function startChat() {
    if (!userName.trim()) { nameRef.current?.focus(); return; }
    setStep('chat');
    setMessages([{
      id: 'welcome',
      role: 'bot',
      body: `سلام ${userName.trim()} عزیز، خوش آمدید. پیامتون رو بنویسید؛ پشتیبانی همین‌جا پاسخ می‌ده.`,
      suggestions: ['دوره‌های حضوری چه‌هایی هستند؟', 'شهریه دوره‌ها چقدر است؟', 'آدرس شعبه‌ها کجاست؟'],
    }]);
  }

  async function sendMsg(text) {
    const msg = String(typeof text === 'string' ? text : inputVal).trim();
    if (!msg || sending) return;
    setInputVal('');
    setSending(true);
    const localId = `local-${Date.now()}`;
    setMessages((prev) => [...prev, { id: localId, role: 'visitor', body: msg }]);
    try {
      const res = await fetch('/api/support-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId, visitorToken, name: userName, phone: userPhone, message: msg }),
      });
      const data = await res.json();
      if (data.ok && data.conversationId) {
        if (data.conversationId !== conversationId || data.visitorToken !== visitorToken) {
          setConversationId(data.conversationId);
          setVisitorToken(data.visitorToken || '');
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({ conversationId: data.conversationId, visitorToken: data.visitorToken || '', name: userName, phone: userPhone }));
          } catch { /* ignore */ }
        }
        // پاسخ خودکار همان لحظه نمایش داده می‌شود؛ polling بعدی آن را تکراری نمی‌آورد.
        if (data.autoReply?.id) {
          setMessages((prev) => prev.some((m) => m.id === data.autoReply.id) ? prev : [...prev, data.autoReply]);
          lastAtRef.current = data.autoReply.createdAt;
        }
      }
    } catch { /* silent */ }
    setSending(false);
  }

  const lastMsg = messages[messages.length - 1];
  const lastBot = lastMsg && lastMsg.role === 'bot' ? lastMsg : null;

  return (
    <div className={`support-chat-box${open ? ' open' : ''}`}>
      <div className="support-chat-head">
        <div className="av"><Icon name="clapperboard" size={20} /></div>
        <div>
          <h4>پاسخ‌گوی ۲۴ ساعته</h4>
          <p>● پاسخ‌گویی خودکار، شبانه‌روز</p>
        </div>
        <button className="close-btn" onClick={close} aria-label="بستن"><Icon name="close" size={20} /></button>
      </div>

      {step === 'name' ? (
        <>
          <div className="support-chat-msgs" style={{ minHeight: 80 }}>
            <div className="chat-msg chat-msg--bot">سلام! لطفاً اسم و شماره موبایلتون رو بنویسید.</div>
            <div className="chat-msg chat-msg--bot">هر ساعت از شبانه‌روز که پیام بدهید، همین‌جا پاسخ می‌گیرید. پیام‌تان برای همکاران ما هم ثبت می‌شود تا اگر نیاز به بررسی بیشتری داشت، خودشان پاسخ بدهند.</div>
          </div>
          <div className="support-name-form">
            <input ref={nameRef} type="text" placeholder="نام شما" value={userName} onChange={e => setUserName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && startChat()} />
            <input type="tel" placeholder="شماره موبایل (اختیاری)" dir="ltr" style={{ textAlign: 'center' }}
              value={userPhone} onChange={e => setUserPhone(e.target.value)} />
            <button onClick={startChat}>شروع گفتگو ←</button>
          </div>
        </>
      ) : (
        <>
          <div className="support-chat-msgs" ref={msgsRef}>
            {messages.map((m, i) => (
              <div key={m.id || i} className={`chat-msg chat-msg--${m.role === 'visitor' ? 'user' : m.role === 'bot' ? 'auto' : 'bot'}`}>
                {m.role === 'bot' ? <span className="chat-msg__tag">پاسخ‌گوی خودکار</span> : null}
                {linkify(m.body)}
              </div>
            ))}
            {/* گزینه‌های پیشنهادی فقط زیر آخرین پاسخ می‌آیند؛ اگر زیر همه
                بمانند، گفتگو شلوغ می‌شود و کاربر نمی‌داند کدام تازه است. */}
            {lastBot?.suggestions?.length ? (
              <div className="chat-suggest">
                {lastBot.suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="chat-suggest__chip"
                    disabled={sending}
                    onClick={() => sendMsg(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <div className="support-chat-foot">
            <input ref={inputRef} type="text" placeholder="پیام بنویسید..." value={inputVal}
              onChange={e => setInputVal(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && sendMsg()} />
            <button onClick={sendMsg} disabled={sending} aria-label="ارسال"><Icon name="arrowUp" size={20} /></button>
          </div>
          <div className="support-phone-note">پاسخ خودکار فوری است؛ پاسخ همکاران هم همین‌جا نمایش داده می‌شود</div>
        </>
      )}
    </div>
  );
}
