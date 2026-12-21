/* v3.5 — Kaart-en-UI-Sonnet: Geofences (#3), Route terugspelen (#4) als panelen binnen #/map (U.mapPanels, gebruikt door views-fleet livemap)
   + Chauffeur-modus met handtekening-canvas/foto/POD (#6, route #/driver, U.views.driver). */
(function (U) {
  if (!U) return;
  const { t, esc, icon } = U;
  const F = () => window.FBF;
  const modOn = id => (U.modOn ? U.modOn(id) : true);
  const NL = (n, d) => U.fmtNum ? U.fmtNum(n, d) : String(n);
  const rad = Math.PI / 180;
  const dist = (a, b) => { const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2; return 12742000 * Math.asin(Math.min(1, Math.sqrt(h))); };
  const plate = id => { const v = U.veh(id); return v ? v.plate : String(id || ''); };
  const hhmm = ms => { const d = new Date(ms); return Number.isFinite(+d) ? String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : '—'; };
  const P = U.mapPanels = U.mapPanels || {};

  /* ============================== #3 GEOFENCES ============================== */
  const GEO_COLORS = ['#f59e0b', '#3b82f6', '#10b981', '#ef4444', '#8b5cf6', '#06b6d4'];
  const localEvents = [];
  const geoSt = st => st.geo || (st.geo = { id: null, name: '', lat: null, lon: null, km: '1', color: GEO_COLORS[0], alert: 'both' });
  const geoEvents = () => { let ev = []; try { ev = F().geofenceEvents ? F().geofenceEvents() : []; } catch { ev = []; } return ev.concat(F().geofenceEvents ? [] : localEvents).slice().sort((a, b) => String(b.time).localeCompare(String(a.time))); };
  P.geofenceShapes = (st, draft) => {
    const shapes = F().geofences().map(g => ({ id: g.id, lat: g.lat, lon: g.lon, radius: g.radius, name: g.name, color: g.color || GEO_COLORS[0] }));
    if (draft) { const g = geoSt(st); if (Number.isFinite(g.lat)) shapes.push({ id: '__draft', lat: g.lat, lon: g.lon, radius: Math.max(50, (parseFloat(g.km) || 1) * 1000), name: g.name || t('geo.new'), color: g.color, draft: true }); }
    return shapes;
  };
  const alertLabel = a => t('geo.' + (a === 'enter' || a === 'exit' ? a : 'both'));
  function geoInner(st) {
    const g = geoSt(st), list = F().geofences(), ev = geoEvents().slice(0, 8);
    const seg = ['enter', 'exit', 'both'].map(a => `<button type="button" class="${g.alert === a ? 'on' : ''}" data-geo-alert="${a}" data-testid="geo-alert-${a}" aria-pressed="${g.alert === a}">${esc(t('geo.' + a))}</button>`).join('');
    const sw = GEO_COLORS.map((c, i) => `<button type="button" class="swatch${g.color === c ? ' on' : ''}" style="--c:${c}" data-geo-color="${c}" data-testid="geo-color-${i}" aria-label="${c}" aria-pressed="${g.color === c}"></button>`).join('');
    return `<div class="card-head"><h2>${icon('shield')}<span>${esc(t('geo.title'))}</span></h2><span class="count" data-testid="geo-count">${list.length}</span></div>
    <div class="card-body"><p class="note geo-hint">${esc(t('geo.hint'))}</p>
    <div class="geo-form" data-testid="geo-form">
      <div class="field"><label for="geo_name">${esc(t('geo.name'))}</label><input class="input" id="geo_name" name="geo_name" data-testid="geo-name" maxlength="40" value="${esc(g.name)}" placeholder="${esc(t('geo.namePh'))}"></div>
      <div class="field"><label>${esc(t('geo.center'))}</label><div class="geo-center" data-testid="geo-center">${Number.isFinite(g.lat) ? `${g.lat.toFixed(4)}, ${g.lon.toFixed(4)}` : `<span class="muted">${esc(t('geo.centerNone'))}</span>`}</div></div>
      <div class="field"><label for="geo_km">${esc(t('geo.radius'))}</label><input class="input" id="geo_km" name="geo_km" type="number" min="0.1" max="100" step="0.1" inputmode="decimal" data-testid="geo-radius" value="${esc(g.km)}"></div>
      <div class="field"><label>${esc(t('geo.color'))}</label><div class="swatches" role="group">${sw}</div></div>
      <div class="field"><label>${esc(t('geo.alert'))}</label><div class="seg" role="group">${seg}</div></div>
      <div class="geo-actions"><button type="button" class="btn btn-primary" data-geo-save data-testid="geo-save">${icon('check')}<span>${esc(t(g.id ? 'geo.update' : 'geo.save'))}</span></button>${g.id || Number.isFinite(g.lat) || g.name ? `<button type="button" class="btn btn-ghost" data-geo-cancel data-testid="geo-cancel">${esc(t('geo.cancel'))}</button>` : ''}</div>
    </div>
    <h3 class="small">${esc(t('geo.list'))}</h3>
    <div class="geo-list" data-testid="geo-list">${list.map(x => `<div class="geo-row${g.id === x.id ? ' sel' : ''}" data-geo-focus="${esc(x.id)}" data-testid="geo-row-${esc(x.id)}"><i class="dot" style="background:${esc(x.color || GEO_COLORS[0])}"></i><div class="geo-t"><b>${esc(x.name)}</b><span class="muted small">${esc(NL(x.radius / 1000, 1))} km · ${esc(alertLabel(x.alert))}</span></div><button type="button" class="icon-btn xs" data-geo-edit="${esc(x.id)}" data-testid="geo-edit-${esc(x.id)}" title="${esc(t('a.edit'))}" aria-label="${esc(t('a.edit'))}">${icon('edit')}</button><button type="button" class="icon-btn xs danger" data-geo-del="${esc(x.id)}" data-testid="geo-del-${esc(x.id)}" title="${esc(t('a.delete'))}" aria-label="${esc(t('a.delete'))}">${icon('trash')}</button></div>`).join('') || U.empty(t('geo.empty'))}</div>
    <div class="geo-sim"><button type="button" class="btn btn-ghost btn-sm" data-geo-sim data-testid="geo-simulate">${icon('play')}<span>${esc(t('geo.simulate'))}</span></button></div>
    <h3 class="small">${esc(t('geo.events'))}</h3>
    <div class="geo-events" data-testid="geo-events">${ev.map(e => { const gz = F().geofences().find(x => x.id === e.geofenceId); return `<div class="geo-ev ${esc(e.kind)}" data-testid="geo-event"><span class="ev-ic">${icon(e.kind === 'enter' ? 'down' : 'up')}</span><div><b>${esc(plate(e.vehicleId))}</b> ${esc(t('geo.ev.' + (e.kind === 'enter' ? 'enter' : 'exit')))} <b>${esc(gz ? gz.name : e.geofenceId)}</b><div class="muted small">${esc(U.fmtDate(e.time))} ${esc(String(e.time).slice(11, 16))}</div></div></div>`; }).join('') || U.empty(t('geo.noEvents'))}</div></div>`;
  }
  P.geoHtml = st => `<section class="card geo-panel" id="geoPanel" data-testid="geo-panel">${geoInner(st)}</section>`;
  P.bindGeo = function (root, h, st) {
    const host = root.querySelector('#geoPanel'); if (!host) return;
    const g = geoSt(st);
    const redraw = () => { if (h) h.setGeofences(P.geofenceShapes(st, true)); };
    const rerender = () => { host.innerHTML = geoInner(st); redraw(); };
    P.geoMapClick = ll => {
      g.lat = ll.lat; g.lon = ll.lon;
      const c = host.querySelector('[data-testid="geo-center"]'); if (c) c.textContent = `${g.lat.toFixed(4)}, ${g.lon.toFixed(4)}`;
      redraw();
    };
    host.addEventListener('input', e => {
      if (e.target.name === 'geo_name') g.name = e.target.value;
      else if (e.target.name === 'geo_km') g.km = e.target.value;
      redraw();
    });
    U.delegate(host, 'click', '[data-geo-color]', el => { g.color = el.dataset.geoColor; rerender(); });
    U.delegate(host, 'click', '[data-geo-alert]', el => { g.alert = el.dataset.geoAlert; rerender(); });
    U.delegate(host, 'click', '[data-geo-cancel]', () => { Object.assign(g, { id: null, name: '', lat: null, lon: null, km: '1', color: GEO_COLORS[0], alert: 'both' }); rerender(); });
    U.delegate(host, 'click', '[data-geo-edit]', (el, e) => { e.stopPropagation(); const x = F().geofences().find(y => y.id === el.dataset.geoEdit); if (!x) return; Object.assign(g, { id: x.id, name: x.name, lat: x.lat, lon: x.lon, km: String(+(x.radius / 1000).toFixed(2)), color: x.color || GEO_COLORS[0], alert: x.alert || 'both' }); rerender(); if (h) h.focus(x.lat, x.lon, 12); });
    U.delegate(host, 'click', '[data-geo-del]', (el, e) => {
      e.stopPropagation(); const x = F().geofences().find(y => y.id === el.dataset.geoDel); if (!x) return;
      U.confirm({ title: t('geo.delTitle'), message: t('geo.delMsg', { name: x.name }), ok: t('a.delete'), danger: true, undo: 'trash' }).then(ok => {
        if (!ok) return;
        try { if (!F().deleteGeofence) throw new Error(t('geo.noApi')); F().deleteGeofence(x.id); if (g.id === x.id) g.id = null; U.toastDeleted(t('geo.deleted')); } catch (err) { U.err(err); }
      });
    });
    U.delegate(host, 'click', '[data-geo-focus]', el => { const x = F().geofences().find(y => y.id === el.dataset.geoFocus); if (x && h) h.focus(x.lat, x.lon, 12); });
    U.delegate(host, 'click', '[data-geo-save]', () => {
      const km = parseFloat(String(g.km).replace(',', '.'));
      if (!g.name.trim()) return U.toast(t('geo.needName'), 'error');
      if (!Number.isFinite(g.lat)) return U.toast(t('geo.needCenter'), 'error');
      if (!(km > 0)) return U.toast(t('geo.needRadius'), 'error');
      try {
        if (!F().saveGeofence) throw new Error(t('geo.noApi'));
        F().saveGeofence({ ...(g.id ? { id: g.id } : {}), name: g.name.trim(), lat: g.lat, lon: g.lon, radius: Math.round(km * 1000), color: g.color, alert: g.alert });
        Object.assign(g, { id: null, name: '', lat: null, lon: null, km: '1', color: GEO_COLORS[0], alert: 'both' });
        U.toast(t('geo.saved'));
      } catch (err) { U.err(err); }
    });
    U.delegate(host, 'click', '[data-geo-sim]', () => {
      let n = 0; U.stopSim && U.stopSim();
      const timer = U.geoSimTimer = setInterval(() => { if (++n > 40 || !document.getElementById('geoPanel')) { clearInterval(timer); return; } try { F().tickGps(); } catch { clearInterval(timer); } }, 120);
      U.toast(t('geo.simStart'));
    });
    redraw();
  };
  /* in-/uitrijden detecteren op live posities (aangeroepen vanuit U.updateLive van de livemap) */
  const seen = new Map();
  U.geoReset = pos => { seen.clear(); P.geoCheck(pos, true); };
  P.geoCheck = function (pos, silent) {
    if (!modOn('geofences')) return;
    const gfs = F().geofences();
    (pos || []).forEach(p => gfs.forEach(g => {
      const inside = dist(p, g) <= g.radius, k = p.id + '|' + g.id, prev = seen.get(k);
      seen.set(k, inside);
      if (silent || prev === undefined || prev === inside) return;
      const kind = inside ? 'enter' : 'exit', al = g.alert || 'both';
      if (al !== 'both' && al !== kind) return;
      U.toast(t('geo.toast.' + kind, { veh: plate(p.id), zone: g.name }));
      const ev = { vehicleId: p.id, geofenceId: g.id, kind };
      try { if (F().logGeofenceEvent) F().logGeofenceEvent(ev); else { localEvents.push({ id: 'ge' + Date.now() + Math.random().toString(36).slice(2, 5), time: new Date().toISOString(), ...ev }); } } catch (e) { console.warn(e); }
    }));
  };

  /* ============================== #4 ROUTE TERUGSPELEN ============================== */
  const ISO = /^\d{4}-\d{2}-\d{2}/;
  const isoDay = off => { const d = new Date(Date.now() - off * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  function fallbackTrack(vid, arg) {
    const f = F(), C = f.CORRIDORS || [], cities = f.CITIES || [];
    const [a0, b0] = C[hash(vid + arg) % (C.length || 1)] || ['Ouagadougou', 'Bobo-Dioulasso'];
    const a = cities.find(c => c.name === a0) || { lat: 12.37, lon: -1.52 }, b = cities.find(c => c.name === b0) || { lat: 11.18, lon: -4.3 };
    const day = ISO.test(arg) ? arg.slice(0, 10) : isoDay(1), t0 = Date.parse(day + 'T07:30:00'), N = 56, pts = [];
    for (let i = 0; i < N; i++) {
      const p = i / (N - 1), stop = (i >= 14 && i <= 17) || (i >= 36 && i <= 38);
      pts.push({ lat: a.lat + (b.lat - a.lat) * p + Math.sin(p * 9) * 0.01, lon: a.lon + (b.lon - a.lon) * p, speed: stop ? 0 : 52 + Math.round(Math.sin(i) * 9), time: new Date(t0 + i * 4 * 60000 + (i > 17 ? 10 * 60000 : 0) + (i > 38 ? 6 * 60000 : 0)).toISOString() });
    }
    return pts;
  }
  const playSt = st => st.play || (st.play = { vid: null, arg: null, pts: null, t: 0, playing: false, speed: 1, handle: null, usedFallback: false });
  function loadTrack(p) {
    let pts = null;
    try { pts = F().trackHistory ? F().trackHistory(p.vid, p.arg) : null; } catch { pts = null; }
    p.usedFallback = !Array.isArray(pts) || pts.length < 2;
    if (p.usedFallback) pts = fallbackTrack(p.vid, p.arg);
    p.pts = pts.map(x => ({ lat: +x.lat, lon: +x.lon, speed: +x.speed || 0, ms: typeof x.time === 'number' ? x.time : Date.parse(x.time) })).filter(x => Number.isFinite(x.lat) && Number.isFinite(x.lon));
    p.t = 0; p.playing = false;
    p.km = 0; for (let i = 1; i < p.pts.length; i++) p.km += dist(p.pts[i - 1], p.pts[i]) / 1000;
    p.stops = []; let run = null;
    p.pts.forEach((x, i) => { if (x.speed <= 1) { if (!run) run = { i0: i, i1: i }; run.i1 = i; } else if (run) { p.stops.push(run); run = null; } });
    if (run) p.stops.push(run);
    p.stops.forEach(s => { const a = p.pts[s.i0], b = p.pts[Math.min(s.i1 + 1, p.pts.length - 1)]; s.ms0 = a.ms; s.ms = Math.max(60000, b.ms - a.ms); });
  }
  const tripOptions = vid => {
    const f = F(), mine = f.orders().filter(o => o.vehicleId === vid), rest = f.orders().filter(o => o.vehicleId !== vid && o.status !== 'created');
    const lab = o => `${o.trackingId} · ${U.pname ? U.pname(o.pickup) : o.pickup} → ${U.pname ? U.pname(o.dropoff) : o.dropoff}`;
    return mine.map(o => ['o:' + o.id, lab(o)]).concat([[('d:' + isoDay(0)), t('play.today')], [('d:' + isoDay(1)), t('play.yesterday')], [('d:' + isoDay(2)), t('play.dayBefore')]]).concat(mine.length ? [] : rest.slice(0, 4).map(o => ['o:' + o.id, lab(o)]));
  };
  const argOf = v => v.slice(2);
  P.playHtml = function (st) {
    const f = F(), p = playSt(st), vs = U.vehs();
    if (!vs.length) return `<div class="play-bar" data-testid="play-bar">${U.empty(t('play.noVeh'))}</div>`;
    if (!p.vid || !vs.some(v => v.id === p.vid)) p.vid = st.selVeh && vs.some(v => v.id === st.selVeh) ? st.selVeh : vs[0].id;
    const opts = tripOptions(p.vid);
    if (!p.key || !opts.some(o => o[0] === p.key)) { p.key = opts[0][0]; p.pts = null; }
    p.arg = argOf(p.key);
    if (!p.pts) loadTrack(p);
    const n = p.pts.length, tot = p.stops.reduce((s, x) => s + x.ms, 0);
    return `<div class="play-bar" data-testid="play-bar">
      <div class="play-sel"><label class="play-l"><span>${esc(t('play.vehicle'))}</span>${U.select('play_vehicle', vs.map(v => [v.id, `${v.plate} · ${v.name}`]), p.vid, 'data-testid="play-vehicle"')}</label>
      <label class="play-l"><span>${esc(t('play.trip'))}</span>${U.select('play_trip', opts, p.key, 'data-testid="play-trip"')}</label></div>
      <div class="play-ctl"><button type="button" class="btn btn-primary play-toggle" data-play-toggle data-testid="play-toggle" aria-label="${esc(t(p.playing ? 'play.pause' : 'play.play'))}">${icon(p.playing ? 'pause' : 'play')}<span>${esc(t(p.playing ? 'play.pause' : 'play.play'))}</span></button>
      <button type="button" class="btn btn-ghost play-restart" data-play-restart data-testid="play-restart" aria-label="${esc(t('play.restart'))}">${icon('refresh')}<span class="sr-m">${esc(t('play.restart'))}</span></button>
      <div class="seg play-speeds" role="group" aria-label="${esc(t('play.speed'))}">${[1, 2, 5].map(x => `<button type="button" class="${p.speed === x ? 'on' : ''}" data-play-speed="${x}" data-testid="play-speed-${x}" aria-pressed="${p.speed === x}">${x}×</button>`).join('')}</div></div>
      <input type="range" class="play-slider" min="0" max="${n - 1}" step="0.01" value="${p.t}" data-testid="play-slider" aria-label="${esc(t('play.slider'))}">
      <div class="play-info" data-testid="play-info"><span class="chip"><b>${esc(t('play.speedNow'))}</b> <span data-play-v data-testid="play-speed-now">0</span> km/h</span><span class="chip"><b>${esc(t('play.time'))}</b> <span data-play-time data-testid="play-time">—</span></span><span class="chip st" data-play-stop data-testid="play-stop-now">—</span><span class="chip muted" data-testid="play-summary">${esc(t('play.summary', { km: NL(p.km, 0), n: p.stops.length, min: Math.round(tot / 60000) }))}</span></div></div>`;
  };
  let pbTimer = null;
  P.stopPlay = () => { if (pbTimer) { clearInterval(pbTimer); pbTimer = null; } };
  P.bindPlay = function (root, h, st) {
    const p = playSt(st); p.handle = h; P.stopPlay();
    const bar = root.querySelector('.play-bar'); if (!bar || !p.pts) return;
    const PPS = 3;
    const staticMarkers = () => {
      const a = p.pts[0], z = p.pts[p.pts.length - 1];
      const m = [{ id: 'pb-start', kind: 'pin', label: 'S', color: '#10b981', lat: a.lat, lon: a.lon, popup: `<div class="fbfm-pop"><b>${esc(t('play.start'))}</b><div>${esc(hhmm(a.ms))}</div></div>` }, { id: 'pb-end', kind: 'pin', label: 'E', color: '#ef4444', lat: z.lat, lon: z.lon, popup: `<div class="fbfm-pop"><b>${esc(t('play.end'))}</b><div>${esc(hhmm(z.ms))}</div></div>` }];
      p.stops.forEach((s, i) => { const x = p.pts[s.i0]; m.push({ id: 'pb-stop' + i, kind: 'dot', color: '#f59e0b', lat: x.lat, lon: x.lon, popup: `<div class="fbfm-pop"><b>${esc(t('play.stop'))} ${i + 1}</b><div>${esc(hhmm(s.ms0))} · ${Math.round(s.ms / 60000)} min</div></div>` }); });
      return m;
    };
    const base = staticMarkers();
    h.setRoutes([{ id: 'pb', points: p.pts.map(x => [x.lat, x.lon]), color: '#3b82f6', weight: 5 }]);
    if (!h.restored || p.fitFor !== p.key + p.vid) { h.fitTo(p.pts.map(x => [x.lat, x.lon]), { maxZoom: 12 }); p.fitFor = p.key + p.vid; }
    const at = tt => { const i = Math.min(Math.floor(tt), p.pts.length - 1), j = Math.min(i + 1, p.pts.length - 1), f = tt - i, a = p.pts[i], b = p.pts[j]; return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, speed: a.speed + (b.speed - a.speed) * f, ms: a.ms + (b.ms - a.ms) * f, i }; };
    const q = s => bar.querySelector(s);
    const draw = () => {
      const c = at(p.t), prev = at(Math.max(0, p.t - 0.3));
      const hd = (Math.atan2((c.lon - prev.lon) * Math.cos(c.lat * rad), c.lat - prev.lat) / rad + 360) % 360;
      h.setMarkers(base.concat([{ id: 'pb-truck', kind: 'truck', color: '#3b82f6', lat: c.lat, lon: c.lon, heading: hd }]));
      const sl = q('.play-slider'); if (sl && document.activeElement !== sl) sl.value = p.t;
      const sp = Math.round(c.speed); q('[data-play-v]').textContent = sp; q('[data-play-time]').textContent = hhmm(c.ms);
      const run = p.stops.find(s => c.i >= s.i0 && c.i <= s.i1 && c.speed <= 1);
      q('[data-play-stop]').textContent = run ? t('play.stopped', { min: Math.max(1, Math.round((c.ms - run.ms0) / 60000)) }) : t('play.moving');
      q('[data-play-stop]').classList.toggle('warn', !!run);
      const tg = q('[data-play-toggle]'); if (tg) { tg.innerHTML = icon(p.playing ? 'pause' : 'play') + `<span>${esc(t(p.playing ? 'play.pause' : 'play.play'))}</span>`; tg.setAttribute('aria-label', t(p.playing ? 'play.pause' : 'play.play')); }
    };
    draw();
    let last = performance.now();
    pbTimer = setInterval(() => {
      if (!h.alive()) { P.stopPlay(); return; }
      const now = performance.now(), dt = (now - last) / 1000; last = now;
      if (!p.playing) return;
      p.t = Math.min(p.pts.length - 1, p.t + dt * PPS * p.speed);
      if (p.t >= p.pts.length - 1) p.playing = false;
      draw();
    }, 80);
    U.delegate(bar, 'click', '[data-play-toggle]', () => { if (p.t >= p.pts.length - 1) p.t = 0; p.playing = !p.playing; last = performance.now(); draw(); });
    U.delegate(bar, 'click', '[data-play-restart]', () => { p.t = 0; p.playing = false; draw(); });
    U.delegate(bar, 'click', '[data-play-speed]', el => { p.speed = +el.dataset.playSpeed; bar.querySelectorAll('[data-play-speed]').forEach(b => { const on = +b.dataset.playSpeed === p.speed; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); });
    bar.querySelector('.play-slider').addEventListener('input', e => { p.t = +e.target.value; draw(); });
    bar.querySelector('[name=play_vehicle]').addEventListener('change', e => { p.vid = e.target.value; st.selVeh = p.vid; p.key = null; p.pts = null; P.stopPlay(); U.refresh(); });
    bar.querySelector('[name=play_trip]').addEventListener('change', e => { p.key = e.target.value; p.pts = null; P.stopPlay(); U.refresh(); });
  };

  /* ============================== #6 POD ============================== */
  U.podDialog = function (o) {
    const pod = o && o.pod; if (!pod) return;
    U.dialog({ title: t('pod.title') + ' · ' + esc(o.trackingId || ''), wide: true, autoFocus: false, body: `<div class="pod-view" data-testid="pod-view">
      <dl class="pod-dl"><dt>${esc(t('pod.receiver'))}</dt><dd data-testid="pod-view-receiver">${esc(pod.receiver || '—')}</dd><dt>${esc(t('pod.time'))}</dt><dd>${esc(pod.time ? U.fmtDate(pod.time) + ' ' + String(pod.time).slice(11, 16) : '—')}</dd>${pod.note ? `<dt>${esc(t('pod.note'))}</dt><dd>${esc(pod.note)}</dd>` : ''}</dl>
      ${pod.signature ? `<h4>${esc(t('pod.signature'))}</h4><img class="pod-sig" data-testid="pod-view-signature" alt="${esc(t('pod.signature'))}" src="${esc(pod.signature)}">` : ''}
      ${pod.photo ? `<h4>${esc(t('pod.photo'))}</h4><img class="pod-photo" data-testid="pod-view-photo" alt="${esc(t('pod.photo'))}" src="${esc(pod.photo)}">` : ''}</div>`, actions: [{ label: t('a.close') }] });
  };

  /* ============================== #6 CHAUFFEUR-MODUS ============================== */
  const STEPS = [[0, 1, 'play'], [1, 2, 'pin'], [2, 3, 'truck'], [3, 4, 'pin'], [4, 5, 'check']];
  const drvSt = () => U.rs('driver', () => ({ drv: null, pod: null }));
  const here = loc => (U.pname ? U.pname(loc) : (loc && loc.name) || loc || '');
  function podForm(o, st) {
    const p = st.pod;
    return `<div class="pod-form" data-testid="pod-form"><h3>${icon('clipboard')}<span>${esc(t('pod.title'))}</span></h3>
      <div class="field"><label>${esc(t('pod.signature'))}</label><div class="pod-pad"><canvas class="pod-canvas" data-testid="pod-canvas" aria-label="${esc(t('pod.signature'))}"></canvas><span class="pod-ph">${esc(t('pod.hint'))}</span></div><div class="pod-padbtns"><button type="button" class="btn btn-ghost btn-sm" data-pod-clear data-testid="pod-clear">${icon('x')}<span>${esc(t('pod.clear'))}</span></button></div></div>
      <div class="field"><label for="pod_receiver">${esc(t('pod.receiver'))}</label><input class="input" id="pod_receiver" name="pod_receiver" data-testid="pod-receiver" maxlength="60" autocomplete="off" value="${esc(p.receiver)}"></div>
      <div class="field"><label for="pod_note">${esc(t('pod.note'))}</label><textarea class="input" id="pod_note" name="pod_note" data-testid="pod-note" rows="2" maxlength="300">${esc(p.note)}</textarea></div>
      <div class="field"><label>${esc(t('pod.photo'))}</label><label class="btn btn-ghost pod-file">${icon('camera')}<span>${esc(t('photo.camera'))}</span><input type="file" accept="image/*" capture="environment" name="pod_photo" data-testid="pod-photo" hidden></label><label class="btn btn-ghost pod-file">${icon('upload')}<span>${esc(t('photo.file'))}</span><input type="file" accept="image/*" name="pod_photo_file" data-testid="pod-photo-file" hidden></label><img class="pod-photo-prev" data-testid="pod-photo-preview" alt="" ${p.photo ? `src="${esc(p.photo)}"` : 'hidden'}></div>
      <div class="pod-actions"><button type="button" class="btn btn-primary driver-btn" data-pod-save data-testid="pod-save">${icon('check')}<span>${esc(t('pod.save'))}</span></button><button type="button" class="btn btn-ghost driver-btn" data-pod-cancel data-testid="pod-cancel">${esc(t('pod.cancel'))}</button></div></div>`;
  }
  const shrink = (file, max = 900) => new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onerror = () => rej(new Error('read'));
    fr.onload = () => { const im = new Image(); im.onerror = () => rej(new Error('image')); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.72)); }; im.src = fr.result; };
    fr.readAsDataURL(file);
  });
  function bindCanvas(root, st) {
    const cv = root.querySelector('.pod-canvas'); if (!cv) return;
    const ctx = cv.getContext('2d'), dpr = window.devicePixelRatio || 1, r = cv.getBoundingClientRect();
    cv.width = Math.max(10, Math.round(r.width * dpr)); cv.height = Math.max(10, Math.round(r.height * dpr));
    ctx.scale(dpr, dpr); ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0b1220';
    const paper = () => { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore(); };
    paper();
    const ph = root.querySelector('.pod-ph');
    if (st.pod.signature) { const im = new Image(); im.onload = () => { ctx.drawImage(im, 0, 0, r.width, r.height); }; im.src = st.pod.signature; if (ph) ph.hidden = true; }
    let down = false;
    const pt = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    cv.addEventListener('pointerdown', e => { e.preventDefault(); down = true; try { cv.setPointerCapture(e.pointerId); } catch { /* negeren */ } const [x, y] = pt(e); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.01, y + 0.01); ctx.stroke(); if (ph) ph.hidden = true; });
    cv.addEventListener('pointermove', e => { if (!down) return; e.preventDefault(); const [x, y] = pt(e); ctx.lineTo(x, y); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x, y); });
    const end = () => { if (!down) return; down = false; st.pod.signature = cv.toDataURL('image/png'); };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('lostpointercapture', end);
    U.delegate(root, 'click', '[data-pod-clear]', () => { paper(); st.pod.signature = null; if (ph) ph.hidden = false; });
  }
  U.views.driver = {
    module: 'driver',
    render(root) {
      const f = F(), st = drvSt(), acc = f.currentAccount ? f.currentAccount() : null, drivers = f.drivers();
      const own = acc && acc.driverId && drivers.some(d => d.id === acc.driverId) ? acc.driverId : null;
      const drv = own || (st.drv && drivers.some(d => d.id === st.drv) ? st.drv : (drivers[0] || {}).id);
      st.cur = drv;
      const d = drivers.find(x => x.id === drv), orders = f.orders().filter(o => o.driverId === drv);
      const active = orders.filter(o => o.status !== 'delivered'), done = orders.filter(o => o.status === 'delivered').slice(-5).reverse();
      const picker = own ? '' : `<label class="driver-pick"><span>${esc(t('driver.pick'))}</span>${U.select('driver_pick', drivers.map(x => [x.id, x.name]), drv, 'data-testid="driver-pick"')}</label>`;
      const card = o => {
        const step = Math.min(5, Math.max(0, +o.driverStep || 0)), nx = STEPS.find(s => s[0] === step), pod = st.pod && st.pod.id === o.id;
        const dots = [1, 2, 3, 4, 5].map(i => `<li class="${i <= step ? 'done' : i === step + 1 ? 'next' : ''}"><i></i><span>${esc(t('driver.s' + i))}</span></li>`).join('');
        return `<article class="card driver-card" data-testid="driver-order-${esc(o.id)}"><div class="card-body">
          <div class="driver-top"><b class="tid">${esc(o.trackingId)}</b>${U.statusBadge(o.status)}</div>
          <div class="driver-route"><div><small>${esc(t('trips.pickup'))}</small><b>${esc(here(o.pickup))}</b></div><span class="arr">${icon('right')}</span><div><small>${esc(t('trips.dropoff'))}</small><b>${esc(here(o.dropoff))}</b></div></div>
          <div class="driver-meta"><span>${esc(o.client || '')}</span>${o.plannedAt ? `<span>${icon('clock')} ${esc(U.fmtDate(o.plannedAt))} ${esc(String(o.plannedAt).slice(11, 16))}</span>` : ''}${o.tonnage ? `<span>${esc(NL(o.tonnage, 1))} t</span>` : ''}</div>
          <ol class="driver-steps" data-testid="driver-steps-${esc(o.id)}">${dots}</ol>
          ${nx && !pod ? `<button type="button" class="btn btn-primary driver-btn" data-step="${esc(o.id)}" data-to="${nx[1]}" data-testid="driver-step-${esc(o.id)}">${icon(nx[2])}<span>${esc(t('driver.next.' + nx[1]))}</span></button>` : ''}
          ${pod ? podForm(o, st) : ''}</div></article>`;
      };
      root.innerHTML = U.pageHead({ title: t('driver.title'), sub: d ? esc(t('driver.sub', { name: d.name })) : '', actions: picker }) +
        `<div class="driver" data-testid="driver-view">${active.map(card).join('') || `<section class="card"><div class="card-body">${U.empty(t('driver.empty'))}</div></section>`}
        ${done.length ? `<h3 class="small">${esc(t('driver.history'))}</h3>${done.map(o => `<div class="card driver-done" data-testid="driver-done-${esc(o.id)}"><div class="card-body"><div class="driver-top"><b class="tid">${esc(o.trackingId)}</b><span class="badge st-delivered"><i></i>${esc(t('status.delivered'))}</span></div><div class="muted small">${esc(here(o.pickup))} → ${esc(here(o.dropoff))}</div>${o.pod ? `<button type="button" class="btn btn-ghost" data-pod-view="${esc(o.id)}" data-testid="pod-view-${esc(o.id)}">${icon('clipboard')}<span>${esc(t('pod.view'))}</span></button>` : ''}</div></div>`).join('')}` : ''}</div>`;
    },
    after(root) {
      const f = F(), st = drvSt();
      const sel = root.querySelector('[name=driver_pick]');
      if (sel) sel.addEventListener('change', e => { st.drv = e.target.value; st.pod = null; U.refresh(); });
      U.delegate(root, 'click', '[data-step]', el => {
        const id = el.dataset.step, to = +el.dataset.to;
        if (to === 5) { st.pod = { id, receiver: '', note: '', signature: null, photo: null }; U.refresh(); return; }
        try { if (!f.setDriverStep) throw new Error(t('driver.noApi')); f.setDriverStep(id, to); U.toast(t('driver.stepDone', { s: t('driver.s' + to) })); } catch (e) { U.err(e); }
      });
      U.delegate(root, 'click', '[data-pod-view]', el => U.podDialog(f.orders().find(o => o.id === el.dataset.podView)));
      if (!st.pod) return;
      bindCanvas(root, st);
      const rec = root.querySelector('[name=pod_receiver]'), note = root.querySelector('[name=pod_note]'), file = root.querySelector('[name=pod_photo]'), file2 = root.querySelector('[name=pod_photo_file]'), prev = root.querySelector('.pod-photo-prev');
      if (!rec || !note || !file) return;
      rec.addEventListener('input', () => { st.pod.receiver = rec.value; }); note.addEventListener('input', () => { st.pod.note = note.value; });
      const take = async fl => { if (!fl) return; try { st.pod.photo = await shrink(fl); prev.src = st.pod.photo; prev.hidden = false; } catch (e) { U.err(e); } };
      file.addEventListener('change', () => take(file.files && file.files[0]));
      if (file2) file2.addEventListener('change', () => take(file2.files && file2.files[0]));
      U.delegate(root, 'click', '[data-pod-cancel]', () => { st.pod = null; U.refresh(); });
      U.delegate(root, 'click', '[data-pod-save]', () => {
        const p = st.pod;
        if (!p.receiver.trim()) return U.toast(t('pod.needReceiver'), 'error');
        if (!p.signature && !p.photo) return U.toast(t('pod.needSign'), 'error');
        try {
          if (!f.savePod) throw new Error(t('driver.noApi'));
          f.savePod(p.id, { signature: p.signature, photo: p.photo, receiver: p.receiver.trim(), note: p.note.trim(), time: new Date().toISOString() });
          const o = f.orders().find(x => x.id === p.id); if (o && o.driverStep !== 5 && f.setDriverStep) f.setDriverStep(p.id, 5);
          st.pod = null; U.toast(t('pod.saved'));
        } catch (e) { U.err(e); }
      });
    }
  };
})(window.FBFUI);
