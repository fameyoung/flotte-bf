/* FlotteBF Pro v6 — command palette, shortcuts, Android back. */
(function (U) {
  const t = U.t, esc = U.esc, icon = U.icon;
  const F = () => window.FBF;
  let nodes = [], idx = 0;

  function closePal() {
    document.getElementById('cmdk')?.remove();
    nodes = [];
  }
  function items() {
    const f = F(); if (!f) return [];
    const out = [];
    const push = (group, label, sub, run) => out.push({ group, label, sub, run });
    const routes = [
      ['dashboard', 'nav.dashboard'], ['vehicles', 'nav.vehicles'], ['maintenance', 'nav.maintenance'], ['history', 'nav.history'],
      ['trips', 'nav.trips'], ['map', 'nav.livemap'], ['planner', 'nav.planner'], ['depots', 'nav.depots'], ['driver', 'nav.driver'],
      ['flow', 'nav.flow'], ['gps', 'nav.gps'], ['relations', 'nav.relations'], ['issues', 'nav.issues'], ['tariffs', 'nav.tariffs'],
      ['reports', 'nav.reports'], ['ledger', 'nav.ledger'], ['accounts', 'nav.accounts'], ['inbox', 'nav.inbox'], ['settings', 'nav.settings']
    ];
    routes.forEach(([id, key]) => { if (U.canSee && U.canSee(id)) push(t('cmdk.screens'), t(key), '#' + id, () => U.go('#/' + id)); });
    f.vehicles().forEach(v => push(t('cmdk.vehicles'), v.name, v.plate, () => U.go('#/vehicle/' + v.id)));
    (f.drivers ? f.drivers() : []).forEach(d => push(t('cmdk.drivers'), d.name, d.phone || '', () => U.go('#/relations')));
    (f.orders ? f.orders() : []).forEach(o => push(t('cmdk.orders'), o.trackingId || o.id, o.client || '', () => { U.go('#/trips'); setTimeout(() => U.forms && U.forms.order && U.forms.order(o), 40); }));
    push(t('cmdk.actions'), '+ ' + t('nav.fillup'), '', () => U.go('#/fillup'));
    push(t('cmdk.actions'), '+ ' + t('nav.expense'), '', () => U.go('#/expense'));
    push(t('cmdk.actions'), '+ ' + t('trips.addOrder'), '', () => U.forms && U.forms.order && U.forms.order(null));
    push(t('cmdk.actions'), '+ ' + t('veh.add'), '', () => U.forms && U.forms.vehicle && U.forms.vehicle(null));
    push(t('cmdk.actions'), t('set.theme'), U.settings().theme === 'dark' ? t('set.light') : t('set.dark'), () => { const next = U.settings().theme === 'dark' ? 'light' : 'dark'; f.updateSettings({ theme: next }); try { if (window.FlotteAndroid && FlotteAndroid.setTheme) FlotteAndroid.setTheme(next); } catch (e) {} });
    push(t('cmdk.actions'), t('tour.help'), '', () => { window.__FBF_TOUR = true; window.FBFV5 && FBFV5.tour && FBFV5.tour(0); });
    push(t('cmdk.actions'), t('fb.report'), '', () => U.reportFeedback && U.reportFeedback());
    return out;
  }
  function paint(q) {
    const root = document.getElementById('cmdk-list'); if (!root) return;
    const query = String(q || '').trim().toLowerCase();
    const all = items().filter(it => !query || (it.label + ' ' + (it.sub || '')).toLowerCase().includes(query));
    nodes = all.slice(0, 40);
    if (idx >= nodes.length) idx = 0;
    if (!nodes.length) { root.innerHTML = `<p class="cmdk-empty">${esc(t('cmdk.empty'))}</p>`; return; }
    let html = '', group = '';
    nodes.forEach((it, i) => {
      if (it.group !== group) { group = it.group; html += `<div class="cmdk-g">${esc(group)}</div>`; }
      html += `<button type="button" class="cmdk-item${i === idx ? ' on' : ''}" data-cmdk-i="${i}"><b>${esc(it.label)}</b><small>${esc(it.sub || '')}</small></button>`;
    });
    root.innerHTML = html;
    root.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }
  function open() {
    if (document.getElementById('loginForm')) return;
    closePal();
    idx = 0;
    const box = document.createElement('div');
    box.id = 'cmdk'; box.className = 'cmdk-layer'; box.dataset.testid = 'cmdk';
    box.innerHTML = `<div class="cmdk-panel" role="dialog" aria-modal="true" aria-label="${esc(t('cmdk.placeholder'))}"><div class="cmdk-search">${icon('search')}<input class="cmdk-input" data-testid="cmdk-input" placeholder="${esc(t('cmdk.placeholder'))}" autocomplete="off"></div><div id="cmdk-list" class="cmdk-list"></div></div>`;
    document.body.appendChild(box);
    const input = box.querySelector('input');
    input.addEventListener('input', () => { idx = 0; paint(input.value); });
    box.addEventListener('click', e => {
      if (e.target === box) { closePal(); return; }
      const b = e.target.closest('[data-cmdk-i]');
      if (!b) return;
      const it = nodes[+b.dataset.cmdkI];
      closePal();
      it && it.run && it.run();
    });
    paint('');
    input.focus();
  }
  function runIdx() {
    const it = nodes[idx];
    closePal();
    it && it.run && it.run();
  }
  window.__fbfBack = function () {
    if (document.getElementById('cmdk')) { closePal(); return true; }
    const ov = document.getElementById('overlay');
    if (ov && ov.classList.contains('open')) { U.closeDialog && U.closeDialog(); if (ov.classList.contains('open')) { ov.classList.remove('open'); ov.innerHTML = ''; } return true; }
    if (document.querySelector('.tour')) { document.querySelector('.tour')?.remove(); document.querySelector('.tour-hole')?.remove(); return true; }
    const ae = document.activeElement;
    if (ae && ae.matches && ae.matches('input,textarea,select') && String(ae.type || '').toLowerCase() !== 'file') { ae.blur(); return true; }
    if (U.openDd) { U.openDd = null; U.refresh && U.refresh(); return true; }
    const id = ((location.hash || '#/dashboard').replace(/^#\/?/, '').split(/[/?]/)[0]) || 'dashboard';
    const acc = F() && F().currentAccount ? F().currentAccount() : null;
    const root = acc && acc.role === 'driver' ? 'driver' : 'dashboard';
    if (id === root) return false;
    const go = () => { if (history.length > 1) history.back(); else U.go('#/' + root); };
    if (formDirty()) { Promise.resolve(U.confirm({ title: t('a.back'), message: t('form.leave'), ok: t('a.back') })).then(ok => { if (ok) go(); }); return true; }
    go();
    return true;
  };
  let baseHash = '', baseSnap = '';
  function readForm(form) {
    const parts = [];
    form.querySelectorAll('input,textarea,select').forEach(el => {
      const type = String(el.type || '').toLowerCase();
      if (type === 'hidden' || type === 'button' || type === 'submit' || type === 'file') return;
      if (type === 'checkbox' || type === 'radio') parts.push((el.name || '') + '=' + (el.checked ? '1' : '0'));
      else parts.push((el.name || el.id || '') + '=' + (el.value || ''));
    });
    parts.push('cat=' + [...form.querySelectorAll('[data-cat].on')].map(b => b.dataset.cat).join(','));
    parts.push('photo=' + (form.querySelector('img.photo-prev') ? '1' : '0'));
    return parts.join('\n');
  }
  function formDirty() {
    const form = document.querySelector('#page form');
    if (!form || !form.querySelector('[type=submit]')) return false;
    if ([...form.querySelectorAll('input[type=file]')].some(el => el.files && el.files.length)) return true;
    if (!baseSnap) return false;
    return readForm(form) !== baseSnap;
  }
  window.__fbfNoteForm = function () {
    const hash = location.hash || '';
    if (hash !== baseHash) { baseHash = hash; baseSnap = ''; }
    const form = document.querySelector('#page form');
    if (!form || !form.querySelector('[type=submit]') || baseSnap) return;
    baseSnap = readForm(form);
  };
  document.addEventListener('keydown', e => {
    const meta = e.ctrlKey || e.metaKey;
    if (meta && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); document.getElementById('cmdk') ? closePal() : open(); return; }
    if (meta && (e.key === 'b' || e.key === 'B') && !e.target.matches('input,textarea')) {
      e.preventDefault();
      const f = F(); if (f) f.updateSettings({ sidebarCollapsed: !U.settings().sidebarCollapsed });
      return;
    }
    if (e.key === 'Escape') {
      if (document.getElementById('cmdk')) { e.preventDefault(); closePal(); return; }
    }
    const pal = document.getElementById('cmdk');
    if (!pal) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); idx = Math.min(nodes.length - 1, idx + 1); paint(pal.querySelector('input').value); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); idx = Math.max(0, idx - 1); paint(pal.querySelector('input').value); }
    else if (e.key === 'Enter') { e.preventDefault(); runIdx(); }
  });
  window.FBFV6 = { open, close: closePal };
})(window.FBFUI);
