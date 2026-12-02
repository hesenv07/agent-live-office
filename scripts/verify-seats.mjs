// Sends one temporary agent to each department and checks it sits in its own room. Also checks real live subagents.
// v4: only the founder + Chief of Staff sit in Executive → agents assigned to boss go to the meeting room's round table;
// if a department room is full, the meeting table (then standing) is accepted too. Every live agent's name label must be visible.
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
await p.goto((process.env.HQ_URL || 'http://127.0.0.1:4242/')); await p.waitForSelector('#loader.done', { timeout: 60000 }); await p.waitForTimeout(1500);
const real = await p.evaluate(() => [...window.__hq.mgr.chars.values()].filter((c) => c.agent.kind === 'subagent' || c.agent.kind === 'session').map((c) => ({ id: c.id, name: c.agent.name, dept: c.agent.dept, seat: c.seat?.id, room: c.room, labelShown: c.nameEl.textContent === c.agent.name && c.el.style.display !== 'none' })));
console.log('real:', JSON.stringify(real));
await p.evaluate(() => {
  window.__sim = true;
  const s = structuredClone(window.__state); const chief = s.agents.find((a) => a.role === 'chief');
  for (const d of Object.keys(s.rooms)) s.agents.push({ id: 'a-v-' + d, kind: 'subagent', role: 'subagent', name: 'test ' + d, dept: d, status: 'working', parent: chief.id });
  window.__hq.apply(s);
});
const res = await p.evaluate(async () => {
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    const cs = [...window.__hq.mgr.chars.values()].filter((c) => c.id.startsWith('a-v-'));
    if (cs.length && cs.every((c) => c.ready && !c.path.length)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const { mgr, ROOMS } = window.__hq;
  const inRoom = (key, x, z) => { const r = ROOMS[key]; return r && Math.abs(x - r.cx) < 5.25 && Math.abs(z - r.cz) < 4.5; };
  return [...mgr.chars.values()].filter((c) => c.id.startsWith('a-v-')).map((c) => {
    const x = c.root.position.x, z = c.root.position.z, d = c.agent.dept;
    const want = d === 'boss' ? 'lounge' : d;
    const full = d !== 'boss' && [...mgr.office.seats.values()].filter((s) => s.room === d).every((s) => mgr.seatOwner.has(s.id) && mgr.seatOwner.get(s.id) !== c.id);
    const at = c.seat?.room || (inRoom('lounge', x, z) ? 'lounge' : null);
    const n = c.nameBox.getBoundingClientRect();
    const label = !!c.agent.name && c.el.isConnected && c.el.style.display !== 'none' && getComputedStyle(c.nameBox).opacity > 0.5 && c.nameEl.textContent === c.agent.name;
    const okRoom = (at === want && inRoom(want, x, z)) || (full && at === 'lounge' && inRoom('lounge', x, z));
    return { dept: d, seat: c.seat?.id || 'standing', mode: c.mode, label, note: full ? 'room full → meeting room' : '', ok: okRoom && label && !inRoom('boss', x, z) };
  });
});
for (const r of res) console.log(r.ok ? 'OK ' : 'FAIL', JSON.stringify(r));
await b.close();
process.exit(res.every((r) => r.ok) ? 0 : 1);
