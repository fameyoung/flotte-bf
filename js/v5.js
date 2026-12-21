/* FlotteBF Pro v5 — onderhoud, bases, routeplanner, brandstof, tutorial, widgets. */
(function (U) {
  'use strict';
  const V = U.views, t = U.t, esc = U.esc, icon = U.icon, F = () => window.FBF;
  const VPS = 'https://flotte.213-136-83-202.sslip.io';
  const PLACES = [
    ['Ouagadougou', 12.3714, -1.5197], ['Bobo-Dioulasso', 11.1772, -4.2979], ['Koudougou', 12.2526, -2.3627],
    ['Banfora', 10.6333, -4.7667], ['Fada N\'Gourma', 12.0605, 0.3584], ['Ouahigouya', 13.5828, -2.4216],
    ['Abidjan', 5.36, -4.008], ['Lomé', 6.1725, 1.2314], ['Accra', 5.6037, -0.187], ['Cotonou', 6.3703, 2.3912],
    ['Bamako', 12.6392, -8.0029], ['Niamey', 13.5116, 2.1254], ['Tema', 5.6698, 0.0166]
  ];
  const CORRIDOR = {
    'Ouagadougou|Bobo-Dioulasso': [[12.3714, -1.5197], [12.2526, -2.3627], [11.7454, -2.9301], [11.1772, -4.2979]],
    'Bobo-Dioulasso|Abidjan': [[11.1772, -4.2979], [10.6333, -4.7667], [5.36, -4.008]],
    'Ouagadougou|Lomé': [[12.3714, -1.5197], [12.0605, 0.3584], [6.1725, 1.2314]],
    'Ouagadougou|Niamey': [[12.3714, -1.5197], [13.0917, -1.0844], [13.5116, 2.1254]],
    'Ouagadougou|Bamako': [[12.3714, -1.5197], [12.2526, -2.3627], [12.6392, -8.0029]]
  };
  const fuelFallback = () => ({
    updated: '2026-12-13', source: '',
    regions: [
      { id: 'bf', name: 'Burkina Faso (SONABHY)', diesel: 750, petrol: 850 },
      { id: 'ci', name: 'Côte d’Ivoire', diesel: 720, petrol: 800 },
      { id: 'gh', name: 'Ghana', diesel: 780, petrol: 860 },
      { id: 'tg', name: 'Togo', diesel: 740, petrol: 830 },
      { id: 'bj', name: 'Bénin', diesel: 735, petrol: 825 },
      { id: 'ml', name: 'Mali', diesel: 790, petrol: 880 },
      { id: 'ne', name: 'Niger', diesel: 770, petrol: 860 }
    ]
  });
  const isDemoNow = () => {
    try { if (localStorage.getItem('flottebf.demo') === '1') return true; } catch { /* negeren */ }
    try {
      const u = String((window.FBFAuth && FBFAuth.cfg && FBFAuth.cfg().username) || '').toLowerCase();
      if (u === 'demo' || u === 'demo@flottebf.bf') return true;
    } catch { /* negeren */ }
    return !!(window.FBFSync && FBFSync.isDemoSession && FBFSync.isDemoSession());
  };
  let fuel = fuelFallback();
  const loadFuel = () => fetch(VPS + '/api/fuel-prices', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => { if (d && d.regions) fuel = d; return fuel; }).catch(() => fuel);
  const priceOf = (fuelType) => (fuel.regions && fuel.regions[0] && fuel.regions[0][fuelType === 'petrol' ? 'petrol' : 'diesel']) || (F().getSettings().fuelPrices[fuelType === 'petrol' ? 'petrol' : 'diesel'] || 750);
  const ops = () => { const s = F().get(); return s.ops || { depots: [], jobs: [], places: {} }; };
  const saveOps = (o) => F().saveOps ? F().saveOps(o) : null;
  function seedDepots() {
    const o = ops();
    if (o.depots && o.depots.length) return;
    o.depots = [
      { id: 'base-ouaga', name: 'Base Ouaga 2000', kind: 'base', address: 'Ouaga 2000, Ouagadougou', lat: 12.35, lon: -1.52, radius: 800, contact: 'Dispatch', phone: '+226 25 00 00 01', spec: 'Parking et chargement' },
      { id: 'shop-bobo', name: 'Atelier Bobo', kind: 'workshop', address: 'Zone industrielle, Bobo-Dioulasso', lat: 11.18, lon: -4.30, radius: 400, contact: 'Atelier', phone: '+226 20 97 00 02', spec: 'Moteur, pneus, freins' }
    ];
    o.jobs = o.jobs || []; o.places = o.places || {};
    saveOps(o);
  }
  const km = (a, b) => { const r = Math.PI / 180, h = Math.sin((b[0] - a[0]) * r / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin((b[1] - a[1]) * r / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(h))); };
  function localRoute(from, to) {
    const key = from.name + '|' + to.name, rev = to.name + '|' + from.name;
    let pts = CORRIDOR[key] || CORRIDOR[rev];
    if (!pts) pts = [[from.lat, from.lon], [to.lat, to.lon]];
    const distance = pts.slice(1).reduce((n, p, i) => n + km(pts[i], p), 0);
    return { ok: true, fallback: true, distanceKm: Math.round(distance * 10) / 10, durationMin: Math.round(distance / 55 * 60), geometry: pts, steps: pts.slice(1).map((p, i) => ({ text: t('route.via'), km: Math.round(km(pts[i], p)) })) };
  }
  async function planRoute(from, to, vehicleId) {
    let route = null;
    try {
      const q = new URLSearchParams({ from: from.lat + ',' + from.lon, to: to.lat + ',' + to.lon, fromName: from.name || '', toName: to.name || '' });
      const res = await fetch(VPS + '/api/route?' + q);
      if (res.ok) route = await res.json();
    } catch { /* offline */ }
    if (!route || !route.geometry) route = localRoute(from, to);
    const veh = vehicleId ? F().vehicles().find(v => v.id === vehicleId) : F().vehicles()[0];
    const l100 = veh && veh.fuel !== 'electric' ? 32 : 0;
    const liters = route.distanceKm * l100 / 100;
    const unit = priceOf(veh && veh.fuel === 'petrol' ? 'petrol' : 'diesel');
    route.liters = Math.round(liters * 10) / 10;
    route.fuelCost = Math.round(liters * unit);
    route.unitPrice = unit;
    route.vehicle = veh ? veh.plate : '';
    return route;
  }
  function findPlace(q) {
    const n = String(q || '').toLowerCase();
    return PLACES.filter(p => p[0].toLowerCase().includes(n)).map(p => ({ name: p[0], lat: p[1], lon: p[2] }));
  }
  U.routeHtml = function (st) {
    const vehs = F().vehicles().filter(v => !v.archived);
    return `<section class="card" data-testid="route-planner"><div class="card-head"><h2>${icon('pin')}<span>${esc(t('map.tabPlan'))}</span></h2></div><div class="card-body">
      <p class="note">${esc(t('route.step1'))}</p>
      <label>${esc(t('veh.name'))}<select class="input" data-route-veh data-testid="route-veh">${vehs.map(v => `<option value="${esc(v.id)}">${esc(v.plate)} · ${esc(v.name)}</option>`).join('')}</select></label>
      <p class="note">${esc(t('route.step2'))}</p>
      <label>${esc(t('route.from'))}<input class="input" data-route-from data-testid="route-from" placeholder="Ouagadougou"></label>
      <label>${esc(t('route.to'))}<input class="input" data-route-to data-testid="route-to" placeholder="Bobo-Dioulasso"></label>
      <p class="note">${esc(t('route.step3'))}</p>
      <button type="button" class="btn btn-primary btn-block" data-route-go data-testid="route-go">${esc(t('route.calc'))}</button>
      <div data-route-out data-testid="route-out"></div>
      <p class="note">${esc(t('route.step4'))}</p>
      <button type="button" class="btn btn-ghost btn-block" data-route-trip data-testid="route-trip">${esc(t('route.make'))}</button>
    </div></section>`;
  };
  U.bindRoute = function (root, st) {
    if (!root || st.mode !== 'route') return;
    const out = root.querySelector('[data-route-out]');
    root.querySelector('[data-route-go]')?.addEventListener('click', async () => {
      const a = findPlace(root.querySelector('[data-route-from]').value)[0] || PLACES[0];
      const b = findPlace(root.querySelector('[data-route-to]').value)[0] || { name: 'Bobo-Dioulasso', lat: 11.1772, lon: -4.2979 };
      const from = Array.isArray(a) ? { name: a[0], lat: a[1], lon: a[2] } : a;
      const to = Array.isArray(b) ? { name: b[0], lat: b[1], lon: b[2] } : b;
      out.textContent = '…';
      const route = await planRoute(from, to, root.querySelector('[data-route-veh]').value);
      st.route = route; st.routeFrom = from; st.routeTo = to;
      const eur = Math.round((route.fuelCost || 0) / ((F().getSettings().eurRate) || 655.957));
      out.innerHTML = `<p><b>${esc(String(route.distanceKm))} km</b> · ${esc(String(route.durationMin))} min</p><p>${esc(String(route.liters))} L · ${esc(U.money(route.fuelCost))} · € ${esc(String(eur))}</p><ol>${(route.steps || []).slice(0, 6).map(s => `<li>${esc(s.text || s.maneuver || '')} ${s.km ? esc(String(s.km)) + ' km' : ''}</li>`).join('')}</ol><p class="note">${route.fallback ? esc(t('route.offline')) : esc(t('route.osrm'))}</p>`;
      const h = st.handle;
      if (h && route.geometry) {
        h.setRoutes([{ id: 'plan', points: route.geometry.map(p => [p[0], p[1]]), color: '#f59e0b', weight: 5 }]);
        h.fitTo(route.geometry.map(p => [p[0], p[1]]), { maxZoom: 8 });
      }
    });
    root.querySelector('[data-route-trip]')?.addEventListener('click', () => {
      const r = st.route; if (!r) return;
      try {
        F().saveOrder({ client: 'Route ' + (st.routeFrom?.name || '') , pickup: { name: st.routeFrom.name, lat: st.routeFrom.lat, lon: st.routeFrom.lon }, dropoff: { name: st.routeTo.name, lat: st.routeTo.lat, lon: st.routeTo.lon }, distanceKm: r.distanceKm, vehicleId: root.querySelector('[data-route-veh]').value, status: 'created', revenue: 0, price: r.fuelCost || 0 });
        U.toast(t('route.created'));
      } catch (e) { U.err(e); }
    });
  };
  const STEPS = () => [
    ['tour-dashboard', t('nav.dashboard'), t('tour.s1')],
    ['tour-vehicles', t('nav.vehicles'), t('tour.s2')],
    ['nav-fillup', t('nav.fillups'), t('tour.s3')],
    ['nav-expense', t('nav.expenses'), t('tour.s4')],
    ['nav-settings', t('tour.more'), t('tour.s5')]
  ];
  function tour(i) {
    if (!coachOk() && !window.__FBF_TOUR) return;
    document.querySelector('.tour')?.remove();
    document.querySelector('.tour-hole')?.remove();
    const steps = STEPS();
    const step = steps[i]; if (!step) { localStorage.setItem('flottebf.tourDone', '1'); return; }
    const el = document.querySelector('[data-tour="' + step[0] + '"]') || document.querySelector('#page h1') || document.querySelector('#shell');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', inline: 'nearest' });
    const r = el ? el.getBoundingClientRect() : { left: 16, top: 16, width: 48, height: 48, right: 64, bottom: 64 };
    const hole = document.createElement('div');
    hole.className = 'tour-hole'; hole.dataset.testid = 'tour-spot';
    hole.style.left = Math.max(4, r.left - 6) + 'px';
    hole.style.top = Math.max(4, r.top - 6) + 'px';
    hole.style.width = Math.max(36, r.width + 12) + 'px';
    hole.style.height = Math.max(36, r.height + 12) + 'px';
    document.body.appendChild(hole);
    const box = document.createElement('div');
    box.className = 'tour'; box.dataset.testid = 'tour';
    const last = i === steps.length - 1;
    const demo = localStorage.getItem('flottebf.demo') === '1';
    box.innerHTML = `<p class="small">${esc(t('tour.step', { n: i + 1, total: steps.length }))}</p><h2>${esc(step[1])}</h2><p>${esc(step[2])}</p><div class="btn-row"><button type="button" class="btn btn-ghost" data-tour-prev ${i ? '' : 'disabled'}>${esc(t('tour.prev'))}</button><button type="button" class="btn btn-ghost" data-tour-skip>${esc(t('tour.skip'))}</button><button type="button" class="btn btn-primary" data-tour-next data-testid="${last ? 'tour-wipe' : 'tour-next'}">${last ? esc(demo ? t('tour.clean') : t('tour.ok')) : esc(t('tour.next'))}</button></div>`;
    document.body.appendChild(box);
    const bw = Math.min(360, window.innerWidth - 24);
    let left = Math.max(12, Math.min(r.left, window.innerWidth - bw - 12));
    let top = r.bottom + 10;
    if (window.innerWidth <= 420) { left = 12; box.style.right = '12px'; box.style.width = 'auto'; }
    if (top + 200 > window.innerHeight) top = Math.max(12, window.innerHeight - 210);
    box.style.left = left + 'px';
    box.style.top = top + 'px';
    box.querySelector('[data-tour-prev]').onclick = () => tour(Math.max(0, i - 1));
    box.querySelector('[data-tour-skip]').onclick = () => { box.remove(); hole.remove(); localStorage.setItem('flottebf.tourDone', '1'); window.__FBF_TOUR = false; };
    box.querySelector('[data-tour-next]').onclick = () => { if (last) { box.remove(); hole.remove(); localStorage.setItem('flottebf.tourDone', '1'); window.__FBF_TOUR = false; if (demo) wipeDemo(); } else tour(i + 1); };
  }
  function pendingList() { try { return JSON.parse(localStorage.getItem('flottebf.pending') || '[]'); } catch { return []; } }
  function queueHtml() {
    const rows = pendingList();
    const roles = [['admin', t('role.admin')], ['dispatcher', t('role.dispatcher')], ['driver', t('role.driver')], ['accountant', t('role.accountant')]];
    const body = rows.length ? rows.map((p, i) => `<div class="mod-row" data-testid="pending-${i}"><div class="mod-main"><b>${esc(p.name || '')}</b><small>${esc(p.user || '')}</small></div><select class="input" data-pend-role="${i}"><option value="" selected disabled>${esc(t('queue.pick'))}</option>${roles.map(r => `<option value="${r[0]}">${esc(r[1])}</option>`).join('')}</select><button type="button" class="btn btn-primary btn-sm" data-pend-ok="${i}">${esc(t('queue.ok'))}</button><button type="button" class="btn btn-ghost btn-sm" data-pend-no="${i}">${esc(t('queue.no'))}</button></div>`).join('') : `<p class="muted" data-testid="pending-empty">${esc(t('queue.empty'))}</p>`;
    return `<section class="card" data-testid="pending-queue"><div class="card-head"><h2>${esc(t('queue.title'))}</h2><span class="count">${rows.length}</span></div><div class="card-body">${body}</div></section>`;
  }
  async function decide(i, ok) {
    const row = pendingList()[i]; if (!row || !window.FBFAuth) return;
    const role = document.querySelector('[data-pend-role="' + i + '"]')?.value || '';
    const res = await FBFAuth.decide(row, role, ok).catch(() => ({ ok: false }));
    if (!res.ok) { U.toast(t(res.error === 'role' ? 'queue.pick' : 'queue.fail')); return; }
    U.toast(ok ? t('queue.approved') : t('queue.rejected')); U.refresh();
  }
  // Nieuwe aanvragen van de server halen en alleen de badge en de wachtrij opnieuw tekenen.
  function pollRequests() {
    if (!window.FBFAuth || !FBFAuth.cfg().token) return;
    FBFAuth.refreshRequests().then(r => {
      if (!r.changed) return;
      paintBadges();
      const box = document.getElementById('acc-queue');
      if (box) { box.innerHTML = queueHtml(); bindQueue(box); }
    }).catch(() => {});
  }
  function bindQueue(box) {
    box.querySelectorAll('[data-pend-ok]').forEach(b => b.addEventListener('click', () => decide(+b.dataset.pendOk, true)));
    box.querySelectorAll('[data-pend-no]').forEach(b => b.addEventListener('click', () => decide(+b.dataset.pendNo, false)));
    pollRequests();
  }
  setInterval(pollRequests, 30000);
  setTimeout(pollRequests, 1500);
  function depotMarkers() {
    seedDepots();
    return (ops().depots || []).filter(d => Number.isFinite(+d.lat) && Number.isFinite(+d.lon)).map(d => ({ id: 'depot-' + d.id, lat: +d.lat, lon: +d.lon, kind: d.kind === 'workshop' ? 'workshop' : 'depot', color: d.kind === 'workshop' ? '#f59e0b' : '#3b82f6', label: d.name, title: d.kind === 'workshop' ? t('depot.shop') : t('depot.base'), popup: d.name + ' · ' + (d.address || '') }));
  }
  function depotFences() {
    seedDepots();
    return (ops().depots || []).filter(d => Number.isFinite(+d.lat)).map(d => ({ id: 'df-' + d.id, lat: +d.lat, lon: +d.lon, radius: d.radius || 500, color: d.kind === 'workshop' ? '#f59e0b' : '#10b981', name: d.name }));
  }
  function paintBadges() {
    const n = pendingList().length;
    document.querySelectorAll('a[data-nav="#/accounts"]').forEach(a => {
      let b = a.querySelector('.pend-badge');
      if (!n) { if (b) b.remove(); return; }
      if (!b) { b = document.createElement('span'); b.className = 'pend-badge'; b.dataset.testid = 'nav-pending'; a.appendChild(b); }
      b.textContent = String(n);
    });
    const h = document.querySelector('#page h1');
    if (h && /dashboard/.test(location.hash || '#/dashboard') && n) {
      if (!h.querySelector('.pend-badge')) h.insertAdjacentHTML('beforeend', `<span class="pend-badge" data-testid="dash-pending">${n}</span>`);
    }
    const review = document.querySelector('[data-testid="i18n-review"]');
    if (review && !review.dataset.filled && window.FBF_I18N_EXTRA) {
      const mos = FBF_I18N_EXTRA.mos || {};
      const flagged = Object.keys(mos).filter(k => mos[k] && typeof mos[k] === 'object' && mos[k].needs_review).slice(0, 8);
      review.dataset.filled = '1';
      if (flagged.length) review.innerHTML = `<details><summary>Vertalingen ter controle (${flagged.length}+)</summary><ul>${flagged.map(k => `<li><code>${esc(k)}</code></li>`).join('')}</ul></details>`;
    }
  }
  function widget(id) {
    const f = F();
    if (id === 'planner_w') {
      const rows = f.orders().filter(o => o.plannedAt).slice(0, 4);
      return `<section class="card" data-testid="widget-planner"><div class="card-body">${rows.map(o => `<div class="mini-row"><b>${esc(o.trackingId)}</b><span>${esc(String(o.plannedAt).slice(0, 16))}</span></div>`).join('') || `<p class="muted">${esc(t('w.noTrips'))}</p>`}</div></section>`;
    }
    if (id === 'map_mini') return `<section class="card" data-testid="widget-map"><div class="card-body"><a class="btn btn-ghost" href="#/map" data-nav="#/map">${esc(t('w.openMap'))}</a><p class="note">${esc(t('w.vehCount', { n: f.vehicles().length }))}</p></div></section>`;
    if (id === 'workshop') {
      const jobs = (ops().jobs || []).filter(j => j.status !== 'done');
      return `<section class="card" data-testid="widget-workshop"><div class="card-body">${jobs.map(j => `<div>${esc(j.title)} · ${esc(j.until || '')}</div>`).join('') || `<p class="muted">${esc(t('w.noJobs'))}</p>`}</div></section>`;
    }
    if (id === 'fuel_board') return `<section class="card" data-testid="widget-fuel"><div class="card-body">${(fuel.regions || []).slice(0, 4).map(r => `<div class="mini-row"><b>${esc(r.name)}</b><span>G ${r.diesel} · S ${r.petrol}</span></div>`).join('')}<p class="note">${esc(fuel.updated || '')} · ${esc(t('fuel.sourceNote'))}</p></div></section>`;
    if (id === 'depot_board') return `<section class="card" data-testid="widget-depots"><div class="card-body">${(ops().depots || []).map(d => `<div>${esc(d.name)} · ${esc(d.kind)}</div>`).join('') || `<p class="muted">${esc(t('w.noBase'))}</p>`}</div></section>`;
    if (id === 'inbox_w') {
      const open = f.issues().filter(i => i.status !== 'resolved').length;
      const pending = (JSON.parse(localStorage.getItem('flottebf.pending') || '[]')).length;
      return `<section class="card" data-testid="widget-inbox"><div class="card-body"><p>${esc(t('w.openIssues', { n: open }))}</p><p>${esc(t('w.pendingAcc', { n: pending }))}</p></div></section>`;
    }
    return '';
  }
  function schedules(v) {
    const kmNow = odoOf(v);
    const rules = [['maint.oil', 10000], ['maint.brakes', 30000], ['maint.tires', 50000]];
    const bars = rules.map(([key, every]) => {
      const left = Math.ceil((kmNow + 1) / every) * every - kmNow;
      const cls = left < 500 ? 'bad' : left < 2000 ? 'warn' : 'ok';
      return `<div class="svc"><span>${esc(t(key))}</span><div class="meter ${cls}"><i style="width:${Math.max(8, Math.min(100, 100 - left / every * 100))}%"></i></div><small>${left} km</small></div>`;
    }).join('');
    const rec = F().recurring().filter(r => r.vehicleId === v.id && (r.categoryId === 'inspection' || r.categoryId === 'insurance'));
    const extra = rec.map(r => `<div class="svc"><span>${esc(r.title)}</span><small>${esc(U.fmtDate(r.nextDate))}</small></div>`).join('');
    return bars + extra;
  }
  function odoOf(v) {
    const fills = F().fillups().filter(f => f.vehicleId === v.id);
    return fills.length ? fills[fills.length - 1].odometer : (v.startKm || 0);
  }
  function maintCost(v) {
    const jobs = (ops().jobs || []).filter(j => j.vehicleId === v.id);
    const ex = F().expenses().filter(e => e.vehicleId === v.id && (e.categoryId === 'maintenance' || e.categoryId === 'tires' || e.categoryId === 'inspection' || e.categoryId === 'insurance'));
    return jobs.reduce((n, j) => n + (Number(j.cost) || 0), 0) + ex.reduce((n, e) => n + (e.amount || 0), 0);
  }
  V.maintenance = {
    module: 'maintenance',
    render(root) {
      const f = F(), jobs = ops().jobs || [], shops = (ops().depots || []).filter(d => d.kind === 'workshop');
      const vehs = f.vehicles();
      const st = U.rs('maint', () => ({ photo: null }));
      const cards = vehs.map(v => {
        const km = odoOf(v), total = maintCost(v), driven = Math.max(1, km - (v.startKm || 0));
        const per = Math.round(total / driven);
        const hist = jobs.filter(j => j.vehicleId === v.id).slice(0, 4);
        return `<article class="card v-maint" data-testid="maint-${esc(v.id)}"><div class="card-body">
          <div class="maint-top">${v.photo ? `<button type="button" class="photo-thumb" data-photo-zoom><img src="${esc(v.photo)}" alt=""></button>` : `<span class="photo-thumb empty">${icon('car')}</span>`}<div><b>${esc(v.plate)}</b><div>${esc(v.name)}</div><small>${esc(String(km))} km</small></div></div>
          <div class="svc-list">${schedules(v)}</div>
          <div class="maint-hist"><p class="micro">${esc(t('maint.log'))}</p>${hist.map(j => `<div>${esc(j.title)} · ${esc(U.money(j.cost || 0))}</div>`).join('') || `<p class="muted">${esc(t('maint.none'))}</p>`}</div>
          <p class="note" data-testid="maint-cost-${esc(v.id)}"><span class="micro">${esc(t('maint.spent'))}</span> ${esc(U.money(total))} · ${esc(U.money(per))}${esc(t('maint.perKm'))}</p>
          <button type="button" class="btn btn-primary btn-sm" data-maint-for="${esc(v.id)}" data-testid="maint-for-${esc(v.id)}">${esc(t('maint.record'))}</button>
        </div></article>`;
      }).join('') || `<p class="muted">${esc(t('maint.noVeh'))}</p>`;
      root.innerHTML = U.pageHead({ title: t('nav.maintenance') }) + `<div class="maint-grid">${cards}</div>
        <section class="card" data-testid="maint-add"><div class="card-head"><h2>${esc(t('maint.add'))}</h2></div><div class="card-body"><form data-testid="maint-form">
          <label>${esc(t('maint.vehicle'))}<select class="input" name="vehicleId">${vehs.map(v => `<option value="${esc(v.id)}">${esc(v.plate)}</option>`).join('')}</select></label>
          <label>${esc(t('maint.shop'))}<select class="input" name="shopId"><option value="">${esc(t('maint.shop'))}</option>${shops.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select></label>
          <label>${esc(t('maint.type'))}<select class="input" name="kind"><option value="olie">${esc(t('maint.oil'))}</option><option value="remmen">${esc(t('maint.brakes'))}</option><option value="banden">${esc(t('maint.tires'))}</option><option value="keuring">${esc(t('maint.inspect'))}</option><option value="reparatie">${esc(t('maint.repair'))}</option></select></label>
          <input class="input" name="title" placeholder="${esc(t('maint.desc'))}" required>
          <input class="input" name="km" type="number" min="0" placeholder="${esc(t('maint.km'))}">
          <input class="input" name="cost" type="number" min="0" placeholder="${esc(t('maint.cost'))}" required>
          <input class="input" name="until" type="date">
          <div class="photo-row">${st.photo ? `<img class="photo-prev" src="${st.photo}" alt="" data-photo-zoom>` : ''}<label class="btn btn-ghost btn-sm file-btn">${icon('camera')}<span>${esc(t('photo.camera'))}</span><input type="file" accept="image/*" capture="environment" data-maint-photo data-testid="maint-photo"></label><label class="btn btn-ghost btn-sm file-btn">${icon('upload')}<span>${esc(t('photo.file'))}</span><input type="file" accept="image/*" data-maint-file data-testid="maint-file"></label></div>
          <button class="btn btn-primary" type="submit">${esc(t('a.save'))}</button>
        </form><div data-testid="maint-jobs">${jobs.map(j => `<div>${esc(j.title)} · ${esc(String(j.cost))} FCFA</div>`).join('')}</div></div></section>`;
    },
    after(root) {
      const st = U.rs('maint');
      U.delegate(root, 'click', '[data-maint-for]', el => {
        const sel = root.querySelector('[name=vehicleId]');
        if (sel) sel.value = el.dataset.maintFor;
        const form = root.querySelector('[data-testid=maint-form]');
        if (form) form.scrollIntoView({ block: 'nearest' });
        root.querySelector('[name=title]')?.focus();
      });
      root.querySelectorAll('[data-maint-photo],[data-maint-file]').forEach(inp => inp.addEventListener('change', () => {
        const file = inp.files && inp.files[0]; if (!file) return;
        U.readFile(file).then(U.shrinkImage).then(url => { st.photo = url; U.refresh(); });
      }));
      root.querySelector('form')?.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.target), o = ops();
        const job = { id: 'job' + Date.now().toString(36), vehicleId: fd.get('vehicleId'), shopId: fd.get('shopId'), kind: fd.get('kind'), title: String(fd.get('title') || ''), km: Number(fd.get('km') || 0), cost: Number(fd.get('cost') || 0), until: fd.get('until') || '', photo: st.photo || null, status: 'open' };
        o.jobs = o.jobs || []; o.jobs.unshift(job);
        if (job.shopId) { o.places = o.places || {}; o.places[job.vehicleId] = { kind: 'workshop', depotId: job.shopId, until: job.until }; }
        saveOps(o);
        try { F().saveExpense({ vehicleId: job.vehicleId, categoryId: 'maintenance', amount: job.cost, date: new Date().toISOString().slice(0, 10), note: job.title, photo: job.photo }); } catch { /* categorie of validatie */ }
        st.photo = null;
        U.toast(t('maint.booked')); U.refresh();
      });
    }
  };
  V.depots = {
    module: 'depots',
    render(root) {
      seedDepots();
      const o = ops(), vehs = F().vehicles();
      root.innerHTML = U.pageHead({ title: t('nav.depots') }) + `<div class="depot-grid"><form class="card" data-testid="depot-form"><div class="card-body">
        <input class="input" name="name" placeholder="${esc(t('depot.name'))}" required><select class="input" name="kind"><option value="base">${esc(t('depot.base'))}</option><option value="workshop">${esc(t('depot.shop'))}</option></select>
        <input class="input" name="address" placeholder="${esc(t('depot.address'))}"><input class="input" name="phone" placeholder="${esc(t('depot.phone'))}"><input class="input" name="spec" placeholder="${esc(t('depot.spec'))}">
        <button class="btn btn-primary" type="submit">${esc(t('a.add'))}</button></div></form>
        <div>${(o.depots || []).map(d => { const kind = d.kind === 'workshop' ? t('depot.shop') : t('depot.base'); return `<article class="card" data-testid="depot-${esc(d.id)}"><div class="card-body"><b>${esc(d.name)}</b><p>${esc(kind)} · ${esc(d.address || '')}</p><p>${esc(d.phone || '')} ${esc(d.spec || '')}</p></div></article>`; }).join('')}
        <h3>${esc(t('depot.where'))}</h3><div class="place-list">${vehs.map(v => { const p = (o.places || {})[v.id] || { kind: 'road' }; return `<div class="place-row"><i class="dot ${p.kind === 'road' ? 'off' : 'on'}"></i><div><b>${esc(v.plate)}</b><small>${esc(v.name)}</small></div><select class="input" data-place="${esc(v.id)}"><option value="road" ${p.kind === 'road' ? 'selected' : ''}>${esc(t('depot.road'))}</option>${(o.depots || []).map(d => `<option value="${esc(d.id)}" ${p.depotId === d.id ? 'selected' : ''}>${esc(d.kind === 'workshop' ? t('depot.inShop') : t('depot.atBase'))} ${esc(d.name)}</option>`).join('')}</select></div>`; }).join('')}</div></div></div>`;
    },
    after(root) {
      root.querySelector('form')?.addEventListener('submit', ev => {
        ev.preventDefault(); const fd = new FormData(ev.target), o = ops();
        o.depots.push({ id: 'd' + Date.now().toString(36), name: String(fd.get('name')), kind: fd.get('kind'), address: String(fd.get('address') || ''), phone: String(fd.get('phone') || ''), spec: String(fd.get('spec') || ''), lat: 12.37, lon: -1.52, radius: 500, contact: '' });
        saveOps(o); U.refresh();
      });
      root.querySelectorAll('[data-place]').forEach(sel => sel.addEventListener('change', () => {
        const o = ops(); const id = sel.dataset.place; o.places = o.places || {};
        if (sel.value === 'road') o.places[id] = { kind: 'road' };
        else { const d = o.depots.find(x => x.id === sel.value); o.places[id] = { kind: d && d.kind === 'workshop' ? 'workshop' : 'base', depotId: sel.value }; }
        saveOps(o);
      }));
    }
  };
  function coachOk() {
    if (document.getElementById('loginForm') || document.getElementById('regForm') || !document.getElementById('page')) return false;
    if (navigator.webdriver && !window.__FBF_TOUR) return false;
    return true;
  }
  function wipeDemo() {
    U.confirm({ title: t('tour.clean'), message: t('tour.wipeAsk'), ok: t('tour.clean'), danger: true }).then(ok => {
      if (!ok) return;
      try { F().resetClean(); } catch (e) { /* leeg */ }
      localStorage.setItem('flottebf.demo', '0');
      localStorage.setItem('flottebf.tourDone', '1');
      localStorage.removeItem('flottebf.seenTutorials');
      location.hash = '#/dashboard';
      location.reload();
    });
  }
  function seenTutorials() { try { return JSON.parse(localStorage.getItem('flottebf.seenTutorials') || '{}'); } catch { return {}; } }
  function markSeen(id) { const box = seenTutorials(); box[id] = 1; localStorage.setItem('flottebf.seenTutorials', JSON.stringify(box)); }
  const CONTEXT = { maintenance: 'ctx.maintenance', livemap: 'ctx.livemap', depots: 'ctx.depots', ledger: 'ctx.ledger', trips: 'ctx.trips', accounts: 'ctx.accounts' };
  function contextTip() {
    if (!coachOk()) return;
    const hash = (location.hash || '').replace(/^#\/?/, '').split('/')[0];
    const route = { map: 'livemap', maintenance: 'maintenance', depots: 'depots', ledger: 'ledger', trips: 'trips', accounts: 'accounts' }[hash];
    if (!route || !CONTEXT[route] || seenTutorials()[route] || document.querySelector('.tour')) return;
    let pending = {}; try { pending = JSON.parse(localStorage.getItem('flottebf.pendingTips') || '{}'); } catch { pending = {}; }
    if (!pending[route]) return;
    const box = document.createElement('div');
    box.className = 'tour'; box.dataset.testid = 'context-tour';
    box.innerHTML = `<h2>${esc(t('nav.' + (route === 'livemap' ? 'livemap' : route)))}</h2><p>${esc(t(CONTEXT[route]))}</p><div class="btn-row"><button type="button" class="btn btn-primary" data-ctx-ok>${esc(t('tour.ok'))}</button></div>`;
    box.style.left = '16px'; box.style.bottom = '16px'; box.style.top = 'auto';
    document.body.appendChild(box);
    box.querySelector('[data-ctx-ok]').onclick = () => { markSeen(route); try { const p = JSON.parse(localStorage.getItem('flottebf.pendingTips') || '{}'); delete p[route]; localStorage.setItem('flottebf.pendingTips', JSON.stringify(p)); } catch (e) {} box.remove(); };
  }
  function paintBanner() {
    if (!coachOk()) return;
    if (localStorage.getItem('flottebf.demo') !== '1') { document.querySelector('.demo-banner')?.remove(); return; }
    if (document.querySelector('.demo-banner')) return;
    const bar = document.createElement('div');
    bar.className = 'demo-banner'; bar.dataset.testid = 'demo-banner';
    bar.innerHTML = `<span>${esc(t('tour.demo'))}</span><button type="button" class="btn btn-primary btn-sm" data-testid="btn-wipe-demo">${esc(t('tour.clean'))}</button>`;
    document.body.prepend(bar);
    bar.querySelector('button').onclick = () => wipeDemo();
  }
  function afterPaint() {
    paintBanner();
    paintBadges();
    contextTip();
    const demoOn = localStorage.getItem('flottebf.demo') === '1';
    if (coachOk() && demoOn && !localStorage.getItem('flottebf.tourDone') && !document.querySelector('.tour')) tour(0);
    if (coachOk() && !demoOn && localStorage.getItem('flottebf.tourPending') === '1' && !localStorage.getItem('flottebf.tourDone') && !document.querySelector('.tour')) { localStorage.removeItem('flottebf.tourPending'); tour(0); }
    const st = U.rs && U.rs('map');
    if (st && st.mode === 'route') U.bindRoute(document.getElementById('page'), st);
  }
  const prev = U.render;
  U.render = function () { const out = prev.apply(this, arguments); afterPaint(); return out; };
  if (U.refresh) {
    const prevRefresh = U.refresh;
    U.refresh = function () { const out = prevRefresh.apply(this, arguments); afterPaint(); return out; };
  }
  const bootV5 = () => { if (document.getElementById('page')) { if (U.refresh) U.refresh(); else afterPaint(); } else afterPaint(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootV5);
  else bootV5();
  setTimeout(() => { if (!document.hidden) loadFuel(); }, 1500);
  loadLang('mos'); loadLang('dyu');
  async function loadLang(code) {
    try {
      const res = await fetch('./i18n/' + code + '.json');
      if (!res.ok) return;
      const data = await res.json();
      window.FBF_I18N_EXTRA = window.FBF_I18N_EXTRA || {};
      window.FBF_I18N_EXTRA[code] = {};
      for (const [k, row] of Object.entries(data)) if (row && row[code]) window.FBF_I18N_EXTRA[code][k] = row[code];
    } catch { /* offline */ }
  }
  U.reportFeedback = function () {
    let kind = 'bug', photo = null, sending = false;
    U.dialog({
      title: t('fb.report'),
      body: `${isDemoNow() ? '' : `<p class="muted small" data-testid="fb-team">${esc(t('fb.team'))}</p>`}<div class="seg" data-testid="fb-kind"><button type="button" class="on" data-fb-kind="bug">${esc(t('fb.problem'))}</button><button type="button" data-fb-kind="idea">${esc(t('fb.idea'))}</button></div><textarea class="input" data-testid="fb-text" rows="4" maxlength="2000" placeholder="${esc(t('fb.text'))}"></textarea><div class="photo-row"><label class="btn btn-ghost btn-sm file-btn">${icon('camera')}<span>${esc(t('photo.camera'))}</span><input type="file" accept="image/*" capture="environment" data-fb-photo></label><label class="btn btn-ghost btn-sm file-btn">${icon('upload')}<span>${esc(t('photo.file'))}</span><input type="file" accept="image/*" data-fb-file></label><img class="photo-prev" data-fb-prev hidden alt=""></div>`,
      // close:false: het venster sluit pas als het versturen lukte; mislukt het, dan blijft de tekst staan.
      actions: [{ label: t('a.cancel') }, { label: t('fb.send'), kind: 'btn-primary', close: false, onClick: async (dlg, close) => {
        const text = dlg.querySelector('[data-testid=fb-text]').value.trim();
        if (!text || sending) return false;
        const acc = F().currentAccount ? F().currentAccount() : null;
        const payload = { kind: kind === 'idea' ? 'idea' : 'bug', title: text.slice(0, 80), body: text, photo, screen: location.hash, version: (window.FBF_BUILD && FBF_BUILD.version) || '', platform: window.FlotteAndroid ? 'android' : (window.__TAURI_INTERNALS__ ? 'windows' : 'web'), role: acc ? acc.role : '', errors: F().errorLog ? F().errorLog().slice(-8) : [] };
        if (isDemoNow()) {
          try {
            const box = JSON.parse(localStorage.getItem('flottebf.demoFeedback') || '[]');
            box.push({ ...payload, at: new Date().toISOString() });
            localStorage.setItem('flottebf.demoFeedback', JSON.stringify(box.slice(-20)));
          } catch { /* lokaal genoteerd */ }
          U.toast(t('fb.sent'));
          close();
          return;
        }
        // Alleen "verstuurd" als de server het echt aannam; anders een eerlijke melding.
        let res = null;
        sending = true;
        try { res = await fetch(VPS + '/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); } catch { /* geen verbinding */ } finally { sending = false; }
        if (res && res.ok) { U.toast(t('fb.sentTeam')); if (dlg.isConnected) close(); return; }
        U.toast(t(!res ? 'fb.offline' : res.status === 429 ? 'fb.tooMany' : res.status === 413 ? 'fb.tooBig' : 'fb.failed'), 'error');
      } }],
      onOpen: dlg => {
        dlg.querySelectorAll('[data-fb-kind]').forEach(b => { b.onclick = () => { kind = b.dataset.fbKind; dlg.querySelectorAll('[data-fb-kind]').forEach(x => x.classList.toggle('on', x === b)); }; });
        dlg.querySelectorAll('[data-fb-photo],[data-fb-file]').forEach(inp => inp.addEventListener('change', () => { const file = inp.files && inp.files[0]; if (!file) return; U.readFile(file).then(U.shrinkImage).then(url => { photo = url; const img = dlg.querySelector('[data-fb-prev]'); img.src = url; img.hidden = false; }); }));
      }
    });
  };
  const inboxCard = i => `<article class="inbox-card" data-testid="inbox-${esc(i.id)}"><b>${esc(i.title || '')}</b><p>${esc(i.body || '')}</p>${i.photo ? `<img class="photo-prev" src="${esc(i.photo)}" alt="" data-photo-zoom>` : ''}${i.errors && i.errors.length ? `<pre class="note">${esc(i.errors.map(e => e.message || e.msg || '').join('\n'))}</pre>` : ''}<textarea class="input" data-note="${esc(i.id)}" rows="2" placeholder="${esc(t('fb.note'))}">${esc(i.note || '')}</textarea><div class="btn-row"><select class="input" data-move="${esc(i.id)}"><option value="new">${esc(t('fb.new'))}</option><option value="review">${esc(t('fb.review'))}</option><option value="approved">${esc(t('fb.approved'))}</option><option value="done">${esc(t('fb.done'))}</option></select><button type="button" class="btn btn-primary btn-sm" data-queue="${esc(i.id)}">${esc(t('fb.queue'))}</button></div></article>`;
  V.inbox = {
    wide: true,
    render(root) {
      const st = U.rs('inbox', () => ({ filter: 'all', items: [] }));
      const cols = [['new', 'fb.new'], ['review', 'fb.review'], ['approved', 'fb.approved'], ['done', 'fb.done']];
      const items = (st.items || []).filter(i => st.filter === 'all' || (st.filter === 'idea' ? i.kind === 'idea' : i.kind !== 'idea'));
      root.innerHTML = U.pageHead({ title: t('nav.inbox'), sub: String(items.length) }) + `<div class="seg" data-testid="inbox-filter">${[['all', 'fb.all'], ['bug', 'fb.bugs'], ['idea', 'fb.ideas']].map(([id, key]) => `<button type="button" class="${st.filter === id ? 'on' : ''}" data-fb-filter="${id}">${esc(t(key))}</button>`).join('')}</div><div class="inbox-board" data-testid="inbox-board">${cols.map(([id, key]) => `<section class="card" data-testid="inbox-col-${id}"><div class="card-head"><h2>${esc(t(key))}</h2><span class="count">${items.filter(i => i.status === id).length}</span></div><div class="card-body">${items.filter(i => i.status === id).map(inboxCard).join('') || U.empty(t('fb.empty'))}</div></section>`).join('')}</div>`;
    },
    after(root) {
      const st = U.rs('inbox');
      const token = window.FBFAuth && FBFAuth.cfg().token;
      if (isDemoNow()) return;
      if (token && !st.loaded) {
        st.loaded = true;
        fetch(VPS + '/api/feedback', { headers: { Authorization: 'Bearer ' + token } }).then(r => r.ok ? r.json() : null).then(d => { if (d && d.items) { st.items = d.items; U.refresh(); } }).catch(() => {});
      }
      U.delegate(root, 'click', '[data-fb-filter]', el => { st.filter = el.dataset.fbFilter; U.refresh(); });
      U.delegate(root, 'change', '[data-move]', el => { if (!token) return; fetch(VPS + '/api/feedback/' + el.dataset.move + '/status', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ status: el.value }) }).then(() => { const row = st.items.find(x => x.id === el.dataset.move); if (row) row.status = el.value; U.refresh(); }); });
      U.delegate(root, 'click', '[data-queue]', el => { if (!token) return; const note = root.querySelector('[data-note="' + el.dataset.queue + '"]'); fetch(VPS + '/api/feedback/' + el.dataset.queue + '/note', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ note: note ? note.value : '' }) }).catch(() => {}); fetch(VPS + '/api/feedback/' + el.dataset.queue + '/queue-ai', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: '{}' }).then(r => r.json()).then(() => U.toast(t('fb.queue'))); });
    }
  };
  document.addEventListener('click', e => {
    const hit = e.target.closest('[data-photo-zoom], .photo-prev');
    if (!hit || !U.dialog) return;
    const src = hit.tagName === 'IMG' ? hit.src : (hit.querySelector('img') || {}).src;
    if (!src) return;
    U.dialog({ title: t('photo.view'), body: `<img class="photo-full" alt="" src="${src}">`, actions: [{ label: t('a.close') }] });
  });
  if (!navigator.webdriver) setInterval(() => {
    try {
      const errs = F() && F().errorLog ? F().errorLog().slice(-5) : [];
      if (!errs.length || isDemoNow()) return;
      const sig = errs.map(e => (e.message || '') + (e.at || '')).join('|');
      if (localStorage.getItem('flottebf.errSent') === sig) return;
      const acc = F().currentAccount ? F().currentAccount() : null;
      fetch(VPS + '/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'auto', title: 'Stille fout', body: '', errors: errs, screen: location.hash, version: (window.FBF_BUILD && FBF_BUILD.version) || '', platform: window.FlotteAndroid ? 'android' : 'web', role: acc ? acc.role : '' }) }).then(r => { if (r.ok) localStorage.setItem('flottebf.errSent', sig); }).catch(() => {});
    } catch { /* stil */ }
  }, 20000);
  window.FBFV5 = { widget, tour, fuel: () => fuel, loadFuel, planRoute, priceOf, ops, seedDepots, findPlace, queueHtml, bindQueue, depotMarkers, depotFences, wipeDemo };
})(window.FBFUI);
