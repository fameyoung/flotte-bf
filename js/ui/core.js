/* FlotteBF Pro v3 — UI core: helpers, toast, dialog, sheet, dropdown, form parts, Burkina map.
   Programmed only against the public contract API (window.FBF / window.FBF_GPS). */
window.FBFUI = window.FBFUI || {};
(function (U) {
  const F = () => window.FBF;
  U.F = F;
  U.t = (k, v) => { const f = F(); return f ? f.t(k, v) : k; };
  U.esc = s => String(s && typeof s === 'object' && typeof s.name === 'string' ? s.name : s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.num = s => { const n = parseFloat(String(s ?? '').replace(/\s|\u00a0/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
  U.CL = { amber: '#f59e0b', blue: '#3b82f6', green: '#10b981', purple: '#8b5cf6', red: '#ef4444', cyan: '#06b6d4' };
  U.vehColor = v => U.CL[(v && v.color) || 'blue'] || '#3b82f6';
  U.vehs = () => F().vehicles();
  U.veh = id => F().vehicles({ includeArchived: true }).find(v => v.id === id) || null;
  U.vehName = id => { const v = U.veh(id); return v ? v.name : '—'; };
  U.cats = () => F().categories();
  U.catName = c => {
    const en = { fuel: 'Fuel', maintenance: 'Maintenance', tires: 'Tires', insurance: 'Insurance', allowance: 'Driver allowance', toll: 'Tolls & fines', inspection: 'Inspection', other: 'Other' };
    if (!c || !c.name) return '';
    const lang = F().getSettings().lang;
    if (lang === 'en' && en[c.id]) return en[c.id];
    return c.name[lang] || c.name.en || c.name.nl || c.name.fr || '';
  };

  /* ---------- formatting (mirrors the contract: XOF integer, EUR via eurRate) ---------- */
  const nfXof = () => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
  U.settings = () => F().getSettings();
  U.money = (x, opt) => F().fmtMoney(x, opt);
  U.moneyHtml = x => { const s = U.money(x), m = s.match(/^(.*?)(FCFA|€)$/); return m ? `<span class="money-value">${U.esc(m[1].trim())}<small class="money-unit"> ${U.esc(m[2])}</small></span>` : U.esc(s); };
  U.isEur = () => U.settings().currency === 'EUR';
  U.asXof = x => F().fmtNum(Math.round(x)) + ' FCFA';
  U.asEur = x => F().fmtNum(x / (U.settings().eurRate || 655.957), 2) + ' €';
  U.moneyParts = x => U.isEur() ? { main: U.asEur(x), sub: U.asXof(x) } : { main: U.asXof(x), sub: U.asEur(x) };
  U.moneyOther = x => U.isEur() ? U.asXof(x) : U.asEur(x);
  U.toXof = v => U.isEur() ? v * (U.settings().eurRate || 655.957) : v;
  U.fromXof = x => U.isEur() ? x / (U.settings().eurRate || 655.957) : x;
  U.cur = () => U.isEur() ? '€' : 'FCFA';
  U.compact = x => { if (U.isEur()) return F().fmtNum(x / (U.settings().eurRate || 655.957), 0) + ' €'; if (x >= 1e6) return F().fmtNum(x / 1e6, x >= 1e7 ? 0 : 1) + ' M'; if (x >= 1000) return F().fmtNum(x / 1000, x >= 1e4 ? 0 : 1) + ' k'; return F().fmtNum(x, 0); };
  U.fmtNum = (n, d) => F().fmtNum(n, d);
  U.fmtKm = n => F().fmtKm(n);
  U.fmtCons = n => F().fmtConsumption(n);
  U.fmtDate = iso => F().fmtDate(iso);
  U.fmtDT = iso => { if (!iso) return ''; const d = new Date(iso); const lang = F().getSettings().lang; const loc = lang === 'en' ? 'en-US' : lang === 'nl' ? 'nl-NL' : 'fr-FR'; return isNaN(d) ? String(iso) : new Intl.DateTimeFormat(loc, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d); };
  /* Re-render a form view without losing what the user already typed (e.g. after adding a receipt photo). */
  U.refreshKeep = sel => {
    const old = document.querySelector(sel), vals = {};
    if (old) [...old.elements].forEach(el => { if (!el.name || el.type === 'file' || el.type === 'submit' || el.type === 'button') return; vals[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
    U.refresh();
    const nf = document.querySelector(sel); if (!nf) return;
    Object.entries(vals).forEach(([n, v]) => { const el = nf.elements[n]; if (!el || el.type === 'file' || typeof el.length === 'number' && !el.tagName) return; if (el.type === 'checkbox') el.checked = v; else el.value = v; });
    const trig = nf.elements.amount || nf.elements.odometer; trig?.dispatchEvent(new Event('input', { bubbles: true }));
  };
  U.nowLocal = () => { const d = new Date(); d.setSeconds(0, 0); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  U.periods = [['month', 'period.month'], ['quarter', 'period.quarter'], ['year', 'period.year'], ['all', 'period.all']];
  U.periodLabel = p => U.t('period.' + p);
  U.statusBadge = st => `<span class="badge st-${U.esc(st)}"><i></i>${U.esc(U.t('status.' + st))}</span>`;
  U.progressOf = st => ({ created: 0.08, assigned: 0.3, started: 0.5, enroute: 0.72, delivered: 0.95 }[st] ?? 0);

  /* ---------- persistent UI preferences (not part of the data model) ---------- */
  const PKEY = 'flottebf.v3.ui';
  const PDEF = () => ({ chartVals: 'bar', tripsView: 'kanban', widgetOrder: null, flowTab: 'flow', flowMeta: { name: '', desc: '' }, flowFields: [], flowRules: [], flowLife: {}, histLimit: 30, gpsAdapter: 'teltonika', histShowArchived: false });
  let prefs = PDEF();
  try { prefs = Object.assign(PDEF(), JSON.parse(localStorage.getItem(PKEY) || '{}')); } catch (e) { /* ignore */ }
  U.prefs = prefs;
  U.savePrefs = () => { try { localStorage.setItem(PKEY, JSON.stringify(prefs)); } catch (e) { /* ignore */ } };

  /* per-route ephemeral state, cleared on navigation */
  U.routeState = {};
  U.rs = (k, init) => { if (U.routeState[k] === undefined) U.routeState[k] = typeof init === 'function' ? init() : init; return U.routeState[k]; };

  /* ---------- small dom helpers ---------- */
  U.q = (sel, root) => (root || document).querySelector(sel);
  U.delegate = (root, evt, sel, fn) => root.addEventListener(evt, e => { const el = e.target.closest(sel); if (el && root.contains(el)) fn(el, e); });
  U.go = hash => { location.hash = hash; };

  /* ---------- toast ---------- */
  let toastTimer = null;
  // action = { label, onClick }: een knop in de toast (bv. Ongedaan maken); de toast blijft dan 10 seconden staan.
  U.toast = (msg, kind, action) => {
    const el = document.getElementById('toast'); if (!el) return;
    el.className = 'toast show ' + (kind || 'ok') + (action ? ' has-act' : '');
    el.innerHTML = U.icon(kind === 'error' ? 'alert' : kind === 'info' ? 'info' : 'check') + '<span>' + U.esc(msg) + '</span>'
      + (action ? `<button type="button" class="toast-act" data-testid="toast-undo">${U.esc(action.label)}</button>` : '');
    clearTimeout(toastTimer);
    if (action) el.querySelector('.toast-act').onclick = () => { clearTimeout(toastTimer); el.className = 'toast'; action.onClick(); };
    toastTimer = setTimeout(() => { el.className = 'toast'; }, action ? 10000 : 2800);
  };
  // Na een verwijdering: melding met Ongedaan maken (zet het laatst verwijderde item uit de prullenbak terug).
  U.toastDeleted = msg => {
    const F = window.FBF, e = F && F.lastTrash ? F.lastTrash() : null;
    U.toast(msg || U.t('msg.deleted'), 'ok', e ? { label: U.t('trash.undo'), onClick: () => { try { F.restoreTrash(e.id); U.toast(U.t('trash.restored')); } catch (err) { U.err(err); } } } : null);
  };
  U.err = e => { U.toast(e && e.message ? e.message : String(e), 'error'); };

  /* ---------- dialog / confirm (no alert/confirm) ---------- */
  let dialogOnClose = null;
  U.dialog = function (o) {
    const ov = document.getElementById('overlay');
    const acts = o.actions || [];
    ov.innerHTML = `<div class="dlg-bg"><div class="dlg${o.wide ? ' dlg-wide' : ''}" role="dialog" aria-modal="true" aria-label="${U.esc(o.title)}">
      <div class="dlg-head"><h3>${U.esc(o.title)}</h3><button type="button" class="icon-btn" data-close aria-label="${U.esc(U.t('a.close'))}">${U.icon('x')}</button></div>
      <div class="dlg-body">${o.body || ''}</div>
      ${acts.length ? `<div class="dlg-foot">${acts.map((a, i) => `<button type="button" class="btn ${a.kind || 'btn-ghost'}" data-act="${i}">${a.icon ? U.icon(a.icon) : ''}<span>${U.esc(a.label)}</span></button>`).join('')}</div>` : ''}
    </div></div>`;
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    const close = () => { document.removeEventListener('keydown', onKey); ov.classList.remove('open'); ov.innerHTML = ''; if (dialogOnClose) { const f = dialogOnClose; dialogOnClose = null; f(); } };
    dialogOnClose = o.onClose || null;
    document.addEventListener('keydown', onKey);
    ov.classList.add('open');
    ov.onclick = e => {
      if (e.target.closest('[data-close]')) { close(); return; }
      const b = e.target.closest('[data-act]');
      if (b) { const a = acts[+b.dataset.act]; if (!a) return; const r = a.onClick ? a.onClick(ov.querySelector('.dlg'), close) : undefined; if (r !== false && a.close !== false) close(); }
    };
    const dlg = ov.querySelector('.dlg');
    if (o.onOpen) o.onOpen(dlg, close);
    if (o.autoFocus !== false) { const first = dlg.querySelector('input:not([type=hidden]):not([type=file]),select,textarea'); if (first && !window.matchMedia('(pointer:coarse)').matches) first.focus(); }
    return { close, root: dlg };
  };
  U.closeDialog = () => { const ov = document.getElementById('overlay'); if (ov && ov.classList.contains('open')) { const b = ov.querySelector('[data-close]'); if (b) b.click(); } };
  // armMs: de Ja-knop is zo lang uitgeschakeld en klikken in die tijd tellen niet. Zo bevestigt een
  // dubbelklik/dubbeltik op de knop van stap 1 niet meteen ook stap 2 (die knop staat op dezelfde plek).
  const ask = o => new Promise(res => {
    let done = false;
    const opened = Date.now();
    const settle = v => { if (!done) { done = true; res(v); } };
    U.dialog({ title: o.title, body: `<p class="dlg-msg"${o.testid ? ` data-testid="${o.testid}"` : ''}>${U.esc(o.message)}</p>`, onClose: () => settle(false),
      onOpen: dlg => {
        if (!o.armMs || !dlg || !dlg.querySelector) return;
        const yes = dlg.querySelector('[data-act="1"]');
        if (!yes) return;
        yes.disabled = true;
        yes.setAttribute('aria-disabled', 'true');
        setTimeout(() => { yes.disabled = false; yes.removeAttribute('aria-disabled'); }, o.armMs);
      },
      actions: [{ label: o.cancel || U.t('a.cancel'), onClick: () => settle(false) }, { label: o.ok || U.t('a.ok'), kind: o.danger ? 'btn-danger' : 'btn-primary', icon: o.danger ? 'trash' : 'check', onClick: () => { if (o.armMs && Date.now() - opened < o.armMs) return false; settle(true); } }] });
  });
  // Bij danger volgt na de eerste Ja altijd een tweede vraag. Het eerste venster is dan al dicht.
  // again:false alleen voor een aanroeper die zelf al een tweede stap heeft.
  // undo zegt wat de tweede vraag belooft: 'trash' (gaat naar de Prullenbak), 'resume' (later te hervatten),
  // 'draft' (telt pas na Opslaan). Zonder undo is de actie onomkeerbaar.
  const AGAIN = {
    trash: ['a.sureTrash', 'a.yesDelete'],
    resume: ['a.sureResume', 'a.yesStop'],
    draft: ['a.sureDraft', 'a.yesDelete'],
    none: ['a.sureMsg', 'a.deleteForever']
  };
  const SECOND_STEP_ARM_MS = 600;
  U.confirm = async o => {
    const first = await ask(o);
    if (!first || !o.danger || o.again === false) return first;
    const [msg, ok] = AGAIN[o.undo] || AGAIN.none;
    return ask({ title: U.t('a.sureTitle'), message: U.t(msg), ok: U.t(ok), danger: true, testid: 'confirm-again', armMs: SECOND_STEP_ARM_MS });
  };

  /* ---------- mobile action sheet ---------- */
  U.sheet = function (items, title, mode) {
    const ov = document.getElementById('overlay');
    ov.innerHTML = `<div class="sheet-bg"><div class="sheet${mode==='drawer'?' is-drawer':''}" role="dialog" aria-modal="true" aria-label="${U.esc(title)}"><h3>${U.esc(title)}</h3>
      ${items.map((it, i) => `<button type="button" class="sheet-opt" data-act="${i}"><span class="sic" style="background:${it.color}">${U.icon(it.icon)}</span><span>${U.esc(it.label)}<small>${U.esc(it.sub || '')}</small></span></button>`).join('')}
      <button type="button" class="sheet-cancel" data-close>${U.esc(U.t('a.cancel'))}</button></div></div>`;
    ov.classList.add('open');
    const close = () => { ov.classList.remove('open'); ov.innerHTML = ''; };
    ov.onclick = e => { if (e.target.closest('[data-close]') || e.target.classList.contains('sheet-bg')) { close(); return; } const b = e.target.closest('[data-act]'); if (b) { const it = items[+b.dataset.act]; close(); if (it && it.onClick) it.onClick(); } };
  };

  /* ---------- dropdown ---------- */
  U.openDd = null;
  U.dropdown = function (o) {
    const open = U.openDd === o.id;
    const items=o.items.map(it=>Array.isArray(it)?{value:it[0],label:it[1]}:it);
    const aria = !o.label && o.aria ? ` aria-label="${U.esc(o.aria)}"` : '';
    const text = o.label ? `<span>${U.esc(o.label)}</span>` : '';
    return `<div class="dd" data-dd="${U.esc(o.id)}"><button type="button" class="${o.btnClass || 'btn btn-ghost btn-sm'} dd-btn" data-ddbtn="${U.esc(o.id)}" ${o.testid ? `data-testid="${U.esc(o.testid)}"` : ''} aria-haspopup="listbox" aria-expanded="${open}"${aria}>${o.icon ? U.icon(o.icon) : ''}${text}${o.label ? U.icon('down') : ''}</button>
      ${open ? `<div class="dd-menu${o.align !== 'left' ? ' right' : ''}" role="listbox">${items.map(it => `<button type="button" role="option" aria-selected="${it.value === o.value}" class="dd-item${it.value === o.value ? ' on' : ''}" data-ddval="${U.esc(it.value)}">${U.esc(it.label)}${it.value === o.value ? U.icon('check') : ''}</button>`).join('')}</div>` : ''}</div>`;
  };
  U.bindDd = function (root, onSelect) {
    U.delegate(root, 'click', '[data-ddbtn]', el => { const id = el.dataset.ddbtn; U.openDd = U.openDd === id ? null : id; U.refresh(); });
    U.delegate(root, 'click', '[data-ddval]', el => { const id = el.closest('.dd').dataset.dd; U.openDd = null; onSelect(id, el.dataset.ddval); });
  };
  document.addEventListener('click', e => { if (U.openDd && !e.target.closest('.dd')) { U.openDd = null; U.refresh(); } });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !U.openDd) return;
    if (document.getElementById('cmdk')) return;
    const ov = document.getElementById('overlay');
    if (ov && ov.classList.contains('open')) return;
    const id = U.openDd;
    U.openDd = null;
    if (U.refresh) U.refresh();
    const btn = document.querySelector('[data-ddbtn="' + String(id).replace(/[^\w-]/g, '') + '"]');
    if (btn && btn.focus) btn.focus();
    e.preventDefault();
  });

  /* ---------- form parts ---------- */
  U.field = (label, inner, hint) => `<div class="field"><label>${label}</label>${inner}${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;
  U.input = (name, attrs, val, cls) => `<input class="input${cls ? ' ' + cls : ''}" name="${U.esc(name)}" value="${U.esc(val ?? '')}" ${attrs || ''}>`;
  U.select = (name, options, val, attrs) => `<select class="input" name="${U.esc(name)}" ${attrs || ''}>${options.map(o => `<option value="${U.esc(o[0])}"${String(o[0]) === String(val) ? ' selected' : ''}>${U.esc(o[1])}</option>`).join('')}</select>`;
  U.sw = (name, checked, label, attrs, ariaLabel) => `<label class="swrow"${attrs ? ' ' + attrs : ''}><input type="checkbox" role="switch" name="${U.esc(name)}"${ariaLabel ? ` aria-label="${ariaLabel}"` : ''}${checked ? ' checked' : ''}><span class="sw" aria-hidden="true"><i></i></span><span class="swlab">${label}</span></label>`;
  U.seg = (name, options, val, cls) => `<div class="seg${cls ? ' ' + cls : ''}" role="group">${options.map(o => `<button type="button" class="${o[0] === val ? 'on' : ''}" data-seg="${U.esc(name)}" data-val="${U.esc(o[0])}">${o[2] ? U.icon(o[2]) : ''}${U.esc(o[1])}</button>`).join('')}</div>`;
  U.bindSeg = (root, fn) => U.delegate(root, 'click', '[data-seg]', el => fn(el.dataset.seg, el.dataset.val));
  U.unitInput = (name, unit, attrs, val, cls) => `<div class="unit-wrap">${U.input(name, attrs + ' inputmode="decimal"', val, cls)}<span class="unit">${U.esc(unit)}</span></div>`;

  /* ---------- layout parts ---------- */
  U.pageHead = o => `<div class="page-head"><div class="ph-l">${o.back ? `<button type="button" class="icon-btn" data-back aria-label="${U.esc(U.t('a.back'))}">${U.icon('back')}</button>` : ''}<div class="ph-t"><h1${o.dot ? ` style="--dot:${o.dot}"` : ''}>${o.dot ? '<i class="dot"></i>' : ''}${U.esc(o.title)}</h1>${o.sub ? `<div class="sub">${o.sub}</div>` : ''}</div></div><div class="ph-r">${o.actions || ''}</div></div>`;
  U.card = (title, iconName, body, extra, opt) => `<section class="card${opt && opt.cls ? ' ' + opt.cls : ''}"${opt && opt.testid ? ` data-testid="${U.esc(opt.testid)}"` : ''}>${title || extra ? `<div class="card-head">${title ? `<h2>${iconName ? '' : ''}${iconName ? U.icon(iconName) : ''}<span>${title}</span></h2>` : '<span></span>'}${extra || ''}</div>` : ''}<div class="card-body">${body}</div></section>`;
  U.empty = (msg, action) => `<div class="empty-state" data-testid="empty-state"><span class="empty-ic">${U.icon ? U.icon('inbox') : ''}</span><p>${U.esc(msg)}</p>${action || ''}</div>`;
  U.tile = (val, label, cls) => `<div class="tile${cls ? ' ' + cls : ''}"><b>${val}</b><span>${label}</span></div>`;
  U.stat = (iconName, val, label, tint, extra) => `<div class="stat${extra ? ' ' + extra : ''}"><span class="sic ${tint || ''}">${U.icon(iconName)}</span><div><div class="value">${val}</div><div class="label">${label}</div></div></div>`;
  U.bar = (pct, color) => `<span class="bar-track"><i style="width:${Math.max(0, Math.min(100, pct || 0)).toFixed(1)}%;background:${color || 'var(--accent)'}"></i></span>`;
  U.notice = (title, msg, actions) => `<div class="notice"><span class="sic">${U.icon('info')}</span><h2>${U.esc(title)}</h2><p>${U.esc(msg)}</p><div class="notice-actions">${actions}</div></div>`;

  /* ---------- files ---------- */
  // Laatste conflictkopie van de sync (lokale staat die niet naar de server kon) als JSON downloaden.
  U.downloadConflict = () => {
    const c = window.FBFSync && FBFSync.conflicts ? FBFSync.conflicts()[0] : null;
    if (!c) { U.toast(U.t('sync.noConflict'), 'info'); return; }
    U.download(`flottebf-conflictkopie-${String(c.at || '').slice(0, 19).replace(/[:T]/g, '-')}.json`, JSON.stringify(c.doc, null, 2), 'application/json');
  };
  U.download = (filename, text, mime) => { const b = new Blob([text], { type: mime || 'application/octet-stream' }); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); };
  U.readFile = file => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(file); });
  U.readText = file => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsText(file); });
  U.shrinkImage = (dataUrl, max) => new Promise(res => { const img = new Image(); img.onload = () => { let w = img.width, h = img.height; const k = Math.min(1, (max || 1000) / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h); res(c.toDataURL('image/jpeg', 0.82)); }; img.onerror = () => res(dataUrl); img.src = dataUrl; });

  /* ---------- Burkina Faso schematic map (SVG) ---------- */
  U.MAPW = 600; U.MAPH = 405;
  U.proj = (lat, lon) => { const k = U.MAPW / ((2.7 + 5.8) * 0.976); return [(lon + 5.8) * 0.976 * k, (15.3 - lat) * k]; };
  const OUT = [[-5.35, 14.75], [-4.75, 15.05], [-3.75, 15.08], [-2.75, 14.98], [-1.85, 15.10], [-0.75, 15.08], [-0.25, 14.95], [0.35, 14.70], [0.70, 14.50], [1.05, 14.25], [1.30, 14.05], [1.75, 13.75], [2.05, 13.60], [2.15, 13.35], [2.38, 13.20], [2.40, 12.85], [2.10, 12.60], [1.80, 12.40], [1.60, 12.20], [1.60, 11.90], [1.45, 11.70], [1.10, 11.55], [0.90, 11.40], [0.60, 11.20], [0.30, 11.05], [-0.30, 11.00], [-0.90, 11.05], [-1.60, 11.05], [-2.20, 11.00], [-2.75, 10.95], [-3.10, 10.75], [-3.60, 10.60], [-4.10, 10.60], [-4.60, 10.50], [-4.95, 10.40], [-5.15, 10.15], [-5.45, 9.95], [-5.35, 10.40], [-5.50, 10.90], [-5.35, 11.20], [-4.95, 11.45], [-4.70, 11.60], [-4.40, 11.95], [-4.35, 12.30], [-4.10, 12.60], [-3.95, 13.00], [-4.05, 13.40], [-4.45, 13.65], [-4.80, 14.00], [-5.00, 14.35]];
  U.place = x => (x && typeof x === 'object' ? x.name : x) || '';
  U.cityPos = name => { if (name && typeof name === 'object' && Number.isFinite(name.lat) && Number.isFinite(name.lon)) return { name: name.name, lat: name.lat, lon: name.lon }; if (name && typeof name === 'object') name = name.name; const fold=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase(); const address=fold(name); return F().CITIES.find(c=>address===fold(c.name)) || F().CITIES.find(c=>address.includes(fold(c.name))) || null; };
  U.bfMap = function (o) {
    o = o || {};
    const pts = OUT.map(p => U.proj(p[1], p[0]).map(n => n.toFixed(1)).join(',')).join(' ');
    const cities = F().CITIES || [];
    const extra = [{ name: 'Ouahigouya', lat: 13.58, lon: -2.42 }, { name: "Fada N'gourma", lat: 12.06, lon: 0.35 }, { name: 'Gaoua', lat: 10.33, lon: -3.18 }, { name: 'Banfora', lat: 10.63, lon: -4.76 }];
    let s = `<svg class="bfmap${o.cls ? ' ' + o.cls : ''}" viewBox="0 0 ${U.MAPW} ${U.MAPH}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${U.esc(U.t('map.bf'))}"${o.id ? ` id="${o.id}"` : ''}>`;
    s += `<defs><radialGradient id="bfglow" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="var(--accent)" stop-opacity=".08"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></radialGradient></defs>`;
    s += `<rect width="${U.MAPW}" height="${U.MAPH}" fill="url(#bfglow)"/>`;
    s += `<polygon points="${pts}" class="bf-country"/>`;
    const lab = (lat, lon, txt, cls) => { const p = U.proj(lat, lon); return `<text x="${p[0].toFixed(1)}" y="${p[1].toFixed(1)}" class="${cls}">${U.esc(txt)}</text>`; };
    if (o.countries !== false) s += lab(14.6, -3.9, 'Mali', 'bf-nb') + lab(14.2, 1.4, 'Niger', 'bf-nb') + lab(11.9, 2.0, 'Bénin', 'bf-nb') + lab(10.3, 0.3, 'Togo', 'bf-nb') + lab(10.3, -1.5, 'Ghana', 'bf-nb') + lab(10.9, -5.1, "Côte d'Ivoire", 'bf-nb');
    if (o.corridors !== false) {
      (F().CORRIDORS || []).forEach((c, i) => {
        const a = cities.find(x => x.name === c[0]), b = cities.find(x => x.name === c[1]); if (!a || !b) return;
        const pa = U.proj(a.lat, a.lon), pb = U.proj(b.lat, b.lon);
        const mx = (pa[0] + pb[0]) / 2 - (pb[1] - pa[1]) * 0.12, my = (pa[1] + pb[1]) / 2 + (pb[0] - pa[0]) * 0.12;
        s += `<path d="M${pa[0].toFixed(1)},${pa[1].toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${pb[0].toFixed(1)},${pb[1].toFixed(1)}" class="bf-corridor"/>`;
      });
    }
    if (o.geofences) cities.forEach(c => { const p = U.proj(c.lat, c.lon); s += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="16" class="bf-geofence"/>`; });
    if (o.cities !== false) {
      extra.forEach(c => { const p = U.proj(c.lat, c.lon); s += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.2" class="bf-town"/>` + lab(c.lat + 0.22, c.lon, c.name, 'bf-townlab'); });
      cities.forEach(c => { const p = U.proj(c.lat, c.lon); s += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.4" class="bf-city"/>` + lab(c.lat + 0.26, c.lon, c.name, 'bf-citylab'); });
    }
    (o.routes || []).forEach(r => { const a = U.proj(r.from[0], r.from[1]), b = U.proj(r.to[0], r.to[1]); s += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" class="bf-route" style="stroke:${r.color || 'var(--accent)'}"/>`; });
    (o.pins || []).forEach(p => { const a = U.proj(p.lat, p.lon); s += `<g class="bf-pin" transform="translate(${a[0].toFixed(1)},${a[1].toFixed(1)})"><circle r="11" style="fill:${p.color || 'var(--accent)'}"/><text y="4.5">${U.esc(p.label || '')}</text></g>`; });
    (o.vehicles || []).forEach(v => { const a = U.proj(v.lat, v.lon); s += U.vehicleMarker(v, a); });
    s += `<text x="${U.MAPW - 8}" y="${U.MAPH - 8}" class="bf-scale" text-anchor="end">${U.esc(U.t('map.schematic'))}</text></svg>`;
    return s;
  };
  U.vehicleMarker = (v, p) => `<g class="bf-veh" data-veh="${U.esc(v.id)}" transform="translate(${p[0].toFixed(1)},${p[1].toFixed(1)})"><g transform="rotate(${Number(v.heading || 0).toFixed(0)})"><circle r="13" style="fill:${v.color};opacity:.16"/><path d="M0,-8 L5.5,7 L0,3.5 L-5.5,7 Z" style="fill:${v.color}"/></g><text x="15" y="4">${U.esc(v.label || '')}</text></g>`;
  U.moveVehicles = (svg, list) => { if (!svg) return; list.forEach(v => { const g = svg.querySelector(`[data-veh="${v.id}"]`); if (!g) return; const p = U.proj(v.lat, v.lon); const inner = g.firstElementChild; g.setAttribute('transform', `translate(${p[0].toFixed(1)},${p[1].toFixed(1)})`); if (inner) inner.setAttribute('transform', `rotate(${Number(v.heading || 0).toFixed(0)})`); }); };
  U.liveMarkers = () => { const f = F(); const pos = f.livePositions(); return pos.map(p => { const v = U.veh(p.vehicleId); return { id: p.vehicleId, lat: p.lat, lon: p.lon, heading: p.heading, color: v ? U.vehColor(v) : '#3b82f6', label: v ? v.plate : p.vehicleId, speed: p.speed, online: p.online, inGeofence: p.inGeofence }; }); };

  /* ---------- shared forms namespace (filled by the view files) ---------- */
  U.forms = {};
  U.views = {};
})(window.FBFUI);