// HTML overlay: HUD, komanda siyahısı, agent / otaq / KPI paneli (mobil: bottom sheet).
import { DEPT } from './layout.js';
import { esc, md, hhmm, ago, until, dur, num, STATUS, TOOL_AZ } from './util.js';

const $ = (s, r = document) => r.querySelector(s);

export class UI {
  constructor(handlers) {
    this.h = handlers;
    this.state = null;
    this.sel = null; // {type:'agent'|'room'|'kpi', id}
    this.panel = $('#panel');
    this.body = $('#panel .body');
    $('#panel .close').addEventListener('click', () => this.close());
    $('#btn-home').addEventListener('click', () => this.h.home());
    $('#btn-cinema').addEventListener('click', () => this.h.cinema());
    $('#btn-quality').addEventListener('click', (e) => { const q = this.h.quality(); e.currentTarget.querySelector('span').textContent = q === 'high' ? 'Yüksək' : 'Orta'; });
    this.setQualityLabel = (q) => { $('#btn-quality span').textContent = q === 'high' ? 'Yüksək' : 'Orta'; };
    $('#btn-labels').addEventListener('click', (e) => { document.body.classList.toggle('no-labels'); e.currentTarget.classList.toggle('off'); });
    $('#btn-roster').addEventListener('click', () => document.body.classList.toggle('roster-open'));
    // v4: otaq menyusu + kamera düymələri
    $('#btn-jump').addEventListener('click', (e) => { e.stopPropagation(); this.toggleJump(); });
    $('#jump').addEventListener('click', (e) => { const b = e.target.closest('[data-jump]'); if (b) { this.toggleJump(false); this.h.jump?.(b.dataset.jump); } });
    document.addEventListener('pointerdown', (e) => { if (!$('#jump').hidden && !e.target.closest('#jump, #btn-jump')) this.toggleJump(false); });
    addEventListener('keydown', (e) => {
      if (e.target.closest?.('input, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') { this.toggleJump(false); this.close(); }
      const n = Number(e.key); if (n >= 1 && n <= 9 && this.jumpKeys?.[n - 1]) this.h.jump?.(this.jumpKeys[n - 1]);
    });
    $('#nav').addEventListener('click', (e) => { const b = e.target.closest('[data-nav]'); if (b) this.h.nav?.(b.dataset.nav); });
    $('#feed').addEventListener('click', (e) => { const f = e.target.closest('[data-feed]'); if (f) { document.body.classList.remove('feed-open'); this.onFeedClick?.(f.dataset.feed); } });
    $('#ticker').addEventListener('click', () => document.body.classList.toggle('feed-open'));
    $('#roster').addEventListener('click', (e) => {
      const row = e.target.closest('[data-agent]'); if (row) this.h.selectAgent(row.dataset.agent, true);
      const rm = e.target.closest('[data-room]'); if (rm) this.h.selectRoom(rm.dataset.room, true);
    });
    this.body.addEventListener('click', (e) => {
      const a = e.target.closest('[data-agent]'); if (a) this.h.selectAgent(a.dataset.agent, true);
      const r = e.target.closest('[data-room]'); if (r) this.h.selectRoom(r.dataset.room, true);
    });
    // bottom sheet: başlığı sürüşdürüb bağla
    let y0 = null;
    const grip = $('#panel .grip');
    grip.addEventListener('pointerdown', (e) => { y0 = e.clientY; grip.setPointerCapture(e.pointerId); });
    grip.addEventListener('pointerup', (e) => { if (y0 != null && e.clientY - y0 > 60) this.close(); else this.panel.classList.toggle('expanded'); y0 = null; });
    setInterval(() => { this.clock(); if (this.sel) this.renderPanel(); }, 1000);
    this.clock();
    if (matchMedia('(max-width: 1700px)').matches) document.body.classList.remove('roster-open');
  }

  toggleJump(open) {
    const el = $('#jump'); const show = open ?? el.hidden;
    el.hidden = !show; $('#btn-jump').setAttribute('aria-expanded', String(show));
    if (show) el.querySelector('button')?.focus({ preventScroll: true });
  }
  // items: [{ key, name, color }]
  setJumpItems(items) {
    this.jumpKeys = items.map((i) => i.key);
    $('#jump .items').innerHTML = items.map((i, n) => `<button role="menuitem" data-jump="${esc(i.key)}" style="--c:${i.color}"><i></i>${esc(i.name)}${n < 9 ? `<kbd>${n + 1}</kbd>` : ''}</button>`).join('');
  }

  clock() {
    $('#clock').textContent = new Date().toLocaleTimeString('az-AZ', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  }

  setConn(ok) {
    const el = $('#conn');
    el.classList.toggle('off', !ok);
    el.querySelector('span').textContent = ok ? 'Canlı' : 'Bağlantı yoxdur';
  }

  update(state) {
    this.state = state;
    const k = state.kpi || {};
    $('#k-active').textContent = k.activeNow ?? 0;
    this.renderFeed(state.feed || []);
    $('#k-today').textContent = k.agentsToday ?? 0;
    $('#k-runs').textContent = k.runsToday ?? 0;
    $('#k-wait').textContent = k.waiting ?? 0;
    $('#kpi-wait').classList.toggle('hot', (k.waiting || 0) > 0);
    const stop = $('#stop');
    stop.hidden = !state.stop; if (state.stop) stop.textContent = `STOP: ${state.stop}`;
    this.renderRoster();
    if (this.sel) this.renderPanel();
  }

  renderRoster() {
    const s = this.state; if (!s) return;
    const order = Object.values(s.rooms).sort((a, b) => (a.order ?? 100) - (b.order ?? 100)).map((r) => r.key);
    const rank = { working: 0, waiting: 1, idle: 2, sleeping: 3 };
    let html = '';
    for (const key of order) {
      const list = s.agents.filter((a) => a.dept === key).sort((a, b) => rank[a.status] - rank[b.status] || (a.name > b.name ? 1 : -1));
      const d = DEPT[key];
      const act = list.filter((a) => a.status === 'working' || a.status === 'waiting').length;
      if (!d) continue;
      html += `<div class="grp"><button class="grp-h" data-room="${key}" style="--c:${d.color}"><i></i>${esc(d.name)}<em class="${act ? 'on' : ''}">${act ? `${act} işləyir` : 'sakit'}</em></button>`;
      for (const a of list) {
        const st = STATUS[a.status] || STATUS.idle;
        const sub = a.status === 'working' && a.tool ? `${esc(a.tool.name)}${a.tool.text ? ' · ' + esc(a.tool.text) : ''}` : esc(a.activity || st.label);
        html += `<button class="row ${this.sel?.id === a.id ? 'sel' : ''}" data-agent="${esc(a.id)}"><i style="background:${st.color}"></i><span class="n">${esc(a.name)}</span><span class="s">${sub}</span></button>`;
      }
      html += '</div>';
    }
    $('#roster .list').innerHTML = html;
  }

  renderFeed(feed) {
    const list = $('#feed .items'); if (!list) return;
    this.seenFeed ||= new Set();
    const fresh = this.seenFeed.size > 0;
    const html = feed.map((e) => {
      const d = DEPT[e.dept] || DEPT.boss || { color: '#fff', name: e.dept };
      const key = `${e.t}|${e.aid}|${e.type}|${e.tool}`;
      const isNew = fresh && !this.seenFeed.has(key);
      let body;
      if (e.type === 'spawn') body = `<b>${esc(e.parentName || 'Baş agent')}</b> → yeni agent: <b>${esc(e.name)}</b>`;
      else if (e.type === 'done') body = `<b>${esc(e.name)}</b> işi bitirdi, hesabat verdi`;
      else body = `<b>${esc(e.name)}</b> <span class="tool">${esc(e.tool)}</span> <span class="tx">${esc(e.text || '')}</span>`;
      return `<button class="fi ${e.type} ${isNew ? 'new' : ''}" data-feed="${esc(e.aid)}" style="--c:${d.color}"><time>${hhmm(e.t)}</time><i></i><span class="room">${esc(d.name)}</span><span class="body">${body}</span></button>`;
    }).join('') || '<div class="empty">Hələ hadisə yoxdur. Agent işə başlayan kimi burada görünəcək.</div>';
    for (const e of feed) this.seenFeed.add(`${e.t}|${e.aid}|${e.type}|${e.tool}`);
    if (html !== this._feedHtml) { list.innerHTML = html; this._feedHtml = html; }
    const top = feed[0];
    const tk = $('#ticker');
    if (tk && top) { const d = DEPT[top.dept] || {}; tk.style.setProperty('--c', d.color || '#fff'); tk.querySelector('.tx').innerHTML = `<time>${hhmm(top.t)}</time> <b>${esc(top.name)}</b> · ${esc(top.type === 'spawn' ? 'başladı' : top.type === 'done' ? 'bitirdi' : top.tool)} <span>${esc(top.text || '')}</span>`; }
  }

  open(sel) { this.sel = sel; this.panel.classList.add('open'); document.body.classList.add('panel-open'); this.renderPanel(); this.renderRoster(); }
  close() { this.sel = null; this.panel.classList.remove('open', 'expanded'); document.body.classList.remove('panel-open'); this.h.cleared?.(); this.renderRoster(); }

  renderPanel() {
    const s = this.state; if (!s || !this.sel) return;
    let html = '';
    if (this.sel.type === 'agent') {
      const a = s.agents.find((x) => x.id === this.sel.id) || this.h.npc?.(this.sel.id);
      html = a ? this.agentHtml(a, s) : `<div class="empty">Agent ofisdən çıxdı.</div>`;
    } else if (this.sel.type === 'room') html = this.roomHtml(this.sel.id, s);
    else html = this.kpiHtml(s);
    if (html !== this._last) { this.body.innerHTML = html; this._last = html; }
  }

  agentHtml(a, s) {
    const d = a.color ? { color: a.color, name: DEPT[a.dept]?.name || 'Ofis' } : DEPT[a.dept] || DEPT.boss;
    const st = STATUS[a.status] || STATUS.idle;
    const persona = this.h.personaOf?.(a.id);
    const initials = a.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
    const kind = { human: 'İnsan', session: 'Claude Code session', subagent: 'Subagent', runner: 'Daimi heyət · planlı runner', roster: 'Daimi heyət', npc: 'Ofis heyəti (agent deyil)' }[a.kind] || a.kind;
    const parent = a.parent ? s.agents.find((x) => x.id === a.parent) : null;
    const tool = a.tool ? `<div class="tool"><span class="chip" style="--c:${d.color}">${esc(a.tool.name)}</span><span class="az">${esc(TOOL_AZ[a.tool.name] || '')}</span><p>${esc(a.tool.text || '')}</p><small>${ago(a.tool.at)}</small></div>` : '';
    const rows = [
      ['Növ', kind],
      ['Model', a.model || '—'],
      a.startedAt ? ['Başladı', `${hhmm(a.startedAt)} · ${dur(a.startedAt, a.lastAt || Date.now())}`] : null,
      a.lastAt ? ['Son aktivlik', ago(a.lastAt)] : null,
      a.turns != null ? ['Turn', `${num(a.turns)}${a.approx ? ' ≈' : ''}`] : null,
      a.tokensIn != null ? ['Token (giriş / çıxış)', `${num(a.tokensIn)} / ${num(a.tokensOut)}${a.approx ? ' ≈' : ''}`] : null,
      a.schedule ? ['Cədvəl', `hər gün ${a.schedule}${a.scheduled ? '' : ' · launchd yüklənməyib'}`] : null,
      a.nextRun ? ['Növbəti run', `${hhmm(a.nextRun)} · ${until(a.nextRun)}`] : null,
      a.lastRun ? ['Son run', `${a.lastRun.date} ${a.lastRun.time}${a.lastRun.exit ? ' · exit ' + a.lastRun.exit : ''}`] : null,
    ].filter(Boolean);
    return `
      <div class="head" style="--c:${d.color}">
        <div class="avatar">${esc(initials)}</div>
        <div><h2>${esc(a.name)}</h2><div class="sub">${esc(a.title && a.kind !== 'session' ? a.title : persona?.title || '')}</div>
          <div class="tags"><button class="chip" data-room="${a.dept}" style="--c:${d.color}">${esc(d.name)}</button><span class="pill" style="--c:${st.color}">${st.label}</span></div></div>
      </div>
      ${a.activity ? `<div class="activity">${esc(a.activity)}</div>` : ''}
      ${a.task ? `<section><h3>Tapşırıq</h3><p>${esc(a.task)}</p></section>` : ''}
      ${tool ? `<section><h3>Son alət</h3>${tool}</section>` : ''}
      ${a.text ? `<section><h3>Son cavab</h3><p class="quote">${esc(a.text)}</p></section>` : ''}
      ${parent ? `<section><h3>Rəhbər</h3><button class="link" data-agent="${esc(parent.id)}">${esc(parent.name)}</button></section>` : ''}
      <dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
  }

  roomHtml(key, s) {
    if (key === 'lounge') return this.kpiHtml(s);
    const r = s.rooms[key]; const d = DEPT[key];
    if (!r) return '';
    const agents = s.agents.filter((a) => a.dept === key);
    const runners = r.runners || [];
    return `
      <div class="head" style="--c:${d.color}"><div class="avatar room"></div>
        <div><h2>${esc(d.name)}</h2><div class="sub">${esc(r.mission || '')}</div></div></div>
      <div class="stats">
        <div><b>${agents.filter((a) => a.status === 'working' || a.status === 'waiting').length}</b><span>aktiv</span></div>
        <div><b>${agents.length}</b><span>agent</span></div>
        ${key !== 'boss' ? `<div><b>${r.hasInbox ? r.inbox : '—'}</b><span>INBOX</span></div>` : ''}
      </div>
      ${r.current ? `<section><h3>${esc(r.current.heading)}</h3><div class="md">${md(r.current.text)}</div></section>` : ''}
      ${runners.length ? `<section><h3>Planlı işlər (launchd)</h3>${runners.map((x) => `<div class="runner"><b>${esc(x.name)}</b><span>hər gün ${x.schedule}</span><span>növbəti: ${hhmm(x.nextRun)} (${until(x.nextRun)})</span>${x.scheduled ? '' : '<span class="warn">yüklənməyib</span>'}${x.skipToday ? '<span class="warn">bu gün skip</span>' : ''}</div>`).join('')}</section>` : ''}
      <section><h3>Agentlər</h3>${agents.length ? agents.map((a) => `<button class="arow" data-agent="${esc(a.id)}"><i style="background:${(STATUS[a.status] || STATUS.idle).color}"></i>${esc(a.name)}<small>${(STATUS[a.status] || STATUS.idle).label}</small></button>`).join('') : '<p class="muted">İndi heç kim yoxdur.</p>'}</section>
      ${r.latestReport ? `<section><h3>Son hesabat</h3><p><b>${esc(r.latestReport.title)}</b></p><p class="muted small">${esc(r.latestReport.file)}</p><div class="md small">${md(r.latestReport.excerpt)}</div></section>` : ''}`;
  }

  kpiHtml(s) {
    const k = s.kpi || {};
    const lt = k.lastTest;
    return `
      <div class="head" style="--c:#C9A8FF"><div class="avatar room"></div><div><h2>Wallboard</h2><div class="sub">Şirkət KPI-ları, canlı</div></div></div>
      <div class="stats">
        <div><b>${k.activeNow ?? 0}</b><span>aktiv indi</span></div>
        <div><b>${k.agentsToday ?? 0}</b><span>bu gün agent</span></div>
        <div><b>${k.runsToday ?? 0}</b><span>run bu gün</span></div>
        <div><b>${k.artCount ?? 0}</b><span>Scrapyard art</span></div>
      </div>
      <dl>
        <dt>Son hesabat</dt><dd>${esc(k.latestReport?.title || '—')}</dd>
        <dt>Son test</dt><dd>${lt ? `${lt.status === 'passed' ? '✓ keçdi' : '✗ xəta'} ${esc(lt.text || '')} <small class="muted">(${esc(lt.source)})</small>` : '—'}</dd>
        <dt>İcazə gözləyən</dt><dd>${k.waiting ?? 0}</dd>
        <dt>Xətalı run bu gün</dt><dd>${k.runsFailedToday ?? 0}</dd>
      </dl>`;
  }
}
