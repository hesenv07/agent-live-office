// Yaxın plan: node scripts/closeup.mjs <agentIdSubstr|x,z> <dist> <out>
import { chromium } from 'playwright';
const [who, dist = '7', out = 'screenshots/closeup.png', az] = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto((process.env.HQ_URL || 'http://127.0.0.1:4242/') + (process.env.HOUR ? '?hour=' + process.env.HOUR : '')); await p.waitForSelector('#loader.done', { timeout: 60000 }); await p.waitForTimeout(2500);
await p.evaluate(([who, dist, az]) => {
  const { stage, mgr } = window.__hq; document.body.classList.remove('roster-open');
  let pos; if (who.includes(',')) { const [x, z] = who.split(',').map(Number); pos = { x, z }; }
  else pos = [...mgr.chars.values()].find((c) => c.id.includes(who) || c.agent.name.includes(who)).root.position;
  if (az) { const t = stage.controls.target; }
  stage.focus(pos, Number(dist));
}, [who, dist, az]);
await p.waitForTimeout(2500);
await p.screenshot({ path: out }); await b.close();
