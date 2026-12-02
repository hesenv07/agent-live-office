// fps ölçmə: node scripts/perf.mjs → hər keyfiyyət üçün 5 san orta (fps, frame ms, kadr başına draw call / üçbucaq, JS heap)
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await p.goto((process.env.HQ_URL || 'http://127.0.0.1:4242/')); await p.waitForSelector('#loader.done', { timeout: 60000 }); await p.waitForTimeout(3000);
console.log('gpu:', await p.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; }));
// kadr başına bütün keçidlərin draw call cəmi (composer info-nu hər keçiddə sıfırlayır)
await p.evaluate(() => {
  const s = window.__hq.stage; const info = s.renderer.info; info.autoReset = false;
  const orig = s.render.bind(s);
  s.render = (dt) => { info.reset(); orig(dt); window.__calls = info.render.calls; window.__tris = info.render.triangles; };
});
// LOUNGE=1: oyun guşəsində 3 nəfərlik sessiya + WC/mətbəx səfərləri (TV canvas yenilənməsi daxil) ölçülür
if (process.env.LOUNGE) await p.evaluate(() => { const m = window.__hq.mgr; const idle = [...m.chars.values()].filter((c) => c.agent.kind === 'roster' && c.mode === 'sit' && c.agent.status === 'idle'); m.trips.startLounge(idle.slice(0, 3), undefined, { watchers: 0 }); m.startTrip(idle[3], 'stall'); m.startTrip(idle[4], 'kitchen'); });
for (const [q, extra] of [['high', ''], ['medium', '']]) {
  await p.evaluate(([q, extra]) => { const s = window.__hq.stage; s.setQuality(q); if (extra === 'noao') s.gtao.enabled = false; }, [q, extra]);
  await p.waitForTimeout(3000);
  // 5 × 1.2 san nümunə → median (fon yükü səs-küyünü azaldır)
  const smp = [];
  for (let i = 0; i < 5; i++) { await p.waitForTimeout(1200); smp.push(await p.evaluate(() => ({ fps: window.__fps, frameMs: window.__frameMs, calls: window.__calls, tris: window.__tris }))); }
  const med = (k) => smp.map((x) => x[k]).sort((a, b) => a - b)[2];
  console.log(q, extra, { fps: med('fps'), frameMs: med('frameMs'), calls: Math.min(...smp.map((x) => x.calls)), tris: Math.min(...smp.map((x) => x.tris)), ...(await p.evaluate(() => ({ chars: window.__hq.mgr.chars.size, heapMB: +(performance.memory?.usedJSHeapSize / 1048576).toFixed(1) }))) });
}
await p.evaluate(() => window.__hq.stage.setQuality('high'));
await b.close();
