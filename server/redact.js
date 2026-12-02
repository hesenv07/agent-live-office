// All text sent to the browser passes through here: shortened, and anything that looks like a secret is masked.
import os from 'node:os';

const HOME = os.homedir();

const PATTERNS = [
  /sk-[A-Za-z0-9_-]{8,}/g,                       // Anthropic / OpenAI
  /gh[pousr]_[A-Za-z0-9]{12,}/g,                 // GitHub
  /github_pat_[A-Za-z0-9_]{12,}/g,
  /xox[abprs]-[A-Za-z0-9-]{8,}/g,                // Slack
  /AKIA[0-9A-Z]{12,}/g,                          // AWS
  /AIza[0-9A-Za-z_-]{20,}/g,                     // Google
  /\b\d{8,10}:[A-Za-z0-9_-]{30,}\b/g,            // Telegram bot token
  /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g, // JWT
  /(bearer|authorization)[:\s]+\S+/gi,
  /\b(api[_-]?key|token|secret|password|passwd|pwd|auth|oauth[_-]?token|access[_-]?key)\b\s*[=:]\s*\S+/gi,
  /\b[A-Fa-f0-9]{32,}\b/g,                       // long hex
  /\b[A-Za-z0-9+/_-]{40,}={0,2}/g,               // long base64-like
];

export function redact(s) {
  if (s == null) return '';
  let t = String(s);
  for (const re of PATTERNS) t = t.replace(re, '•••');
  return t;
}

export function short(s, n = 80) {
  if (s == null) return '';
  let t = String(s).replace(/\s+/g, ' ').trim();
  t = t.split(HOME).join('~');
  t = redact(t);
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}

// File path: last 2 segments only, never contents.
export function shortPath(p) {
  if (!p) return '';
  const parts = String(p).split('/').filter(Boolean);
  return short(parts.slice(-2).join('/'), 60);
}

// tool_use → short summary (never file contents)
export function toolSummary(name, input = {}) {
  try {
    switch (name) {
      case 'Bash': return short(input.description || input.command);
      case 'Read': case 'Write': case 'Edit': case 'MultiEdit': case 'NotebookEdit':
        return shortPath(input.file_path || input.notebook_path);
      case 'Glob': return short(input.pattern);
      case 'Grep': return short(input.pattern, 50);
      case 'WebFetch': {
        try { return new URL(input.url).hostname; } catch { return 'web'; }
      }
      case 'WebSearch': return short(input.query);
      case 'Agent': case 'Task': return short(input.description || input.subagent_type);
      case 'TodoWrite': return 'task list';
      case 'Skill': return short(input.skill || input.command);
      default: return short(input.description || input.query || input.url || '', 60);
    }
  } catch { return ''; }
}
