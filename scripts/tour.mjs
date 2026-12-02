// Ofis turu videosu: node scripts/tour.mjs → screenshots/video/*.webm
// mp4: ffmpeg -i <webm> -c:v libx264 -pix_fmt yuv420p -crf 23 -movflags +faststart screenshots/napoleon-hq-tour.mp4
// Bütün kamera hədəfləri ROOMS[dept]-dən (dinamik layout) götürülür.
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: 'screenshots/video', size: { width: 1440, height: 900 } } });
const p = await ctx.newPage();
await p.goto((process.env.HQ_URL || 'http://127.0.0.1:4242/') + (process.env.HOUR ? `?hour=${process.env.HOUR}` : ''));
await p.waitForSelector('#loader.done', { timeout: 60000 });
const wait = (ms) => p.waitForTimeout(ms);
const ev = (fn, arg) => p.evaluate(fn, arg);
// 1) kino kamera (default): alçaq 3/4, yaxın
await wait(4000);
// 1b) ümumi görünüş, sonra yenə kino
await ev(() => window.__hq.stage.resetView(false, 'overview')); await wait(3500);
await ev(() => window.__hq.stage.resetView(false, 'cinema')); await wait(2500);
// 2) yavaş fırlatma
await p.mouse.move(720, 450); await p.mouse.down();
for (let i = 0; i < 50; i++) { await p.mouse.move(720 - i * 5, 450); await wait(40); }
await p.mouse.up(); await wait(1200);
// 3) hər otağa uç (dinamik: state.rooms sırası ilə)
const keys = await ev(() => Object.values(window.__state.rooms).sort((a, b) => (a.order ?? 100) - (b.order ?? 100)).map((r) => r.key));
for (const key of keys) {
  await ev((k) => { window.__hq.ui.open({ type: 'room', id: k }); window.__hq.focusRoom(k, 19); }, key);
  await wait(3000);
}
await ev(() => window.__hq.ui.close());
// 4) handoff: Baş agent → Games-ə yeni subagent
const dept = process.env.DEPT || 'games';
await ev((dept) => {
  window.__sim = true;
  const s = structuredClone(window.__state); const chief = s.agents.find((a) => a.role === 'chief'); const now = Date.now();
  window.__simS = s;
  s.agents.push({ id: 'a-sim1', kind: 'subagent', role: 'subagent', name: 'Scrapyard boss balansı', dept, status: 'working', parent: chief.id, model: 'opus-5-5', startedAt: now, lastAt: now, turns: 1, tokensIn: 30000, tokensOut: 800, task: 'Boss 10 balansını düzəlt', tool: { name: 'Read', text: 'src/game/balance.ts', at: now } });
  s.feed.unshift({ t: now, aid: 'a-sim1', name: 'Scrapyard boss balansı', dept, type: 'spawn', parent: chief.id, parentName: 'Baş agent' });
  s.kpi.perRoom = { ...(s.kpi.perRoom || {}), [dept]: (s.kpi.perRoom?.[dept] || 0) + 1 }; s.kpi.activeNow += 1;
  window.__hq.apply(s);
  const R = window.__hq.ROOMS, g = R[dept], bo = R.boss;
  window.__hq.stage.focus({ x: (g.cx + bo.cx) / 2 + 2, z: g.cz / 2 + 1 }, 24); // Baş agent + qapı + hədəf otaq
}, dept);
await wait(6500);
await ev(() => window.__hq.focusAgent('a-sim1', 12));
for (const [tool, text] of [['Read', 'src/game/balance.ts'], ['Grep', 'bossHp'], ['Edit', 'src/game/balance.ts'], ['Bash', 'npm test (10/10)']]) {
  await ev(([tool, text, dept]) => { const s = window.__simS; const now = Date.now(); s.feed.unshift({ t: now, aid: 'a-sim1', name: 'Scrapyard boss balansı', dept, type: 'tool', tool, text }); const a = s.agents.find((x) => x.id === 'a-sim1'); a.tool = { name: tool, text, at: now }; window.__hq.apply(structuredClone(s)); }, [tool, text, dept]);
  await wait(1900);
}
// 5) bitirir → geri qövs
await ev((dept) => { const s = window.__simS; const a = s.agents.find((x) => x.id === 'a-sim1'); a.status = 'idle'; a.done = true; s.feed.unshift({ t: Date.now(), aid: 'a-sim1', name: a.name, dept, type: 'done' }); window.__hq.apply(structuredClone(s)); const R = window.__hq.ROOMS; window.__hq.stage.focus({ x: (R[dept].cx + R.boss.cx) / 2, z: R.boss.cz + 1 }, 24); }, dept);
await wait(3500);
const check = await ev((dept) => { const c = window.__hq.mgr.chars.get('a-sim1'); const r = window.__hq.ROOMS[dept]; const x = c.root.position.x, z = c.root.position.z; return { seat: c.seat?.id, inRoom: Math.abs(x - r.cx) < 5.25 && Math.abs(z - r.cz) < 4.5 }; }, dept);
await ev(() => window.__hq.stage.resetView(false, 'cinema')); await wait(3500);
await ctx.close(); await b.close();
console.log('tour ok', JSON.stringify(check));
