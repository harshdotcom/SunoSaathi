// Records a scripted SunoSaathi conversation: staff desk (desktop) + customer (phone).
// Usage: node record.mjs   (app must be running: npm run demo)
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE || 'http://localhost:5173';
const RAW = path.resolve('raw');
fs.rmSync(RAW, { recursive: true, force: true });
fs.mkdirSync(RAW, { recursive: true });
fs.mkdirSync('shots', { recursive: true });

const STAFF = { width: 1280, height: 720 };
const PHONE = { width: 390, height: 844 };
const SCALE = 2;   // record the phone at 2x so text stays crisp
const MESSAGE = 'Take 2 tablets after food. Come back tomorrow at 9 am. Pay ₹250 at the counter.';

// Visible cursor + click ripple (Playwright videos do not capture the OS cursor).
const cursorScript = () => {
  const install = () => {
    if (document.getElementById('demo-cursor')) return;
    const c = document.createElement('div');
    c.id = 'demo-cursor';
    c.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;width:22px;height:22px;border-radius:50%;background:#d29323cc;border:2px solid #fff;box-shadow:0 2px 8px #0005;left:-40px;top:-40px;transform:translate(-50%,-50%);transition:transform .12s';
    document.documentElement.appendChild(c);
    addEventListener('mousemove', e => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', () => { c.style.transform = 'translate(-50%,-50%) scale(.6)'; }, true);
    addEventListener('mouseup', () => { c.style.transform = 'translate(-50%,-50%) scale(1)'; }, true);
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', install); else install();
};

const wait = ms => new Promise(r => setTimeout(r, ms));
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const t0 = Date.now();
const marks = [];
const mark = label => { marks.push({ t: Date.now() - t0, label }); console.log(String(Date.now() - t0).padStart(6), label); };

async function open(viewport, name, extra = {}) {
  const context = await browser.newContext({
    viewport, recordVideo: { dir: RAW, size: extra.size ?? viewport }, deviceScaleFactor: 1, locale: 'en-IN', ...extra.context
  });
  await context.addInitScript(cursorScript);
  const page = await context.newPage();
  page.name = name;
  return { context, page, started: Date.now() - t0 };
}
async function click(page, locator, pause = 500) {
  await locator.waitFor({ state: 'visible' });
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 25 });
  await wait(pause);
  await locator.click();
}
async function shot(page, name) { await page.screenshot({ path: `shots/${name}.png` }); }

// ---- Staff: Home page -> desk -> QR
const staff = await open(STAFF, 'staff');
const s = staff.page;
await s.goto(`${BASE}/`);
mark('home');
await wait(2500);
await s.mouse.wheel(0, 700); await wait(1800);
await s.mouse.wheel(0, 700); await wait(1800);
await s.mouse.wheel(0, -1400); await wait(1500);
await shot(s, '1-home');
await click(s, s.locator('a.home-cta', { hasText: 'Start a conversation' }).first());
await s.waitForURL('**/staff');
mark('desk');
await wait(2000);
await click(s, s.getByRole('button', { name: 'Start conversation' }));
await s.locator('.qr svg').waitFor();
mark('qr');
await wait(3800);
await shot(s, '2-qr');
const joinUrl = await s.evaluate(() => sessionStorage.getItem('sunosaathi-invite'));

// ---- Customer phone joins
const cust = await open(PHONE, 'customer', { context: { deviceScaleFactor: SCALE, isMobile: true, hasTouch: true } });
const c = cust.page;
const customerStart = cust.started;
await c.goto(joinUrl);
await wait(1500);
mark('scan');
await c.getByRole('button', { name: /English/ }).tap();
await s.locator('.pairing h2', { hasText: 'Customer joined' }).waitFor();
mark('joined');
await wait(3800);
await shot(s, '3-joined'); await shot(c, '3-joined-phone');

// ---- Staff speaks (dictated text arrives all at once, as Wispr Flow types it)
await click(s, s.getByRole('button', { name: 'Dictate with Flow' }));
await wait(800);
mark('speak');
await s.locator('#draft').fill(MESSAGE);
mark('review');
await s.getByText('Sent ✓').waitFor({ timeout: 20000 });
mark('sent');
await c.locator('.staff-message').first().waitFor();
mark('read');
await wait(6200);
await shot(c, '4-read-phone'); await shot(s, '4-read');

// ---- Customer confirms critical details
await c.locator('.confirmation button').scrollIntoViewIfNeeded();
await wait(800);
mark('confirm');
await c.locator('.confirmation button').tap();
await s.getByText('Confirmed').first().waitFor();
await wait(4000);

// ---- Customer replies with one tap
await c.locator('.quick-replies').scrollIntoViewIfNeeded();
await wait(1200);
mark('reply');
await c.locator('.quick-replies button', { hasText: 'How much?' }).tap();
await s.locator('.reply-message').first().waitFor();
mark('staffhears');
await wait(4600);
await c.locator('.quick-replies button', { hasText: 'Please repeat' }).tap();
await s.locator('.repeat').waitFor();
mark('repeat');
await wait(3500);
await shot(s, '5-replies');

// ---- End and summary
await click(s, s.getByRole('button', { name: /End and save summary/ }));
await c.locator('.summary').waitFor();
await c.locator('.summary').scrollIntoViewIfNeeded();
mark('summary');
await wait(4500);
await shot(c, '6-summary-phone'); await shot(s, '6-summary');
mark('end');

const staffPath = await s.video().path(), custPath = await c.video().path();
await staff.context.close(); await cust.context.close(); await browser.close();
fs.copyFileSync(staffPath, '../video/public/staff.webm');
fs.copyFileSync(custPath, '../video/public/customer.webm');
fs.writeFileSync('public/timeline.json', JSON.stringify({ staffStart: staff.started, customerStart, marks, total: marks.at(-1).t + 1500 }, null, 1));
console.log('done', { customerStart, total: marks.at(-1).t });
