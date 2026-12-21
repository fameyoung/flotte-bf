/* v3.5 — Backend-en-Modules-Sonnet: views relations, issues, planner, tariffs, reports, accounts + rit-formulier met ritprijs. */
(function (U) {
  if (!U) return;
  const V = U.views, Fo = U.forms, t = U.t, esc = U.esc, icon = U.icon;
  const F = () => window.FBF;
  const DAY = 86400000;
  const today = () => U.nowLocal().slice(0, 10);
  const STC = { created: '#3b82f6', assigned: '#8b5cf6', started: '#f59e0b', enroute: '#06b6d4', delivered: '#10b981' };
  const initials = n => { const parts = String(n || '?').replace(/\([^)]*\)/g, ' ').split(/\s+/).filter(w => /[A-Za-zÀ-ÿ0-9]/.test(w[0] || '')); const s = parts.map(w => w[0]).join('').slice(0, 2).toUpperCase(); return s || '?'; };
  const inp = (p, n, v, a = '') => U.input(n, `data-testid="${p}-${n}" ${a}`, v);
  const sel = (p, n, o, v, a = '') => U.select(n, o, v, `data-testid="${p}-${n}" ${a}`);
  const fld = (label, inner, hint) => U.field(esc(label), inner, hint ? esc(hint) : '');
  const money = x => U.money(x);
  const tabs = (prefix, name, opts, cur) => `<div class="seg mod-tabs" role="tablist">${opts.map(o => `<button type="button" role="tab" aria-selected="${o[0] === cur}" class="${o[0] === cur ? 'on' : ''}" data-mtab="${name}" data-val="${esc(o[0])}" data-testid="${prefix}-${esc(o[0])}">${o[2] ? icon(o[2]) : ''}<span>${esc(o[1])}</span></button>`).join('')}</div>`;
  const bindTabs = (root, fn) => U.delegate(root, 'click', '[data-mtab]', el => fn(el.dataset.mtab, el.dataset.val));
  const ti = (dlg, ...ids) => [...dlg.querySelectorAll('.dlg-foot .btn')].forEach((b, i) => ids[i] && b.setAttribute('data-testid', ids[i]));
  const confirmDel = (msg, fn) => U.confirm({ title: t('a.delete'), message: msg, ok: t('a.delete'), danger: true, undo: 'trash' }).then(ok => { if (ok) { try { fn(); U.toastDeleted(); } catch (e) { U.err(e); } } });
  const iconBtn = (ic, label, attrs, cls = '') => `<button type="button" class="icon-btn ${cls}" ${attrs} title="${esc(label)}" aria-label="${esc(label)}">${icon(ic)}</button>`;
  function formDialog({ title, body, wide, prefix, onSave, onOpen }) {
    return U.dialog({ title, wide, body: `<form class="form-grid mod-form" onsubmit="return false" novalidate>${body}</form>`,
      actions: [{ label: t('a.cancel') }, { label: t('a.save'), kind: 'btn-primary', icon: 'check', onClick: dlg => {
        const form = dlg.querySelector('form'); if (!form.reportValidity()) return false;
        try { if (onSave(U.formVals(form), dlg) === false) return false; U.toast(t('msg.saved')); } catch (e) { U.err(e); return false; }
      } }],
      onOpen: (dlg, close) => { ti(dlg, prefix + '-cancel', prefix + '-save'); onOpen && onOpen(dlg, close); } });
  }
  const dueDays = iso => iso ? Math.round((Date.parse(iso.slice(0, 10)) - Date.parse(today())) / DAY) : null;
  const vehOpts = blank => (blank ? [['', blank]] : []).concat(U.vehs().map(v => [v.id, `${v.name} · ${v.plate}`]));
  const drvOpts = (blank, all) => (blank ? [['', blank]] : []).concat(F().drivers().filter(d => all || d.status !== 'inactive').map(d => [d.id, d.name]));
  const drvName = id => F().drivers().find(d => d.id === id)?.name || '';
  const perm = p => F().can(p);

  /* ====================== #1 RELATIES ====================== */
  const LOC_ICON = { depot: 'folder', customer: 'users', weighbridge: 'scale', fuel: 'fuel' };
  function pickOnMap(dlg) {
    const holder = dlg.querySelector('[data-map-holder]'), form = dlg.querySelector('form');
    if (!holder) return;
    if (!window.FBFMap || typeof window.FBFMap.create !== 'function') { holder.innerHTML = `<p class="note">${esc(t('rel.mapNone'))}</p>`; return; }
    holder.innerHTML = `<div class="rel-map" data-testid="rel-map"></div><p class="note">${esc(t('rel.mapHint'))}</p>`;
    const el = holder.firstElementChild;
    const ll = a => !a ? null : a.latlng ? { lat: a.latlng.lat, lon: a.latlng.lng } : typeof a === 'object' ? { lat: a.lat, lon: a.lon ?? a.lng } : null;
    try {
      const lat = U.num(form.lat.value) || 12.37, lon = U.num(form.lon.value) || -1.52;
      let h = null;
      const mark = p => { try { h?.setMarkers?.([{ id: 'pick', lat: p.lat, lon: p.lon, label: 'P', color: '#3b82f6' }]); } catch (e) { /* marker styles are the map's business */ } };
      h = window.FBFMap.create(el, { center: [lat, lon], zoom: form.lat.value ? 11 : 6, layer: U.settings().mapLayer, onClick: (a, b) => {
        const p = typeof a === 'number' ? { lat: a, lon: b } : ll(a); if (!p || !Number.isFinite(p.lat)) return;
        form.lat.value = p.lat.toFixed(5); form.lon.value = p.lon.toFixed(5); mark(p);
      } });
      if (form.lat.value) mark({ lat, lon });
    } catch (e) { holder.innerHTML = `<p class="note">${esc(t('rel.mapNone'))}</p>`; }
  }
  Fo.driver = function (d) {
    const isNew = !d;
    formDialog({ title: isNew ? t('rel.add.drivers') : t('rel.edit.drivers'), prefix: 'rel-driver', wide: true, body: `
      ${fld(t('rel.name'), inp('rel-driver', 'name', d?.name, 'required maxlength="80"'))}
      ${fld(t('rel.phone'), inp('rel-driver', 'phone', d?.phone, 'type="tel" maxlength="30"'))}
      ${fld(t('rel.licenseNo'), inp('rel-driver', 'licenseNo', d?.licenseNo, 'maxlength="30"'))}
      ${fld(t('rel.licenseExpiry'), inp('rel-driver', 'licenseExpiry', d?.licenseExpiry, 'type="date"'))}
      ${fld(t('rel.defaultVehicle'), sel('rel-driver', 'defaultVehicleId', vehOpts(t('rel.noVehicle')), d?.defaultVehicleId || ''))}
      ${fld(t('rel.status'), sel('rel-driver', 'status', [['active', t('rel.st.active')], ['inactive', t('rel.st.inactive')]], d?.status || 'active'))}`,
    onSave: v => { F().saveDriver({ ...(isNew ? {} : { id: d.id }), name: v.name.trim(), phone: v.phone.trim(), licenseNo: v.licenseNo.trim(), licenseExpiry: v.licenseExpiry || null, defaultVehicleId: v.defaultVehicleId || null, status: v.status }); } });
  };
  Fo.customer = function (c) {
    const isNew = !c;
    formDialog({ title: isNew ? t('rel.add.customers') : t('rel.edit.customers'), prefix: 'rel-customer', wide: true, body: `
      ${fld(t('rel.name'), inp('rel-customer', 'name', c?.name, 'required maxlength="80" placeholder="SONABHY"'))}
      ${fld(t('rel.contact'), inp('rel-customer', 'contact', c?.contact, 'maxlength="80"'))}
      ${fld(t('rel.phone'), inp('rel-customer', 'phone', c?.phone, 'type="tel" maxlength="30"'))}
      ${fld(t('rel.payDays'), U.unitInput('paymentDays', t('rel.days'), 'type="number" min="0" max="365" step="1" required data-testid="rel-customer-paymentDays"', c?.paymentDays ?? 30))}
      <div class="span-2">${fld(t('rel.address'), inp('rel-customer', 'address', c?.address, 'maxlength="200"'))}</div>`,
    onSave: v => { F().saveCustomer({ ...(isNew ? {} : { id: c.id }), name: v.name.trim(), contact: v.contact.trim(), phone: v.phone.trim(), address: v.address.trim(), paymentDays: Math.round(U.num(v.paymentDays)) }); } });
  };
  Fo.location = function (l) {
    const isNew = !l;
    formDialog({ title: isNew ? t('rel.add.locations') : t('rel.edit.locations'), prefix: 'rel-location', wide: true, body: `
      ${fld(t('rel.name'), inp('rel-location', 'name', l?.name, 'required maxlength="80"'))}
      ${fld(t('rel.type'), sel('rel-location', 'type', F().LOC_TYPES.map(x => [x, t('rel.type.' + x)]), l?.type || 'depot'))}
      <div class="span-2">${fld(t('rel.address'), inp('rel-location', 'address', l?.address, 'maxlength="200"'))}</div>
      ${fld(t('rel.lat'), inp('rel-location', 'lat', l?.lat ?? '', 'type="number" step="any" min="-90" max="90" required inputmode="decimal"'))}
      ${fld(t('rel.lon'), inp('rel-location', 'lon', l?.lon ?? '', 'type="number" step="any" min="-180" max="180" required inputmode="decimal"'))}
      <div class="span-2"><button type="button" class="btn btn-ghost" data-pick-map data-testid="rel-pick-map">${icon('map')}<span>${esc(t('rel.pickMap'))}</span></button><div data-map-holder></div></div>`,
    onSave: v => { F().saveLocation({ ...(isNew ? {} : { id: l.id }), name: v.name.trim(), address: v.address.trim(), type: v.type, lat: U.num(v.lat), lon: U.num(v.lon) }); },
    onOpen: dlg => dlg.querySelector('[data-pick-map]').addEventListener('click', () => pickOnMap(dlg)) });
  };
  V.relations = {
    module: 'relations', wide: true,
    render(root) {
      const tab = U.rs('relTab', 'drivers'), edit = perm('dispatch'), m = F().get();
      const head = U.pageHead({ title: t('nav.relations'), sub: esc(t('rel.sub')), actions: edit ? `<button type="button" class="btn btn-primary" data-rel-add data-testid="rel-add">${icon('plus')}<span>${esc(t('rel.add.' + tab))}</span></button>` : '' });
      const acts = id => edit ? `<div class="mod-act">${iconBtn('edit', t('a.edit'), `data-rel-edit="${esc(id)}" data-testid="rel-edit-${esc(id)}"`)}${iconBtn('trash', t('a.delete'), `data-rel-del="${esc(id)}" data-testid="rel-del-${esc(id)}"`, 'danger')}</div>` : '';
      let rows = '';
      if (tab === 'drivers') {
        rows = m.drivers.map(d => {
          const days = dueDays(d.licenseExpiry), lic = days == null ? '' : days < 0 ? `<span class="chip alert" data-testid="rel-lic-${esc(d.id)}">${icon('alert')}${esc(t('rel.licExpired'))}</span>` : days <= 30 ? `<span class="chip warn" data-testid="rel-lic-${esc(d.id)}">${icon('alert')}${esc(t('rel.licSoon', { n: days }))}</span>` : `<span class="chip" data-testid="rel-lic-${esc(d.id)}">${icon('clipboard')}${esc(U.fmtDate(d.licenseExpiry))}</span>`;
          const veh = d.defaultVehicleId ? U.vehName(d.defaultVehicleId) : t('rel.noVehicle');
          return `<div class="mod-row" data-testid="rel-row-${esc(d.id)}"><div class="mod-main"><span class="mod-av">${esc(initials(d.name))}</span><div><b>${esc(d.name)}</b><small>${esc(d.phone || '—')}${d.licenseNo ? ' · ' + esc(d.licenseNo) : ''}</small></div></div>
            <div class="mod-meta">${lic}<span class="chip">${icon('car')}${esc(veh)}</span><span class="badge ${d.status === 'active' ? 'st-delivered' : 'st-created'}"><i></i>${esc(t('rel.st.' + (d.status || 'active')))}</span><span class="muted small">${esc(t('rel.links', { o: m.orders.filter(o => o.driverId === d.id).length, f: m.fillups.filter(x => x.driverId === d.id).length }))}</span></div>${acts(d.id)}</div>`;
        }).join('');
      } else if (tab === 'customers') {
        rows = m.customers.map(c => {
          const os = m.orders.filter(o => o.customerId === c.id);
          return `<div class="mod-row" data-testid="rel-row-${esc(c.id)}"><div class="mod-main"><span class="mod-av cu">${esc(initials(c.name))}</span><div><b>${esc(c.name)}</b><small>${esc(c.contact || '—')} · ${esc(c.phone || '—')}</small><small>${esc(c.address || '')}</small></div></div>
            <div class="mod-meta"><span class="chip">${icon('clock')}${esc(t('rel.payTerm', { n: c.paymentDays }))}</span><span class="muted small">${esc(t('rel.customerLinks', { n: os.length }))} · ${esc(money(os.reduce((n, o) => n + o.revenue, 0)))}</span></div>${acts(c.id)}</div>`;
        }).join('');
      } else {
        rows = m.locations.map(l => {
          const n = m.orders.filter(o => o.pickup?.name === l.name || o.dropoff?.name === l.name).length;
          return `<div class="mod-row" data-testid="rel-row-${esc(l.id)}"><div class="mod-main"><span class="mod-av lo">${icon(LOC_ICON[l.type] || 'pin')}</span><div><b>${esc(l.name)}</b><small>${esc(l.address || '—')}</small></div></div>
            <div class="mod-meta"><span class="chip">${esc(t('rel.type.' + l.type))}</span><span class="muted small tnum">${Number(l.lat).toFixed(4)}, ${Number(l.lon).toFixed(4)}</span><span class="muted small">${esc(t('rel.locLinks', { n }))}</span></div>${acts(l.id)}</div>`;
        }).join('');
      }
      const counts = { drivers: m.drivers.length, customers: m.customers.length, locations: m.locations.length };
      root.innerHTML = head + `<section class="card" data-testid="rel-card"><div class="card-head">${tabs('rel-tab', 'reltab', [['drivers', `${t('rel.drivers')} · ${counts.drivers}`, 'user'], ['customers', `${t('rel.customers')} · ${counts.customers}`, 'users'], ['locations', `${t('rel.locations')} · ${counts.locations}`, 'pin']], tab)}</div><div class="card-body"><div class="mod-list" data-testid="rel-list-${tab}">${rows || U.empty(t('rel.empty'))}</div></div></section>`;
    },
    after(root) {
      const f = F();
      bindTabs(root, (_n, v) => { U.routeState.relTab = v; U.refresh(); });
      const form = { drivers: Fo.driver, customers: Fo.customer, locations: Fo.location }, find = { drivers: () => f.drivers(), customers: () => f.customers(), locations: () => f.locations() };
      U.delegate(root, 'click', '[data-rel-add]', () => form[U.rs('relTab', 'drivers')](null));
      U.delegate(root, 'click', '[data-rel-edit]', el => { const tab = U.rs('relTab', 'drivers'); form[tab](find[tab]().find(x => x.id === el.dataset.relEdit)); });
      U.delegate(root, 'click', '[data-rel-del]', el => { const tab = U.rs('relTab', 'drivers'), id = el.dataset.relDel; confirmDel(t('rel.delMsg'), () => ({ drivers: f.deleteDriver, customers: f.deleteCustomer, locations: f.deleteLocation })[tab](id)); });
    }
  };

  /* ====================== #2 SCHADE & PECH ====================== */
  const PRIO_IC = { low: 'info', medium: 'info', high: 'alert', critical: 'alert' };
  Fo.issue = function (i, pre = {}) {
    const f = F(), isNew = !i; let photo = i?.photo || null;
    const base = i || { vehicleId: pre.vehicleId || U.vehs()[0]?.id, driverId: pre.driverId || null, type: 'breakdown', priority: 'medium', status: 'open', date: today(), cost: 0 };
    formDialog({ title: isNew ? t('iss.new') : t('iss.edit'), prefix: 'iss', wide: true, body: `
      ${fld(t('iss.vehicle'), sel('iss', 'vehicleId', vehOpts(), base.vehicleId, 'required'))}
      ${fld(t('iss.driver'), sel('iss', 'driverId', drvOpts(t('trips.noDriver'), true), base.driverId || ''))}
      ${fld(t('iss.type'), sel('iss', 'type', f.ISSUE_TYPES.map(x => [x, t('iss.type.' + x)]), base.type))}
      ${fld(t('iss.priority'), sel('iss', 'priority', f.PRIORITIES.map(x => [x, t('iss.prio.' + x)]), base.priority))}
      ${fld(t('iss.status'), sel('iss', 'status', f.ISSUE_STATUSES.map(x => [x, t('iss.st.' + x)]), base.status))}
      ${fld(t('iss.date'), inp('iss', 'date', base.date, 'type="date" required'))}
      <div class="span-2">${fld(t('iss.title'), inp('iss', 'title', base.title, 'required maxlength="120"'))}</div>
      <div class="span-2">${fld(t('iss.note'), `<textarea class="input" name="note" rows="3" maxlength="500" data-testid="iss-note">${esc(base.note || '')}</textarea>`)}</div>
      ${fld(t('iss.cost'), U.unitInput('cost', U.cur(), 'type="number" min="0" step="1" data-testid="iss-cost"', U.fromXof(base.cost || 0)))}
      ${fld(t('iss.photo'), `<label class="btn btn-ghost file-btn">${icon('camera')}<span>${esc(t('photo.camera'))}</span><input type="file" accept="image/*" capture="environment" data-photo-file data-testid="iss-photo"></label><label class="btn btn-ghost file-btn">${icon('upload')}<span>${esc(t('photo.file'))}</span><input type="file" accept="image/*" data-photo-file data-testid="iss-photo-file"></label><div class="iss-prev" data-photo-prev>${photo ? `<img src="${photo}" alt="" data-testid="iss-photo-preview">` : ''}</div>`)}`,
    onSave: v => { f.saveIssue({ ...(isNew ? {} : { id: i.id }), vehicleId: v.vehicleId, driverId: v.driverId || null, type: v.type, priority: v.priority, status: v.status, date: v.date, title: v.title.trim(), note: v.note.trim(), cost: Math.round(U.toXof(U.num(v.cost))), photo }); },
    onOpen: dlg => {
      const veh = dlg.querySelector('[name=vehicleId]'), drv = dlg.querySelector('[name=driverId]');
      if (isNew && !drv.value) { const d = U.veh(veh.value)?.driverId; if (d) drv.value = d; }
      veh.addEventListener('change', () => { const d = U.veh(veh.value)?.driverId; if (d && isNew) drv.value = d; });
      dlg.querySelectorAll('[data-photo-file]').forEach(inp => inp.addEventListener('change', async e => {
        const file = e.target.files && e.target.files[0]; if (!file) return;
        try { photo = await U.shrinkImage(await U.readFile(file), 1000); dlg.querySelector('[data-photo-prev]').innerHTML = `<img src="${photo}" alt="" data-testid="iss-photo-preview">`; } catch (err) { U.err(err); }
      }));
    } });
  };
  V.issues = {
    module: 'issues', wide: true,
    render(root) {
      const f = F(), flt = U.rs('issFilter', () => ({ status: 'all', vehicleId: '' })), own = f.can('ownOnly') ? f.currentAccount() : null;
      let list = f.issues({ vehicleId: flt.vehicleId || undefined });
      if (own) list = list.filter(x => (own.driverId && x.driverId === own.driverId) || (own.vehicleId && x.vehicleId === own.vehicleId));
      const all = list; if (flt.status !== 'all') list = list.filter(x => x.status === flt.status);
      const open = all.filter(x => x.status !== 'resolved'), cost = all.reduce((n, x) => n + x.cost, 0), crit = open.filter(x => x.priority === 'critical' || x.priority === 'high').length;
      const rows = list.map(x => `<div class="mod-row iss-row" data-testid="iss-row-${esc(x.id)}"><div class="mod-main"><span class="mod-av pr-${x.priority}">${icon(PRIO_IC[x.priority])}</span><div><b>${esc(x.title)}</b><small>${esc(U.vehName(x.vehicleId))}${x.driverId ? ' · ' + esc(drvName(x.driverId)) : ''} · ${esc(U.fmtDate(x.date))}</small><small>${esc(t('iss.type.' + x.type))}</small></div>${x.photo ? `<img class="iss-thumb" src="${x.photo}" alt="${esc(t('iss.photo'))}" data-testid="iss-thumb-${esc(x.id)}">` : ''}</div>
        <div class="mod-meta"><span class="badge pr-${x.priority}" data-testid="iss-prio-${esc(x.id)}"><i></i>${esc(t('iss.prio.' + x.priority))}</span><span class="badge is-${x.status}" data-testid="iss-status-${esc(x.id)}"><i></i>${esc(t('iss.st.' + x.status))}</span><b class="tnum" data-testid="iss-cost-${esc(x.id)}">${x.cost ? esc(money(x.cost)) : '—'}</b></div>
        <div class="mod-act">${x.expenseId ? `<span class="chip ok" data-testid="iss-booked-${esc(x.id)}">${icon('check')}${esc(t('iss.booked'))}</span>` : `<button type="button" class="btn btn-ghost btn-sm" data-iss-book="${esc(x.id)}" ${x.cost > 0 ? '' : 'disabled'} data-testid="iss-book-${esc(x.id)}">${icon('receipt')}<span>${esc(t('iss.book'))}</span></button>`}${x.status !== 'resolved' ? iconBtn('check', t('iss.resolve'), `data-iss-resolve="${esc(x.id)}" data-testid="iss-resolve-${esc(x.id)}"`, 'ok') : ''}${iconBtn('edit', t('a.edit'), `data-iss-edit="${esc(x.id)}" data-testid="iss-edit-${esc(x.id)}"`)}${iconBtn('trash', t('a.delete'), `data-iss-del="${esc(x.id)}" data-testid="iss-del-${esc(x.id)}"`, 'danger')}</div></div>`).join('');
      root.innerHTML = U.pageHead({ title: t('nav.issues'), sub: esc(t('iss.sub')), actions: `<button type="button" class="btn btn-primary" data-iss-add data-testid="iss-add">${icon('plus')}<span>${esc(t('iss.new'))}</span></button>` }) +
        `<div class="mod-stats"><div class="tile"><b data-testid="iss-open-count">${open.length}</b><span>${esc(t('iss.openCount'))}</span></div><div class="tile"><b>${crit}</b><span>${esc(t('iss.urgent'))}</span></div><div class="tile"><b class="tnum">${esc(money(cost))}</b><span>${esc(t('iss.totalCost'))}</span></div></div>` +
        `<section class="card"><div class="card-head">${tabs('iss-filter', 'issstatus', [['all', t('common.all')], ['open', t('iss.st.open')], ['progress', t('iss.st.progress')], ['resolved', t('iss.st.resolved')]], flt.status)}<div class="mod-filter">${U.select('vehicleId', vehOpts(t('iss.allVehicles')), flt.vehicleId, 'data-iss-veh data-testid="iss-filter-vehicle" aria-label="' + esc(t('iss.vehicle')) + '"')}</div></div><div class="card-body"><div class="mod-list" data-testid="iss-list">${rows || U.empty(t('iss.empty'))}</div></div></section>`;
    },
    after(root) {
      const f = F(), by = id => f.issues().find(x => x.id === id);
      bindTabs(root, (_n, v) => { U.rs('issFilter').status = v; U.refresh(); });
      U.delegate(root, 'change', '[data-iss-veh]', el => { U.rs('issFilter').vehicleId = el.value; U.refresh(); });
      U.delegate(root, 'click', '[data-iss-add]', () => Fo.issue(null));
      U.delegate(root, 'click', '[data-iss-edit]', el => Fo.issue(by(el.dataset.issEdit)));
      U.delegate(root, 'click', '[data-iss-del]', el => confirmDel(t('iss.delMsg'), () => f.deleteIssue(el.dataset.issDel)));
      U.delegate(root, 'click', '[data-iss-resolve]', el => { try { f.saveIssue({ id: el.dataset.issResolve, status: 'resolved' }); U.toast(t('iss.resolved')); } catch (e) { U.err(e); } });
      U.delegate(root, 'click', '[data-iss-book]', el => { try { const r = f.bookIssueExpense(el.dataset.issBook); U.toast(t('iss.bookedMsg', { amount: money(r.expense.amount) })); } catch (e) { U.err(e); } });
      U.delegate(root, 'click', '.iss-thumb', el => U.dialog({ title: t('iss.photo'), body: `<img class="iss-full" src="${esc(el.getAttribute('src'))}" alt="">`, actions: [{ label: t('a.close') }] }));
    }
  };

  /* ====================== #7 TARIEVEN + RITPRIJS ====================== */
  const bdRow = (label, calc, amount) => `<tr><td>${esc(label)}</td><td class="muted small tnum">${esc(calc)}</td><td class="tnum r">${esc(U.asXof(amount))}</td></tr>`;
  U.priceBreakdownHtml = r => `<div class="tar-bd" data-testid="tar-breakdown"><div class="tar-bd-h"><b>${esc(r.tariffName || '')}</b><span class="muted small">${esc(t('tar.bd.title'))}</span></div><table class="tar-tbl"><tbody>
    ${bdRow(t('tar.bd.km'), `${U.fmtNum(r.distanceKm)} km × ${U.fmtNum(r.kmRate)}`, r.kmAmount)}
    ${bdRow(t('tar.bd.ton'), `${U.fmtNum(r.tonnage, r.tonnage % 1 ? 1 : 0)} t × ${U.fmtNum(r.tonRate)}`, r.tonAmount)}
    ${bdRow(t('tar.bd.fixed'), t('tar.bd.fixedHint'), r.fixedAmount)}
    ${bdRow(t('tar.bd.fuel'), `${U.fmtNum(r.fuelPct, r.fuelPct % 1 ? 1 : 0)} %`, r.fuelAmount)}
    <tr class="tot"><td colspan="2"><b>${esc(t('tar.bd.total'))}</b></td><td class="tnum r"><b data-testid="tar-total">${esc(U.asXof(r.total))}</b><div class="muted small">${esc(U.asEur(r.total))}</div></td></tr></tbody></table></div>`;
  const placeOpts = cur => {
    const f = F(), seen = new Set(), out = [], add = (v, l) => { if (v && !seen.has(v)) { seen.add(v); out.push([v, l || v]); } };
    add(cur);
    f.locations().forEach(l => add(l.name, `${l.name} · ${t('rel.type.' + l.type)}`));
    f.CITIES.forEach(c => add(c.name));
    return out;
  };
  Fo.order = function (o, status = 'created', pre = {}) {
    const f = F(), isNew = !o, cities = f.CITIES, locs = f.locations();
    const base = o || { status, pickup: locs[0]?.name || cities[0].name, dropoff: cities[1].name, revenue: 0, etaConfidence: 'high', ...pre };
    const pName = U.place(base.pickup), dName = U.place(base.dropoff);
    let bd = o?.priceBreakdown || null;
    const nextId = () => `BF-${new Date().getFullYear()}-${String(f.orders().length + 1).padStart(3, '0')}`;
    const vs = U.vehs(), ds = f.drivers().filter(d => d.status !== 'inactive' || d.id === base.driverId);
    U.dialog({ title: isNew ? t('trips.addOrder') : t('trips.editOrder'), wide: true, body: `<form class="form-grid mod-form" onsubmit="return false" data-testid="order-form">
      ${U.field(esc(t('trips.tracking')), U.input('trackingId', 'required maxlength="30" data-testid="ord-trackingId"', base.trackingId || nextId()))}
      ${U.field(esc(t('trips.customer')), U.select('customerId', [['', t('rel.noCustomer')]].concat(f.customers().map(c => [c.id, c.name])), base.customerId || '', 'data-testid="ord-customerId"'))}
      ${U.field(esc(t('trips.client')), U.input('client', 'required maxlength="60" data-testid="ord-client"', base.client))}
      ${U.field(esc(t('trips.status')), U.select('status', f.ORDER_STATUSES.map(s => [s, t('status.' + s)]), base.status, 'data-testid="ord-status"'))}
      ${U.field(esc(t('trips.pickup')), U.select('pickup', placeOpts(pName), pName, 'data-testid="ord-pickup"'))}
      ${U.field(esc(t('trips.dropoff')), U.select('dropoff', placeOpts(dName), dName, 'data-testid="ord-dropoff"'))}
      ${U.field(esc(t('veh.name')), U.select('vehicleId', [['', t('trips.unassigned')]].concat(vs.map(v => [v.id, `${v.name} · ${v.plate}`])), base.vehicleId || '', 'data-testid="ord-vehicleId"'))}
      ${U.field(esc(t('trips.driver')), U.select('driverId', [['', t('trips.noDriver')]].concat(ds.map(d => [d.id, d.name])), base.driverId || '', 'data-testid="ord-driverId"'))}
      ${U.field(esc(t('plan.when')), U.input('plannedAt', 'type="datetime-local" data-testid="ord-plannedAt"', base.plannedAt || ''))}
      ${U.field(esc(t('tar.distance')), U.unitInput('distanceKm', 'km', 'type="number" min="0" step="1" data-testid="ord-distanceKm"', base.distanceKm || ''))}
      ${U.field(esc(t('tar.tonnage')), U.unitInput('tonnage', 't', 'type="number" min="0" step="any" data-testid="ord-tonnage"', base.tonnage || ''))}
      ${U.field(esc(t('trips.revenue')), U.unitInput('revenue', U.cur(), 'type="number" min="0" step="1" data-testid="ord-revenue"', U.fromXof(base.revenue || 0)))}
      <div class="span-2 tar-calc-row"><button type="button" class="btn btn-ghost" data-calc data-testid="tar-calc">${icon('banknote')}<span>${esc(t('tar.calc'))}</span></button><span class="muted small">${esc(t('tar.calcHint'))}</span></div>
      <div class="span-2" data-bd>${bd ? U.priceBreakdownHtml(bd) : ''}</div></form>`,
    actions: [{ label: t('a.cancel') }, { label: t('a.save'), kind: 'btn-primary', icon: 'check', onClick: dlg => {
      const form = dlg.querySelector('form'); if (!form.reportValidity()) return false; const v = U.formVals(form);
      try { f.saveOrder({ ...(isNew ? {} : { id: o.id }), trackingId: v.trackingId.trim(), client: v.client.trim(), customerId: v.customerId || null, pickup: v.pickup, dropoff: v.dropoff, vehicleId: v.vehicleId || null, driverId: v.driverId || null, status: v.status, revenue: Math.round(U.toXof(U.num(v.revenue))), plannedAt: v.plannedAt || null, distanceKm: U.num(v.distanceKm), tonnage: U.num(v.tonnage), priceBreakdown: bd, createdAt: o?.createdAt || U.nowLocal(), eta: o?.eta || v.plannedAt || U.nowLocal(), etaConfidence: o?.etaConfidence || 'high' }); U.toast(t('msg.saved')); } catch (e) { U.err(e); return false; }
    } }],
    onOpen: dlg => {
      ti(dlg, 'ord-cancel', 'ord-save');
      const form = dlg.querySelector('form'), box = dlg.querySelector('[data-bd]');
      let lastCustomer = form.customerId.value;
      form.customerId.addEventListener('change', () => { const c = f.customers().find(x => x.id === form.customerId.value); if (c && (!form.client.value || form.client.value === f.customers().find(x => x.id === lastCustomer)?.name)) form.client.value = c.name; lastCustomer = form.customerId.value; });
      form.revenue.addEventListener('input', () => { bd = null; box.innerHTML = ''; });
      dlg.querySelector('[data-calc]').addEventListener('click', () => {
        try {
          const r = f.calcOrderPrice({ pickup: form.pickup.value, dropoff: form.dropoff.value, distanceKm: U.num(form.distanceKm.value), tonnage: U.num(form.tonnage.value) });
          form.distanceKm.value = r.distanceKm; form.revenue.value = Math.round(U.fromXof(r.total) * 100) / 100; bd = r; box.innerHTML = U.priceBreakdownHtml(r);
        } catch (e) { U.err(e); }
      });
    } });
  };
  function tariffForm(tf) {
    const isNew = !tf, cities = F().CITIES.map(c => [c.name, c.name]);
    formDialog({ title: isNew ? t('tar.add') : t('tar.edit'), prefix: 'tar', wide: true, body: `
      <div class="span-2">${fld(t('tar.name'), inp('tar', 'name', tf?.name, 'required maxlength="80"'))}</div>
      ${fld(t('tar.from'), sel('tar', 'from', [['', t('tar.anyZone')]].concat(cities), tf?.from || ''))}
      ${fld(t('tar.to'), sel('tar', 'to', [['', t('tar.anyZone')]].concat(cities), tf?.to || ''))}
      ${fld(t('tar.kmRate'), U.unitInput('kmRate', 'FCFA/km', 'type="number" min="0" step="1" required data-testid="tar-kmRate"', tf?.kmRate ?? 300))}
      ${fld(t('tar.tonRate'), U.unitInput('tonRate', 'FCFA/t', 'type="number" min="0" step="1" required data-testid="tar-tonRate"', tf?.tonRate ?? 2500))}
      ${fld(t('tar.fixedFee'), U.unitInput('fixedFee', 'FCFA', 'type="number" min="0" step="1" required data-testid="tar-fixedFee"', tf?.fixedFee ?? 0), t('tar.fixedHint'))}
      ${fld(t('tar.fuelPct'), U.unitInput('fuelPct', '%', 'type="number" min="0" max="100" step="any" required data-testid="tar-fuelPct"', tf?.fuelPct ?? 0))}
      <div class="span-2">${U.sw('active', tf ? tf.active : true, esc(t('tar.active')), 'data-testid="tar-active"')}</div>`,
    onSave: v => { F().saveTariff({ ...(isNew ? {} : { id: tf.id }), name: v.name.trim(), from: v.from, to: v.to, kmRate: U.num(v.kmRate), tonRate: U.num(v.tonRate), fixedFee: U.num(v.fixedFee), fuelPct: U.num(v.fuelPct), active: v.active }); } });
  }
  V.tariffs = {
    module: 'tariffs', wide: true,
    render(root) {
      const f = F(), edit = perm('costs'), sim = U.rs('tarSim', () => ({ pickup: 'Ouagadougou', dropoff: 'Bobo-Dioulasso', distanceKm: '', tonnage: 20 }));
      let res = null, simErr = '';
      try { res = f.calcOrderPrice(sim); } catch (e) { simErr = e.message; }
      const rows = f.tariffs().map(x => `<div class="mod-row${x.active ? '' : ' off'}" data-testid="tar-row-${esc(x.id)}"><div class="mod-main"><span class="mod-av lo">${icon('banknote')}</span><div><b>${esc(x.name)}</b><small>${esc(x.from || t('tar.anyZone'))} ↔ ${esc(x.to || t('tar.anyZone'))}</small></div></div>
        <div class="mod-meta"><span class="chip tnum">${U.fmtNum(x.kmRate)} FCFA/km</span><span class="chip tnum">${U.fmtNum(x.tonRate)} FCFA/t</span><span class="chip tnum">+ ${U.fmtNum(x.fixedFee)}</span><span class="chip tnum">${U.fmtNum(x.fuelPct, x.fuelPct % 1 ? 1 : 0)} %</span>${x.active ? '' : `<span class="badge st-created"><i></i>${esc(t('tar.inactive'))}</span>`}</div>
        ${edit ? `<div class="mod-act">${iconBtn('edit', t('a.edit'), `data-tar-edit="${esc(x.id)}" data-testid="tar-edit-${esc(x.id)}"`)}${iconBtn('trash', t('a.delete'), `data-tar-del="${esc(x.id)}" data-testid="tar-del-${esc(x.id)}"`, 'danger')}</div>` : ''}</div>`).join('');
      root.innerHTML = U.pageHead({ title: t('nav.tariffs'), sub: esc(t('tar.sub')), actions: edit ? `<button type="button" class="btn btn-primary" data-tar-add data-testid="tar-add">${icon('plus')}<span>${esc(t('tar.add'))}</span></button>` : '' }) +
        `<section class="card"><div class="card-head"><h2>${icon('banknote')}<span>${esc(t('tar.rules'))}</span></h2></div><div class="card-body"><div class="mod-list" data-testid="tar-list">${rows || U.empty(t('tar.empty'))}</div></div></section>` +
        `<section class="card" data-testid="tar-sim"><div class="card-head"><h2>${icon('zap')}<span>${esc(t('tar.sim'))}</span></h2></div><div class="card-body"><div class="form-grid mod-form">
          ${fld(t('trips.pickup'), U.select('pickup', placeOpts(sim.pickup), sim.pickup, 'data-sim data-testid="tar-sim-pickup"'))}${fld(t('trips.dropoff'), U.select('dropoff', placeOpts(sim.dropoff), sim.dropoff, 'data-sim data-testid="tar-sim-dropoff"'))}
          ${fld(t('tar.distance'), U.unitInput('distanceKm', 'km', 'type="number" min="0" step="1" data-sim data-testid="tar-sim-distance" placeholder="auto"', sim.distanceKm))}${fld(t('tar.tonnage'), U.unitInput('tonnage', 't', 'type="number" min="0" step="any" data-sim data-testid="tar-sim-tonnage"', sim.tonnage))}</div>
          ${res ? U.priceBreakdownHtml(res) : `<p class="note neg">${esc(simErr)}</p>`}</div></section>`;
    },
    after(root) {
      const f = F();
      U.delegate(root, 'click', '[data-tar-add]', () => tariffForm(null));
      U.delegate(root, 'click', '[data-tar-edit]', el => tariffForm(f.tariffs().find(x => x.id === el.dataset.tarEdit)));
      U.delegate(root, 'click', '[data-tar-del]', el => confirmDel(t('tar.delMsg'), () => f.deleteTariff(el.dataset.tarDel)));
      U.delegate(root, 'change', '[data-sim]', el => { U.rs('tarSim')[el.name] = el.type === 'number' ? (el.value === '' ? '' : U.num(el.value)) : el.value; U.refresh(); });
    }
  };

  /* ====================== #5 PLANNER / KALENDER ====================== */
  const isoDay = ms => new Date(ms).toISOString().slice(0, 10);
  const mondayOf = day => { const d = Date.parse(day + 'T00:00:00Z'), wd = (new Date(d).getUTCDay() + 6) % 7; return d - wd * DAY; };
  V.planner = {
    module: 'planner', wide: true,
    render(root) {
      const f = F(), s = U.settings();
      const LOC = { nl: 'nl-NL', fr: 'fr-FR', en: 'en-GB', mos: 'en-GB', dyu: 'en-GB' };
      const loc = LOC[s.lang] || 'fr-FR';
      const WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
      const pp = U.prefs.plan = Object.assign({ mode: 'week', group: 'vehicle' }, U.prefs.plan), off = U.rs('planOff', 0), fl = U.rs('planFilter', '');
      const dayFmt = (ms, o) => new Intl.DateTimeFormat(loc, { timeZone: 'UTC', ...o }).format(new Date(ms));
      const week = pp.mode === 'week', start = week ? mondayOf(today()) + off * 7 * DAY : Date.parse(today() + 'T00:00:00Z') + off * DAY;
      const days = week ? Array.from({ length: 7 }, (_, i) => isoDay(start + i * DAY)) : [isoDay(start)];
      const res = (pp.group === 'vehicle' ? U.vehs().map(v => ({ id: v.id, label: v.name, sub: v.plate, color: U.vehColor(v) })) : f.drivers().filter(d => d.status !== 'inactive').map(d => ({ id: d.id, label: d.name, sub: d.phone, color: '#3b82f6' }))).filter(r => !fl || r.id === fl);
      res.push({ id: '__none', label: t('plan.unassigned'), sub: '', color: '#64748b' });
      const key = o => (pp.group === 'vehicle' ? o.vehicleId : o.driverId) || '__none';
      const orders = f.orders().filter(o => o.plannedAt && days.includes(o.plannedAt.slice(0, 10)) && (!fl || key(o) === fl));
      const unplanned = f.orders().filter(o => !o.plannedAt && o.status !== 'delivered' && (!fl || key(o) === fl));
      const short = p => U.place(p).split(',').pop().trim();
      const chip = o => `<button type="button" class="plan-chip" style="--c:${STC[o.status]}" data-plan-order="${esc(o.id)}" data-testid="plan-order-${esc(o.id)}" title="${esc(o.trackingId + ' · ' + o.client)}"><b>${esc(o.plannedAt.slice(11, 16))}</b><span>${esc(o.client)}</span><small>${esc(short(o.pickup))} → ${esc(short(o.dropoff))}</small></button>`;
      const rl = r => `<div class="plan-res" style="--c:${r.color}"><i></i><div><b>${esc(r.label)}</b><small>${esc(r.sub || '')}</small></div></div>`;
      let grid;
      if (week) {
        grid = `<div class="plan-grid week" style="--cols:7"><div class="plan-h corner"></div>${days.map(d => { const ms = Date.parse(d + 'T00:00:00Z'); const wd = t('plan.wd.' + WD[new Date(ms).getUTCDay()]); const wdLabel = wd && wd !== 'plan.wd.' + WD[new Date(ms).getUTCDay()] ? wd : dayFmt(ms, { weekday: 'short' }); return `<div class="plan-h${d === today() ? ' today' : ''}" data-testid="plan-day-${d}"><b>${esc(wdLabel)}</b><span>${esc(dayFmt(ms, { day: '2-digit', month: '2-digit' }))}</span></div>`; }).join('')}` +
          res.map(r => `<div class="plan-r">${rl(r)}</div>${days.map(d => `<div class="plan-cell${d === today() ? ' today' : ''}" data-plan-cell data-res="${esc(r.id)}" data-date="${d}" data-testid="plan-cell-${esc(r.id)}-${d}" role="button" tabindex="0" aria-label="${esc(t('plan.newAt', { date: d }))}">${orders.filter(o => key(o) === r.id && o.plannedAt.startsWith(d)).sort((a, b) => a.plannedAt.localeCompare(b.plannedAt)).map(chip).join('')}<span class="plan-plus" aria-hidden="true">${icon('plus')}</span></div>`).join('')}`).join('') + '</div>';
      } else {
        const hrs = Array.from({ length: 14 }, (_, i) => i + 6);
        grid = `<div class="plan-grid day" style="--cols:14"><div class="plan-h corner"></div>${hrs.map(h => `<div class="plan-h"><b>${String(h).padStart(2, '0')}:00</b></div>`).join('')}` +
          res.map(r => `<div class="plan-r">${rl(r)}</div>${hrs.map(h => { const hh = String(h).padStart(2, '0'); return `<div class="plan-cell" data-plan-cell data-res="${esc(r.id)}" data-date="${days[0]}" data-hour="${hh}" data-testid="plan-cell-${esc(r.id)}-${days[0]}-${hh}" role="button" tabindex="0" aria-label="${esc(t('plan.newAt', { date: days[0] + ' ' + hh + ':00' }))}">${orders.filter(o => key(o) === r.id && Math.min(19, Math.max(6, +o.plannedAt.slice(11, 13))) === h).map(chip).join('')}<span class="plan-plus" aria-hidden="true">${icon('plus')}</span></div>`; }).join('')}`).join('') + '</div>';
      }
      const label = week ? `${dayFmt(start, { day: 'numeric', month: 'short' })} – ${dayFmt(start + 6 * DAY, { day: 'numeric', month: 'short', year: 'numeric' })}` : dayFmt(start, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      const opts = pp.group === 'vehicle' ? U.vehs().map(v => [v.id, `${v.name} · ${v.plate}`]) : f.drivers().map(d => [d.id, d.name]);
      root.innerHTML = U.pageHead({ title: t('nav.planner'), sub: esc(t('plan.sub')), actions: `<button type="button" class="btn btn-primary" data-plan-new data-testid="plan-add">${icon('plus')}<span>${esc(t('trips.newTrip'))}</span></button>` }) +
        `<section class="card"><div class="card-head plan-bar"><div class="btn-row"><button type="button" class="icon-btn" data-plan-nav="-1" data-testid="plan-prev" aria-label="${esc(t('plan.prev'))}">${icon('left')}</button><button type="button" class="btn btn-ghost btn-sm" data-plan-nav="0" data-testid="plan-today">${esc(t('plan.today'))}</button><button type="button" class="icon-btn" data-plan-nav="1" data-testid="plan-next" aria-label="${esc(t('plan.next'))}">${icon('right')}</button><b class="plan-label" data-testid="plan-label">${esc(label)}</b></div>
          <div class="btn-row">${tabs('plan-mode', 'planmode', [['week', t('plan.week'), 'calendar'], ['day', t('plan.day'), 'clock']], pp.mode)}${tabs('plan-group', 'plangroup', [['vehicle', t('plan.byVehicle'), 'car'], ['driver', t('plan.byDriver'), 'user']], pp.group)}${U.select('filter', [['', t('plan.all')]].concat(opts), fl, 'data-plan-filter data-testid="plan-filter" aria-label="' + esc(t('plan.filter')) + '"')}</div></div>
          <div class="card-body plan-body"><div class="plan-scroll" data-testid="plan-grid">${grid}</div><div class="plan-legend">${f.ORDER_STATUSES.map(st => `<span><i style="background:${STC[st]}"></i>${esc(t('status.' + st))}</span>`).join('')}<span class="muted small" data-testid="plan-count">${esc(t('plan.count', { n: orders.length }))}</span></div></div></section>` +
        (unplanned.length ? `<section class="card" data-testid="plan-unplanned"><div class="card-head"><h2>${icon('clock')}<span>${esc(t('plan.unplanned'))} · ${unplanned.length}</span></h2></div><div class="card-body plan-unp">${unplanned.map(o => `<button type="button" class="plan-chip wide" style="--c:${STC[o.status]}" data-plan-order="${esc(o.id)}" data-testid="plan-unp-${esc(o.id)}"><b>${esc(o.trackingId)}</b><span>${esc(o.client)}</span><small>${esc(t('plan.setTime'))}</small></button>`).join('')}</div></section>` : '');
    },
    after(root) {
      const f = F(), pp = U.prefs.plan;
      const setPref = (k, v) => { pp[k] = v; U.routeState.planOff = 0; U.savePrefs(); U.refresh(); };
      bindTabs(root, (n, v) => setPref(n === 'planmode' ? 'mode' : 'group', v));
      U.delegate(root, 'click', '[data-plan-nav]', el => { const d = +el.dataset.planNav; U.routeState.planOff = d === 0 ? 0 : U.rs('planOff', 0) + d; U.refresh(); });
      U.delegate(root, 'change', '[data-plan-filter]', el => { U.routeState.planFilter = el.value; U.refresh(); });
      U.delegate(root, 'click', '[data-plan-new]', () => Fo.order(null, 'created', { plannedAt: today() + 'T08:00' }));
      const open = e => {
        const chip = e.target.closest('[data-plan-order]');
        if (chip) { Fo.order(f.orders().find(o => o.id === chip.dataset.planOrder)); return; }
        const cell = e.target.closest('[data-plan-cell]'); if (!cell) return;
        const r = cell.dataset.res, pre = { plannedAt: `${cell.dataset.date}T${cell.dataset.hour || '08'}:00` };
        if (r !== '__none') pre[pp.group === 'vehicle' ? 'vehicleId' : 'driverId'] = r;
        if (pre.vehicleId) { const d = U.veh(pre.vehicleId)?.driverId; if (d) pre.driverId = d; }
        if (pre.driverId && !pre.vehicleId) { const v = f.drivers().find(d => d.id === pre.driverId)?.defaultVehicleId; if (v) pre.vehicleId = v; }
        Fo.order(null, pre.vehicleId || pre.driverId ? 'assigned' : 'created', pre);
      };
      root.addEventListener('click', e => { if (e.target.closest('.plan-scroll,.plan-unp')) open(e); });
      root.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-plan-cell]')) { e.preventDefault(); open(e); } });
    }
  };

  /* ====================== #8 RAPPORTEN & PDF ====================== */
  const docHead = (title, sub) => `<div class="rep-head"><div><div class="rep-brand"><svg viewBox="0 0 32 32" aria-hidden="true" width="26" height="26"><rect width="32" height="32" rx="8" fill="#1b2436"/><path d="M8 21a8 8 0 0 1 16 0" fill="none" stroke="#3b82f6" stroke-width="2.4" stroke-linecap="round"/><path d="M16 21l5-6" stroke="#f59e0b" stroke-width="2.4" stroke-linecap="round"/></svg><b>FlotteBF Pro</b></div><small>Burkina Faso · ${esc(U.fmtDate(today()))}</small></div><div class="rep-title"><h2>${esc(title)}</h2><small>${esc(sub)}</small></div></div>`;
  const money2 = x => `${esc(U.asXof(x))}<br><small>${esc(U.asEur(x))}</small>`;
  function monthDoc(month) {
    const m = F().get(), lang = U.settings().lang, fl = m.fillups.filter(x => x.date.startsWith(month)), ex = m.expenses.filter(x => x.date.startsWith(month));
    const fuel = fl.reduce((n, x) => n + x.total, 0), oth = ex.reduce((n, x) => n + x.amount, 0), liters = fl.reduce((n, x) => n + x.qty, 0), total = fuel + oth;
    const per = m.vehicles.map(v => { const a = fl.filter(x => x.vehicleId === v.id), e = ex.filter(x => x.vehicleId === v.id), od = a.map(x => x.odometer), fu = a.reduce((n, x) => n + x.total, 0), ot = e.reduce((n, x) => n + x.amount, 0), km = od.length > 1 ? Math.max(...od) - Math.min(...od) : 0; return { v, n: a.length, q: a.reduce((n, x) => n + x.qty, 0), fu, ot, km, tot: fu + ot }; }).filter(r => r.tot || r.n);
    const kmAll = per.reduce((n, r) => n + r.km, 0);
    const cats = m.categories.map(c => ({ c, amt: c.id === 'fuel' ? fuel : ex.filter(x => x.categoryId === c.id).reduce((n, x) => n + x.amount, 0) })).filter(x => x.amt).sort((a, b) => b.amt - a.amt);
    const [yy, mm] = month.split('-'), title = new Intl.DateTimeFormat(lang === 'fr' ? 'fr-FR' : 'nl-NL', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(+yy, +mm - 1, 1)));
    return `<div class="rep-doc" data-testid="rep-doc-month">${docHead(t('rep.monthTitle'), title)}
      <div class="rep-kpis"><div><small>${esc(t('rep.kpi.total'))}</small><b>${money2(total)}</b></div><div><small>${esc(t('rep.kpi.fuel'))}</small><b>${money2(fuel)}</b></div><div><small>${esc(t('rep.kpi.other'))}</small><b>${money2(oth)}</b></div><div><small>${esc(t('rep.kpi.liters'))}</small><b>${U.fmtNum(liters, 1)} L</b><small>${kmAll ? U.fmtNum(liters / kmAll * 100, 1) + ' L/100 km' : ''}</small></div></div>
      <h3>${esc(t('rep.perVehicle'))}</h3><table class="rep-tbl"><thead><tr><th>${esc(t('iss.vehicle'))}</th><th class="r">${esc(t('rep.fillups'))}</th><th class="r">L</th><th class="r">${esc(t('rep.kpi.fuel'))}</th><th class="r">${esc(t('rep.kpi.other'))}</th><th class="r">${esc(t('common.total'))}</th></tr></thead><tbody>${per.map(r => `<tr><td>${esc(r.v.name)}<br><small>${esc(r.v.plate)}</small></td><td class="r">${r.n}</td><td class="r">${U.fmtNum(r.q, 1)}</td><td class="r">${esc(U.asXof(r.fu))}</td><td class="r">${esc(U.asXof(r.ot))}</td><td class="r"><b>${esc(U.asXof(r.tot))}</b><br><small>${esc(U.asEur(r.tot))}</small></td></tr>`).join('') || `<tr><td colspan="6" class="c">${esc(t('rep.noData'))}</td></tr>`}</tbody></table>
      <h3>${esc(t('rep.perCategory'))}</h3><table class="rep-tbl"><tbody>${cats.map(x => `<tr><td>${esc(U.catName(x.c))}</td><td class="r">${esc(U.asXof(x.amt))} <small>(${esc(U.asEur(x.amt))})</small></td><td class="r">${total ? U.fmtNum(x.amt / total * 100, 1) : 0} %</td></tr>`).join('') || `<tr><td class="c">${esc(t('rep.noData'))}</td></tr>`}</tbody></table>
      <h3>${esc(t('rep.fillupList'))}</h3><table class="rep-tbl"><thead><tr><th>${esc(t('common.date'))}</th><th>${esc(t('iss.vehicle'))}</th><th>${esc(t('rep.station'))}</th><th class="r">L</th><th class="r">${esc(t('rep.unitPrice'))}</th><th class="r">${esc(t('common.total'))}</th></tr></thead><tbody>${fl.sort((a, b) => a.date.localeCompare(b.date)).map(x => `<tr><td>${esc(U.fmtDate(x.date))}</td><td>${esc(U.vehName(x.vehicleId))}</td><td>${esc(x.station || '—')}</td><td class="r">${U.fmtNum(x.qty, 1)}</td><td class="r">${U.fmtNum(x.unitPrice)}</td><td class="r">${esc(U.asXof(x.total))}<br><small>${esc(U.asEur(x.total))}</small></td></tr>`).join('') || `<tr><td colspan="6" class="c">${esc(t('rep.noData'))}</td></tr>`}</tbody></table>
      <p class="rep-foot">${esc(t('rep.rate', { rate: U.fmtNum(U.settings().eurRate, 3) }))}</p></div>`;
  }
  function invoiceDoc(o, kind) {
    const f = F(), cu = f.customers().find(c => c.id === o.customerId) || f.customers().find(c => c.name === o.client), veh = o.vehicleId ? U.veh(o.vehicleId) : null;
    let bd = o.priceBreakdown; if (!bd) { try { bd = f.calcOrderPrice({ pickup: o.pickup, dropoff: o.dropoff, distanceKm: o.distanceKm, tonnage: o.tonnage }); if (Math.abs(bd.total - o.price) > 1) bd = null; } catch (e) { bd = null; } }
    const lines = bd ? `<tr><td>${esc(t('tar.bd.km'))}</td><td>${U.fmtNum(bd.distanceKm)} km × ${U.fmtNum(bd.kmRate)}</td><td class="r">${esc(U.asXof(bd.kmAmount))}</td></tr><tr><td>${esc(t('tar.bd.ton'))}</td><td>${U.fmtNum(bd.tonnage, bd.tonnage % 1 ? 1 : 0)} t × ${U.fmtNum(bd.tonRate)}</td><td class="r">${esc(U.asXof(bd.tonAmount))}</td></tr><tr><td>${esc(t('tar.bd.fixed'))}</td><td>${esc(t('tar.bd.fixedHint'))}</td><td class="r">${esc(U.asXof(bd.fixedAmount))}</td></tr><tr><td>${esc(t('tar.bd.fuel'))}</td><td>${U.fmtNum(bd.fuelPct, bd.fuelPct % 1 ? 1 : 0)} %</td><td class="r">${esc(U.asXof(bd.fuelAmount))}</td></tr>`
      : `<tr><td>${esc(t('rep.transport'))}</td><td>${esc(U.place(o.pickup))} → ${esc(U.place(o.dropoff))}</td><td class="r">${esc(U.asXof(o.price))}</td></tr>`;
    const pod = o.pod;
    const podHtml = `<h3>${esc(t('rep.pod'))}</h3><div class="rep-pod" data-testid="rep-pod">${pod ? `<div class="rep-podrow"><div><small>${esc(t('rep.podReceiver'))}</small><b>${esc(pod.receiver || '—')}</b></div><div><small>${esc(t('rep.podTime'))}</small><b>${esc(U.fmtDT(pod.time))}</b></div><div><small>${esc(t('rep.podNote'))}</small><b>${esc(pod.note || '—')}</b></div></div><div class="rep-podimgs">${pod.signature ? `<figure><img src="${pod.signature}" alt="${esc(t('rep.podSignature'))}" data-testid="rep-pod-signature"><figcaption>${esc(t('rep.podSignature'))}</figcaption></figure>` : ''}${pod.photo ? `<figure><img src="${pod.photo}" alt="${esc(t('rep.podPhoto'))}" data-testid="rep-pod-photo"><figcaption>${esc(t('rep.podPhoto'))}</figcaption></figure>` : ''}</div>` : `<p class="rep-pending">${esc(t('rep.podNone'))}</p>`}</div>`;
    const due = cu ? new Date(Date.parse(today()) + cu.paymentDays * DAY).toISOString().slice(0, 10) : null;
    return `<div class="rep-doc" data-testid="rep-doc-invoice">${docHead(kind === 'invoice' ? t('rep.invoice') : t('rep.waybill'), (kind === 'invoice' ? 'FAC-' : 'RB-') + o.trackingId)}
      <div class="rep-cols"><div><small>${esc(t('rep.customer'))}</small><b>${esc(cu?.name || o.client)}</b>${cu ? `<br>${esc(cu.contact)}<br>${esc(cu.phone)}<br>${esc(cu.address)}` : ''}</div><div><small>${esc(t('rep.route'))}</small><b>${esc(U.place(o.pickup))}</b><br>→ ${esc(U.place(o.dropoff))}<br><small>${o.distanceKm ? U.fmtNum(o.distanceKm) + ' km' : ''}${o.tonnage ? ' · ' + U.fmtNum(o.tonnage, 1) + ' t' : ''}</small></div><div><small>${esc(t('rep.transport'))}</small><b>${esc(veh ? veh.name + ' · ' + veh.plate : '—')}</b><br>${esc(drvName(o.driverId) || '—')}<br><small>${esc(o.plannedAt ? U.fmtDT(o.plannedAt) : U.fmtDate(o.createdAt))}</small></div></div>
      ${kind === 'invoice' ? `<table class="rep-tbl"><thead><tr><th>${esc(t('rep.line'))}</th><th>${esc(t('rep.calc'))}</th><th class="r">${esc(t('common.amount'))}</th></tr></thead><tbody>${lines}</tbody><tfoot><tr><td colspan="2"><b>${esc(t('rep.totalDue'))}</b></td><td class="r"><b data-testid="rep-total">${esc(U.asXof(o.price))}</b><br><small>${esc(U.asEur(o.price))}</small></td></tr></tfoot></table>${due ? `<p class="rep-foot">${esc(t('rep.dueBy', { date: U.fmtDate(due), n: cu.paymentDays }))}</p>` : ''}` : ''}
      ${podHtml}<p class="rep-foot">${esc(t('rep.rate', { rate: U.fmtNum(U.settings().eurRate, 3) }))}</p></div>`;
  }
  function previewDoc(title, html, testid) {
    const exp = perm('export');
    U.dialog({ title, wide: true, body: `<div class="rep-preview" data-testid="${testid}">${html}</div>${exp ? '' : `<p class="note">${esc(t('rep.noExport'))}</p>`}`, autoFocus: false,
      actions: [{ label: t('a.close') }, { label: t('rep.print'), kind: 'btn-primary', icon: 'download', close: false, onClick: () => { if (!exp) { U.toast(t('rep.noExport'), 'error'); return false; } window.print(); return false; } }],
      onOpen: dlg => ti(dlg, 'rep-close', 'rep-print') });
  }
  V.reports = {
    module: 'reports', wide: true,
    render(root) {
      const f = F(), m = f.get(), months = [...new Set([today().slice(0, 7), ...m.fillups.map(x => x.date.slice(0, 7)), ...m.expenses.map(x => x.date.slice(0, 7))])].sort().reverse();
      const st = U.rs('repState', () => ({ month: months[0], orderId: m.orders.find(o => o.pod)?.id || m.orders[0]?.id, kind: 'invoice' }));
      const exp = perm('export'), orders = m.orders.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      root.innerHTML = U.pageHead({ title: t('nav.reports'), sub: esc(t('rep.sub')) }) +
        `<div class="rep-grid"><section class="card" data-testid="rep-month"><div class="card-head"><h2>${icon('table')}<span>${esc(t('rep.monthTitle'))}</span></h2></div><div class="card-body"><p class="muted small">${esc(t('rep.monthDesc'))}</p>
          ${fld(t('rep.month'), U.select('month', months.map(x => [x, x]), st.month, 'data-rep="month" data-testid="rep-month-select"'))}
          <div class="btn-row"><button type="button" class="btn btn-primary" data-rep-month data-testid="rep-month-preview">${icon('eye')}<span>${esc(t('rep.preview'))}</span></button><button type="button" class="btn btn-ghost" data-rep-month="print" data-testid="rep-month-print" ${exp ? '' : 'disabled'}>${icon('download')}<span>${esc(t('rep.print'))}</span></button></div></div></section>
        <section class="card" data-testid="rep-invoice"><div class="card-head"><h2>${icon('invoice')}<span>${esc(t('rep.invTitle'))}</span></h2></div><div class="card-body"><p class="muted small">${esc(t('rep.invDesc'))}</p>
          ${fld(t('rep.order'), U.select('orderId', orders.map(o => [o.id, `${o.trackingId} · ${o.client}${o.pod ? ' ✓ POD' : ''}`]), st.orderId, 'data-rep="orderId" data-testid="rep-order"'))}
          ${fld(t('rep.docType'), U.select('kind', [['invoice', t('rep.invoice')], ['waybill', t('rep.waybill')]], st.kind, 'data-rep="kind" data-testid="rep-doctype"'))}
          <div class="btn-row"><button type="button" class="btn btn-primary" data-rep-inv data-testid="rep-inv-preview" ${orders.length ? '' : 'disabled'}>${icon('eye')}<span>${esc(t('rep.preview'))}</span></button><button type="button" class="btn btn-ghost" data-rep-inv="print" data-testid="rep-inv-print" ${exp && orders.length ? '' : 'disabled'}>${icon('download')}<span>${esc(t('rep.print'))}</span></button></div></div></section>
        <section class="card" data-testid="rep-wa"><div class="card-head"><h2>${icon('chat')}<span>${esc(t('set.whatsapp'))}</span></h2></div><div class="card-body"><p class="muted small">${esc(t('rep.waDesc'))}</p><button type="button" class="btn btn-ghost" data-rep-wa data-testid="rep-wa-open">${icon('share')}<span>${esc(t('rep.preview'))}</span></button></div></section></div>${exp ? '' : `<p class="note">${esc(t('rep.noExport'))}</p>`}`;
    },
    after(root) {
      const f = F(), st = () => U.rs('repState');
      U.delegate(root, 'change', '[data-rep]', el => { st()[el.dataset.rep] = el.value; });
      const printSoon = () => setTimeout(() => window.print(), 250);
      U.delegate(root, 'click', '[data-rep-month]', el => { previewDoc(t('rep.monthTitle'), monthDoc(st().month), 'rep-preview'); if (el.dataset.repMonth === 'print') printSoon(); });
      U.delegate(root, 'click', '[data-rep-inv]', el => { const o = f.orders().find(x => x.id === st().orderId); if (!o) return; previewDoc(t(st().kind === 'invoice' ? 'rep.invoice' : 'rep.waybill'), invoiceDoc(o, st().kind), 'rep-preview'); if (el.dataset.repInv === 'print') printSoon(); });
      U.delegate(root, 'click', '[data-rep-wa]', () => U.reportDialog?.(U.settings().period));
    }
  };

  /* ====================== #9 ACCOUNTS & BEHEERDERS (IAM) ====================== */
  const PERM_ICON = { costs: 'wallet', admin: 'settings', dispatch: 'kanban', ownOnly: 'user', export: 'download' };
  function accountForm(a) {
    const f = F(), isNew = !a, base = a || { role: 'dispatcher', status: 'active', perms: { ...f.ROLE_PERMS.dispatcher }, pin: '' };
    formDialog({ title: isNew ? t('acc.add') : t('acc.edit'), prefix: 'acc', wide: true, body: `
      ${fld(t('rel.name'), inp('acc', 'name', a?.name, 'required maxlength="80"'))}
      ${fld(t('acc.contact'), inp('acc', 'contact', a?.contact, 'maxlength="120" placeholder="naam@bedrijf.bf / +226 …"'))}
      ${fld(t('acc.roleLabel'), sel('acc', 'role', f.ACCOUNT_ROLES.map(r => [r, t('acc.role.' + r)]), base.role))}
      ${fld(t('acc.pin'), inp('acc', 'pin', a?.pin, 'required inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off"'), t('acc.pinHint'))}
      ${fld(t('rel.status'), sel('acc', 'status', [['active', t('acc.status.active')], ['blocked', t('acc.status.blocked')]], base.status))}
      <div class="span-2 acc-link" data-link>${fld(t('acc.linkDriver'), sel('acc', 'driverId', drvOpts(t('trips.noDriver'), true), a?.driverId || ''))}${fld(t('acc.linkVehicle'), sel('acc', 'vehicleId', vehOpts(t('rel.noVehicle')), a?.vehicleId || ''))}</div>
      <div class="span-2"><h3 class="small">${esc(t('acc.perms'))}</h3><div class="acc-perms">${f.PERMS.map(p => U.sw('perm_' + p, !!base.perms[p], `${esc(t('acc.perm.' + p))}<small class="muted">${esc(t('acc.perm.' + p + '.d'))}</small>`, `data-testid="acc-perm-${p}"`)).join('')}</div></div>`,
    onSave: v => { f.saveAccount({ ...(isNew ? {} : { id: a.id }), name: v.name.trim(), contact: v.contact.trim(), role: v.role, pin: v.pin.trim(), status: v.status, driverId: v.role === 'driver' ? v.driverId || null : null, vehicleId: v.role === 'driver' ? v.vehicleId || null : null, perms: Object.fromEntries(f.PERMS.map(p => [p, !!v['perm_' + p]])) }); },
    onOpen: dlg => {
      const form = dlg.querySelector('form'), link = dlg.querySelector('[data-link]'), show = () => { link.hidden = form.role.value !== 'driver'; };
      show();
      form.role.addEventListener('change', () => { show(); const d = f.ROLE_PERMS[form.role.value]; f.PERMS.forEach(p => { form['perm_' + p].checked = !!d[p]; }); });
      form.driverId.addEventListener('change', () => { const d = f.drivers().find(x => x.id === form.driverId.value); if (d) { if (!form.vehicleId.value && d.defaultVehicleId) form.vehicleId.value = d.defaultVehicleId; if (!form.name.value) form.name.value = d.name; } });
    } });
  }
  U.accountsHtml = function () {
    const f = F(), cur = f.currentAccount(), list = f.accounts(), s = U.settings();
    const rows = list.map(a => {
      const isCur = cur && a.id === cur.id, link = [a.driverId && drvName(a.driverId), a.vehicleId && U.vehName(a.vehicleId)].filter(Boolean).join(' · ');
      return `<div class="mod-row${a.status !== 'active' ? ' off' : ''}${isCur ? ' cur' : ''}" data-testid="acc-row-${esc(a.id)}"><div class="mod-main"><span class="mod-av ac">${esc(initials(a.name))}</span><div><b>${esc(a.name)}${isCur ? ` <span class="chip on" data-testid="acc-current">${esc(t('acc.current'))}</span>` : ''}</b><small>${esc(a.contact || '—')}${link ? ' · ' + esc(link) : ''}</small><small>${esc(t('acc.role.' + a.role))}</small></div></div>
        <div class="mod-meta"><span class="badge st-assigned"><i></i>${esc(t('acc.role.' + a.role))}</span><span class="badge ${a.status === 'active' ? 'st-delivered' : 'st-overdue'}" data-testid="acc-status-${esc(a.id)}"><i></i>${esc(t('acc.status.' + a.status))}</span>${f.PERMS.filter(p => a.perms[p]).map(p => `<span class="chip" title="${esc(t('acc.perm.' + p))}">${icon(PERM_ICON[p])}<span>${esc(t('acc.permShort.' + p))}</span></span>`).join('')}</div>
        <div class="mod-act">${isCur ? '' : `<button type="button" class="btn btn-ghost btn-sm" data-acc-use="${esc(a.id)}" data-testid="acc-use-${esc(a.id)}" ${a.status === 'active' ? '' : 'disabled'}>${icon('user')}<span>${esc(t('acc.use'))}</span></button>`}${iconBtn('edit', t('a.edit'), `data-acc-edit="${esc(a.id)}" data-testid="acc-edit-${esc(a.id)}"`)}${iconBtn(a.status === 'active' ? 'pause' : 'play', t(a.status === 'active' ? 'acc.deactivate' : 'acc.activate'), `data-acc-toggle="${esc(a.id)}" data-testid="acc-toggle-${esc(a.id)}"`)}${iconBtn('trash', t('a.delete'), `data-acc-del="${esc(a.id)}" data-testid="acc-del-${esc(a.id)}"`, 'danger')}</div></div>`;
    }).join('');
    return `<div class="acc-panel" data-testid="acc-panel"><div id="acc-queue" data-testid="acc-queue"></div><div class="acc-top"><div class="acc-pinrow">${U.sw('requirePin', s.requirePin, `${esc(t('acc.requirePin'))}<small class="muted">${esc(t('acc.requirePinDesc'))}</small>`, 'data-testid="acc-require-pin"')}</div><button type="button" class="btn btn-primary" data-acc-add data-testid="acc-add">${icon('plus')}<span>${esc(t('acc.add'))}</span></button></div><div class="mod-list" data-testid="acc-list">${rows}</div><p class="note">${esc(t('acc.note'))}</p></div>`;
  };
  U.bindAccounts = function (root) {
    const f = F();
    U.delegate(root, 'click', '[data-acc-add]', () => accountForm(null));
    U.delegate(root, 'click', '[data-acc-edit]', el => accountForm(f.accounts().find(x => x.id === el.dataset.accEdit)));
    U.delegate(root, 'click', '[data-acc-use]', () => U.accountSwitcher());
    U.delegate(root, 'click', '[data-acc-toggle]', el => { const a = f.accounts().find(x => x.id === el.dataset.accToggle); try { f.saveAccount({ id: a.id, status: a.status === 'active' ? 'blocked' : 'active' }); U.toast(t('msg.saved')); } catch (e) { U.err(e); } });
    U.delegate(root, 'click', '[data-acc-del]', el => confirmDel(t('acc.delMsg'), () => f.deleteAccount(el.dataset.accDel)));
    U.delegate(root, 'change', '[name=requirePin]', el => { try { f.updateSettings({ requirePin: el.checked }); } catch (e) { U.err(e); } });
    const box = root.querySelector('#acc-queue');
    if (box && window.FBFV5 && FBFV5.queueHtml) { box.innerHTML = FBFV5.queueHtml(); FBFV5.bindQueue(box); }
  };
  V.accounts = {
    module: 'accounts', wide: true,
    render(root) { root.innerHTML = U.pageHead({ title: t('nav.accounts'), sub: esc(t('acc.sub')) }) + `<section class="card"><div class="card-body">${U.accountsHtml()}</div></section>`; },
    after(root) { U.bindAccounts(root); }
  };
  /* ====================== #11 BUG-SYSTEEM & #12 IDEEËNBUS ====================== */
  U.copyText = txt => {
    const ok = () => U.toast(t('msg.copied')), fail = () => U.toast(t('msg.copyFail'), 'error');
    const legacy = () => { try { const ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(ta); ta.select(); const done = document.execCommand('copy'); ta.remove(); done ? ok() : fail(); } catch (e) { fail(); } };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, legacy); else legacy();
  };
  U.waShare = txt => { window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank', 'noopener'); };
  U.bugContext = () => F().bugContext({ route: location.hash || '#/', screen: `${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio || 1}`, userAgent: navigator.userAgent });
  const ctxText = c => {
    const errs = (c && c.errors) || [];
    return [`${t('bug.route')}: ${c.route || '—'}`, `${t('bug.screen')}: ${c.screen || '—'}`, `${t('bug.account')}: ${c.account ? c.account.name + ' (' + c.account.role + ')' : '—'}`,
      `${t('bug.modules')}: ${(c.modules || []).join(', ') || '—'}`, `${t('bug.errors')}: ${errs.length ? '' : t('bug.noErrors')}`]
      .concat(errs.slice(-5).map(e => `  [${e.time}] ${e.kind}: ${e.message}`)).join('\n');
  };
  const DRAFT = 'flottebf.v3.bugdraft';
  const loadDraft = () => { try { const d = JSON.parse(localStorage.getItem(DRAFT)); return d && Date.now() - d.ts < 1800000 ? d : null; } catch (e) { return null; } };
  const saveDraft = d => { try { localStorage.setItem(DRAFT, JSON.stringify({ ...d, ts: Date.now() })); } catch (e) { try { localStorage.setItem(DRAFT, JSON.stringify({ ...d, photo: null, ts: Date.now() })); } catch (e2) { /* geen ruimte: concept overslaan */ } } };
  const clearDraft = () => { try { localStorage.removeItem(DRAFT); } catch (e) { /* ignore */ } };
  const photoField = (p, label, add) => fld(label, `<label class="btn btn-ghost file-btn">${icon('camera')}<span>${esc(add)}</span><input type="file" accept="image/*" capture="environment" data-photo-file data-testid="${p}-photo"></label><div class="iss-prev" data-photo-prev></div>`);
  const showPrev = (dlg, p, photo) => { dlg.querySelector('[data-photo-prev]').innerHTML = photo ? `<img src="${photo}" alt="" data-testid="${p}-photo-preview">` : ''; };
  const bindPhoto = (dlg, p, set) => dlg.querySelector('[data-photo-file]').addEventListener('change', async e => {
    const file = e.target.files && e.target.files[0]; if (!file) return;
    try { const photo = await U.shrinkImage(await U.readFile(file), 1000); set(photo); showPrev(dlg, p, photo); } catch (err) { U.err(err); }
  });
  Fo.bug = function () {
    const f = F(), ctx = U.bugContext(), d = loadDraft() || {}; let photo = d.photo || null;
    const body = `<form class="form-grid mod-form" onsubmit="return false" novalidate data-testid="bug-form">
      <div class="span-2">${fld(t('bug.title'), inp('bug', 'title', d.title, 'required maxlength="120"'))}</div>
      <div class="span-2">${fld(t('bug.description'), `<textarea class="input" name="description" rows="4" maxlength="2000" data-testid="bug-description">${esc(d.description || '')}</textarea>`)}</div>
      ${fld(t('bug.priority'), sel('bug', 'priority', f.PRIORITIES.map(x => [x, t('iss.prio.' + x)]), d.priority || 'medium'))}
      ${photoField('bug', t('bug.photo'), t('bug.photoAdd'))}
      <div class="span-2"><details class="bug-ctx" data-testid="bug-context"><summary>${esc(t('bug.context'))}</summary><pre>${esc(ctxText(ctx))}</pre></details></div></form>`;
    U.dialog({ title: t('bug.new'), wide: true, body, autoFocus: !d.title,
      actions: [{ label: t('a.cancel'), onClick: () => { clearDraft(); } }, { label: t('bug.reportShort'), kind: 'btn-primary', icon: 'check', onClick: dlg => {
        const form = dlg.querySelector('form'); if (!form.reportValidity()) return false;
        const v = U.formVals(form);
        try { f.saveBug({ title: v.title.trim(), description: (v.description || '').trim(), priority: v.priority, photo, context: ctx }); clearDraft(); U.toast(t('bug.sent')); } catch (e) { U.err(e); return false; }
      } }],
      onOpen: dlg => {
        ti(dlg, 'bug-cancel', 'bug-save'); const form = dlg.querySelector('form');
        showPrev(dlg, 'bug', photo); if (d.title || d.description || d.photo) U.toast(t('bug.draft'), 'info');
        const keep = () => { const v = U.formVals(form); saveDraft({ title: v.title, description: v.description, priority: v.priority, photo }); };
        form.addEventListener('input', keep); form.addEventListener('change', e => { if (!e.target.matches('[data-photo-file]')) keep(); });
        bindPhoto(dlg, 'bug', p => { photo = p; keep(); });
      } });
  };
  U.reportBug = () => { if (F().isOn('bugs')) Fo.bug(); };
  const bugById = id => F().bugs().find(x => x.id === id);
  const bugDetail = b => U.dialog({ title: b.title, wide: true, body: `<div data-testid="bug-detail"><p class="muted small">${esc(t('iss.prio.' + b.priority))} · ${esc(t('bug.st.' + b.status))} · ${esc(b.createdAt.replace('T', ' '))}</p><p>${esc(b.description || '—')}</p><pre class="bug-pre">${esc(ctxText(b.context || {}))}</pre>${b.photo ? `<img class="iss-full" src="${b.photo}" alt="${esc(t('bug.photo'))}" data-testid="bug-detail-photo">` : ''}</div>`,
    actions: [{ label: t('bug.copyAi'), icon: 'copy', close: false, onClick: () => U.copyText(F().bugExport('md', [b.id])) }, { label: t('a.close'), kind: 'btn-primary' }] });
  V.bugs = {
    module: 'bugs', wide: true,
    render(root) {
      const f = F(), flt = U.rs('bugFilter', () => ({ status: 'open', priority: '' }));
      const all = f.bugs(), list = f.bugs({ status: flt.status === 'all' ? undefined : flt.status, priority: flt.priority || undefined });
      const open = all.filter(x => x.status === 'open'), urgent = open.filter(x => x.priority === 'high' || x.priority === 'critical').length;
      const rows = list.map(x => { const n = ((x.context && x.context.errors) || []).length;
        return `<div class="mod-row bug-row" data-testid="bug-row-${esc(x.id)}"><div class="mod-main"><span class="mod-av pr-${x.priority}">${icon('alert')}</span><div><b>${esc(x.title)}</b><small>${esc(U.fmtDT(x.createdAt))} · ${esc((x.context && x.context.route) || '—')}</small><small>${esc(t('bug.errCount', { n }))}${x.photo ? ' · ' + esc(t('bug.photo')) : ''}</small></div>${x.photo ? `<img class="iss-thumb" src="${x.photo}" alt="${esc(t('bug.photo'))}" data-testid="bug-thumb-${esc(x.id)}">` : ''}</div>
        <div class="mod-meta"><span class="badge pr-${x.priority}" data-testid="bug-prio-${esc(x.id)}"><i></i>${esc(t('iss.prio.' + x.priority))}</span><span class="badge ${x.status === 'open' ? 'is-open' : 'is-resolved'}" data-testid="bug-status-${esc(x.id)}"><i></i>${esc(t('bug.st.' + x.status))}</span></div>
        <div class="mod-act">${iconBtn('copy', t('bug.copyAi'), `data-bug-ai="${esc(x.id)}" data-testid="bug-copy-${esc(x.id)}"`)}${iconBtn('share', t('bug.exportWa'), `data-bug-wa="${esc(x.id)}" data-testid="bug-wa-${esc(x.id)}"`)}${iconBtn('eye', t('bug.view'), `data-bug-view="${esc(x.id)}" data-testid="bug-view-${esc(x.id)}"`)}${iconBtn(x.status === 'open' ? 'check' : 'refresh', t(x.status === 'open' ? 'bug.close' : 'bug.reopen'), `data-bug-toggle="${esc(x.id)}" data-testid="bug-toggle-${esc(x.id)}"`, x.status === 'open' ? 'ok' : '')}${iconBtn('trash', t('a.delete'), `data-bug-del="${esc(x.id)}" data-testid="bug-del-${esc(x.id)}"`)}</div></div>`; }).join('');
      root.innerHTML = U.pageHead({ title: t('nav.bugs'), sub: esc(t('bug.sub')), actions: `<button type="button" class="btn btn-primary" data-bug-add data-testid="bug-add">${icon('plus')}<span>${esc(t('bug.new'))}</span></button>` }) +
        `<div class="mod-stats"><div class="tile"><b data-testid="bug-open-count">${open.length}</b><span>${esc(t('bug.openCount'))}</span></div><div class="tile"><b>${urgent}</b><span>${esc(t('bug.urgent'))}</span></div><div class="tile"><b>${all.length - open.length}</b><span>${esc(t('bug.closedCount'))}</span></div></div>` +
        `<section class="card"><div class="card-head">${tabs('bug-filter', 'bugstatus', [['all', t('common.all')], ['open', t('bug.st.open')], ['closed', t('bug.st.closed')]], flt.status)}<div class="mod-filter">${U.select('priority', [['', t('bug.allPrio')]].concat(f.PRIORITIES.map(x => [x, t('iss.prio.' + x)])), flt.priority, 'data-bug-prio data-testid="bug-filter-priority" aria-label="' + esc(t('bug.priority')) + '"')}</div></div>
        <div class="card-body"><div class="btn-row bug-export">${['md', 'json', 'wa'].map(k => `<button type="button" class="btn btn-ghost btn-sm" data-bug-export="${k}" data-testid="bug-export-${k}"${list.length ? '' : ' disabled'}>${icon(k === 'wa' ? 'share' : 'copy')}<span>${esc(t(k === 'md' ? 'bug.copyAi' : k === 'json' ? 'bug.exportJson' : 'bug.exportWa'))}</span></button>`).join('')}</div>
        <div class="mod-list" data-testid="bug-list">${rows || U.empty(t('bug.empty'))}</div></div></section>`;
    },
    after(root) {
      const f = F();
      bindTabs(root, (_n, v) => { U.rs('bugFilter').status = v; U.refresh(); });
      U.delegate(root, 'change', '[data-bug-prio]', el => { U.rs('bugFilter').priority = el.value; U.refresh(); });
      U.delegate(root, 'click', '[data-bug-add]', () => Fo.bug());
      U.delegate(root, 'click', '[data-bug-ai]', el => U.copyText(f.bugExport('md', [el.dataset.bugAi])));
      U.delegate(root, 'click', '[data-bug-wa]', el => U.waShare(f.bugExport('wa', [el.dataset.bugWa])));
      U.delegate(root, 'click', '[data-bug-view]', el => { const b = bugById(el.dataset.bugView); if (b) bugDetail(b); });
      U.delegate(root, 'click', '[data-bug-toggle]', el => { try { const b = bugById(el.dataset.bugToggle); f.setBugStatus(b.id, b.status === 'open' ? 'closed' : 'open'); } catch (e) { U.err(e); } });
      U.delegate(root, 'click', '[data-bug-del]', el => confirmDel(t('bug.delMsg'), () => f.deleteBug(el.dataset.bugDel)));
      U.delegate(root, 'click', '.iss-thumb', el => U.dialog({ title: t('bug.photo'), body: `<img class="iss-full" src="${esc(el.getAttribute('src'))}" alt="">`, actions: [{ label: t('a.close') }] }));
      U.delegate(root, 'click', '[data-bug-export]', el => {
        const flt = U.rs('bugFilter'), ids = f.bugs({ status: flt.status === 'all' ? undefined : flt.status, priority: flt.priority || undefined }).map(x => x.id), k = el.dataset.bugExport, txt = f.bugExport(k, ids);
        if (k === 'wa') U.waShare(txt); else U.copyText(txt);
      });
    }
  };

  Fo.idea = function (i) {
    const f = F(), isNew = !i; let photo = i ? i.photo : null;
    U.dialog({ title: isNew ? t('idea.new') : t('idea.edit'), wide: true, body: `<form class="form-grid mod-form" onsubmit="return false" novalidate data-testid="idea-form">
      <div class="span-2">${fld(t('idea.title'), inp('idea', 'title', i && i.title, 'required maxlength="120"'))}</div>
      ${fld(t('idea.category'), sel('idea', 'category', f.IDEA_CATS.map(x => [x, t('idea.cat.' + x)]), (i && i.category) || 'feature'))}
      ${photoField('idea', t('idea.photo'), t('idea.photoAdd'))}
      <div class="span-2">${fld(t('idea.description'), `<textarea class="input" name="description" rows="4" maxlength="1000" data-testid="idea-description">${esc((i && i.description) || '')}</textarea>`)}</div></form>`,
    actions: [{ label: t('a.cancel') }, { label: t('a.save'), kind: 'btn-primary', icon: 'check', onClick: dlg => {
      const form = dlg.querySelector('form'); if (!form.reportValidity()) return false; const v = U.formVals(form);
      try { f.saveIdea({ ...(isNew ? {} : { id: i.id }), title: v.title.trim(), description: (v.description || '').trim(), category: v.category, photo }); U.toast(t('msg.saved')); } catch (e) { U.err(e); return false; }
    } }],
    onOpen: dlg => { ti(dlg, 'idea-cancel', 'idea-save'); showPrev(dlg, 'idea', photo); bindPhoto(dlg, 'idea', p => { photo = p; }); } });
  };
  Fo.ideaAdmin = function (i) {
    const f = F();
    U.dialog({ title: i.title, body: `<form class="form-grid mod-form" onsubmit="return false" data-testid="idea-admin-form">
      <div class="span-2">${fld(t('idea.status'), sel('idea', 'status', f.IDEA_STATUSES.map(x => [x, t('idea.st.' + x)]), i.status))}</div>
      <div class="span-2">${fld(t('idea.reply'), `<textarea class="input" name="reply" rows="3" maxlength="500" placeholder="${esc(t('idea.replyPh'))}" data-testid="idea-reply">${esc(i.reply || '')}</textarea>`)}</div></form>`,
    actions: [{ label: t('a.cancel') }, { label: t('a.save'), kind: 'btn-primary', icon: 'check', onClick: dlg => {
      const v = U.formVals(dlg.querySelector('form'));
      try { f.setIdeaStatus(i.id, v.status, (v.reply || '').trim()); U.toast(t('msg.saved')); } catch (e) { U.err(e); return false; }
    } }], onOpen: dlg => ti(dlg, 'idea-admin-cancel', 'idea-admin-save') });
  };
  V.ideas = {
    module: 'ideas', wide: true,
    render(root) {
      const f = F(), cur = f.currentAccount(), admin = f.can('admin'), flt = U.rs('ideaFilter', () => ({ sort: 'votes', status: '' }));
      const all = f.ideas(), list = f.ideas({ sort: flt.sort, status: flt.status || undefined }), names = Object.fromEntries(f.accounts().map(a => [a.id, a.name]));
      const rows = list.map(x => {
        const voted = !!cur && x.votes.includes(cur.id), mine = admin || (cur && x.authorId === cur.id);
        return `<div class="mod-row idea-row" data-testid="idea-row-${esc(x.id)}"><div class="mod-main"><button type="button" class="btn btn-ghost vote-btn${voted ? ' on' : ''}" data-idea-vote="${esc(x.id)}" aria-pressed="${voted}" title="${esc(t(voted ? 'idea.unvote' : 'idea.vote'))}" data-testid="idea-vote-${esc(x.id)}">${icon('up')}<b data-testid="idea-votes-${esc(x.id)}">${x.votes.length}</b></button>
          <div><b>${esc(x.title)}</b><small>${esc(t('idea.cat.' + x.category))} · ${esc(U.fmtDate(x.createdAt))}${x.authorId && names[x.authorId] ? ' · ' + esc(t('idea.by', { name: names[x.authorId] })) : ''}</small>${x.description ? `<small class="idea-desc">${esc(x.description)}</small>` : ''}${x.reply ? `<small class="idea-reply" data-testid="idea-reply-${esc(x.id)}"><b>${esc(t('idea.reply'))}:</b> ${esc(x.reply)}</small>` : ''}</div>${x.photo ? `<img class="iss-thumb" src="${x.photo}" alt="${esc(t('idea.photo'))}" data-testid="idea-thumb-${esc(x.id)}">` : ''}</div>
          <div class="mod-meta"><span class="badge idea-st-${x.status}" data-testid="idea-status-${esc(x.id)}"><i></i>${esc(t('idea.st.' + x.status))}</span></div>
          <div class="mod-act">${admin ? iconBtn('clipboard', t('idea.manage'), `data-idea-admin="${esc(x.id)}" data-testid="idea-admin-${esc(x.id)}"`) : ''}${mine ? iconBtn('edit', t('a.edit'), `data-idea-edit="${esc(x.id)}" data-testid="idea-edit-${esc(x.id)}"`) + iconBtn('trash', t('a.delete'), `data-idea-del="${esc(x.id)}" data-testid="idea-del-${esc(x.id)}"`) : ''}</div></div>`;
      }).join('');
      root.innerHTML = U.pageHead({ title: t('nav.ideas'), sub: esc(t('idea.sub')), actions: `<button type="button" class="btn btn-primary" data-idea-add data-testid="idea-add">${icon('plus')}<span>${esc(t('idea.new'))}</span></button>` }) +
        `<div class="mod-stats"><div class="tile"><b data-testid="idea-count">${all.length}</b><span>${esc(t('idea.total'))}</span></div><div class="tile"><b>${all.filter(x => x.status === 'planned').length}</b><span>${esc(t('idea.st.planned'))}</span></div><div class="tile"><b>${all.filter(x => x.status === 'built').length}</b><span>${esc(t('idea.st.built'))}</span></div></div>` +
        `<section class="card"><div class="card-head">${tabs('idea-sort', 'ideasort', [['votes', t('idea.sort.votes')], ['newest', t('idea.sort.newest')]], flt.sort)}<div class="mod-filter">${U.select('status', [['', t('idea.allStatus')]].concat(f.IDEA_STATUSES.map(x => [x, t('idea.st.' + x)])), flt.status, 'data-idea-flt data-testid="idea-filter-status" aria-label="' + esc(t('idea.status')) + '"')}</div></div>
        <div class="card-body"><div class="btn-row bug-export">${['md', 'json', 'wa'].map(k => `<button type="button" class="btn btn-ghost btn-sm" data-idea-export="${k}" data-testid="idea-export-${k}"${list.length ? '' : ' disabled'}>${icon(k === 'wa' ? 'share' : 'copy')}<span>${esc(t(k === 'md' ? 'idea.exportMd' : k === 'json' ? 'idea.exportJson' : 'idea.exportWa'))}</span></button>`).join('')}</div>
        <div class="mod-list" data-testid="idea-list">${rows || U.empty(t('idea.empty'))}</div></div></section>`;
    },
    after(root) {
      const f = F(), by = id => f.ideas().find(x => x.id === id);
      bindTabs(root, (_n, v) => { U.rs('ideaFilter').sort = v; U.refresh(); });
      U.delegate(root, 'change', '[data-idea-flt]', el => { U.rs('ideaFilter').status = el.value; U.refresh(); });
      U.delegate(root, 'click', '[data-idea-add]', () => Fo.idea(null));
      U.delegate(root, 'click', '[data-idea-edit]', el => Fo.idea(by(el.dataset.ideaEdit)));
      U.delegate(root, 'click', '[data-idea-admin]', el => Fo.ideaAdmin(by(el.dataset.ideaAdmin)));
      U.delegate(root, 'click', '[data-idea-del]', el => confirmDel(t('idea.delMsg'), () => f.deleteIdea(el.dataset.ideaDel)));
      U.delegate(root, 'click', '[data-idea-vote]', el => { try { const r = f.voteIdea(el.dataset.ideaVote); U.toast(t(r.voted ? 'idea.voted' : 'idea.unvoted')); } catch (e) { U.err(e); } });
      U.delegate(root, 'click', '.iss-thumb', el => U.dialog({ title: t('idea.photo'), body: `<img class="iss-full" src="${esc(el.getAttribute('src'))}" alt="">`, actions: [{ label: t('a.close') }] }));
      U.delegate(root, 'click', '[data-idea-export]', el => {
        const flt = U.rs('ideaFilter'), ids = f.ideas({ sort: flt.sort, status: flt.status || undefined }).map(x => x.id), k = el.dataset.ideaExport, txt = f.ideaExport(k, ids);
        if (k === 'wa') U.waShare(txt); else U.copyText(txt);
      });
    }
  };
})(window.FBFUI);
