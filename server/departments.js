// Department auto-discovery: departments/<folder> = one room.
// Name/color/staff: departments/<x>/office.json (otherwise the STATE.md title + defaults).
import fsp from 'node:fs/promises';
import path from 'node:path';
import { DEPARTMENTS_DIR, PALETTE } from './config.js';

const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const title = (s) => s.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

// Title suffixes stripped from the STATE.md "# <Name> department" heading.
// Also accept Azerbaijani headings (the Azerbaijani "department" suffixes).
const AZ_TITLE_SUFFIXES = ['şöbəsi', 'Departament'];
const SUFFIX = ['department', ...AZ_TITLE_SUFFIXES].join('|');
const TITLE_RE = new RegExp(`^#\\s+(.+?)(?:\\s+(?:${SUFFIX}))?(?::|\\s*$)`, 'im');
const SUFFIX_RE = new RegExp(`\\s*(${SUFFIX}).*$`, 'i');

let cache = { at: 0, list: [] };

export async function discoverDepartments(maxAgeMs = 1500) {
  if (Date.now() - cache.at < maxAgeMs) return cache.list;
  let ents = [];
  try { ents = await fsp.readdir(DEPARTMENTS_DIR, { withFileTypes: true }); } catch {}
  const list = [];
  for (const e of ents) {
    if (!e.isDirectory() || e.name.startsWith('.') || e.name.startsWith('_')) continue;
    const dir = path.join(DEPARTMENTS_DIR, e.name);
    let cfg = {};
    try { cfg = JSON.parse(await fsp.readFile(path.join(dir, 'office.json'), 'utf8')); } catch {}
    if (!cfg.name) {
      try {
        const md = await fsp.readFile(path.join(dir, 'state/STATE.md'), 'utf8');
        const m = md.match(TITLE_RE);
        if (m) cfg.name = m[1].replace(SUFFIX_RE, '').trim();
      } catch {}
    }
    const key = e.name;
    const roster = Array.isArray(cfg.roster) ? cfg.roster.slice(0, 6).map((r, i) => ({
      id: String(r.id || `m${i}`), name: String(r.name || `Agent ${i + 1}`), role: String(r.role || ''),
      persona: r.persona || null, props: Array.isArray(r.props) ? r.props : [], desk: Array.isArray(r.desk) ? r.desk : null,
      model: r.model || null, schedule: r.schedule || null,
    })) : [];
    list.push({
      key, folder: `departments/${key}`, name: cfg.name || title(key),
      color: cfg.color || PALETTE[hash(key) % PALETTE.length],
      order: Number.isFinite(cfg.order) ? cfg.order : 100, roster,
    });
  }
  list.sort((a, b) => a.order - b.order || a.key.localeCompare(b.key));
  cache = { at: Date.now(), list };
  return list;
}
