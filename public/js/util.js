// Small helpers: formatting, escaping, markdown → HTML, hashing.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export const hhmm = (t) => (t ? new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }) : '—');

export function ago(t, now = Date.now()) {
  if (!t) return '—';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 10) return 'just now';
  if (s < 60) return `${s} s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min ago`;
}

export function until(t, now = Date.now()) {
  if (!t) return '—';
  const m = Math.max(0, Math.round((t - now) / 60000));
  const h = Math.floor(m / 60);
  return h ? `in ${h} h ${m % 60} min` : `in ${m} min`;
}

export function dur(from, to = Date.now()) {
  if (!from) return '—';
  const m = Math.max(0, Math.round((to - from) / 60000));
  const h = Math.floor(m / 60);
  return h ? `${h} h ${m % 60} min` : `${m} min`;
}

export function num(n) {
  if (n == null) return '—';
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1) + 'K';
  return String(n);
}

// Very simple markdown: headings, bullets, bold, code, link text.
export function md(src) {
  if (!src) return '';
  const inline = (s) => esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  const out = []; let list = null;
  for (const raw of src.split('\n')) {
    const l = raw.trimEnd();
    const li = l.match(/^\s*(?:[-*]|\d+\.)\s+(.*)$/);
    if (li) { if (!list) { list = []; } list.push(`<li>${inline(li[1])}</li>`); continue; }
    if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; }
    if (!l.trim()) continue;
    if (l.startsWith('```')) continue;
    const h = l.match(/^#{1,4}\s+(.*)$/);
    out.push(h ? `<h4>${inline(h[1])}</h4>` : `<p>${inline(l)}</p>`);
  }
  if (list) out.push(`<ul>${list.join('')}</ul>`);
  return out.join('');
}

export const STATUS = {
  working: { label: 'Working', color: '#3BE38B' },
  waiting: { label: 'Waiting for permission', color: '#FFB020' },
  idle: { label: 'Idle', color: '#9AA6BF' },
  sleeping: { label: 'Asleep', color: '#6C7AA0' },
};

export const TOOL_AZ = {
  Bash: 'Terminal', Read: 'Reading', Edit: 'Editing', Write: 'Writing', MultiEdit: 'Editing', Grep: 'Search', Glob: 'File search',
  WebFetch: 'Web', WebSearch: 'Web search', Agent: 'Subagent', Task: 'Subagent', TodoWrite: 'Plan', Skill: 'Skill',
};
