// Big KPI screen in the meeting room (CanvasTexture).
import { DEPT } from './layout.js';
import { OFFICE } from './office-config.js';

function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function fit(g, text, max) { let t = text; while (g.measureText(t).width > max && t.length > 3) t = t.slice(0, -2); return t === text ? t : t + '…'; }

export function drawWallboard(canvas, state) {
  const g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const grd = g.createLinearGradient(0, 0, W, H);
  grd.addColorStop(0, '#0d1220'); grd.addColorStop(1, '#161a2e');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  g.font = '700 54px Inter, system-ui, sans-serif'; g.fillStyle = '#fff'; g.textBaseline = 'top';
  g.fillText(OFFICE.name.toUpperCase(), 56, 44);
  g.fillStyle = '#3BE38B'; g.beginPath(); g.arc(470, 74, 11, 0, Math.PI * 2); g.fill();
  g.font = '600 30px Inter, system-ui, sans-serif'; g.fillStyle = '#9fb0d0'; g.fillText('LIVE', 492, 58);
  const now = new Date();
  g.textAlign = 'right'; g.font = '600 54px Inter, system-ui, sans-serif'; g.fillStyle = '#e8ecf6';
  g.fillText(now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }), W - 56, 44);
  g.textAlign = 'left';
  if (!state) return;
  const k = state.kpi || {};
  const tiles = [
    { t: 'Active now', v: k.activeNow ?? 0, c: '#3BE38B' },
    { t: 'Agents today', v: k.agentsToday ?? 0, c: '#35E0FF' },
    { t: 'Runs today', v: k.runsToday ?? 0, c: '#FFD36B', s: k.runsFailedToday ? `${k.runsFailedToday} failed` : '' },
    { t: 'Scrapyard art', v: k.artCount ?? 0, c: '#FFB020', s: 'PNG' },
  ];
  const tw = (W - 56 * 2 - 30 * 3) / 4;
  tiles.forEach((tile, i) => {
    const x = 56 + i * (tw + 30), y = 150;
    g.fillStyle = 'rgba(255,255,255,0.06)'; rr(g, x, y, tw, 230, 26); g.fill();
    g.fillStyle = tile.c; rr(g, x, y, 10, 230, 5); g.fill();
    g.font = '600 32px Inter, system-ui, sans-serif'; g.fillStyle = '#9fb0d0'; g.fillText(tile.t, x + 36, y + 30);
    g.font = '800 120px Inter, system-ui, sans-serif'; g.fillStyle = '#ffffff'; g.fillText(String(tile.v), x + 34, y + 78);
    if (tile.s) { g.font = '600 28px Inter, system-ui, sans-serif'; g.fillStyle = tile.c; g.fillText(tile.s, x + 36 + g.measureText(String(tile.v)).width * 0 + 4, y + 196); }
  });
  // Department strips: active agents per room
  const counts = {};
  for (const a of state.agents || []) if (a.status === 'working' || a.status === 'waiting') counts[a.dept] = (counts[a.dept] || 0) + 1;
  let x = 56; const y = 420;
  g.font = '600 32px Inter, system-ui, sans-serif';
  for (const key of Object.keys(DEPT).filter((k) => k !== 'lounge')) {
    const d = DEPT[key]; const label = `${d.name}  ${counts[key] || 0}`;
    if (x > W - 300) break;
    const w = g.measureText(label).width + 70;
    g.fillStyle = 'rgba(255,255,255,0.06)'; rr(g, x, y, w, 64, 32); g.fill();
    g.fillStyle = d.color; g.beginPath(); g.arc(x + 32, y + 32, 11, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e8ecf6'; g.fillText(label, x + 54, y + 16);
    x += w + 18;
  }
  // Latest report + test
  g.fillStyle = 'rgba(255,255,255,0.06)'; rr(g, 56, 520, W - 112, 250, 26); g.fill();
  g.font = '600 30px Inter, system-ui, sans-serif'; g.fillStyle = '#9fb0d0'; g.fillText('Latest report', 92, 552);
  g.font = '700 44px Inter, system-ui, sans-serif'; g.fillStyle = '#fff';
  g.fillText(fit(g, k.latestReport?.title || '—', W - 200), 92, 598);
  g.font = '600 30px Inter, system-ui, sans-serif'; g.fillStyle = '#9fb0d0'; g.fillText('Last test (Scrapyard)', 92, 676);
  const lt = k.lastTest;
  const ok = lt?.status === 'passed';
  g.fillStyle = lt ? (ok ? '#3BE38B' : '#FF5B8A') : '#6b7590';
  g.font = '700 40px Inter, system-ui, sans-serif';
  g.fillText(lt ? `${ok ? '✓ passed' : '✗ failed'}${lt.text ? ' · ' + lt.text : ''}` : 'no data', 420, 668);
  if (k.waiting) {
    g.fillStyle = '#FFB020'; g.textAlign = 'right'; g.font = '700 40px Inter, system-ui, sans-serif';
    g.fillText(`? ${k.waiting} waiting for permission`, W - 92, 668); g.textAlign = 'left';
  }
}
