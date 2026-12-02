// v4.1 ekranları: WC kabini (oturur, qapı bağlanır), pissuar, lavabo, oyun guşəsi (2–3 agent + TV), qol sevinci, ümumi görünüş.
// node scripts/shots-v41.mjs → screenshots/v41-*.png   (HQ_URL=http://127.0.0.1:<port>/ , HOUR=13 gündüz)
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = new URL('../screenshots/', import.meta.url).pathname; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto((process.env.HQ_URL || 'http://127.0.0.1:4242/') + `?hour=${process.env.HOUR || 13}`);
await p.waitForSelector('#loader.done', { timeout: 60000 }); await p.waitForTimeout(2500);
await p.evaluate(() => { document.body.classList.remove('roster-open'); });
// WC-yə ən yaxın boş daimi işçilər: biri kabinə, sonra biri pissuara; 3 nəfər oyun guşəsinə
const info = await p.evaluate(() => {
  const { mgr, PLACES } = window.__hq;
  const idle = [...mgr.chars.values()].filter((c) => c.ready && !c.npc && c.mode === 'sit' && !c.trip && c.agent.status === 'idle' && c.agent.kind === 'roster');
  const W = PLACES.wc, d = (c, P) => Math.hypot(c.root.position.x - P.x0, c.root.position.z - (P.z0 + P.z1) / 2);
  idle.sort((a, b) => d(a, W) - d(b, W));
  const [a, u] = idle;
  mgr.startTrip(a, 'stall');
  const G = PLACES.gameroom; const rest = idle.slice(2).sort((x, y) => d(x, G) - d(y, G)).slice(0, 3);
  mgr.trips.startLounge(rest, undefined, { watchers: 0 }); // səhnə üçün: 3 oyunçu
  window.__ids = { a: a.id, u: u.id, g: rest.map((c) => c.id) };
  return { a: a.agent.name, u: u.agent.name, g: rest.map((c) => c.agent.name) };
});
console.log('səfərlər:', JSON.stringify(info));
const waitFor = async (fn, ms = 90000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(fn)) return true; await p.waitForTimeout(150); } return false; };
const shot = async (name, focus, settle = 1400) => {
  await p.evaluate(([x, z, dist, polar, az]) => { const s = window.__hq.stage; if (az != null) { s.controls.target.set(x, 0.6, z); s.camera.position.setFromSphericalCoords(dist, polar, az).add(s.controls.target); s.fly = null; s.controls.update(); } else s.focus({ x, z }, dist, polar); }, focus);
  await p.waitForTimeout(settle);
  await p.screenshot({ path: `${out}v41-${name}.png` }); console.log('→', `screenshots/v41-${name}.png`);
};
const W = await p.evaluate(() => { const P = window.__hq.PLACES.wc; return { x0: P.x0, x1: P.x1, z0: P.z0, z1: P.z1, stalls: P.stalls.map((s) => s.x), urinals: P.urinals.map((u) => u.x), sinks: P.sinks.map((s) => [s.x, s.z]) }; });
// 1) kabin: oturdu, qapı bağlanır
await waitFor(() => { const c = window.__hq.mgr.chars.get(window.__ids.a); return c.trip?.i === 2 && c.trip.stage === 'act'; });
const si = await p.evaluate(() => { const c = window.__hq.mgr.chars.get(window.__ids.a); return window.__hq.PLACES.wc.stalls.findIndex((s) => Math.abs(s.x - c.perch.x) < 0.01); });
await shot('wc-stall', [W.stalls[si], 6.2, 7.5, 0.78, 0.35], 150);
await p.waitForTimeout(1500); await shot('wc-stall-closed', [W.stalls[si], 6.2, 7.5, 0.78, 0.35], 100);
await p.evaluate(() => window.__hq.mgr.startTrip(window.__hq.mgr.chars.get(window.__ids.u), 'urinal'));
// 2) pissuar
await waitFor(() => { const c = window.__hq.mgr.chars.get(window.__ids.u); return c.trip?.i === 0 && c.trip.stage === 'act'; });
const ui = await p.evaluate(() => { const c = window.__hq.mgr.chars.get(window.__ids.u); return c.root.position.x; });
await shot('wc-urinal', [ui, 6.2, 8.5, 0.9, 0.5]);
// 3) lavabo
await waitFor(() => { const c = window.__hq.mgr.chars.get(window.__ids.u); return c.trip?.steps[c.trip.i]?.pose === 'wash' && c.trip.stage === 'act'; });
const sk = await p.evaluate(() => { const c = window.__hq.mgr.chars.get(window.__ids.u); return [c.root.position.x, c.root.position.z]; });
await shot('wc-sink', [sk[0], sk[1], 6, 0.85, 1.1], 900);
// 4) oyun guşəsi: oyunçular divanda, TV-də oyun
await waitFor(() => window.__ids.g.every((id) => { const c = window.__hq.mgr.chars.get(id); return c.trip?.stage === 'act' && (c.perch || c.watcher); }));
await p.waitForTimeout(2500);
const G = await p.evaluate(() => { const P = window.__hq.PLACES.gameroom; return { cx: P.cx, sz: P.sofa.z }; });
await shot('lounge', [G.cx + 0.3, G.sz - 2.0, 10, 0.95, 0.55]);
// 5) qol: TV-də GOAL!, həmin komandanın oyunçuları ayağa qalxıb sevinir
await p.evaluate(() => window.__hq.office.tv.forceGoal(0));
await shot('goal', [G.cx + 0.3, G.sz - 2.0, 10, 0.95, 0.55], 1100);
// 6) ümumi görünüş: mətbəx + oyun guşəsi + WC
await p.evaluate(() => window.__hq.stage.resetView(true, 'overview'));
await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}v41-overview.png` }); console.log('→ screenshots/v41-overview.png');
await shot('east', [(W.x0 + W.x1) / 2 + 3.5, 0, 26, 0.85, 0.35], 900);
if (errs.length) console.log('XƏTA:', errs.slice(0, 5));
await b.close();
