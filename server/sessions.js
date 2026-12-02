// Claude Code JSONL transkriptlərini izləyir (yalnız oxuyur, ~/.claude-a heç nə yazmır, heç bir LLM çağırmır).
// Hər fayl üçün son byte offset saxlanılır: yalnız yeni əlavə olunan sətirlər oxunur.
// İlk tanışlıqda yalnız baş (256 KB) + son (≤1.5 MB) oxunur — bütün fayl heç vaxt.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { PROJECTS, INCLUDE_CWDS, PREFIX_CWDS, WATCH_ALL, DEPT_RULES, OFFICE_DIR, encodeCwd, ACTIVE_MS, IDLE_MS, WAIT_MS, LINGER_MS } from './config.js';
import { short, toolSummary } from './redact.js';

const TAIL_BYTES = 1.5 * 1024 * 1024;
const HEAD_BYTES = 256 * 1024;
const MAX_CHUNK = 4 * 1024 * 1024;      // bir dəfəyə oxunan maksimum artım
const FEED_MAX = 200;                   // yaddaşda saxlanan hadisə sayı
const FEED_WINDOW = 45 * 60e3;          // ilk yükləmədə yalnız son 45 dəq hadisələri
const NO_WAIT_TOOLS = new Set(['Agent', 'Task', 'TaskOutput', 'Monitor', 'SubagentHandback', 'TodoWrite', 'SendMessage']);
const DONE_TOOLS = new Set(['SubagentHandback']);

const includeNames = new Set(INCLUDE_CWDS.map(encodeCwd));
const prefixNames = PREFIX_CWDS.map(encodeCwd);
const isIncludedDir = (name) => WATCH_ALL || includeNames.has(name) || prefixNames.some((p) => name.startsWith(p));

let DEPT_KEYS = new Set();
export function setDeptKeys(keys) { DEPT_KEYS = new Set(keys); }

export function deptOfPath(s) {
  if (!s) return null;
  s = String(s);
  const m = s.match(/departments\/([\w-]+)/);
  if (m && DEPT_KEYS.has(m[1])) return m[1];
  for (const r of DEPT_RULES) if (DEPT_KEYS.has(r.dept) && r.re.test(s)) return r.dept;
  if (s.startsWith(OFFICE_DIR)) return 'boss'; // HQ infrastrukturu
  return null;
}

const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };

function newState(file, kind, sessionId, agentId) {
  return {
    file, kind, sessionId, agentId,
    offset: 0, partial: '', size: 0, mtime: 0, loaded: false, approx: true,
    meta: null, cwd: null, entrypoint: null, model: null, title: null, permissionMode: null,
    firstPrompt: null, startedAt: null, lastAt: null, lastUserAt: null,
    lastTool: null, pending: new Map(), lastText: null, ended: false, done: false, doneAt: null,
    turns: 0, tokIn: 0, tokOut: 0, curReq: null, curUsage: null,
    hits: [],
  };
}

function addUsage(st, u, sign = 1) {
  if (!u) return;
  st.tokIn += sign * ((u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0));
  st.tokOut += sign * (u.output_tokens || 0);
}

export class SessionTracker {
  constructor() { this.files = new Map(); this.busy = false; this.feed = []; this.booted = false; this.bytesRead = 0; }

  event(ev) {
    if (Date.now() - ev.t > FEED_WINDOW) return;
    this.feed.push(ev);
    if (this.feed.length > FEED_MAX) this.feed.splice(0, this.feed.length - FEED_MAX);
  }

  processLine(st, line) {
    if (!line || line[0] !== '{') return;
    let d;
    try { d = JSON.parse(line); } catch { return; }
    const ts = d.timestamp ? Date.parse(d.timestamp) : null;
    if (ts) { if (!st.startedAt) st.startedAt = ts; st.lastAt = ts; }
    if (d.cwd && !st.cwd) st.cwd = d.cwd;
    if (d.entrypoint && !st.entrypoint) st.entrypoint = d.entrypoint;
    if (d.permissionMode) st.permissionMode = d.permissionMode;
    switch (d.type) {
      case 'ai-title': if (d.aiTitle) st.title = d.aiTitle; return;
      case 'system': if (d.subtype === 'turn_duration') st.ended = true; return;
      case 'assistant': {
        const m = d.message || {};
        if (m.model && m.model !== '<synthetic>') st.model = m.model;
        const rid = d.requestId || m.id;
        if (m.usage) {
          if (rid !== st.curReq) { st.curReq = rid; st.curUsage = null; st.turns++; }
          addUsage(st, st.curUsage, -1); st.curUsage = m.usage; addUsage(st, m.usage, 1);
        }
        st.ended = false;
        for (const c of Array.isArray(m.content) ? m.content : []) {
          if (c.type === 'tool_use') {
            const inp = c.input || {};
            const sum = toolSummary(c.name, inp);
            const at = ts || Date.now();
            st.lastTool = { name: c.name, text: sum, at };
            if (!inp.run_in_background) st.pending.set(c.id, { name: c.name, at });
            if (DONE_TOOLS.has(c.name)) { st.done = true; st.doneAt = at; } else if (st.done) { st.done = false; st.doneAt = null; }
            for (const v of [inp.file_path, inp.path, inp.notebook_path, inp.command]) {
              const dp = deptOfPath(v);
              if (dp) { st.hits.push(dp); if (st.hits.length > 40) st.hits.shift(); }
            }
            this.event({ t: at, aid: keyOf(st), tool: c.name, text: sum, type: DONE_TOOLS.has(c.name) ? 'done' : 'tool' });
          } else if (c.type === 'text' && c.text && c.text.trim()) {
            st.lastText = short(c.text.replace(/\*\*|`+|^#+\s*/gm, ''), 140);
          }
        }
        if (m.stop_reason === 'end_turn') {
          st.ended = true; st.pending.clear();
          if (st.kind === 'sub' && !st.done) { st.done = true; st.doneAt = ts || Date.now(); }
        }
        return;
      }
      case 'user': {
        const m = d.message || {};
        const c = m.content;
        if (Array.isArray(c)) {
          for (const x of c) if (x.type === 'tool_result') st.pending.delete(x.tool_use_id);
          const txt = c.find((x) => x.type === 'text');
          if (txt && !d.isMeta && !c.some((x) => x.type === 'tool_result')) this.onPrompt(st, txt.text, ts, d);
        } else if (typeof c === 'string' && !d.isMeta) this.onPrompt(st, c, ts, d);
        return;
      }
      default:
    }
  }

  onPrompt(st, text, ts, d) {
    if (!text) return;
    const t = text.trim();
    if (!st.firstPrompt && !t.startsWith('<')) st.firstPrompt = t.slice(0, 400);
    if (t.startsWith('<')) return;
    st.ended = false;
    if (st.kind === 'sub' && st.done) { st.done = false; st.doneAt = null; } // SendMessage ilə davam
    if (st.kind === 'main' && d.userType === 'external' && !d.isSidechain) st.lastUserAt = ts;
  }

  feedChunk(st, chunk, skipFirstPartial) {
    let text = st.partial + chunk;
    if (skipFirstPartial) { const i = text.indexOf('\n'); text = i >= 0 ? text.slice(i + 1) : ''; }
    const lines = text.split('\n');
    st.partial = lines.pop();
    if (st.partial.length > 2 * 1024 * 1024) st.partial = ''; // nəhəng yarımçıq sətir: at
    for (const l of lines) this.processLine(st, l);
  }

  async readRange(file, start, end) {
    const len = Math.max(0, end - start);
    if (!len) return '';
    const fh = await fsp.open(file, 'r');
    try {
      const buf = Buffer.alloc(len);
      await fh.read(buf, 0, len, start);
      this.bytesRead += len;
      return buf.toString('utf8');
    } finally { await fh.close(); }
  }

  async listFiles() {
    const out = [];
    let dirs = [];
    try { dirs = await fsp.readdir(PROJECTS); } catch { return out; }
    for (const name of dirs) {
      if (!isIncludedDir(name)) continue;
      const pdir = path.join(PROJECTS, name);
      let ents = [];
      try { ents = await fsp.readdir(pdir, { withFileTypes: true }); } catch { continue; }
      for (const e of ents) {
        if (e.isFile() && e.name.endsWith('.jsonl')) out.push({ file: path.join(pdir, e.name), kind: 'main', sessionId: e.name.slice(0, -6) });
        else if (e.isDirectory() && /^[0-9a-f-]{36}$/.test(e.name)) {
          const sdir = path.join(pdir, e.name, 'subagents');
          let subs = [];
          try { subs = await fsp.readdir(sdir); } catch { continue; }
          for (const s of subs) if (s.endsWith('.jsonl')) out.push({ file: path.join(sdir, s), kind: 'sub', sessionId: e.name, agentId: s.slice(0, -6).replace(/^agent-/, '') });
        }
      }
    }
    const today = startOfToday();
    const res = [];
    await Promise.all(out.map(async (f) => {
      try { const s = await fsp.stat(f.file); if (s.mtimeMs >= today) res.push({ ...f, size: s.size, mtime: s.mtimeMs }); } catch {}
    }));
    return res;
  }

  async update() {
    if (this.busy) { this.again = true; return false; }
    this.busy = true;
    let changed = false;
    try {
      const list = await this.listFiles();
      const seen = new Set();
      for (const f of list) {
        const key = f.kind === 'main' ? 's:' + f.sessionId : 'a:' + f.agentId;
        if (seen.has(key)) continue; seen.add(key);
        let st = this.files.get(key);
        if (!st) {
          st = newState(f.file, f.kind, f.sessionId, f.agentId); this.files.set(key, st);
          if (this.booted && f.kind === 'sub') this.event({ t: Date.now(), aid: 'a-' + f.agentId, type: 'spawn', parent: 's-' + f.sessionId });
        }
        if (f.size === st.size && st.loaded) { st.mtime = f.mtime; continue; }
        changed = true;
        st.mtime = f.mtime;
        await this.load(st, f.size);
      }
      for (const k of [...this.files.keys()]) if (!seen.has(k)) { this.files.delete(k); changed = true; }
    } finally { this.busy = false; }
    this.booted = true;
    if (this.again) { this.again = false; return (await this.update()) || changed; }
    return changed;
  }

  async load(st, size) {
    if (st.kind === 'sub' && !st.meta) {
      try { st.meta = JSON.parse(await fsp.readFile(st.file.replace(/\.jsonl$/, '.meta.json'), 'utf8')); } catch { st.meta = {}; }
    }
    if (!st.loaded) {
      st.loaded = true;
      // baş: cwd, ilk prompt, başlama vaxtı
      this.feedChunk(st, await this.readRange(st.file, 0, Math.min(HEAD_BYTES, size)), false);
      st.partial = '';
      const fp = st.firstPrompt, sa = st.startedAt;
      if (size > HEAD_BYTES) {
        // son hissə: son alət, status, son mətn (token/turn sayı bu hissədən başlayır → "≈")
        const from = Math.max(HEAD_BYTES, size - TAIL_BYTES);
        this.feedChunk(st, await this.readRange(st.file, from, size), from > HEAD_BYTES);
        st.approx = from > HEAD_BYTES;
      } else st.approx = false;
      st.firstPrompt = fp || st.firstPrompt; st.startedAt = sa || st.startedAt;
      st.offset = size; st.size = size;
      return;
    }
    if (size < st.offset) { Object.assign(st, newState(st.file, st.kind, st.sessionId, st.agentId), { meta: st.meta }); return this.load(st, size); }
    // artım (inkremental): yalnız yeni byte-lar
    let from = st.offset;
    if (size - from > MAX_CHUNK) { from = size - MAX_CHUNK; st.partial = ''; st.approx = true; }
    this.feedChunk(st, await this.readRange(st.file, from, size), from !== st.offset);
    st.offset = size; st.size = size;
  }

  agents(now = Date.now()) {
    const today = startOfToday();
    const mains = new Map();
    for (const st of this.files.values()) if (st.kind === 'main') mains.set(st.sessionId, st);
    const out = [];
    let founderLast = 0;
    const deptCache = new Map();
    const deptOf = (st) => {
      if (deptCache.has(st)) return deptCache.get(st);
      let d = null;
      if (st.kind === 'main') d = deptOfPath(st.cwd) || 'boss';
      else {
        const counts = {};
        for (const h of st.hits) counts[h] = (counts[h] || 0) + 1;
        const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
        if (best) d = best[0];
        else {
          const txt = (st.meta?.description || '') + ' ' + (st.firstPrompt || '').slice(0, 200);
          const r = DEPT_RULES.find((x) => DEPT_KEYS.has(x.dept) && x.re.test(txt));
          if (r) d = r.dept;
        }
        if (!d) { const p = mains.get(st.sessionId); d = p ? deptOf(p) : 'boss'; }
      }
      deptCache.set(st, d);
      return d;
    };
    const isRunner = (st) => st.kind === 'main' && ((st.entrypoint && st.entrypoint.startsWith('sdk')) || (!st.entrypoint && st.permissionMode === 'dontAsk'));
    const isCli = (st) => st.kind === 'main' && !isRunner(st);

    let bossMain = null;
    for (const st of this.files.values()) {
      if (isCli(st) && deptOf(st) === 'boss' && (!bossMain || st.mtime > bossMain.mtime)) bossMain = st;
      if (isCli(st) && st.lastUserAt) founderLast = Math.max(founderLast, st.lastUserAt);
    }

    for (const st of this.files.values()) {
      const since = now - st.mtime;
      const runnerSession = isRunner(st);
      const interactive = st.kind === 'main' ? !runnerSession : !st.meta?.requestNonInteractive;
      let pendingTool = null;
      for (const p of st.pending.values()) if (!pendingTool || p.at > pendingTool.at) pendingTool = p;
      const chief = st === bossMain;

      let status;
      if (st.done) status = now - (st.doneAt || st.mtime) < LINGER_MS ? 'idle' : 'gone';
      else if (pendingTool && interactive && !NO_WAIT_TOOLS.has(pendingTool.name) && now - pendingTool.at > WAIT_MS && since > WAIT_MS && since < IDLE_MS) status = 'waiting';
      else if (since <= ACTIVE_MS && !st.ended) status = 'working';
      else if (pendingTool && NO_WAIT_TOOLS.has(pendingTool.name) && since < IDLE_MS && !st.ended) status = 'working';
      else if (since <= IDLE_MS) status = 'idle';
      else status = chief && st.mtime >= today ? 'idle' : 'gone';

      const dept = deptOf(st);
      let name;
      if (st.kind === 'main') name = chief ? 'Baş agent' : st.title ? short(st.title, 26) : 'Session-' + st.sessionId.slice(0, 4);
      else name = st.meta?.description ? short(st.meta.description, 30) : st.firstPrompt ? short(st.firstPrompt.split('\n')[0], 26) : 'Agent-' + String(st.agentId).slice(-4);

      let activity = null;
      if (status === 'waiting') activity = `İcazə gözləyir: ${pendingTool.name}`;
      else if (st.done) activity = 'İşi bitirdi, hesabat verdi';
      else if (st.ended) activity = 'Cavab verdi, növbəti tapşırığı gözləyir';

      out.push({
        id: keyOf(st),
        kind: runnerSession ? 'runner-session' : st.kind === 'main' ? 'session' : 'subagent',
        role: chief ? 'chief' : st.kind === 'main' ? 'session' : 'subagent',
        name, dept, status, done: st.done,
        parent: st.kind === 'sub' ? 's-' + st.sessionId : null,
        model: st.model ? st.model.replace(/^claude-/, '') : null,
        tool: st.lastTool, text: st.lastText, activity,
        title: st.title ? short(st.title, 60) : null,
        task: st.kind === 'sub' ? short(st.meta?.description || st.firstPrompt?.split('\n')[0], 80) : null,
        promptKey: runnerSession ? short(st.firstPrompt, 40) : undefined,
        startedAt: st.startedAt, lastAt: Math.max(st.lastAt || 0, st.mtime),
        turns: st.turns, tokensIn: st.tokIn, tokensOut: st.tokOut, approx: st.approx,
      });
    }
    return { agents: out, founderLast };
  }
}

const keyOf = (st) => (st.kind === 'main' ? 's-' + st.sessionId : 'a-' + st.agentId);
