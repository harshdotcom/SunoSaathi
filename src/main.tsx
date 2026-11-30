import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QRCodeSVG } from 'qrcode.react';
import { Mic, Send, Check, Moon, Sun, Volume2, Download, Share2, Pencil, X, MessageCircle, Link, Square, Hand, RefreshCw, House } from 'lucide-react';
import { ref, onValue, onDisconnect, set, remove, push, query, orderByChild, limitToLast } from './localdb';
import { get, set as cacheSet } from 'idb-keyval';
import { call, configured, database, login } from './api';
import { replies, numberPattern } from '../shared/validation.mjs';
import { reviewDelivery } from '../shared/review.mjs';
import { Home } from './Home';
import { href, route } from './paths';
import './style.css';
type Message = {
  id: string;
  original: string;
  sentences: string[];
  kind: string;
  sequence: number;
  requiresConfirmation: boolean;
  language: string;
  parentId?: string;
};
const customer = route().startsWith('/join/');
const initialSid = customer ? route().split('/')[2] : sessionStorage.getItem('sunosaathi-session') || '';
const invite = new URLSearchParams(location.hash.slice(1)).get('invite');
const uid = () => crypto.randomUUID();
function readPending() {
  try {
    return JSON.parse(sessionStorage.getItem(`pending:${initialSid}`) || 'null');
  } catch {
    return null;
  }
}
function App() {
  const [dark, setDark] = useState(localStorage.getItem('sunosaathi-dark') === 'true');
  const [sid, setSid] = useState(initialSid);
  const [session, setSession] = useState<any>(null);
  const [language, setLanguage] = useState('en');
  const [joinUrl, setJoinUrl] = useState(sessionStorage.getItem('sunosaathi-invite') || '');
  const [messages, setMessages] = useState<Message[]>([]);
  const [online, setOnline] = useState(false);
  const [peer, setPeer] = useState(false);
  const [draft, setDraft] = useState(sessionStorage.getItem(`draft:${initialSid}`) || '');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [review, setReview] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  const [flowArmed, setFlowArmed] = useState(false);
  const [repeatDismissed, setRepeatDismissed] = useState('');
  const recognizer = useRef<any>(null);
  const availableVoices = useRef<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const refreshVoices = () => {
      availableVoices.current = speechSynthesis.getVoices();
    };
    refreshVoices();
    speechSynthesis.addEventListener('voiceschanged', refreshVoices);
    return () => speechSynthesis.removeEventListener('voiceschanged', refreshVoices);
  }, []);
  const delivery = useRef<{
    cancel: () => boolean;
  } | null>(null);
  const staffSendRef = useRef<(value: string, auto?: boolean) => Promise<void>>(async () => {});
  const revision = useRef(0);
  const pending = useRef<{
    id: string;
    text: string;
    action?: string;
    sourceId?: string;
  } | null>(readPending());
  const seen = useRef(new Set<string>());
  const hydrated = useRef(false);
  const everConnected = useRef(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const hi = customer && session?.language === 'hi';
  const t = (en: string, hindi: string) => hi ? hindi : en;
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('sunosaathi-dark', String(dark));
  }, [dark]);
  useEffect(() => {
    document.documentElement.lang = hi ? 'hi' : 'en';
  }, [hi]);
  useEffect(() => {
    if (sid) sessionStorage.setItem(`draft:${sid}`, draft);
  }, [sid, draft]);
  function speak(value: string, lang = session?.staffLanguage || language) {
    if (!('speechSynthesis' in window)) {
      setError('Speech playback is unavailable in this browser.');
      return;
    }
    const utterance = new SpeechSynthesisUtterance(value);
    utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    const voices = availableVoices.current.length ? availableVoices.current : speechSynthesis.getVoices();
    utterance.voice = voices.find(v => v.lang === utterance.lang) || voices.find(v => v.lang.startsWith(lang)) || null;
    utterance.onerror = () => setError('Tap Play again to hear the reply. Check the selected system voice.');
    speechSynthesis.speak(utterance);
  }
  useEffect(() => {
    if (!database || !sid) return;
    let cleanup: (() => void)[] = [],
      disposed = false,
      presencePath: any;
    setOnline(false);
    hydrated.current = false;
    seen.current.clear();
    get(`history:${sid}`).then(value => {
      if (!disposed && !hydrated.current && value?.expiresAt > Date.now()) {
        setMessages(value.messages);
        value.messages.forEach((m: Message) => seen.current.add(m.id));
      }
    }).catch(() => {});
    login().then(user => {
      if (disposed || !database) return;
      cleanup.push(onValue(ref(database, `sessions/${sid}`), snap => {
        const value = snap.val();
        if (!value) return;
        setSession(value);
        const other = customer ? value.staffUid : value.customerUid;
        setPeer(Boolean(other && Object.keys(value.presence?.[other] || {}).length));
      }, () => {
        if (!invite) setError('Session unavailable. Start a new conversation.');
      }));
      cleanup.push(onValue(query(ref(database, `sessions/${sid}/messages`), orderByChild('sequence'), limitToLast(20)), snap => {
        const value = Object.values(snap.val() || {}).sort((a: any, b: any) => a.sequence - b.sequence) as Message[];
        const fresh = value.filter(m => !seen.current.has(m.id));
        if (hydrated.current) fresh.forEach(m => {
          if (customer && ['staff', 'simpler'].includes(m.kind)) {
            setFlash(true);
            window.setTimeout(() => setFlash(false), 700);
            navigator.vibrate?.([160, 80, 160]);
          } else if (!customer && !['staff', 'simpler'].includes(m.kind)) speak(m.sentences.join(' '), m.language);
        });
        value.forEach(m => seen.current.add(m.id));
        hydrated.current = true;
        setMessages(value);
        cacheSet(`history:${sid}`, {
          messages: value,
          expiresAt: Date.now() + 86400000
        }).catch(() => {});
      }));
      cleanup.push(onValue(ref(database, '.info/connected'), async snap => {
        setOnline(snap.val() === true);
        if (snap.val() && database && !disposed) {
          presencePath = push(ref(database, `sessions/${sid}/presence/${user.uid}`));
          try {
            await onDisconnect(presencePath).remove();
            if (!disposed) await set(presencePath, true);
          } catch {/* Joining may still be pending. */}
        }
      }));
    }).catch(e => setError(e.message));
    return () => {
      disposed = true;
      cleanup.forEach(fn => fn());
      if (presencePath) void remove(presencePath).catch(() => {});
    };
  }, [sid, session?.customerUid]);
  useEffect(() => {
    bottom.current?.scrollIntoView({
      behavior: 'smooth'
    });
  }, [messages.length]);
  useEffect(() => () => {
    delivery.current?.cancel();
    recognizer.current?.abort();
  }, []);
  async function run(task: () => Promise<void>) {
    setError('');
    setBusy(true);
    try {
      await task();
    } catch (e: any) {
      setError(e.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }
  async function start() {
    await run(async () => {
      const value = await call('createSession', {
        language
      });
      const url = `${location.origin}${href('/join/')}${value.sid}#invite=${value.invite}`;
      setJoinUrl(url);
      setSid(value.sid);
      sessionStorage.setItem('sunosaathi-session', value.sid);
      sessionStorage.setItem('sunosaathi-invite', url);
    });
  }
  async function join(lang: string) {
    await run(async () => {
      const joined = await call('joinSession', {
        sid,
        invite,
        language: lang
      });
      setSession(joined.session);
      history.replaceState(null, '', location.pathname);
      setLanguage(lang);
    });
  }
  function cancelReview() {
    if (delivery.current && !delivery.current.cancel()) return;
    revision.current++;
    pending.current = null;
    sessionStorage.removeItem(`pending:${sid}`);
    setReview(null);
    setBusy(false);
    input.current?.focus();
  }
  async function staffSend(value: string, auto = false) {
    if (!value.trim() || busy || !online || session?.state !== 'active') return;
    setError('');
    setBusy(true);
    setStatus('Preparing message');
    const version = ++revision.current;
    const messageId = pending.current?.text === value ? pending.current.id : uid();
    pending.current = {
      id: messageId,
      text: value
    };
    sessionStorage.setItem(`pending:${sid}`, JSON.stringify(pending.current));
    delivery.current = reviewDelivery({
      delay: auto ? 3000 : 0,
      prepare: () => call('processMessage', {
        sid,
        id: messageId,
        text: value
      }),
      release: () => call('releaseMessage', {
        sid,
        id: messageId
      }),
      onReview: setReview,
      onPublishing: () => {
        setReview(null);
        setStatus('Sending');
      },
      onSuccess: () => {
        if (version !== revision.current) return;
        setDraft('');
        pending.current = null;
        sessionStorage.removeItem(`pending:${sid}`);
        setStatus('Sent ✓');
        setBusy(false);
        setReview(null);
      },
      onError: (error: Error) => {
        if (version !== revision.current) return;
        setError(error.message);
        setStatus('Draft saved');
        setBusy(false);
        setReview(null);
      }
    });
  }
  staffSendRef.current = staffSend;
  async function reply(action?: string) {
    await run(async () => {
      const original = action ? 'Quick reply' : draft;
      const existing = pending.current;
      const sameRequest = existing?.text === original && existing.action === action;
      const last = [...messages].reverse().find(message => ['staff', 'simpler'].includes(message.kind));
      const request = sameRequest ? existing : {
        id: uid(),
        text: original,
        action,
        sourceId: last?.id
      };
      pending.current = request;
      sessionStorage.setItem(`pending:${sid}`, JSON.stringify(request));
      await call('processMessage', {
        sid,
        id: request.id,
        text: original,
        ...(action ? {
          action
        } : {})
      });
      if (action === 'unclear' && request.sourceId) {
        await call('processMessage', {
          sid,
          id: `${request.id}-simple`,
          text: 'Simplify',
          action: 'simpler',
          sourceId: request.sourceId
        });
      }
      if (!action) setDraft('');
      pending.current = null;
      sessionStorage.removeItem(`pending:${sid}`);
    });
  }
  function mic() {
    if (listening) {
      recognizer.current?.stop();
      return;
    }
    const Recognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Recognition) {
      setError('Microphone dictation is unavailable. Use Wispr Flow or type your message.');
      return;
    }
    const recognition = new Recognition();
    recognizer.current = recognition;
    recognition.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
    recognition.interimResults = true;
    recognition.continuous = false;
    let started = 0,
      ended = 0,
      finalText = '',
      confidence = 1,
      hasConfidence = false,
      failed = false;
    recognition.onaudiostart = () => {
      started = performance.now();
    };
    recognition.onaudioend = () => {
      ended = performance.now();
    };
    recognition.onresult = (event: any) => {
      let transcript = '';
      finalText = '';
      for (const result of event.results) {
        transcript += result[0].transcript + ' ';
        if (result.isFinal) {
          finalText += result[0].transcript + ' ';
          if (Number.isFinite(result[0].confidence)) {
            hasConfidence = true;
            confidence = Math.min(confidence, result[0].confidence);
          }
        }
      }
      setDraft(transcript.trim());
    };
    recognition.onerror = () => {
      failed = true;
      setError('Not clear. Please speak again.');
    };
    recognition.onend = () => {
      setListening(false);
      if (failed) {
        setDraft('');
        return;
      }
      if (!finalText.trim() || started && (ended || performance.now()) - started < 1000 || hasConfidence && confidence < .6) {
        setDraft('');
        setError('Not clear. Please speak again.');
        return;
      }
      if (!started || !hasConfidence) {
        setError('Review the transcript, then tap Send.');
        return;
      }
      void staffSendRef.current(finalText.trim(), true);
    };
    setError('');
    setListening(true);
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    try {
      recognition.start();
    } catch {
      setListening(false);
      setError('Could not start the microphone. Please try again.');
    }
  }
  const connected = online && peer;
  if (connected) everConnected.current = true;
  const active = session?.state === 'active';
  const latestRepeat = [...messages].reverse().find(m => m.kind === 'repeat');
  const summaryInstructions = session?.summary?.sentences?.map((s: string, i: number) => `${i + 1}. ${s}`).join('\n') || '';
  const summaryText = session?.summary?.unconfirmed?.length ? `${t('Please confirm critical instructions with staff.', 'ज़रूरी निर्देशों की कर्मचारी से पुष्टि करें।')}\n\n${summaryInstructions}` : summaryInstructions;
  function download() {
    const url = URL.createObjectURL(new Blob([`SunoSaathi\n\n${summaryText}`], {
      type: 'text/plain;charset=utf-8'
    }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'SunoSaathi-summary.txt';
    a.click();
    URL.revokeObjectURL(url);
  }
  return <div className={`app ${customer ? 'customer' : ''} ${flash ? 'flash' : ''}`}>
    <header><a className="brand" href={href('/staff')}><span className="brand-icon"><MessageCircle size={25} /></span><span>SunoSaathi<small>{customer ? 'आपकी बात, आपका साथ' : 'A clearer conversation'}</small></span></a><div className="header-actions">{!customer && <a className="home-link" href={href('/')}><House />Home</a>}<span className="role">{customer ? 'Customer' : 'Staff desk'}</span><button className="icon-button" onClick={() => setDark(!dark)} aria-label="Toggle dark mode">{dark ? <Sun /> : <Moon />}</button></div></header>
    <main>
      <div className="intro"><div><p className="eyebrow">{customer ? t('YOUR CONVERSATION', 'आपकी बातचीत') : 'CONVERSATION DESK'}</p><h1>{customer ? t('Read. Reply. Be understood.', 'पढ़ें। जवाब दें। बात करें।') : 'Every conversation matters.'}</h1><p>{customer ? t('Choose your words. We will speak for you.', 'अपना जवाब लिखें। हम बोलकर बताएँगे।') : 'Speak naturally. Give your customer time to read and reply.'}</p></div>{sid && <span className={`connection ${connected ? 'connected' : ''}`}><span />{connected ? t('Connected', 'जुड़े हैं') : online && !everConnected.current ? t('Waiting for connection', 'जुड़ने का इंतज़ार') : t('Reconnecting...', 'फिर जुड़ रहे हैं...')}</span>}</div>
      {!configured && <div className="notice"><strong>Connect Firebase to start live conversations.</strong><p>This build needs the Firebase settings in .env and deployed Cloud Functions. The project README contains the setup steps.</p></div>}
      {error && <div role="alert" className="error">{error}<button aria-label="Dismiss message" onClick={() => setError('')}><X size={18} /></button></div>}
      {!customer && !sid && <section className="setup panel"><div className="setup-symbol"><Hand size={42} /></div><h2>Welcome to your conversation desk</h2><p>Start a private session, then invite your customer with a QR code.</p><label>Staff reply language<select value={language} onChange={e => setLanguage(e.target.value)}><option value="en">English · en-IN</option><option value="hi">हिन्दी · hi-IN</option></select></label><div className="actions"><button className="secondary" onClick={() => speak(language === 'hi' ? 'नमस्ते, आपकी बात सुनाई देगी।' : 'Hello. Customer replies will be spoken here.', language)}><Volume2 />Test voice</button><button disabled={!configured || busy} onClick={start}><Link />Start conversation</button></div></section>}
      {customer && !session?.customerUid && <section className="setup panel"><h2>Choose your reading language</h2><p>अपनी पढ़ने की भाषा चुनें</p><div className="language-choices"><button disabled={busy || !configured} onClick={() => join('hi')}>हिन्दी <span>Hindi</span></button><button disabled={busy || !configured} onClick={() => join('en')}>English <span>अंग्रेज़ी</span></button></div></section>}
      {sid && (!customer || session?.customerUid) && <div className="workspace">
        {!customer && <aside><section className="panel pairing"><p className="eyebrow">INVITE YOUR CUSTOMER</p>{!session?.customerUid && joinUrl ? <><div className="qr"><QRCodeSVG value={joinUrl} size={190} level="M" /></div><h2>Ask the customer to scan this code.</h2><button className="secondary" onClick={() => navigator.clipboard.writeText(joinUrl).then(() => setStatus('Join link copied')).catch(() => setError('Could not copy link.'))}><Link />Copy join link</button></> : <><div className="paired"><Check size={36} /></div><h2>Customer joined</h2><p>Reading in {session?.language === 'hi' ? 'हिन्दी' : 'English'}</p></>}<label>Microphone language<select value={language} onChange={e => setLanguage(e.target.value)}><option value="en">English / Hinglish · en-IN</option><option value="hi">Hindi / Hinglish · hi-IN</option></select></label><button className="secondary" onClick={() => speak(session?.staffLanguage === 'hi' ? 'आवाज़ चालू है।' : 'Voice playback is ready.')}><Volume2 />Test voice</button></section><p className="aside-note">Use your Flow shortcut in the message field. Select Hinglish in Wispr Flow for mixed speech.</p></aside>}
        <section className="panel conversation"><div className="conversation-top"><h2>{t('Conversation', 'बातचीत')}</h2><span>{customer ? t('Large text is on', 'बड़े अक्षर चालू हैं') : 'Private session'}</span></div>
          {!customer && latestRepeat && latestRepeat.id !== repeatDismissed && <div className="repeat" role="status">Customer asked you to repeat. Speak slowly.<button aria-label="Dismiss repeat request" onClick={() => setRepeatDismissed(latestRepeat.id)}><X size={18} /></button></div>}
          <div className="messages" aria-live="polite" aria-relevant="additions">{!messages.length && <div className="empty"><MessageCircle size={42} /><h3>{t('Ready when you are', 'बातचीत के लिए तैयार')}</h3><p>{customer ? t('The staff message will appear here.', 'कर्मचारी की बात यहाँ दिखेगी।') : 'Once connected, speak or type your first message.'}</p></div>}
            {messages.map(m => <article className={`message ${['staff', 'simpler'].includes(m.kind) ? 'staff-message' : 'reply-message'}`} key={m.id}><div className="message-label">{['staff', 'simpler'].includes(m.kind) ? t('Staff', 'कर्मचारी') : customer ? t('Your reply', 'जवाब') : 'Customer reply'}{m.kind === 'simpler' && ' · ' + t('Simpler words', 'आसान शब्द')}</div><div className="message-text">{m.sentences.map((s, i) => <p key={i}>{s.split(new RegExp(`(${numberPattern.source})`, numberPattern.flags)).map((part, j) => /[0-9०-९]/.test(part) ? <strong key={j}>{part}</strong> : part)}</p>)}</div>{['staff', 'simpler'].includes(m.kind) && <p className="original"><span>{t('Original', 'मूल बात')}</span> {m.original}</p>}{m.requiresConfirmation && <div className="confirmation">{session?.confirmations?.[m.id] ? <span><Check size={18} />{t('Confirmed', 'पुष्टि हो गई')}</span> : customer ? <><p>{t('Please confirm with staff', 'कर्मचारी से पुष्टि करें')}</p><button className="secondary" disabled={busy || !online} onClick={() => run(async () => {
                    await call('confirmMessage', {
                      sid,
                      id: m.id
                    });
                  })}><Check />{t('Confirmed', 'पुष्टि की')}</button></> : <span>Waiting for customer confirmation</span>}</div>}{!customer && !['staff', 'simpler'].includes(m.kind) && <button className="play" onClick={() => speak(m.sentences.join(' '))}><Volume2 size={18} />Play again</button>}</article>)}<div ref={bottom} /></div>
          {active && <div className="composer">{customer && <div className="quick-replies">{Object.entries(replies).map(([code, labels]) => <button className="secondary" disabled={busy || !online} key={code} onClick={() => reply(code)}><Hand size={18} />{labels[hi ? 1 : 0]}</button>)}</div>}{!customer && <div className="compose-heading"><label htmlFor="draft">{listening ? 'Listening…' : 'Your message'}</label><button className="text-button" disabled={busy || !session?.customerUid} onClick={() => {
                setFlowArmed(true);
                input.current?.focus();
              }}>Dictate with Flow</button></div>}<textarea aria-label={t('Your reply or message', 'अपना जवाब लिखें')} id="draft" ref={input} value={draft} disabled={busy && review === null} maxLength={3000} placeholder={customer ? t('Type a few words…', 'कुछ शब्द लिखें…') : 'Speak with Flow, use the microphone, or type here…'} onChange={e => {
              const value = e.target.value;
              setDraft(value);
              if (review !== null) cancelReview();
              if (flowArmed && value.trim()) {
                setFlowArmed(false);
                void staffSend(value, true);
              }
            }} /><div className="compose-actions"><span role="status">{review !== null ? `Review · sends in ${review}s` : busy ? t('Working…', 'काम हो रहा है…') : status || t('Take your time', 'आराम से जवाब दें')}</span><div>{review !== null && <button className="secondary" onClick={cancelReview}><Pencil />Edit</button>}{!customer && <button className={`secondary ${listening ? 'recording' : ''}`} disabled={busy || !online || !session?.customerUid} onClick={mic}>{listening ? <Square /> : <Mic />}{listening ? 'Stop' : 'Microphone'}</button>}<button disabled={!draft.trim() || busy || listening || !online || !session?.customerUid} onClick={() => customer ? reply() : staffSend(draft)}><Send />{t('Send', 'भेजें')}</button></div></div></div>}
          {session?.summary && <div className="summary"><h2>{t('Your summary', 'आपका सारांश')}</h2>{session.summary.unconfirmed?.length > 0 && <p className="repeat">{t('Please confirm critical instructions with staff.', 'ज़रूरी निर्देशों की कर्मचारी से पुष्टि करें।')}</p>}<ol>{session.summary.sentences.map((s: string, i: number) => <li key={i}>{s}</li>)}</ol><div className="actions"><button onClick={download}><Download />{t('Download', 'डाउनलोड')}</button><button className="secondary" onClick={() => {
                if (navigator.share) navigator.share({
                  title: 'SunoSaathi',
                  text: summaryText
                }).catch(e => {
                  if (e.name !== 'AbortError') setError(e.message);
                });else window.open(`https://wa.me/?text=${encodeURIComponent(summaryText)}`, '_blank', 'noopener');
              }}><Share2 />WhatsApp</button></div></div>}
        </section>
      </div>}
      {sid && session && <footer><span>{t('One conversation. More understanding.', 'बातचीत से बढ़ती समझ।')}</span><div>{session.state !== 'ended' && <button className="secondary" disabled={busy || !online || listening || review !== null} onClick={() => run(async () => {
            await call('endSession', {
              sid
            });
          })}><Check />{t('End and save summary', 'समाप्त करें और सारांश सहेजें')}</button>}{!customer && session.state === 'ended' && <button onClick={() => {
            sessionStorage.removeItem('sunosaathi-session');
            sessionStorage.removeItem('sunosaathi-invite');
            location.assign(href('/staff'));
          }}><RefreshCw />New conversation</button>}</div></footer>}
    </main>
  </div>;
}
createRoot(document.getElementById('root')!).render(route() === '/' ? <Home /> : <App />);
