import React, { useEffect } from 'react';
import { href } from './paths';
import { MessageCircle, Mic, Hand, Check, Download, QrCode, ShieldCheck, Clock, Pill, Landmark, Stethoscope, Store, Smartphone, Monitor } from 'lucide-react';

const steps = [
  { icon: Mic, title: 'Staff speak or type', text: 'The message is rewritten into short sentences (8 words or fewer) in the customer’s language, Hindi or English. Staff get 3 seconds to edit or cancel before it is sent.' },
  { icon: QrCode, title: 'Customer scans a QR code', text: 'They read large text on their own phone. No app, no sign-up. They reply with one-tap answers or a few typed words.' },
  { icon: Hand, title: 'Staff hear the reply', text: 'The customer’s reply is turned into a polite full sentence and spoken aloud at the desk.' },
  { icon: Download, title: 'Both leave with a summary', text: 'At the end the customer gets the staff’s instructions as a list to download or share on WhatsApp.' }
];
const benefits = [
  { icon: Check, title: 'Numbers are never changed', text: 'Amounts, doses, dates and times are checked against what the staff said. A message that alters one is blocked, not sent.' },
  { icon: ShieldCheck, title: 'Critical details are confirmed', text: 'Any message with money, a dose, a date or a time asks the customer to confirm it. The summary flags what was not confirmed.' },
  { icon: Hand, title: 'Customers can ask for help in one tap', text: 'Yes, No, Please repeat, Speak slowly, How much?, I do not understand. The last one sends the staff message again in simpler words.' },
  { icon: Clock, title: 'Private and short-lived', text: 'Only text is stored, never audio. Sessions are deleted after 24 hours.' }
];
const places = [
  { icon: Stethoscope, title: 'Clinics and pharmacies', text: 'Explain doses, timings and follow-up visits without writing everything by hand.' },
  { icon: Landmark, title: 'Banks and government desks', text: 'Make forms, amounts, deadlines and documents clear at the counter.' },
  { icon: Store, title: 'Shops and service counters', text: 'Prices, delivery dates and warranty terms, read at the customer’s own pace.' },
  { icon: Pill, title: 'Anywhere details matter', text: 'Wherever a wrong number or date causes a real problem.' }
];
const needs = [
  { icon: Monitor, title: 'Staff computer', text: 'A modern browser. Speak with Wispr Flow (set to Hinglish for mixed speech) or the built-in microphone, or just type. Replies are spoken through the speakers.' },
  { icon: Smartphone, title: 'Customer phone', text: 'Only the normal camera app. Scan the QR code, choose Hindi or English, and read. No app, no account.' }
];
const faqs = [
  ['Does the customer need to install anything?', 'No. They scan the QR code and the conversation opens in their phone’s browser.'],
  ['What if the message is unclear or too long?', 'Messages are split into sentences of 8 words or fewer. If the customer taps “I do not understand”, the last staff message is sent again in simpler words (5 words or fewer).'],
  ['Can staff stop a wrong message?', 'Yes. After speaking, staff have 3 seconds to press Edit or cancel before anything reaches the customer.'],
  ['Is audio recorded?', 'No. SunoSaathi stores text only, and deletes the session after 24 hours. Browser speech recognition, if used, may send audio to the browser’s provider.'],
  ['Does it replace an interpreter?', 'No. Where a qualified interpreter is legally or medically required, use one.']
];

export function Home() {
  useEffect(() => {
    document.documentElement.classList.toggle('dark', localStorage.getItem('sunosaathi-dark') === 'true');
  }, []);
  return <div className="app home">
    <header><a className="brand" href={href('/')}><span className="brand-icon"><MessageCircle size={25} /></span><span>SunoSaathi<small>A clearer conversation</small></span></a><nav className="home-nav"><a href="#how">How it works</a><a href="#faq">FAQ</a><a className="home-cta small" href={href('/staff')}>Open staff desk</a></nav></header>
    <main>
      <section className="home-hero">
        <p className="eyebrow">FOR COUNTERS, CLINICS AND SERVICE DESKS</p>
        <h1>Talk with Deaf and hard-of-hearing customers, without an interpreter.</h1>
        <p>Staff speak normally. The customer reads short, clear sentences on their own phone and replies in a tap. Nothing important gets lost on the way.</p>
        <div className="actions home-actions"><a className="home-cta" href={href('/staff')}><MessageCircle />Start a conversation</a></div>
      </section>
      <section>
        <h2 className="home-heading" id="how">How it works</h2>
        <ol className="home-grid steps">{steps.map(({ icon: Icon, title, text }, i) => <li className="panel" key={title}><span className="home-icon"><Icon /></span><p className="eyebrow">STEP {i + 1}</p><h3>{title}</h3><p>{text}</p></li>)}</ol>
      </section>
      <section className="home-example">
        <h2 className="home-heading">An example</h2>
        <div className="home-chat">
          <div className="panel"><p className="eyebrow">STAFF SAYS</p><p>Take two tablets after food, come back tomorrow at 9 am, and pay ₹250 at the counter.</p></div>
          <div className="panel"><p className="eyebrow">CUSTOMER READS</p><p>Take <strong>2</strong> tablets after food.</p><p>Come back tomorrow at <strong>9 am</strong>.</p><p>Pay <strong>₹250</strong> at the counter.</p><p className="home-check"><Check size={16} />Asks the customer to confirm: contains a dose, a time and an amount.</p></div>
          <div className="panel"><p className="eyebrow">CUSTOMER TAPS</p><p>“How much?”</p><p className="home-muted">Staff hear: “How much?”</p></div>
        </div>
        <p className="home-note">Illustration only. Wording depends on the language model in use, and every number is checked before it is sent.</p>
      </section>
      <section>
        <h2 className="home-heading">Where it helps</h2>
        <ul className="home-grid">{places.map(({ icon: Icon, title, text }) => <li className="panel" key={title}><span className="home-icon"><Icon /></span><h3>{title}</h3><p>{text}</p></li>)}</ul>
      </section>
      <section>
        <h2 className="home-heading">Why it helps</h2>
        <ul className="home-grid">{benefits.map(({ icon: Icon, title, text }) => <li className="panel" key={title}><span className="home-icon"><Icon /></span><h3>{title}</h3><p>{text}</p></li>)}</ul>
      </section>
      <section>
        <h2 className="home-heading">What you need</h2>
        <ul className="home-grid">{needs.map(({ icon: Icon, title, text }) => <li className="panel" key={title}><span className="home-icon"><Icon /></span><h3>{title}</h3><p>{text}</p></li>)}</ul>
      </section>
      <section>
        <h2 className="home-heading" id="faq">Questions</h2>
        <div className="home-faq">{faqs.map(([q, a]) => <details className="panel" key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </section>
      <section className="panel home-closing">
        <h2>Ready to try it?</h2>
        <p>Start a private session and invite your first customer in under a minute.</p>
        <a className="home-cta" href={href('/staff')}><MessageCircle />Start a conversation</a>
      </section>
      <p className="home-note">SunoSaathi supports the conversation. It does not replace a qualified interpreter where one is legally or medically required.</p>
    </main>
  </div>;
}
