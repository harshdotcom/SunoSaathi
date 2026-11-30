import React from 'react';
import { AbsoluteFill, Audio, Sequence, OffthreadVideo, staticFile, useCurrentFrame, interpolate, spring, useVideoConfig } from 'remotion';
import timeline from '../public/timeline.json';
import narration from '../public/narration.json';

export const FPS = 30;
const f = (ms: number) => Math.round((ms * FPS) / 1000);
const INTRO = 170, OUTRO = 240, FADE = 10;
const endMs = timeline.marks[timeline.marks.length - 1].t - 150;     // video ends right after the last mark
const splitMs = timeline.customerStart, staffStart = timeline.staffStart;
const sceneB = f(splitMs - staffStart), sceneC = f(endMs - splitMs);
export const totalFrames = INTRO + sceneB + sceneC + OUTRO;

/** Absolute start frame of a narration line: its step's mark (or the intro/outro) plus its delay. */
const lineFrame = (at: string, delay: number) => {
  if (at === 'intro') return f(delay);
  if (at === 'outro') return INTRO + sceneB + sceneC + f(delay);
  const t = timeline.marks.find(m => m.label === at)!.t + delay;
  return t < splitMs ? INTRO + f(t - staffStart) : INTRO + sceneB + f(t - splitMs);
};
const Voiceover: React.FC = () => <>{narration.map(l => <Sequence key={l.id} from={lineFrame(l.at, l.delay)}><Audio src={staticFile(`audio/${l.id}.mp3`)} volume={l.voice === 'desk' ? 0.9 : 1} /></Sequence>)}</>;

const GREEN = '#116d63', DARK = '#0c2f2a', GOLD = '#d29323';
const font = "'Segoe UI','Noto Sans',Arial,sans-serif";

// Captions are keyed to the recording timeline (ms since the staff browser opened).
const at = (label: string) => timeline.marks.find(m => m.label === label)!.t;
const captions: { t: number; text: string }[] = [
  { t: 0, text: 'Meet SunoSaathi — a conversation desk for counters, clinics and service desks' },
  { t: at('desk'), text: 'Staff start a private session' },
  { t: at('qr'), text: 'A QR code invites the customer — no app, no sign-up' },
  { t: at('scan'), text: 'The customer scans it with the phone camera and picks a language' },
  { t: at('joined') + 200, text: 'Paired. The desk shows “Customer joined”' },
  { t: at('speak'), text: 'Staff just speak (dictated with Wispr Flow) — and get 3 seconds to edit or cancel' },
  { t: at('sent'), text: 'Split into short sentences. Numbers stay exactly as spoken' },
  { t: at('confirm'), text: 'Money, doses and times need the customer to confirm' },
  { t: at('reply'), text: 'The customer replies in one tap — staff hear it spoken aloud' },
  { t: at('repeat'), text: '“Please repeat” alerts staff to slow down' },
  { t: at('summary'), text: 'Both leave with a summary to download or share on WhatsApp' }
];

const Fade: React.FC<{ frames: number; children: React.ReactNode }> = ({ frames, children }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, FADE, frames - FADE, frames], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>;
};
const Background: React.FC = () => <AbsoluteFill style={{ background: `radial-gradient(1200px 800px at 15% 10%, #1b7f73 0%, ${GREEN} 40%, ${DARK} 100%)` }} />;
const Label: React.FC<{ text: string; style?: React.CSSProperties }> = ({ text, style }) => <div style={{ position: 'absolute', fontFamily: font, fontSize: 22, letterSpacing: 3, fontWeight: 700, color: '#bfe8dc', ...style }}>{text}</div>;

const Caption: React.FC<{ offsetMs: number }> = ({ offsetMs }) => {
  const frame = useCurrentFrame();
  const nowMs = offsetMs + (frame / FPS) * 1000;
  let idx = 0;
  captions.forEach((c, i) => { if (c.t <= nowMs) idx = i; });
  const startMs = Math.max(captions[idx].t, offsetMs);
  const age = (nowMs - startMs) / 1000;
  const opacity = interpolate(age, [0, 0.35], [0, 1], { extrapolateRight: 'clamp' });
  const y = interpolate(age, [0, 0.35], [18, 0], { extrapolateRight: 'clamp' });
  return <div key={idx} style={{ position: 'absolute', left: 120, right: 120, bottom: 52, display: 'flex', justifyContent: 'center', opacity, transform: `translateY(${y}px)` }}>
    <div style={{ fontFamily: font, fontSize: 40, fontWeight: 650, color: '#fff', textAlign: 'center', padding: '20px 38px', borderRadius: 22, background: '#071d19dd', border: '1px solid #ffffff22', lineHeight: 1.3 }}>{captions[idx].text}</div>
  </div>;
};

const BrowserFrame: React.FC<{ scale: number; left: number; top: number; startFrom: number }> = ({ scale, left, top, startFrom }) => <div style={{ position: 'absolute', left, top, width: 1280 * scale, height: 720 * scale, borderRadius: 18, overflow: 'hidden', boxShadow: '0 30px 80px #0008', border: '3px solid #ffffff30', background: '#fff' }}>
  <OffthreadVideo src={staticFile('staff.webm')} startFrom={startFrom} muted style={{ width: 1280 * scale, height: 720 * scale }} />
</div>;

const Phone: React.FC<{ left: number; top: number; height: number }> = ({ left, top, height }) => {
  const width = Math.round(height * 390 / 844);
  return <div style={{ position: 'absolute', left, top, width: width + 28, height: height + 28, borderRadius: 54, background: '#0a0f0e', padding: 14, boxShadow: '0 30px 80px #000a, 0 0 0 3px #ffffff25' }}>
    <div style={{ width, height, borderRadius: 40, overflow: 'hidden', background: '#f1f6f5' }}>
      <OffthreadVideo src={staticFile('customer.webm')} startFrom={0} muted style={{ width, height }} />
    </div>
  </div>;
};

const Card: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 18 } });
  return <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', fontFamily: font, color: '#fff', transform: `scale(${0.94 + 0.06 * s})`, opacity: s }}>{children}</AbsoluteFill>;
};
const Logo: React.FC = () => <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
  <div style={{ width: 120, height: 120, borderRadius: 36, background: '#fff', display: 'grid', placeItems: 'center' }}>
    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke={GREEN} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" /></svg>
  </div>
  <div style={{ fontSize: 112, fontWeight: 800, letterSpacing: -4 }}>SunoSaathi</div>
</div>;

const Intro: React.FC = () => <Card>
  <Logo />
  <div style={{ marginTop: 44, fontSize: 52, fontWeight: 600, textAlign: 'center', maxWidth: 1300, lineHeight: 1.25 }}>Clear conversations with Deaf and hard-of-hearing customers — without an interpreter</div>
  <div style={{ marginTop: 30, fontSize: 32, color: '#bfe8dc', letterSpacing: 2 }}>आपकी बात, आपका साथ</div>
</Card>;

const Outro: React.FC = () => {
  const points = ['Numbers, doses and dates are never changed', 'Critical details are confirmed by the customer', 'No app for the customer — just a QR code', 'Text only, deleted after 24 hours'];
  return <Card>
    <div style={{ transform: 'scale(.62)', marginTop: -30 }}><Logo /></div>
    <div style={{ marginTop: 10, display: 'grid', gap: 18 }}>{points.map(p => <div key={p} style={{ fontSize: 44, fontWeight: 600, display: 'flex', gap: 20, alignItems: 'center' }}><span style={{ width: 46, height: 46, borderRadius: 23, background: GOLD, display: 'grid', placeItems: 'center', fontSize: 30, color: DARK, flexShrink: 0 }}>✓</span>{p}</div>)}</div>
    <div style={{ marginTop: 52, fontSize: 28, color: '#bfe8dc', maxWidth: 1250, textAlign: 'center' }}>SunoSaathi supports the conversation. It does not replace a qualified interpreter where one is legally or medically required.</div>
  </Card>;
};

export const Demo: React.FC = () => <AbsoluteFill style={{ background: DARK }}>
  <Background />
  <Voiceover />
  <Sequence from={0} durationInFrames={INTRO}><Fade frames={INTRO}><Intro /></Fade></Sequence>

  <Sequence from={INTRO} durationInFrames={sceneB}><Fade frames={sceneB}>
    <BrowserFrame scale={1.17} left={210} top={36} startFrom={0} />
    <Caption offsetMs={staffStart} />
  </Fade></Sequence>

  <Sequence from={INTRO + sceneB} durationInFrames={sceneC}><Fade frames={sceneC}>
    <Label text="STAFF DESK" style={{ left: 70, top: 50 }} />
    <Label text="CUSTOMER'S PHONE" style={{ left: 1388, top: 50 }} />
    <BrowserFrame scale={0.9} left={70} top={100} startFrom={sceneB} />
    <Phone left={1388} top={96} height={760} />
    <Caption offsetMs={splitMs} />
  </Fade></Sequence>

  <Sequence from={INTRO + sceneB + sceneC} durationInFrames={OUTRO}><Fade frames={OUTRO}><Outro /></Fade></Sequence>
</AbsoluteFill>;
