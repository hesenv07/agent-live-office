// Playwright ilə ekran görüntüləri: desktop 1440x900 + mobil 390x844 → screenshots/
import { chromium, devices } from 'playwright';
import fs from 'node:fs';
const url = (process.env.HQ_URL || 'http://127.0.0.1:4242/') + (process.env.HOUR ? `?hour=${process.env.HOUR}` : '');
const out = new URL('../screenshots/', import.meta.url).pathname;
fs.mkdirSync(out, { recursive: true });
const tag = process.argv[2] || '';
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
async function shoot(name, ctxOpts, act) {
  const ctx = await browser.newContext(ctxOpts);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
  await p.goto(url);
  await p.waitForSelector('#loader.done', { timeout: 60000 });
  await p.waitForTimeout(3500);
  if (act) await act(p);
  await p.screenshot({ path: `${out}${name}${tag}.png` });
  const fps = await p.evaluate(() => window.__fps);
  const n = await p.evaluate(() => window.__state?.agents?.map((a) => `${a.dept}:${a.status}:${a.name}`));
  const fm = await p.evaluate(() => window.__frameMs);
  console.log(name + tag, 'fps', fps, 'frameMs', fm, 'agents', n?.length);
  if (errs.length) console.log('  errors:', errs.slice(0, 8).join('\n  '));
  await ctx.close();
}
await shoot('desktop', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
if (!process.env.ONLY_DESKTOP) {
  await shoot('desktop-panel', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, async (p) => {
    const id = await p.evaluate(() => (window.__state.agents.find((a) => a.kind === 'subagent' && a.status === 'working') || window.__state.agents[1]).id);
    await p.evaluate((id) => document.querySelector(`[data-agent="${id}"]`)?.click(), id);
    await p.waitForTimeout(2500);
  });
  await shoot('desktop-room', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, async (p) => {
    await p.evaluate(() => document.querySelector('.grp-h[data-room="games"]')?.click());
    await p.waitForTimeout(2500);
  });
  await shoot('mobile', { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } });
  await shoot('mobile-sheet', { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, async (p) => {
    await p.evaluate(() => { const s = window.__state; const a = s.agents.find((x) => x.role === 'chief') || s.agents[0]; window.__hq.ui.h.selectAgent(a.id, true); });
    await p.waitForTimeout(2500);
  });
}
await browser.close();
