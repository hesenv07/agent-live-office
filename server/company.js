// Company files: STATE.md, INBOX.md, reports, runs.log, locks, launchd schedule, KPIs.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { COMPANY, BOSS, ART_DIR, GAME_DIR, SCHEDULE_PREFIX } from './config.js';
import { discoverDepartments } from './departments.js';
import { redact, short } from './redact.js';

const run = promisify(execFile);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const read = async (p) => { try { return await fsp.readFile(p, 'utf8'); } catch { return null; } };

// STATE.md section headings shown as the room's current work, in priority order.
const CURRENT_HEADINGS = ['Current work', 'Next step', 'Latest brief', 'Status'];
// Also accept Azerbaijani headings and the Azerbaijani mission label (existing company files use them).
const AZ_MATCHERS = {
  headings: ['Hazırkı iş', 'Növbəti addım', 'Əməl Göstərişi', 'Son Brief', 'Nə var'],
  mission: 'Missiya',
};
const MISSION_RE = new RegExp(`\\*\\*(?:Mission|${AZ_MATCHERS.mission}):\\*\\*\\s*(.+)`);

// Markdown section: "## Current work" etc.
function section(md, names) {
  if (!md) return null;
  const lines = md.split('\n');
  for (const n of names) {
    const i = lines.findIndex((l) => /^#{2,3}\s/.test(l) && l.toLowerCase().includes(n.toLowerCase()));
    if (i < 0) continue;
    const body = [];
    for (let j = i + 1; j < lines.length && !/^#{1,2}\s/.test(lines[j]); j++) body.push(lines[j]);
    const text = body.join('\n').trim();
    if (text) return { heading: lines[i].replace(/^#+\s*/, ''), text };
  }
  return null;
}

const clip = (s, n) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + ' …' : s);

function countInbox(md) {
  if (!md) return 0;
  // non-empty list item lines that are not headings
  return md.split('\n').filter((l) => /^\s*([-*]|\d+\.)\s+\S/.test(l) && !/^\s*[-*]\s*\[x\]/i.test(l)).length;
}

async function pidAlive(lockDir) {
  try {
    const pid = Number((await fsp.readFile(path.join(lockDir, 'pid'), 'utf8')).trim());
    if (!pid) return false;
    process.kill(pid, 0);
    return true;
  } catch (e) { return e.code === 'EPERM'; }
}

let psCache = { at: 0, out: '' };
async function procRunning(pattern) {
  // run ps at most once every 10 seconds
  if (Date.now() - psCache.at > 10e3) {
    try { psCache = { at: Date.now(), out: (await run('/bin/ps', ['-axo', 'command'], { maxBuffer: 4e6 })).stdout }; } catch { psCache = { at: Date.now(), out: '' }; }
  }
  return psCache.out.split('\n').some((l) => l.includes(pattern) && !l.includes('ps -axo'));
}

function nextRun(hour, min) {
  const d = new Date(); const n = new Date(d); n.setHours(hour, min, 0, 0);
  if (n <= d) n.setDate(n.getDate() + 1);
  return n.getTime();
}

export class Company {
  constructor() { this.schedule = { loaded: {}, checkedAt: 0, raw: '' }; }

  async refreshSchedule() {
    try {
      const { stdout } = await run(path.join(COMPANY, 'bin/schedule.sh'), ['status'], { timeout: 5000 });
      const loaded = {};
      for (const l of stdout.split('\n')) {
        const m = l.trim().split(/\s+/);
        if (m.length >= 3 && m[2].startsWith(SCHEDULE_PREFIX)) loaded[m[2]] = { pid: m[0] === '-' ? null : Number(m[0]), lastExit: Number(m[1]) };
      }
      this.schedule = { loaded, checkedAt: Date.now(), raw: short(stdout, 200) };
    } catch (e) {
      this.schedule = { loaded: {}, checkedAt: Date.now(), raw: 'status unavailable' };
    }
  }

  async reports() {
    let files = [];
    try { files = (await fsp.readdir(path.join(COMPANY, 'reports'))).filter((f) => f.endsWith('.md')); } catch {}
    const out = [];
    for (const f of files) {
      const p = path.join(COMPANY, 'reports', f);
      let st; try { st = await fsp.stat(p); } catch { continue; }
      const md = (await read(p)) || '';
      const title = (md.split('\n').find((l) => /^#\s/.test(l)) || f).replace(/^#\s*/, '');
      const body = md.split('\n').filter((l) => l.trim() && !/^#\s/.test(l)).slice(0, 6).join('\n');
      out.push({ file: f, title: short(title, 90), mtime: st.mtimeMs, excerpt: redact(clip(body, 500)) });
    }
    out.sort((a, b) => b.mtime - a.mtime || b.file.localeCompare(a.file));
    return out;
  }

  async runsLog() {
    const raw = (await read(path.join(COMPANY, 'logs/runs.log'))) || '';
    return raw.split('\n').filter(Boolean).map((l) => {
      const m = l.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) (\S+) exit=(\S+) error=(\S+) turns=(\S+)/);
      return m ? { date: m[1], time: m[2], job: m[3], exit: Number(m[4]), error: m[5] === 'True', turns: m[6] === 'None' ? null : Number(m[6]) } : null;
    }).filter(Boolean);
  }

  async snapshot() {
    const day = today();
    const depts = await discoverDepartments();
    const [reports, runs] = await Promise.all([this.reports(), this.runsLog()]);
    const stop = await read(path.join(COMPANY, 'STOP'));

    // Permanent staff (office.json roster) + scheduled runners
    const roster = [];
    for (const d of depts) {
      const skip = await read(path.join(COMPANY, d.folder, `state/skip-${day}`)) !== null;
      for (const [i, m] of d.roster.entries()) {
        const a = { id: `r-${d.key}-${m.id}`, kind: 'roster', role: 'roster', name: m.name, title: m.role, dept: d.key, seatIndex: i,
          persona: m.persona, props: m.props, desk: m.desk, model: m.model, status: 'idle', activity: 'At the desk, waiting for the next task' };
        const sc = m.schedule;
        if (sc) {
          const [hh, mm] = String(sc.time || '0:0').split(':').map(Number);
          let running = false;
          if (sc.lock) running = await pidAlive(sc.lock);
          if (!running && sc.proc) running = await procRunning(sc.proc);
          const mine = sc.match ? runs.filter((x) => x.job === sc.match) : [];
          let last = mine.at(-1) || null;
          let ranToday = mine.some((x) => x.date === day);
          if (sc.log) {
            try { const st = await fsp.stat(path.join(COMPANY, sc.log.replace('{date}', day))); ranToday = true; last = { date: day, time: new Date(st.mtimeMs).toTimeString().slice(0, 5), exit: 0 }; } catch {}
          }
          const sch = sc.label ? this.schedule.loaded[sc.label] : null;
          Object.assign(a, {
            kind: 'runner', runnerPrompt: sc.prompt || null, lockDept: sc.lock ? d.key : null,
            status: running ? 'working' : ranToday ? 'idle' : 'sleeping',
            schedule: `${String(hh).padStart(2, '0')}:${String(mm || 0).padStart(2, '0')}`, nextRun: nextRun(hh, mm || 0),
            scheduled: !!sch, lastRun: last, skipToday: skip,
            activity: running ? 'Working' : skip ? 'Skipped today' : ranToday ? `Ran today (${last?.time || '—'})` : `Next run ${String(hh).padStart(2, '0')}:${String(mm || 0).padStart(2, '0')}`,
          });
        }
        roster.push(a);
      }
    }

    // Rooms
    const rooms = { boss: { key: 'boss', name: BOSS.name, color: BOSS.color, order: 0, fixed: true,
      mission: 'Founder (CEO) and Chief of Staff. Runs every department.',
      latestReport: reports[0] ? { file: reports[0].file, title: reports[0].title, excerpt: reports[0].excerpt, mtime: reports[0].mtime } : null } };
    for (const d of depts) {
      const stateMd = await read(path.join(COMPANY, d.folder, 'state/STATE.md'));
      const inbox = await read(path.join(COMPANY, d.folder, 'state/INBOX.md'));
      const sec = section(stateMd, [...AZ_MATCHERS.headings, ...CURRENT_HEADINGS]);
      const mission = (stateMd || '').match(MISSION_RE);
      const keys = [`-${d.key}`, ...(d.key === 'games' ? ['-dev-0', '-dev.md'] : []), ...(d.key === 'product' ? ['-development'] : [])];
      const rep = reports.find((r) => keys.some((k) => r.file.includes(k)));
      rooms[d.key] = {
        key: d.key, name: d.name, color: d.color, order: d.order, folder: d.folder,
        mission: mission ? short(mission[1], 200) : null,
        current: sec ? { heading: sec.heading, text: redact(clip(sec.text, 900)) } : null,
        inbox: countInbox(inbox), hasInbox: inbox !== null,
        latestReport: rep ? { file: rep.file, title: rep.title, excerpt: rep.excerpt, mtime: rep.mtime } : null,
        runners: roster.filter((r) => r.dept === d.key && r.kind === 'runner').map((r) => ({ name: r.name, schedule: r.schedule, nextRun: r.nextRun, scheduled: r.scheduled, status: r.status, skipToday: r.skipToday })),
      };
    }

    // KPI
    let artCount = 0;
    const walk = async (dir) => {
      let ents = []; try { ents = await fsp.readdir(dir, { withFileTypes: true }); } catch { return; }
      for (const e of ents) {
        if (e.isDirectory()) await walk(path.join(dir, e.name));
        else if (e.name.toLowerCase().endsWith('.png')) artCount++;
      }
    };
    if (ART_DIR && Date.now() - (this.artAt || 0) > 15e3) { await walk(ART_DIR); this.art = artCount; this.artAt = Date.now(); }

    let lastTest = null;
    const lr = GAME_DIR ? await read(path.join(GAME_DIR, 'test-results/.last-run.json')) : null;
    if (lr) { try { const j = JSON.parse(lr); lastTest = { status: j.status, source: 'playwright' }; } catch {} }
    if (!lastTest) {
      const gs = await read(path.join(COMPANY, 'departments/games/state/STATE.md'));
      const m = gs && gs.match(/Test (\d+)\/(\d+)/);
      if (m) lastTest = { status: m[1] === m[2] ? 'passed' : 'failed', text: `${m[1]}/${m[2]}`, source: 'STATE.md' };
    }

    return {
      rooms, roster, deptKeys: depts.map((d) => d.key),
      stop: stop ? short(stop.split('\n')[0], 80) : null,
      kpi: {
        runsToday: runs.filter((r) => r.date === day).length,
        runsFailedToday: runs.filter((r) => r.date === day && (r.error || r.exit)).length,
        latestReport: reports[0] ? { title: reports[0].title, file: reports[0].file } : null,
        artCount: this.art || 0, lastTest,
      },
    };
  }
}
