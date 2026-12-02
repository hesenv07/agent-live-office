// Handoff test: the Chief of Staff sends a subagent to Games → the new agent walks in the door → sits at a desk → events in the feed.
// node scripts/simulate.mjs [prefix]  → screenshots/<prefix>-1..3.png
import { chromium } from 'playwright';
const prefix = process.argv[2] || 'screenshots/handoff';
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto((process.env.HQ_URL || 'http://127.0.0.1:4242/') + (process.env.HOUR ? `?hour=${process.env.HOUR}` : ''));
await p.waitForSelector('#loader.done', { timeout: 60000 }); await p.waitForTimeout(2500);
const step = (fn, arg) => p.evaluate(fn, arg);
await step(() => {
  window.__sim = true;
  const s = structuredClone(window.__state);
  const chief = s.agents.find((a) => a.role === 'chief');
  const now = Date.now();
  window.__simS = s; window.__simChief = chief.id;
  s.agents.push({ id: 'a-sim1', kind: 'subagent', role: 'subagent', name: 'Scrapyard boss balance', dept: 'games', status: 'working', parent: chief.id, model: 'opus-5-5', startedAt: now, lastAt: now, turns: 1, tokensIn: 30000, tokensOut: 800, task: 'Fix boss 10 balance', tool: { name: 'Read', text: 'src/game/balance.ts', at: now } });
  s.feed.unshift({ t: now, aid: 'a-sim1', name: 'Scrapyard boss balance', dept: 'games', type: 'spawn', parent: chief.id, parentName: 'Chief of Staff' });
  s.kpi.perRoom = { ...(s.kpi.perRoom || {}), games: 1 }; s.kpi.activeNow += 1;
  window.__hq.apply(s);
  { const g = window.__hq.ROOMS.games; window.__hq.stage.focus({ x: g.cx + 2, z: g.cz + 5 }, 26); }
});
await p.waitForTimeout(2200); await p.screenshot({ path: `${prefix}-1.png` });
await p.waitForTimeout(5000); await p.screenshot({ path: `${prefix}-2.png` });
await step(() => {
  const s = window.__simS; const now = Date.now();
  const tools = [['Read', 'src/game/balance.ts'], ['Grep', 'bossHp'], ['Edit', 'src/game/balance.ts'], ['Bash', 'npm test (10/10)'], ['Edit', 'state/STATE.md']];
  tools.forEach(([tool, text], i) => s.feed.unshift({ t: now + i * 1000, aid: 'a-sim1', name: 'Scrapyard boss balance', dept: 'games', type: 'tool', tool, text }));
  const a = s.agents.find((x) => x.id === 'a-sim1'); a.tool = { name: 'Edit', text: 'src/game/balance.ts', at: now }; a.turns = 14;
  window.__hq.apply(structuredClone(s));
  window.__hq.focusAgent('a-sim1', 14);
});
await p.waitForTimeout(9000); await p.screenshot({ path: `${prefix}-3.png` });
await step(() => {
  const s = window.__simS; const a = s.agents.find((x) => x.id === 'a-sim1'); a.status = 'idle'; a.done = true; a.activity = 'Finished and reported back';
  s.feed.unshift({ t: Date.now(), aid: 'a-sim1', name: 'Scrapyard boss balance', dept: 'games', type: 'done' });
  window.__hq.apply(structuredClone(s)); { const g = window.__hq.ROOMS.games, b = window.__hq.ROOMS.boss; window.__hq.stage.focus({ x: (g.cx + b.cx) / 2, z: g.cz + 1 }, 26); }
});
await p.waitForTimeout(2600); await p.screenshot({ path: `${prefix}-4.png` });
const seat = await p.evaluate(() => { const c = window.__hq.mgr.chars.get('a-sim1'); return `${c?.seat?.id} room=${c?.room}`; });
console.log('a-sim1 seat:', seat);
const perf = await p.evaluate(() => ({ fps: window.__fps, frameMs: window.__frameMs, calls: window.__hq.stage.renderer.info.render.calls, tris: window.__hq.stage.renderer.info.render.triangles }));
console.log(JSON.stringify(perf));
await b.close();
