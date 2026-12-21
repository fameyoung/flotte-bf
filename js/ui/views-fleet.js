/* FlotteBF Pro v3 — Fleetbase-module views: trips/order board, activity flow, live map, orchestrator, ledger, GPS adapters. */
(function (U) {
  const V = U.views, Fo = U.forms, t = U.t, esc = U.esc, icon = U.icon;
  const F = () => window.FBF;
  /* ---- v3.5: rit-locaties (string of {name,lat,lon}), routes langs corridors, kaart-montage ---- */
  const pname = p => (p && typeof p === 'object' ? p.name || '' : p || '');
  U.pname = pname;
  const ordLoc = p => { if (p && typeof p === 'object' && Number.isFinite(+p.lat) && Number.isFinite(+p.lon)) return { name: p.name || '', lat: +p.lat, lon: +p.lon }; const c = U.cityPos(pname(p)); return c ? { name: c.name, lat: c.lat, lon: c.lon } : null; };
  U.ordLoc = ordLoc;
  const rad = Math.PI / 180;
  const hav = (a, b) => { const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2; return 12742000 * Math.asin(Math.min(1, Math.sqrt(h))); };
  function corridorPath(a, b) {
    const f = F(), cities = f.CITIES || [], C = f.CORRIDORS || [];
    const near = p => { let best = null, bd = 1e12; cities.forEach(c => { const d = hav(p, c); if (d < bd) { bd = d; best = c; } }); return bd < 30000 ? best : null; };
    const ca = near(a), cb = near(b), straight = [[a.lat, a.lon], [b.lat, b.lon]];
    if (!ca || !cb || ca === cb) return straight;
    const prev = { [ca.name]: null }, q = [ca.name];
    while (q.length) { const n = q.shift(); if (n === cb.name) break; C.forEach(([x, y]) => { const m = x === n ? y : y === n ? x : null; if (m && !(m in prev)) { prev[m] = n; q.push(m); } }); }
    if (!(cb.name in prev)) return straight;
    const names = []; for (let n = cb.name; n; n = prev[n]) names.unshift(n);
    return [[a.lat, a.lon]].concat(names.map(n => { const c = cities.find(x => x.name === n); return [c.lat, c.lon]; }), [[b.lat, b.lon]]);
  }
  U.orderRoute = o => { const a = ordLoc(o.pickup), b = ordLoc(o.dropoff); return a && b ? { a, b, points: corridorPath(a, b) } : null; };
  const orderLayer = (o, color) => {
    const r = U.orderRoute(o); if (!r) return { markers: [], routes: [] };
    const pop = (k, loc) => `<div class="fbfm-pop"><div class="pop-h"><b>${k} · ${esc(loc.name)}</b></div><div class="pop-s">${esc(o.trackingId)} · ${esc(o.client || '')}</div><div class="pop-act"><button type="button" data-map-act="ord" data-map-id="${esc(o.id)}">${esc(t('map.trip'))}</button></div></div>`;
    return { markers: [{ id: 'p-' + o.id, kind: 'pin', label: 'P', color: '#10b981', lat: r.a.lat, lon: r.a.lon, popup: pop('P', r.a), title: t('trips.pickup') }, { id: 'd-' + o.id, kind: 'pin', label: 'D', color: '#ef4444', lat: r.b.lat, lon: r.b.lon, popup: pop('D', r.b), title: t('trips.dropoff') }], routes: [{ id: 'r-' + o.id, points: r.points, color: color || STC[o.status] || '#3b82f6', weight: 4, dashed: o.status === 'created' }] };
  };
  const mapAction = (act, id) => { if (act === 'veh') U.go('#/vehicle/' + id); else if (act === 'ord') { const o = F().orders().find(x => x.id === id); if (o) Fo.order(o); } };
  const mount = (root, id, o) => { const el = root.querySelector('#' + id); return el && window.FBFMap ? window.FBFMap.create(el, Object.assign({ viewKey: id, onAction: mapAction }, o || {})) : null; };
  const mapBox = (id, cls) => `<div id="${id}" class="fbf-map ${cls || ''}" role="region" aria-label="${esc(t('map.bf'))}"></div>`;
  const podBtn = o => o.pod ? `<button type="button" class="pod-chip" data-pod="${esc(o.id)}" data-testid="pod-${esc(o.id)}" title="${esc(t('pod.view'))}">${icon('clipboard')}<span>${esc(t('pod.badge'))}</span></button>` : '';
  const STC = { created: '#3b82f6', assigned: '#8b5cf6', started: '#f59e0b', enroute: '#06b6d4', delivered: '#10b981' };
  const drvOf = id => { const d = F().drivers().find(x => x.id === id); return d || null; };
  const routeBar = (o, cls) => `<div class="route-bar ${cls || ''}"><i class="end"></i><span class="line"></span><span class="truck" style="left:${(U.progressOf(o.status) * 100).toFixed(0)}%">${icon('truck')}</span><i class="end"></i></div>`;

  /* ======================= ORDER FORM ======================= */
  Fo.order = function (o, status='created') {
    const f = F(), isNew = !o; o = o || { status, pickup: (f.CITIES[0] || {}).name, dropoff: (f.CITIES[1] || {}).name, revenue: 0, etaConfidence: 'high' };
    const vs = U.vehs(), ds = f.drivers(), cities = f.CITIES.map(c => c.name);
    const nextId = () => { const n = f.orders().length + 1; return `BF-${new Date().getFullYear()}-${String(n).padStart(3, '0')}`; };
    U.dialog({ title: isNew ? t('trips.addOrder') : t('trips.editOrder'), wide: true, body: `<form class="form-grid">
      ${U.field(t('trips.tracking'), U.input('trackingId', 'required maxlength="30"', o.trackingId || nextId()))}
      ${U.field(t('trips.client'), U.input('client', 'required maxlength="60"', o.client))}
      ${U.field(t('trips.pickup'), U.select('pickup', cities.map(c => [c, c]), pname(o.pickup)))}
      ${U.field(t('trips.dropoff'), U.select('dropoff', cities.map(c => [c, c]), pname(o.dropoff)))}
      ${U.field(t('veh.name'), U.select('vehicleId', [['', t('trips.unassigned')]].concat(vs.map(v => [v.id, `${v.name} · ${v.plate}`])), o.vehicleId || ''))}
      ${U.field(t('trips.driver'), U.select('driverId', [['', t('trips.noDriver')]].concat(ds.map(d => [d.id, d.name])), o.driverId || ''))}
      ${U.field(t('trips.status'), U.select('status', f.ORDER_STATUSES.map(s => [s, t('status.' + s)]), o.status))}
      ${U.field(t('trips.revenue'), U.unitInput('revenue', U.cur(), 'type="number" min="0" step="1"', U.fromXof(o.revenue || 0)))}
    </form>`, actions: [{ label: t('a.cancel') }, { label: t('a.save'), kind: 'btn-primary', icon: 'check', onClick: dlg => {
        const v = U.formVals(dlg);
        try { f.saveOrder({ ...(isNew ? {} : { id: o.id }), trackingId: v.trackingId.trim(), client: v.client.trim(), pickup: v.pickup, dropoff: v.dropoff, vehicleId: v.vehicleId || null, driverId: v.driverId || null, status: v.status, revenue: Math.round(U.toXof(U.num(v.revenue))), createdAt: o.createdAt || U.nowLocal(), eta: o.eta || U.nowLocal(), etaConfidence: o.etaConfidence || 'high' }); U.toast(t('msg.saved')); } catch (e) { U.err(e); return false; }
      } }] });
  };

  /* ======================= TRIPS / ORDER BOARD ======================= */
  function kcard(o) {
    const d = drvOf(o.driverId), idx=F().ORDER_STATUSES.indexOf(o.status), last=F().ORDER_STATUSES.length-1;
    return `<div class="kcard" draggable="true" data-oid="${esc(o.id)}" data-testid="kcard-${esc(o.id)}"><div class="kc-top"><span class="tid">${esc(o.trackingId)}</span>${U.statusBadge(o.status)}<button type="button" class="icon-btn xs danger" data-del-ord="${esc(o.id)}" title="${esc(t('a.delete'))}" aria-label="${esc(t('a.delete'))}">${icon('x')}</button></div>
      ${routeBar(o)}
      <div class="kc-pd"><div><small>${esc(t('trips.pickup'))}</small><b>${esc(pname(o.pickup))}</b></div><div><small>${esc(t('trips.dropoff'))}</small><b>${esc(pname(o.dropoff))}</b></div></div>
      <div class="kc-foot"><div><small>${esc(t('trips.customer'))}</small><b>${esc(o.client)}</b></div><div><small>${esc(t('trips.driver'))}</small><b class="${d ? '' : 'muted'}"><i class="dot ${d ? (d.online ? 'on' : 'off') : 'warn'}"></i>${esc(d ? d.name : t('trips.noDriver'))}</b></div></div>
      ${o.etaConfidence === 'low' ? `<span class="badge st-loweta">${icon('alert')}${esc(t('trips.lowEta'))}</span>` : ''}${podBtn(o)}
      <div class="kc-move"><button type="button" class="icon-btn xs" data-move="${esc(o.id)}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} title="${esc(t('trips.moveBack'))}" aria-label="${esc(t('trips.moveBack'))}">${icon('left')}</button><span class="grip">${icon('grip')}</span><button type="button" class="icon-btn xs" data-move="${esc(o.id)}" data-dir="1" ${idx === last ? 'disabled' : ''} title="${esc(t('trips.moveFwd'))}" aria-label="${esc(t('trips.moveFwd'))}">${icon('right')}</button></div></div>`;
  }
  V.trips = {
    module: 'trips', wide: true,
    render(root) {
      const f = F(), view = U.prefs.tripsView || 'kanban', orders = f.orders(), drivers = f.drivers(), sts = f.ORDER_STATUSES;
      const seg = `<div class="seg" role="group" aria-label="${esc(t('trips.view'))}">${[['map', t('trips.viewMap'), 'map'], ['table', t('trips.viewTable'), 'table'], ['kanban', t('trips.viewBoard'), 'kanban']].map(v => `<button type="button" class="${view === v[0] ? 'on' : ''}" data-view="${v[0]}" data-testid="view-${v[0]}">${icon(v[2])}<span>${esc(v[1])}</span></button>`).join('')}</div>`;
      let body = '';
      if (view === 'kanban') {
        const mob = U.rs('tripMob', 'all');
        const shownM = orders.filter(o => mob === 'all' || o.status === o.status && (mob === 'all' || o.status === mob));
        const pills = [['all', t('common.all')]].concat(sts.map(s => [s, t('status.' + s)])).map(([id, label]) => `<button type="button" class="pill${mob === id ? ' on' : ''}" data-trip-filter="${esc(id)}" data-testid="trip-pill-${esc(id)}">${esc(label)} <span>${id === 'all' ? orders.length : orders.filter(o => o.status === id).length}</span></button>`).join('');
        const mcards = (mob === 'all' ? orders : orders.filter(o => o.status === mob)).map(o => { const d = drvOf(o.driverId); const idx = sts.indexOf(o.status); return `<article class="mcard" data-testid="mcard-${esc(o.id)}"><div class="kc-top"><span class="tid">${esc(o.trackingId)}</span>${U.statusBadge(o.status)}</div><p><b>${esc(o.client || '')}</b></p><p>${esc(pname(o.pickup))} → ${esc(pname(o.dropoff))}</p><p>${esc(d ? d.name : t('trips.noDriver'))}</p><button type="button" class="btn btn-primary btn-block" data-move="${esc(o.id)}" data-dir="1" ${idx === sts.length - 1 ? 'disabled' : ''}>${esc(t('trips.nextStep'))}</button></article>`; }).join('') || U.empty(t('trips.noOrders'), `<button type="button" class="btn btn-primary btn-sm" data-add-ord="created">${icon('plus')}<span>${esc(t('trips.addOrder'))}</span></button>`);
        body = `<div class="trips-mobile" data-testid="trips-mobile"><div class="trip-pills">${pills}</div><div class="mlist">${mcards}</div></div><div class="board-wrap" data-testid="kanban"><div class="board">${sts.map(s => { const items = orders.filter(o => o.status === s); return `<div class="kcol" data-status="${esc(s)}" data-testid="kcol-${esc(s)}"><div class="kcol-head"><h3>${esc(t('status.' + s))}</h3><span class="count">${items.length}</span></div><div class="kcol-body">${items.map(kcard).join('') || `<p class="kempty">${esc(t('trips.noOrders'))}</p>`}</div><button type="button" class="kadd" data-add-ord="${esc(s)}">${icon('plus')}<span>${esc(t('trips.addOrder'))}</span></button></div>`; }).join('')}</div></div>`;
      } else if (view === 'table') {
        body = `<div class="tbl-wrap" data-testid="orders-table"><table class="tbl"><thead><tr><th>${esc(t('trips.tracking'))}</th><th>${esc(t('trips.client'))}</th><th>${esc(t('trips.route'))}</th><th>${esc(t('veh.name'))}</th><th>${esc(t('trips.driver'))}</th><th>${esc(t('trips.status'))}</th><th class="num">${esc(t('trips.revenue'))}</th><th>ETA</th><th></th></tr></thead><tbody>${orders.map(o => { const d = drvOf(o.driverId), v = U.veh(o.vehicleId); return `<tr><td class="tid">${esc(o.trackingId)}</td><td>${esc(o.client)}</td><td><span class="rt"><i class="dot" style="background:${STC[o.status]}"></i>${esc(pname(o.pickup))} → ${esc(pname(o.dropoff))}</span>${podBtn(o)}</td><td>${esc(v ? v.plate : t('trips.unassigned'))}</td><td>${esc(d ? d.name : t('trips.noDriver'))}</td><td>${U.select('st_' + o.id, sts.map(s => [s, t('status.' + s)]), o.status, `data-status-ord="${esc(o.id)}"`)}</td><td class="num">${esc(U.money(o.revenue))}</td><td>${o.etaConfidence === 'low' ? `<span class="badge st-loweta">${esc(t('trips.lowEta'))}</span>` : esc(U.fmtDate(o.eta))}</td><td class="num"><button type="button" class="icon-btn xs" data-edit-ord="${esc(o.id)}" aria-label="${esc(t('a.edit'))}">${icon('edit')}</button><button type="button" class="icon-btn xs danger" data-del-ord="${esc(o.id)}" aria-label="${esc(t('a.delete'))}">${icon('trash')}</button></td></tr>`; }).join('') || `<tr><td colspan="9">${U.empty(t('trips.noOrders'))}</td></tr>`}</tbody></table></div>`;
      } else {
        body = `<section class="card map-card" data-testid="trips-map">${mapBox('tripsMap', 'routes')}<div class="map-legend">${sts.filter(s => s !== 'delivered').map(s => `<span class="chip"><i class="dot" style="background:${STC[s]}"></i>${esc(t('status.' + s))}</span>`).join('')}<span class="chip"><i class="dot" style="background:#10b981"></i>P · ${esc(t('trips.pickup'))}</span><span class="chip"><i class="dot" style="background:#ef4444"></i>D · ${esc(t('trips.dropoff'))}</span></div></section><section class="card"><div class="card-head"><h2>${icon('route')}<span>${esc(t('trips.active'))}</span></h2><span class="count">${orders.length}</span></div><div class="card-body">${orders.map(o => `<button type="button" class="mini-row" data-edit-ord="${esc(o.id)}"><span class="list-ic" style="color:${STC[o.status]}">${icon('truck')}</span><div class="t"><strong>${esc(o.trackingId)} · ${esc(o.client)}</strong><div>${esc(pname(o.pickup))} → ${esc(pname(o.dropoff))}</div></div><div class="r">${U.statusBadge(o.status)}${podBtn(o)}</div></button>`).join('') || U.empty(t('trips.noOrders'))}</div></section>`;
      }
      root.innerHTML = U.pageHead({ title: t('nav.trips'), sub: t('trips.count', { n: orders.length }), actions: `${seg}<button type="button" class="btn btn-primary btn-sm" data-add-ord="created" data-testid="btn-add-order">${icon('plus')}<span>${esc(t('trips.addOrder'))}</span></button>` }) + body;
    },
    after(root) {
      const f = F();
      U.delegate(root, 'click', '[data-pod]', (el, e) => { e.stopPropagation(); U.podDialog && U.podDialog(f.orders().find(o => o.id === el.dataset.pod)); });
      const tm = mount(root, 'tripsMap');
      if (tm) { const act = f.orders().filter(o => o.status !== 'delivered').map(o => orderLayer(o)); tm.setMarkers(act.flatMap(x => x.markers)).setRoutes(act.flatMap(x => x.routes)); if (!tm.restored) tm.fitTo('bf'); }
      U.delegate(root, 'click', '[data-view]', el => { U.prefs.tripsView = el.dataset.view; U.savePrefs(); U.refresh(); });
      U.delegate(root, 'click', '[data-trip-filter]', el => { U.routeState.tripMob = el.dataset.tripFilter; U.refresh(); });
      U.delegate(root, 'click', '[data-add-ord]', el => Fo.order(null, el.dataset.addOrd));
      U.delegate(root, 'click', '[data-edit-ord]', el => Fo.order(f.orders().find(o => o.id === el.dataset.editOrd)));
      U.delegate(root, 'click', '[data-move]', el => { const o = f.orders().find(x => x.id === el.dataset.move); const i = f.ORDER_STATUSES.indexOf(o.status), n = f.ORDER_STATUSES[i + +el.dataset.dir]; if (n) { try { f.moveOrder(o.id, n); U.toast(t('msg.moved', { id: o.trackingId, status: t('status.' + n) })); } catch (e) { U.err(e); } } });
      U.delegate(root, 'click', '[data-del-ord]', el => { const o = f.orders().find(x => x.id === el.dataset.delOrd); U.confirm({ title: t('trips.deleteOrder'), message: t('trips.deleteOrderMsg', { id: o ? o.trackingId : '' }), ok: t('a.delete'), danger: true, undo: 'trash' }).then(ok => { if (ok) { try { f.deleteOrder(el.dataset.delOrd); U.toastDeleted(); } catch (e) { U.err(e); } } }); });
      U.delegate(root, 'change', '[data-status-ord]', el => { try { f.moveOrder(el.dataset.statusOrd, el.value); U.toast(t('msg.saved')); } catch (e) { U.err(e); } });
      const bw = root.querySelector('.board-wrap');
      if (bw) {
        let dragging = null;
        bw.addEventListener('dragstart', e => { const c = e.target.closest('[data-oid]'); if (!c) return; dragging = c.dataset.oid; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragging); } catch (x) { /* IE */ } });
        bw.addEventListener('dragend', e => { const c = e.target.closest('[data-oid]'); if (c) c.classList.remove('dragging'); bw.querySelectorAll('.kcol.over').forEach(k => k.classList.remove('over')); });
        bw.addEventListener('dragover', e => { const col = e.target.closest('.kcol'); if (!col) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; bw.querySelectorAll('.kcol.over').forEach(k => k !== col && k.classList.remove('over')); col.classList.add('over'); });
        bw.addEventListener('dragleave', e => { const col = e.target.closest('.kcol'); if (col && !col.contains(e.relatedTarget)) col.classList.remove('over'); });
        bw.addEventListener('drop', e => { const col = e.target.closest('.kcol'); if (!col) return; e.preventDefault(); const id = dragging || (e.dataTransfer.getData ? e.dataTransfer.getData('text/plain') : ''); if (id) { try { f.moveOrder(id, col.dataset.status); U.toast(t('msg.moved', { id: id, status: t('status.' + col.dataset.status) })); } catch (x) { U.err(x); } } dragging = null; });
      }
    }
  };

  /* ======================= ACTIVITY FLOW ======================= */
  const FTABS = [['overview', 'flow.tab.overview'], ['details', 'flow.tab.details'], ['fields', 'flow.tab.fields'], ['flow', 'flow.tab.flow'], ['lifecycle', 'flow.tab.lifecycle'], ['rules', 'flow.tab.rules'], ['entities', 'flow.tab.entities']];
  const NW = 200, NH = 56, FW = 1260, FH = 540;
  const nodeLabel = n => { const k = 'flow.node.' + n.label; const s = t(k); return s === k ? n.label : s; };
  function edgesSvg(flow) {
    return flow.edges.map((e, i) => { const a = flow.nodes.find(n => n.id === e.from), b = flow.nodes.find(n => n.id === e.to); if (!a || !b) return ''; const x1 = a.x + NW, y1 = a.y + NH / 2, x2 = b.x, y2 = b.y + NH / 2; const dx = Math.max(40, Math.abs(x2 - x1) / 2); return `<path class="fedge" data-edge="${i}" d="M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}" marker-end="url(#farrow)"/>`; }).join('');
  }
  function nodesSvg(flow, sel) {
    return flow.nodes.map(n => `<g class="fnode k-${esc(n.kind)}${sel === n.id ? ' sel' : ''}" data-node="${esc(n.id)}" transform="translate(${n.x},${n.y})"><rect width="${NW}" height="${NH}" rx="12"/><circle class="nic" cx="26" cy="27" r="14">${''}</circle><text class="ni" x="26" y="31">${n.kind === 'start' ? '▶' : n.kind === 'end' ? '■' : '●'}</text><text class="nl" x="48" y="24">${esc(nodeLabel(n))}</text><text class="nc" x="48" y="41">${esc(t('flow.kind.' + n.kind))}</text><circle class="port" cx="${NW}" cy="${NH / 2}" r="4"/></g>`).join('');
  }
  V.flow = {
    module: 'flow', wide: true,
    render(root) {
      const f = F(), st = U.rs('flow', () => ({ flow: JSON.parse(JSON.stringify(f.flow())), sel: null, zoom: 1 }));
      const tab = U.prefs.flowTab || 'flow', dirty = JSON.stringify(st.flow) !== JSON.stringify(f.flow());
      const tabs = `<div class="subtabs" role="tablist">${FTABS.map(x => `<button type="button" role="tab" aria-selected="${tab === x[0]}" class="${tab === x[0] ? 'on' : ''}" data-ftab="${x[0]}">${esc(t(x[1]))}</button>`).join('')}</div>`;
      const cfg = U.dropdown({ id: 'cfg', label: U.prefs.flowMeta.name || t('flow.defaultName'), items: [['default', U.prefs.flowMeta.name || t('flow.defaultName')]], value: 'default', testid: 'dd-cfg' });
      let body = '';
      const nodes = st.flow.nodes, edges = st.flow.edges;
      if (tab === 'flow') {
        const sel = nodes.find(n => n.id === st.sel);
        const zw = FW / st.zoom, zh = FH / st.zoom, zx = (FW - zw) / 2, zy = (FH - zh) / 2;
        body = `<div class="flow-bar"><button type="button" class="btn btn-primary btn-sm" data-flow-save data-testid="btn-flow-save">${icon('check')}<span>${esc(t('a.save'))}</span></button><button type="button" class="btn btn-ghost btn-sm" data-flow-reset>${icon('refresh')}<span>${esc(t('flow.reset'))}</span></button><span class="muted">${esc(t('flow.hint'))}</span>${dirty ? `<span class="chip warn" data-testid="flow-dirty">${esc(t('flow.unsaved'))}</span>` : ''}</div>
        <div class="flow-layout"><div class="flow-wrap"><svg id="flowSvg" viewBox="${zx} ${zy} ${zw} ${zh}" data-testid="flow-canvas"><defs><pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" class="dotbg"/></pattern><marker id="farrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="arrow"/></marker></defs><rect x="${zx}" y="${zy}" width="${zw}" height="${zh}" fill="url(#dots)"/><g class="edges">${edgesSvg(st.flow)}</g>${nodesSvg(st.flow, st.sel)}</svg>
          <div class="flow-ctl"><button type="button" class="btn btn-ghost btn-sm" data-flow-add>${icon('plus')}<span>${esc(t('flow.addStep'))}</span></button><button type="button" class="btn btn-ghost btn-sm" data-flow-tidy>${icon('layers')}<span>${esc(t('flow.tidy'))}</span></button></div>
          <div class="flow-zoom"><button type="button" class="icon-btn" data-zoom="in" aria-label="+">${icon('plus')}</button><button type="button" class="icon-btn" data-zoom="out" aria-label="−">${icon('minus')}</button><button type="button" class="icon-btn" data-zoom="fit" aria-label="${esc(t('flow.fit'))}">${icon('maximize')}</button></div></div>
          ${sel ? `<aside class="card fpanel" data-testid="flow-panel"><div class="card-head"><h2><span>${esc(t('flow.step'))}</span></span></h2><button type="button" class="icon-btn" data-fsel-clear aria-label="${esc(t('a.close'))}">${icon('x')}</button></div><div class="card-body">
            ${U.field(t('flow.label'), U.input('nlabel', 'data-nlabel', nodeLabel(sel)))}
            ${U.field(t('flow.kind'), U.select('nkind', [['start', t('flow.kind.start')], ['step', t('flow.kind.step')], ['end', t('flow.kind.end')]], sel.kind, 'data-nkind'))}
            ${U.field(t('flow.connectTo'), U.select('nto', nodes.filter(n => n.id !== sel.id).map(n => [n.id, nodeLabel(n)]), '', 'data-nto'))}
            <div class="flist"><h3>${esc(t('flow.links'))}</h3>${edges.filter(e => e.from === sel.id || e.to === sel.id).map((e, i) => { const other = nodes.find(n => n.id === (e.from === sel.id ? e.to : e.from)); return `<div class="frow"><span>${e.from === sel.id ? '→' : '←'} ${esc(other ? nodeLabel(other) : '?')}</span><button type="button" class="icon-btn xs danger" data-edge-del="${st.flow.edges.indexOf(e)}" aria-label="${esc(t('a.delete'))}">${icon('x')}</button></div>`; }).join('') || `<p class="muted small">${esc(t('flow.noLinks'))}</p>`}</div>
            <button type="button" class="btn btn-danger btn-sm btn-block" data-node-del>${icon('trash')}<span>${esc(t('flow.deleteStep'))}</span></button></div></aside>` : ''}</div>`;
      } else if (tab === 'overview') {
        const starts = nodes.filter(n => n.kind === 'start'), ends = nodes.filter(n => n.kind === 'end');
        body = `<div class="stats">${U.stat('workflow', String(nodes.length), t('flow.steps'), 'b')}${U.stat('play', String(starts.length), t('flow.kind.start'), 'g')}${U.stat('stop', String(ends.length), t('flow.kind.end'), 'r')}${U.stat('link', String(edges.length), t('flow.links'), 'p')}</div>` + U.card(t('flow.sequence'), 'list', nodes.map((n, i) => `<div class="mini-row static"><span class="num">${i + 1}</span><span class="list-ic ${n.kind === 'start' ? '' : n.kind === 'end' ? 'g' : 'o'}">${icon(n.kind === 'start' ? 'play' : n.kind === 'end' ? 'stop' : 'circle')}</span><div class="t"><strong>${esc(nodeLabel(n))}</strong><div>${esc(t('flow.kind.' + n.kind))}</div></div><div class="r"><span class="badge kbadge k-${n.kind}"><i></i>${esc(t('flow.kind.' + n.kind))}</span></div></div>`).join(''), '', { testid: 'flow-overview' }) + `<p class="note">${esc(t('flow.overviewNote'))}</p>`;
      } else if (tab === 'details') {
        body = `<section class="card"><div class="card-body"><form class="form-narrow" data-flow-meta>
          ${U.field(t('flow.cfgName'), U.input('name', 'maxlength="60"', U.prefs.flowMeta.name || t('flow.defaultName')))}
          ${U.field(t('flow.cfgDesc'), `<textarea class="input" name="desc" rows="3" maxlength="300">${esc(U.prefs.flowMeta.desc)}</textarea>`)}
          <button type="submit" class="btn btn-primary btn-sm">${icon('check')}<span>${esc(t('a.save'))}</span></button></form></div></section>`;
      } else if (tab === 'fields') {
        const types = [['text', t('flow.ftext')], ['number', t('flow.fnumber')], ['date', t('flow.fdate')], ['bool', t('flow.fbool')]];
        body = `<section class="card"><div class="card-head"><h2>${icon('sliders')}<span>${esc(t('flow.customFields'))}</span></h2><span class="count">${U.prefs.flowFields.length}</span></div><div class="card-body">${U.prefs.flowFields.map((fl, i) => `<div class="set-row"><div><b>${esc(fl.name)}</b><div class="muted small">${esc(t('flow.ftype'))}: ${esc((types.find(x => x[0] === fl.type) || [])[1] || fl.type)}</div></div><button type="button" class="icon-btn danger" data-field-del="${i}" aria-label="${esc(t('a.delete'))}">${icon('trash')}</button></div>`).join('') || U.empty(t('flow.noFields'))}
          <form class="inline-form" data-field-add><input class="input" name="name" placeholder="${esc(t('flow.fieldName'))}" required maxlength="40">${U.select('type', types, 'text')}<button type="submit" class="btn btn-primary btn-sm">${icon('plus')}<span>${esc(t('a.add'))}</span></button></form></div></section>`;
      } else if (tab === 'lifecycle') {
        body = `<section class="card"><div class="card-head"><h2>${icon('activity')}<span>${esc(t('flow.lifecycleTitle'))}</span></h2></div><div class="card-body">${f.ORDER_STATUSES.map((s, i) => `<div class="set-row"><div><b>${i + 1}. ${esc(t('status.' + s))}</b><div class="muted small">${esc(t('flow.lc.' + s))}</div></div>${U.sw('lc_' + s, U.prefs.flowLife[s] !== false, t('flow.enabled'), `data-life="${s}"`)}</div>`).join('')}<p class="note">${esc(t('flow.lcNote'))}</p></div></section>`;
      } else if (tab === 'rules') {
        const rules = [['notify', 'flow.rule.notify'], ['geofence', 'flow.rule.geofence'], ['photo', 'flow.rule.photo'], ['signature', 'flow.rule.signature'], ['invoice', 'flow.rule.invoice']];
        body = `<section class="card"><div class="card-head"><h2>${icon('zap')}<span>${esc(t('flow.rulesTitle'))}</span></h2></div><div class="card-body">${rules.map(r => `<div class="set-row"><div><b>${esc(t(r[1]))}</b><div class="muted small">${esc(t(r[1] + '.desc'))}</div></div>${U.sw('rule_' + r[0], U.prefs.flowRules.includes(r[0]), t('flow.enabled'), `data-rule="${r[0]}"`)}</div>`).join('')}</div></section>`;
      } else {
        const ents = [['orders', 'flow.ent.order', f.orders().length], ['vehicles', 'flow.ent.vehicle', U.vehs().length], ['drivers', 'flow.ent.driver', f.drivers().length], ['invoices', 'flow.ent.invoice', (f.get().invoices || []).length], ['clients', 'flow.ent.client', new Set(f.orders().map(o => o.client)).size]];
        body = `<section class="card"><div class="card-head"><h2>${icon('database')}<span>${esc(t('flow.entitiesTitle'))}</span></h2></div><div class="card-body"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>${esc(t('flow.entity'))}</th><th class="num">${esc(t('flow.records'))}</th></tr></thead><tbody>${ents.map(e => `<tr><td>${esc(t(e[1]))}</td><td class="num">${e[2]}</td></tr>`).join('')}</tbody></table></div><p class="note">${esc(t('flow.entitiesNote'))}</p></div></section>`;
      }
      root.innerHTML = U.pageHead({ title: t('nav.flow'), sub: t('flow.sub'), actions: `${cfg}<button type="button" class="btn btn-ghost btn-sm" data-new-cfg>${icon('plus')}<span>${esc(t('flow.newCfg'))}</span></button>` }) + tabs + body;
    },
    after(root) {
      const f = F(), st = U.rs('flow'), tab = U.prefs.flowTab || 'flow';
      U.delegate(root, 'click', '[data-ftab]', el => { U.prefs.flowTab = el.dataset.ftab; U.savePrefs(); U.refresh(); });
      U.delegate(root, 'click', '[data-new-cfg]', () => U.toast(t('flow.newCfgMsg'), 'info'));
      const meta = root.querySelector('[data-flow-meta]');
      if (meta) meta.addEventListener('submit', e => { e.preventDefault(); U.prefs.flowMeta = { name: meta.name.value.trim() || t('flow.defaultName'), desc: meta.desc.value.trim() }; U.savePrefs(); U.toast(t('msg.saved')); U.refresh(); });
      const fa = root.querySelector('[data-field-add]');
      if (fa) fa.addEventListener('submit', e => { e.preventDefault(); U.prefs.flowFields.push({ name: fa.name.value.trim(), type: fa.type.value }); U.savePrefs(); U.toast(t('msg.saved')); U.refresh(); });
      U.delegate(root, 'click', '[data-field-del]', el => { U.prefs.flowFields.splice(+el.dataset.fieldDel, 1); U.savePrefs(); U.refresh(); });
      U.delegate(root, 'change', '[data-life]', (el, e) => { U.prefs.flowLife[el.dataset.life] = e.target.checked; U.savePrefs(); U.toast(t('msg.saved')); });
      U.delegate(root, 'change', '[data-rule]', (el, e) => { const r = el.dataset.rule; U.prefs.flowRules = e.target.checked ? U.prefs.flowRules.concat([r]) : U.prefs.flowRules.filter(x => x !== r); U.savePrefs(); U.toast(t('msg.saved')); });
      if (tab !== 'flow') return;
      U.delegate(root, 'click', '[data-flow-save]', () => { try { f.saveFlow(st.flow); U.toast(t('flow.saved')); } catch (e) { U.err(e); } });
      U.delegate(root, 'click', '[data-flow-reset]', () => U.confirm({ title: t('flow.reset'), message: t('flow.resetMsg'), ok: t('flow.reset'), danger: true }).then(ok => { if (ok) { f.resetFlow(); st.flow = JSON.parse(JSON.stringify(f.flow())); st.sel = null; U.refresh(); } }));
      U.delegate(root, 'click', '[data-flow-add]', () => { st.flow.nodes.push({ id: 'n' + Date.now().toString(36), label: t('flow.newStep'), x: 120 + (st.flow.nodes.length % 4) * 60, y: 160 + (st.flow.nodes.length % 3) * 70, kind: 'step' }); st.sel = st.flow.nodes[st.flow.nodes.length - 1].id; U.refresh(); });
      U.delegate(root, 'click', '[data-flow-tidy]', () => { tidy(st.flow); U.refresh(); });
      U.delegate(root, 'click', '[data-zoom]', el => { const z = el.dataset.zoom; st.zoom = z === 'in' ? Math.min(2.5, st.zoom * 1.25) : z === 'out' ? Math.max(.5, st.zoom / 1.25) : 1; U.refresh(); });
      U.delegate(root, 'click', '[data-fsel-clear]', () => { st.sel = null; U.refresh(); });
      U.delegate(root, 'click', '[data-node-del]', () => U.confirm({ title: t('flow.deleteStep'), message: t('flow.deleteStepMsg'), ok: t('a.delete'), danger: true, undo: 'draft' }).then(ok => { if (!ok) return; const id = st.sel; st.flow.nodes = st.flow.nodes.filter(n => n.id !== id); st.flow.edges = st.flow.edges.filter(e => e.from !== id && e.to !== id); st.sel = null; U.toast(t('flow.stepDeleted')); U.refresh(); }));
      U.delegate(root, 'click', '[data-edge-del]', el => { const i = +el.dataset.edgeDel; U.confirm({ title: t('flow.deleteLink'), message: t('flow.deleteLinkMsg'), ok: t('a.delete'), danger: true, undo: 'draft' }).then(ok => { if (ok) { st.flow.edges.splice(i, 1); U.refresh(); } }); });
      const svg = root.querySelector('#flowSvg');
      if (svg) {
        const toSvg = (cx, cy) => { const p = svg.createSVGPoint(); p.x = cx; p.y = cy; return p.matrixTransform(svg.getScreenCTM().inverse()); };
        svg.addEventListener('pointerdown', e => { const g = e.target.closest('[data-node]'); if (!g) return; e.preventDefault(); const n = st.flow.nodes.find(x => x.id === g.dataset.node); const p0 = toSvg(e.clientX, e.clientY); st.drag = { n, dx: p0.x - n.x, dy: p0.y - n.y, g }; g.setPointerCapture(e.pointerId); if (st.sel !== n.id) { st.sel = n.id; } });
        svg.addEventListener('pointermove', e => { if (!st.drag) return; const p = toSvg(e.clientX, e.clientY); const n = st.drag.n; n.x = Math.max(0, Math.min(FW - NW, p.x - st.drag.dx)); n.y = Math.max(0, Math.min(FH - NH, p.y - st.drag.dy)); st.drag.g.setAttribute('transform', `translate(${n.x},${n.y})`); const eg = svg.querySelector('.edges'); if (eg) eg.innerHTML = edgesSvg(st.flow); });
        const up = () => { if (st.drag) { st.drag = null; U.refresh(); } };
        svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
      }
      const nl = root.querySelector('[data-nlabel]'); if (nl) nl.addEventListener('change', () => { const n = st.flow.nodes.find(x => x.id === st.sel); n.label = nl.value.trim() || n.label; U.refresh(); });
      const nk = root.querySelector('[data-nkind]'); if (nk) nk.addEventListener('change', () => { const n = st.flow.nodes.find(x => x.id === st.sel); n.kind = nk.value; U.refresh(); });
      const nt = root.querySelector('[data-nto]'); if (nt) nt.addEventListener('change', () => { if (!nt.value) return; st.flow.edges.push({ from: st.sel, to: nt.value }); U.refresh(); });
    }
  };
  function tidy(flow) { const main = [], branch = []; const seq = []; let cur = flow.nodes.find(n => n.kind === 'start'); const seen = new Set(); while (cur && !seen.has(cur.id)) { seq.push(cur); seen.add(cur.id); const e = flow.edges.find(x => x.from === cur.id && x.to !== (seq[seq.length - 2] || {}).id); cur = e ? flow.nodes.find(n => n.id === e.to) : null; } flow.nodes.forEach(n => (seq.includes(n) ? main : branch).push(n)); main.forEach((n, i) => { n.x = 40 + i * 190; n.y = 120; }); branch.forEach((n, i) => { n.x = 40 + (i % 5) * 190; n.y = 300 + Math.floor(i / 5) * 100; }); }

  /* ======================= LIVE MAP ======================= */
  function orderStrip(o, i) {
    const d = drvOf(o.driverId);
    return `<div class="ocard focusable${(U.rs('map') || {}).selOrd === o.id ? ' sel' : ''}" role="button" tabindex="0" data-focus-ord="${esc(o.id)}" data-testid="ocard-${esc(o.id)}"><div class="ostrip"><span class="idx">${i + 1}</span>${icon('pin')}<span class="tid">${esc(o.trackingId)}</span>${U.statusBadge(o.status)}</div>${routeBar(o)}${o.etaConfidence === 'low' ? `<span class="badge st-loweta" data-testid="loweta">${icon('alert')}${esc(t('trips.lowEta'))}</span>` : ''}<div class="kc-pd"><div><small>${esc(t('trips.pickup'))}</small><b>${esc(pname(o.pickup))}</b></div><div><small>${esc(t('trips.dropoff'))}</small><b>${esc(pname(o.dropoff))}</b></div></div><div class="kc-foot"><div><small>${esc(t('trips.customer'))}</small><b>${esc(o.client)}</b></div><div><small>${esc(t('trips.driver'))}</small><b>${esc(d ? d.name : t('trips.noDriver'))}</b></div></div></div>`;
  }
  /* ---- Live kaart (Leaflet) ---- */
  const adapterName = () => { const pr = (U.settings().gpsServer || {}).protocol; const a = window.FBF_GPS && window.FBF_GPS.adapters && window.FBF_GPS.adapters[pr]; return a ? a.name : pr || '—'; };
  const activeOrderOf = vid => F().orders().find(o => o.vehicleId === vid && o.status !== 'delivered');
  const vehPopup = p => {
    const v = U.veh(p.id) || {}, d = drvOf(v.driverId), o = activeOrderOf(p.id);
    return `<div class="fbfm-pop"><div class="pop-h"><i class="dot" style="background:${p.color}"></i><b>${esc(v.plate || p.label)}</b><span>${esc(v.name || '')}</span></div><dl><dt>${esc(t('map.driver'))}</dt><dd>${esc(d ? d.name : t('trips.noDriver'))}</dd><dt>${esc(t('map.speed'))}</dt><dd>${U.fmtNum(p.speed)} km/h${p.online ? '' : ' · ' + esc(t('map.offlineVeh'))}</dd><dt>${esc(t('map.gps'))}</dt><dd>${esc(adapterName())}</dd>${o ? `<dt>${esc(t('map.trip'))}</dt><dd>${esc(o.trackingId)} · ${esc(pname(o.pickup))} → ${esc(pname(o.dropoff))}</dd>` : ''}</dl><div class="pop-act"><button type="button" data-map-act="veh" data-map-id="${esc(p.id)}">${esc(t('map.detail'))}</button>${o ? `<button type="button" data-map-act="ord" data-map-id="${esc(o.id)}">${esc(t('map.trip'))}</button>` : ''}</div></div>`;
  };
  const vehMarkers = (pos, sel) => pos.map(p => ({ id: p.id, kind: 'vehicle', lat: p.lat, lon: p.lon, heading: p.heading, color: p.color, label: p.label, selected: sel === p.id, popup: vehPopup(p) }));
  const PRIMARY = () => [['live', t('map.tabFleet'), 'map'], ['route', t('map.tabPlan'), 'pin'], ['review', t('map.tabReview'), 'layers']];
  const SUB = () => [['play', t('map.tabPlay'), 'route'], ['geo', t('map.tabGeo'), 'shield']];
  const MODES = () => PRIMARY().concat(SUB());
  V.livemap = {
    module: 'livemap', wide: true,
    render(root) {
      const f = F(), st = U.rs('map', () => ({ tab: 'fleets', mode: 'live', selVeh: null, selOrd: null })), pos = U.liveMarkers(), orders = f.orders().filter(o => o.status !== 'delivered'), drivers = f.drivers(), vs = U.vehs();
      const online = new Set(pos.filter(p => p.online).map(p => p.id)), modes = MODES(), P = U.mapPanels || {};
      if (!modes.some(m => m[0] === st.mode)) st.mode = 'live';
      const tabs = U.seg('ltab', [['fleets', t('map.fleets')], ['drivers', t('map.drivers')], ['vehicles', t('map.vehicles')]], st.tab);
      const vrow = (cls, v, p, extra) => `<div class="tnode ${cls} focusable${st.selVeh === v.id ? ' sel' : ''}" role="button" tabindex="0" data-focus-veh="${esc(v.id)}"><i class="dot ${p && p.online ? 'on' : 'off'}"></i><b>${esc(v.plate)}</b><span class="muted small">${extra}</span></div>`;
      let tree = '';
      if (st.tab === 'fleets') { const fleets = [...new Set(drivers.map(d => d.fleet || 'Burkina Faso'))]; tree = fleets.map(fl => { const ds = drivers.filter(d => (d.fleet || 'Burkina Faso') === fl); return `<div class="tree"><div class="tnode t1 focusable" role="button" tabindex="0" data-focus-fleet="1"><span class="chev">${icon('down')}</span><b>${esc(fl)}</b><span class="muted small">${ds.length} ${esc(t('map.drivers')).toLowerCase()} · ${vs.length} ${esc(t('map.vehicles')).toLowerCase()}</span></div>${ds.map(d => `<div class="tnode t2 focusable" role="button" tabindex="0" data-focus-drv="${esc(d.id)}"><i class="dot ${d.online ? 'on' : 'off'}"></i><b>${esc(d.name)}</b><span class="muted small">${esc(t('map.driver'))} · ${esc(d.phone || '')}</span></div>`).join('')}${vs.map(v => vrow('t3', v, { online: online.has(v.id) }, `${esc(v.name)} · ${esc(t('map.vehicle'))}`)).join('')}</div>`; }).join(''); }
      else if (st.tab === 'drivers') tree = drivers.map(d => `<div class="tnode t2 focusable" role="button" tabindex="0" data-focus-drv="${esc(d.id)}"><i class="dot ${d.online ? 'on' : 'off'}"></i><b>${esc(d.name)}</b><span class="muted small">${esc(d.phone || '')} · ${esc(t('map.wallet'))} ${esc(U.money(d.walletBalance))}</span></div>`).join('');
      else tree = vs.map(v => { const p = pos.find(x => x.id === v.id); return vrow('t3', v, p, `${esc(v.name)} · ${p ? U.fmtNum(p.speed) + ' km/h' : '—'}${p && p.inGeofence ? ' · ' + esc(t('map.inGeofence')) : ''}`); }).join('');
      const primary = PRIMARY(), sub = SUB();
      const modeBtn = m => `<button type="button" role="tab" class="map-mode${st.mode === m[0] || (m[0] === 'review' && (st.mode === 'play' || st.mode === 'geo')) ? ' on' : ''}" data-map-mode="${m[0]}" data-testid="map-tab-${m[0]}" aria-selected="${st.mode === m[0]}">${icon(m[2])}<span>${esc(m[1])}</span></button>`;
      const showSub = st.mode === 'review' || st.mode === 'play' || st.mode === 'geo';
      const bar = `<div class="map-modes" role="tablist" data-testid="map-modes">${primary.map(modeBtn).join('')}</div>${showSub ? `<div class="map-sub" role="tablist" data-testid="map-sub">${sub.map(modeBtn).join('')}</div>` : ''}`;
      const side = (st.mode === 'geo' || st.mode === 'review') && P.geoHtml ? P.geoHtml(st) : st.mode === 'route' && U.routeHtml ? U.routeHtml(st) : `<section class="card"><div class="card-head"><h2>${icon('truck')}<span>${esc(t('map.activeOrders'))}</span></h2><span class="count" data-testid="active-count">${orders.length}</span></div><div class="card-body ord-list">${orders.map(orderStrip).join('') || U.empty(t('trips.noOrders'))}</div></section>
        <section class="card"><div class="card-head"><h2>${icon('activity')}<span>${esc(t('map.liveOps'))}</span></h2></div><div class="card-body">${tabs}<div class="tree-list" data-testid="live-tree">${tree}</div></div></section>`;
      root.innerHTML = U.pageHead({ title: t('nav.livemap'), sub: t('map.sub', { veh: pos.filter(p => p.online).length, drv: drivers.filter(d => d.online).length }) }) + bar +
        `<div class="map-layout"><section class="card map-card" data-testid="live-map"><div class="map-head"><h2>${esc(t(st.mode === 'play' || st.mode === 'review' ? 'map.tabPlay' : st.mode === 'geo' ? 'map.tabGeo' : st.mode === 'route' ? 'map.tabPlan' : 'map.tabFleet'))}</h2><div class="legend"><span class="chip"><i class="dot on"></i>${esc(t('map.online'))}</span><span class="chip"><i class="geo"></i>${esc(t('map.geofence'))}</span></div></div>${(st.mode === 'play' || st.mode === 'review') && P.playHtml ? P.playHtml(st) : ''}${mapBox('liveMap', 'live')}${st.mode === 'play' ? '' : `<div class="map-foot" id="mapFoot">${pos.map(p => `<button type="button" class="chip focusable" data-focus-veh="${esc(p.id)}"><i class="dot" style="background:${p.color}"></i>${esc(p.label)} <b>${U.fmtNum(p.speed)}</b> km/h</button>`).join('')}</div>`}</section>
        <aside class="map-side">${side}</aside></div>`;
    },
    after(root) {
      const f = F(), st = U.rs('map'), P = U.mapPanels || {};
      U.bindSeg(root, (n, val) => { st.tab = val; U.refresh(); });
      U.delegate(root, 'click', '[data-map-mode]', el => { st.mode = el.dataset.mapMode; if (P.stopPlay) P.stopPlay(); U.refresh(); });
      U.startGps();
      const h = mount(root, 'liveMap', { onClick: ll => { if (st.mode === 'geo' && P.geoMapClick) P.geoMapClick(ll); } });
      st.handle = h;
      const geoShapes = () => P.geofenceShapes ? P.geofenceShapes(st, st.mode === 'geo') : [];
      const selOrder = () => f.orders().find(o => o.id === st.selOrd && o.status !== 'delivered');
      const draw = pos => {
        if (!h || st.mode === 'play') return;
        const so = selOrder(), ol = so ? orderLayer(so) : { markers: [], routes: [] };
        h.setMarkers(vehMarkers(pos, st.selVeh).concat(ol.markers).concat(window.FBFV5 && FBFV5.depotMarkers ? FBFV5.depotMarkers() : []));
      };
      const pos0 = U.liveMarkers();
      if (U.geoReset) U.geoReset(pos0);
      if (h) {
        if (st.mode !== 'play') {
          draw(pos0);
          if (st.mode !== 'geo' && (U.modOn('geofences') || (window.FBFV5 && FBFV5.depotFences))) h.setGeofences(geoShapes().concat(window.FBFV5 && FBFV5.depotFences ? FBFV5.depotFences() : []));
          const so = selOrder(); if (so) h.setRoutes(orderLayer(so).routes);
          const sv = pos0.find(p => p.id === st.selVeh); if (sv && !h.restored) h.focus(sv.lat, sv.lon, 10); else if (!h.restored) h.fitTo(pos0.length ? 'markers' : 'bf', { maxZoom: 11, padding: [44, 44] });
        }
        if (st.mode === 'geo' && P.bindGeo) P.bindGeo(root, h, st);
        if (st.mode === 'review' && P.bindGeo) P.bindGeo(root, h, st);
        if ((st.mode === 'play' || st.mode === 'review') && P.bindPlay) P.bindPlay(root, h, st);
      }
      /* klik in Live Operaties / actieve opdrachten zoomt de kaart */
      const markSel = () => { root.querySelectorAll('[data-focus-veh]').forEach(e => e.classList.toggle('sel', e.dataset.focusVeh === st.selVeh)); root.querySelectorAll('[data-focus-ord]').forEach(e => e.classList.toggle('sel', e.dataset.focusOrd === st.selOrd)); };
      const focusVeh = id => {
        const p = U.liveMarkers().find(x => x.id === id); if (!p) return U.toast(t('map.noPos'), 'error');
        st.selVeh = id; if (st.mode === 'play') { st.selVeh = id; return; }
        if (h) { draw(U.liveMarkers()); h.focus(p.lat, p.lon, 11); setTimeout(() => h.openPopup(id), 60); }
        markSel();
      };
      const activate = (el, e) => {
        if (el.matches('[data-focus-veh]')) focusVeh(el.dataset.focusVeh);
        else if (el.matches('[data-focus-drv]')) { const v = U.vehs().find(x => x.driverId === el.dataset.focusDrv); if (v) focusVeh(v.id); else U.toast(t('map.noVehDrv'), 'error'); }
        else if (el.matches('[data-focus-fleet]')) { if (h) h.fitTo('markers', { maxZoom: 9 }); }
        else if (el.matches('[data-focus-ord]')) {
          if (st.mode === 'play') return;
          st.selOrd = st.selOrd === el.dataset.focusOrd ? null : el.dataset.focusOrd; const so = selOrder();
          if (h) { draw(U.liveMarkers()); const ol = so ? orderLayer(so) : { routes: [], markers: [] }; h.setRoutes(ol.routes); if (so) h.fitTo(ol.routes[0] ? ol.routes[0].points : 'markers', { maxZoom: 11, animate: true }); }
          markSel();
        }
      };
      U.delegate(root, 'click', '[data-focus-veh],[data-focus-drv],[data-focus-fleet],[data-focus-ord]', activate);
      root.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role=button].focusable')) { e.preventDefault(); activate(e.target, e); } });
      U.updateLive = () => {
        const pos = U.liveMarkers();
        if (h && h.alive() && st.mode !== 'play') { const el = h.el; el.classList.add('fbfm-glide'); clearTimeout(st.glideT); st.glideT = setTimeout(() => el.classList.remove('fbfm-glide'), 1300); draw(pos); }
        if (st.mode !== 'play' && P.geoCheck) P.geoCheck(pos);
        const foot = document.getElementById('mapFoot'); if (foot) foot.innerHTML = pos.map(p => `<button type="button" class="chip focusable" data-focus-veh="${esc(p.id)}"><i class="dot" style="background:${p.color}"></i>${esc(p.label)} <b>${U.fmtNum(p.speed)}</b> km/h</button>`).join('');
        const tree = document.querySelector('[data-testid=live-tree]'); if (tree && st.tab === 'vehicles') { tree.querySelectorAll('.tnode').forEach((el, i) => { const p = pos[i]; if (!p) return; el.querySelector('.muted').textContent = `${(U.veh(p.id) || {}).name || ''} · ${U.fmtNum(p.speed)} km/h${p.inGeofence ? ' · ' + t('map.inGeofence') : ''}`; }); }
      };
    }
  };
  U.startGps = () => { U.stopGps(); const sec = Math.max(2, U.settings().gpsServer.refreshSec || 10); U.gpsTimer = setInterval(() => { try { window.FBF.tickGps(); } catch (e) { /* ignore */ } }, sec * 1000); };
  U.stopGps = () => { if (U.gpsTimer) { clearInterval(U.gpsTimer); U.gpsTimer = null; } };

  /* ======================= ORCHESTRATOR ======================= */
  V.orchestrator = {
    module: 'orchestrator', wide: true,
    render(root) {
      const f = F(), st = U.rs('orch', () => ({ sel: {}, veh: null, drv: null, tab: 'veh', q: '' }));
      const un = f.unassignedOrders(), drivers = f.drivers(), vs = U.vehs(), sts = f.ORDER_STATUSES;
      const selIds = Object.keys(st.sel).filter(k => st.sel[k] && un.some(o => o.id === k));
      const shown = un.filter(o => !st.q || (o.trackingId + ' ' + o.client).toLowerCase().includes(st.q.toLowerCase()));
      const left = `<section class="card orch-col"><div class="card-head"><h2>${icon('truck')}<span>${esc(t('orch.unassigned'))}</span></h2><span class="count" data-testid="unassigned-count">${un.length}</span></div><div class="card-body"><div class="search"><span>${icon('search')}</span><input type="search" name="oq" value="${esc(st.q)}" placeholder="${esc(t('trips.search'))}" aria-label="${esc(t('trips.search'))}"></div>
        <div class="olist">${shown.map(o => `<label class="ocard pick${st.sel[o.id] ? ' sel' : ''}" data-testid="pick-${esc(o.id)}"><input type="checkbox" data-pick="${esc(o.id)}"${st.sel[o.id] ? ' checked' : ''}><div class="ostrip"><span class="tid">${esc(o.trackingId)}</span>${U.statusBadge(o.status)}</div><div class="meta"><span>${esc(t('trips.scheduled'))}</span><b>${esc(U.fmtDate(o.createdAt))}</b><span>${esc(t('trips.pickup'))}</span><b class="p">${esc(pname(o.pickup))}</b><span>${esc(t('trips.dropoff'))}</span><b class="d">${esc(pname(o.dropoff))}</b></div></label>`).join('') || U.empty(t('orch.none'))}</div></div></section>`;
      const tabs = U.seg('otab', [['veh', `${t('orch.vehicles')} (${vs.length})`], ['drv', `${t('orch.drivers')} (${drivers.length})`]], st.tab);
      const right = `<section class="card orch-col"><div class="card-head">${tabs}</div><div class="card-body"><div class="olist">${st.tab === 'veh' ? vs.map(v => { const d = drvOf(v.driverId); return `<button type="button" class="rrow${st.veh === v.id ? ' sel' : ''}" data-veh="${esc(v.id)}" data-testid="veh-${esc(v.id)}"><i class="dot" style="background:${U.vehColor(v)}"></i><div><b>${esc(v.name)}</b><div class="muted small">${esc(v.plate)} · ${esc(d ? d.name : t('trips.noDriver'))}</div></div><span class="badge st-${v.archived ? 'created' : 'delivered'}">${esc(t(v.archived ? 'veh.archived' : 'map.online'))}</span></button>`; }).join('') : drivers.map(d => `<button type="button" class="rrow${st.drv === d.id ? ' sel' : ''}" data-drv="${esc(d.id)}" data-testid="drv-${esc(d.id)}"><i class="dot ${d.online ? 'on' : 'off'}"></i><div><b>${esc(d.name)}</b><div class="muted small">${esc(d.phone || '')} · ${esc(d.fleet || '')}</div></div></button>`).join('')}</div><div class=" orch-foot"><span class="muted small">${esc(t('orch.selected', { n: selIds.length }))}</span><button type="button" class="linkbtn" data-orch-clear>${esc(t('hist.clear'))}</button></div></div></section>`;
      root.innerHTML = U.pageHead({ title: t('nav.orchestrator'), sub: t('orch.sub'), actions: `<span class="chip">${icon('layers')}${esc(t('orch.phases', { n: 1 }))}</span><button type="button" class="btn btn-primary" data-assign data-testid="btn-assign">${icon('zap')}<span>${esc(t('orch.assign'))}</span></button>` }) +
        `<div class="orch"><div class="orch-l">${left}</div><div class="orch-m"><section class="card map-card">${mapBox('orchMap', 'orch')}<div class="map-legend"><span class="chip"><i class="dot" style="background:#10b981"></i>P · ${esc(t('trips.pickup'))}</span><span class="chip"><i class="dot" style="background:#ef4444"></i>D · ${esc(t('trips.dropoff'))}</span></div></section></div><div class="orch-r">${right}</div></div>`;
    },
    after(root) {
      const f = F(), st = U.rs('orch');
      const oh = mount(root, 'orchMap');
      if (oh) {
        const un = f.unassignedOrders(), sel = Object.keys(st.sel).filter(k => st.sel[k] && un.some(o => o.id === k)), layers = sel.map(id => orderLayer(un.find(o => o.id === id), '#3b82f6'));
        const pos = U.liveMarkers(), sv = st.veh && pos.find(p => p.id === st.veh);
        oh.setMarkers(layers.flatMap(l => l.markers).concat(vehMarkers(pos, st.veh))).setRoutes(layers.flatMap(l => l.routes));
        const sig = sel.join(',') + '|' + (st.veh || '');
        if (st.fitSig !== sig) { st.fitSig = sig; if (layers.length) oh.fitTo(layers.flatMap(l => l.routes[0] ? l.routes[0].points : []), { maxZoom: 10 }); else if (sv) oh.focus(sv.lat, sv.lon, 10); }
        if (sel.length === 0 && !st.veh && !oh.restored) oh.fitTo('bf');
        U.updateLive = null;
      }
      root.querySelector('[name=oq]').addEventListener('input', e => { st.q = e.target.value; U.refresh(); });
      U.delegate(root, 'change', '[data-pick]', el => { st.sel[el.dataset.pick] = el.checked; U.refresh(); });
      U.delegate(root, 'click', '[data-veh]', el => { st.veh = el.dataset.veh; U.refresh(); });
      U.delegate(root, 'click', '[data-drv]', el => { st.drv = el.dataset.drv; U.refresh(); });
      U.delegate(root, 'click', '[data-orch-clear]', () => { st.sel = {}; st.veh = null; st.drv = null; U.refresh(); });
      U.bindSeg(root, (n, val) => { st.tab = val; U.refresh(); });
      U.delegate(root, 'click', '[data-assign]', () => { const ids = Object.keys(st.sel).filter(k => st.sel[k]); if (!ids.length) return U.toast(t('orch.pickOrders'), 'error'); if (!st.veh || !st.drv) return U.toast(t('orch.pickVehDrv'), 'error'); try { const r = f.assignOrders(ids, st.veh, st.drv); U.toast(t('orch.assigned', { n: r.assigned, route: r.route.join(' → ') })); st.sel = {}; U.refresh(); } catch (e) { U.err(e); } });
    }
  };

  /* ======================= LEDGER ======================= */
  function trendSvg(trend) {
    const W = 620, H = 220, L = 48, R = 12, T = 14, B = 28, iw = W - L - R, ih = H - T - B, n = Math.max(1, trend.length);
    const max = Math.max(1, ...trend.map(x => Math.max(x.revenue, x.expense)));
    const x = i => L + (n === 1 ? iw / 2 : i / (n - 1) * iw), y = v => T + ih - v / max * ih;
    const line = key => { const pts = trend.map((d, i) => [x(i), y(d[key])]); if (!pts.length) return ''; if (pts.length === 1) return `<circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="4" fill="${key === 'revenue' ? '#10b981' : '#ef4444'}"/>`; let d = `M${pts[0][0]},${pts[0][1]}`; for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i], mx = (p[0] + q[0]) / 2; d += ` C${mx},${p[1]} ${mx},${q[1]} ${q[0]},${q[1]}`; } return `<path d="${d}" fill="none" stroke="${key === 'revenue' ? '#10b981' : '#ef4444'}" stroke-width="2.2" stroke-linecap="round"/>`; };
    const grid = [0, .5, 1].map(k => `<line x1="${L}" x2="${W - R}" y1="${T + ih - k * ih}" y2="${T + ih - k * ih}" class="cgrid"/><text x="${L - 6}" y="${T + ih - k * ih + 4}" text-anchor="end" class="clab">${esc(U.compact(max * k))}</text>`).join('');
    const labels = trend.map((d, i) => `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="clab">${esc(d.label)}</text>`).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t('ledger.trend'))}" data-testid="ledger-trend">${grid}${line('revenue')}${line('expense')}${labels}</svg>`;
  }
  V.ledger = {
    module: 'ledger', wide: true,
    render(root) {
      const f = F(), st = U.rs('led', () => ({ period: 'year' })), L = f.ledger(st.period);
      const k = (label, val, ic, tint, testid) => `<div class="kpi ${tint}" data-testid="${testid}"><div class="kl"><span>${esc(label)}</span><span class="ki">${icon(ic)}</span></div><div class="kv">${val}</div></div>`;
      const pipe = [['draft', '#94a3b8'], ['sent', '#3b82f6'], ['paid', '#10b981'], ['overdue', '#ef4444'], ['cancelled', '#64748b']];
      const aging = [['current', '#10b981'], ['d30', '#3b82f6'], ['d60', '#f59e0b'], ['d90', '#ef4444']];
      const maxP = Math.max(1, ...Object.values(L.pipeline)), maxA = Math.max(1, ...Object.values(L.aging));
      root.innerHTML = U.pageHead({ title: t('nav.ledger'), sub: t('ledger.sub', { n: L.invoiceCount }), actions: U.dropdown({ id: 'period', label: U.periodLabel(st.period), items: U.periods.map(p => [p[0], U.t(p[1])]), value: st.period, testid: 'dd-period' }) }) +
        `<div class="kpis">${k(t('ledger.revenue'), esc(U.money(L.revenue)), 'banknote', 't', 'kpi-revenue')}${k(t('ledger.expenses'), esc(U.money(L.expenses)), 'receipt', 'r', 'kpi-expenses')}${k(t('ledger.net'), `<span class="${L.net < 0 ? 'neg' : 'pos'}">${esc(U.money(L.net))}</span>`, 'trend', 'b', 'kpi-net')}${k(t('ledger.outstanding'), esc(U.money(L.outstanding)), 'invoice', 'o', 'kpi-outstanding')}${k(t('ledger.overdue'), esc(U.money(L.overdue)), 'clock', 'd', 'kpi-overdue')}${k(t('ledger.invoiceCount'), String(L.invoiceCount), 'clipboard', 'n', 'kpi-invoices')}${k(t('ledger.wallets'), `${esc(U.money(L.walletTotal))}<small>${L.walletCount}</small>`, 'wallet', 'v', 'kpi-wallets')}</div>
        <div class="two-col"><section class="card" data-testid="card-trend"><div class="card-head"><h2><span>${esc(t('ledger.trend'))}</span></h2><span class="muted small">${esc(U.money(L.revenue))} · ${esc(U.money(L.expenses))}</span></div><div class="card-body">${trendSvg(L.trend)}<div class="legend"><span class="chip"><i class="dot" style="background:#10b981"></i>${esc(t('ledger.revenue'))}</span><span class="chip"><i class="dot" style="background:#ef4444"></i>${esc(t('ledger.expenses'))}</span></div></div></section>
        <section class="card" data-testid="card-pipeline"><div class="card-head"><h2><span>${esc(t('ledger.pipeline'))}</span></h2><span class="muted small">${esc(t('ledger.invoices', { n: L.invoiceCount }))}</span></div><div class="card-body">${pipe.map(p => `<div class="brow"><span class="nm">${esc(t('ledger.st.' + p[0]))}</span><span class="bar-track"><i style="width:${(L.pipeline[p[0]] / maxP * 100).toFixed(0)}%;background:${p[1]}"></i></span><span class="v">${L.pipeline[p[0]]}</span></div>`).join('')}</div></section></div>
        <div class="two-col"><section class="card" data-testid="card-aging"><div class="card-head"><h2><span>${esc(t('ledger.aging'))}</span></h2></div><div class="card-body">${aging.map(a => `<div class="brow"><span class="nm">${esc(t('ledger.ag.' + a[0]))}</span><span class="bar-track"><i style="width:${(L.aging[a[0]] / maxA * 100).toFixed(0)}%;background:${a[1]}"></i></span><span class="v">${esc(U.money(L.aging[a[0]]))}</span></div>`).join('')}</div></section>
        <section class="card" data-testid="card-wallets"><div class="card-head"><h2><span>${esc(t('ledger.wallets'))}</span></h2><span class="count">${L.walletCount}</span></div><div class="card-body">${L.wallets.map(w => `<div class="mini-row static"><span class="list-ic v">${icon('wallet')}</span><div class="t"><strong>${esc(w.name)}</strong></div><div class="r">${esc(U.money(w.balance))}</div></div>`).join('') || U.empty(t('ledger.noWallets'))}</div></section></div>`;
    },
    after(root) { const f = F(), st = U.rs('led'); U.bindDd(root, (dd, val) => { if (dd === 'period') { st.period = val; U.refresh(); } }); }
  };

  /* ======================= GPS ADAPTERS & DECODER SIMULATOR ======================= */
  function addFix(st, r) {
    st.res=r;
    st.pos=r.ok && Number.isFinite(r.lat) && Number.isFinite(r.lon) ? r : null;
    const text=st.pos ? `${r.deviceId} · ${r.lat.toFixed(4)}, ${r.lon.toFixed(4)} · ${r.speed} km/h` : r.ok ? r.deviceId : r.error;
    st.stream=[{ok:r.ok,time:new Date().toLocaleTimeString(U.settings().lang==='fr'?'fr-FR':'nl-NL',{hour:'2-digit',minute:'2-digit',second:'2-digit'}),text},...st.stream].slice(0,8);
  }
  V.gps = {
    module: 'gps', wide: true,
    render(root) {
      const G = window.FBF_GPS, A = G ? G.adapters : {}, ids = Object.keys(A);
      const st = U.rs('gps', () => ({ adapter: A[U.settings().gpsServer.protocol] ? U.settings().gpsServer.protocol : ids[0], raw: '', res: null, live: false, stream: [], pos: null, n: 0 }));
      if (!ids.length) { root.innerHTML = U.pageHead({ title: t('nav.gps') }) + U.empty(t('gps.none')); return; }
      const res = st.res;
      root.innerHTML = U.pageHead({ title: t('nav.gps'), sub: t('gps.sub', { n: ids.length }) }) +
        `<div class="agrid" data-testid="adapter-grid">${ids.map(id => { const a = A[id]; return `<button type="button" class="acard${st.adapter === id ? ' on' : ''}" data-adapter="${esc(id)}" data-testid="adapter-${esc(id)}"><span class="sic">${icon('radio')}</span><div><b>${esc(a.name)}</b><div class="muted small">${esc(a.transport)} · ${esc(a.port)}</div></div>${st.adapter === id ? icon('check') : ''}</button>`; }).join('')}</div>
        <div class="two-col gps-grid"><section class="card" data-testid="card-decoder"><div class="card-head"><h2><span>${esc(t('gps.simulator'))}</span></h2><button type="button" class="btn btn-ghost btn-sm${st.live ? ' on' : ''}" data-live data-testid="btn-live">${icon('play')}<span>${esc(t(st.live ? 'gps.liveStop' : 'gps.liveStart'))}</span></button></div><div class="card-body">
          ${U.field(t('gps.adapter'), U.select('adapter', ids.map(id => [id, A[id].name]), st.adapter, 'data-adapter-sel'))}
          ${U.field(t('gps.raw'), `<textarea class="input mono" name="raw" rows="4" spellcheck="false" data-raw placeholder="${esc(t('gps.rawPh'))}" data-testid="inp-raw">${esc(st.raw)}</textarea>`)}
          <div class="btn-row"><button type="button" class="btn btn-ghost btn-sm" data-sample>${icon('copy')}<span>${esc(t('gps.sample'))}</span></button><button type="button" class="btn btn-primary btn-sm" data-decode data-testid="btn-decode">${icon('zap')}<span>${esc(t('gps.decode'))}</span></button></div>
          <div class="res" id="gpsRes" data-testid="decode-result">${res ? (res.ok ? `<div class="res-ok">${icon('check')}<b>${esc(t('gps.ok'))}</b></div><table class="tbl kv"><tbody>${[['deviceId', res.deviceId], ['lat', res.lat], ['lon', res.lon], ['speed', res.speed + ' km/h'], ['heading', res.heading + '°'], ['time', res.time]].map(r => `<tr><td>${esc(t('gps.f_' + r[0]))}</td><td class="num">${esc(String(r[1]))}</td></tr>`).join('')}</tbody></table>` : `<div class="res-err">${icon('alert')}<b>${esc(t('gps.fail'))}</b><span>${esc(res.error || '')}</span></div>`) : `<p class="muted small">${esc(t('gps.noResult'))}</p>`}</div></div></section>
        <section class="card map-card" data-testid="card-gpsmap"><div class="card-head"><h2><span>${esc(t('gps.position'))}</span></h2></div>${U.bfMap({ id: 'gpsMap', pins: st.pos ? [{ lat: st.pos.lat, lon: st.pos.lon, label: '●', color: '#3b82f6' }] : [], cls: 'mini' })}<div class="card-body"><h3 class="small">${esc(t('gps.stream'))}</h3><div class="stream" id="gpsStream">${st.stream.map(s => `<div class="srow ${s.ok ? 'ok' : 'err'}"><span>${esc(s.time)}</span><b>${esc(s.text)}</b></div>`).join('') || `<p class="muted small">${esc(t('gps.noStream'))}</p>`}</div></div></section></div>`;
    },
    after(root) {
      const G = window.FBF_GPS, st = U.rs('gps'), A = G.adapters;
      const decode = raw => addFix(st, G.decode(st.adapter, raw));
      U.delegate(root, 'click', '[data-adapter]', el => { st.adapter = el.dataset.adapter; st.res = null; st.raw = ''; st.pos = null; U.refresh(); });
      root.querySelector('[data-adapter-sel]').addEventListener('change', el => { st.adapter = el.target.value; st.res = null; st.raw = ''; st.pos = null; U.refresh(); });
      U.delegate(root, 'click', '[data-sample]', () => { st.raw = G.sampleFor(st.adapter); U.refresh(); });
      U.delegate(root, 'click', '[data-decode]', () => { const raw = root.querySelector('[data-raw]').value; if (!raw.trim()) return U.toast(t('gps.noRaw'), 'error'); st.raw=raw; decode(raw); U.refresh(); });
      U.delegate(root, 'click', '[data-live]', () => { st.live = !st.live; if (!st.live) U.stopGpsSim(); U.refresh(); });
      U.updateLive = null;
      if (st.live) U.startGpsSim();
    }
  };
  U.startGpsSim = () => {
    U.stopGpsSim(); const st = U.rs('gps'), G = window.FBF_GPS;
    U.simTimer = setInterval(() => { if (!st.live) return U.stopGpsSim(); const a = st.n++ * 0.35; const lat = 12.3714 + Math.cos(a) * 0.08, lon = -1.5197 + Math.sin(a) * 0.1, speed = 38 + Math.round(Math.sin(a) * 12), heading = Math.round((a * 57.3 + 90) % 360); const raw = G.sampleFor(st.adapter, {lat,lon,speed,heading,time:new Date().toISOString()}); const r = G.decode(st.adapter, raw); addFix(st, r);
      const res = document.getElementById('gpsRes'), str = document.getElementById('gpsStream'), map = document.getElementById('gpsMap');
      if (map && st.pos) { const p = U.proj(r.lat, r.lon); map.querySelectorAll('.bf-pin').forEach(x => x.remove()); map.insertAdjacentHTML('beforeend', `<g class="bf-pin" transform="translate(${p[0].toFixed(1)},${p[1].toFixed(1)})"><circle r="11" fill="#3b82f6"/><text y="4.5">●</text></g>`); }
      if (res) res.innerHTML = r.ok ? `<div class="res-ok">${U.icon('check')}<b>${U.t('gps.ok')}</b></div><table class="tbl kv"><tbody>${[['deviceId', r.deviceId], ['lat', r.lat], ['lon', r.lon], ['speed', r.speed + ' km/h'], ['heading', r.heading + '°'], ['time', r.time]].map(x => `<tr><td>${U.esc(U.t('gps.f_' + x[0]))}</td><td class="num">${U.esc(String(x[1]))}</td></tr>`).join('')}</tbody></table>` : `<div class="res-err">${U.icon('alert')}<b>${U.t('gps.fail')}</b><span>${U.esc(r.error || '')}</span></div>`;
      if (str) str.innerHTML = st.stream.map(s => `<div class="srow ${s.ok ? 'ok' : 'err'}"><span>${U.esc(s.time)}</span><b>${U.esc(s.text)}</b></div>`).join('');
    }, 1500);
  };
  U.stopGpsSim = () => { if (U.simTimer) { clearInterval(U.simTimer); U.simTimer = null; } };
})(window.FBFUI);