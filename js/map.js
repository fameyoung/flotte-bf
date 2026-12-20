/* v3.5 — Kaart-en-UI-Sonnet: window.FBFMap — echte open-source kaart (Leaflet 1.9.4 + OSM / CARTO Dark Matter / Esri Satelliet),
   dynamisch geladen met SRI; zonder netwerk valt alles terug op de SVG-schets (U.bfMap) met een subtiele melding.
   API: FBFMap.create(el,{center,zoom,layer,onClick,viewKey,onAction}) -> handle met
   .setMarkers([...]) .setRoutes([...]) .setGeofences([...]) .fitTo(points|'markers'|'all'|'bf',opts) .focus(lat,lon,zoom) .setLayer(id) .destroy()
   Marker: {id,lat,lon,kind:'vehicle'|'pin'|'dot'|'truck',label,color,heading,popup,title,selected,onClick}
   Route: {id,points:[[lat,lon],...] | from:[lat,lon],to:[lat,lon], color,weight,dashed,opacity}
   Geofence: {id,lat,lon,radius(m),color,name,draft,onClick} */
(function () {
  'use strict';
  const VER = '1.9.4';
  const SRI = { css: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=', js: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=' };
  const CDNS = [
    f => `https://unpkg.com/leaflet@${VER}/dist/${f}`,
    f => `https://cdn.jsdelivr.net/npm/leaflet@${VER}/dist/${f}`,
    f => `https://cdnjs.cloudflare.com/ajax/libs/leaflet/${VER}/${f}`
  ];
  const BF = { center: [12.3, -1.7], bounds: [[9.3, -5.7], [15.2, 2.5]] };
  const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
  const LAYERS = {
    dark: {
      key: 'dark',
      label: 'map.layerDark',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      opts: { maxZoom: 16, attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ' },
      overlay: {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        opts: { maxZoom: 16, pane: 'fbfLabels' }
      }
    },
    osm: {
      key: 'osm',
      label: 'map.layerOsm',
      url: 'https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png',
      opts: { subdomains: 'abc', maxZoom: 19, attribution: OSM_ATTR },
      fallbackUrl: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      fallbackOpts: { maxZoom: 18, attribution: 'Tiles &copy; Esri &mdash; Source: Esri, HERE, Garmin, OSM' }
    },
    satellite: {
      key: 'satellite',
      label: 'map.layerSat',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      opts: { maxZoom: 18, attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community' },
      overlay: {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        opts: { maxZoom: 18, pane: 'fbfLabels' }
      }
    }
  };
  const FBFMap = window.FBFMap = window.FBFMap || {};
  const t = (k, v) => (window.FBFUI && window.FBFUI.t ? window.FBFUI.t(k, v) : k);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const settings = () => { try { return window.FBF?.getSettings?.() || {}; } catch { return {}; } };
  const theme = () => document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';

  /* ---------- Leaflet loader (SRI, 3 CDN's, geen herhaalpogingen binnen 60 s na falen) ---------- */
  let loading = null, failedAt = 0;
  const addAsset = (kind, url) => new Promise((resolve, reject) => {
    const el = document.createElement(kind === 'css' ? 'link' : 'script');
    if (kind === 'css') { el.rel = 'stylesheet'; el.href = url; } else { el.src = url; el.async = true; }
    el.integrity = SRI[kind]; el.crossOrigin = 'anonymous'; el.dataset.fbfLeaflet = kind;
    const timer = setTimeout(() => { el.remove(); reject(new Error('timeout')); }, 9000);
    el.onload = () => { clearTimeout(timer); resolve(el); };
    el.onerror = () => { clearTimeout(timer); el.remove(); reject(new Error('load')); };
    document.head.appendChild(el);
  });
  /* Leaflet leest _leaflet_pos binnen een gesloten functie. Die is niet te patchen
     via L.DomUtil, dus de officiële build wordt na de SRI-check één guard gegeven. */
  const loadPatchedJs = async url => {
    const res = await fetch(url, { integrity: SRI.js, credentials: 'omit' });
    if (!res.ok) throw new Error('load');
    const raw = await res.text();
    const code = raw.replace(/return ([A-Za-z_$][\w$]*)\._leaflet_pos\|\|new/g, 'return $1&&$1._leaflet_pos||new');
    if (code === raw || !window.crypto) throw new Error('pattern');
    await new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.dataset.fbfLeaflet = 'js';
      el.onload = () => resolve();
      el.onerror = () => reject(new Error('eval'));
      el.text = code;
      document.head.appendChild(el);
      if (window.L && window.L.map) resolve();
    });
  };
  FBFMap.load = function () {
    if (window.L && window.L.map) return Promise.resolve(hardenLeaflet(window.L));
    if (loading) return loading;
    if (navigator.onLine === false || Date.now() - failedAt < 60000) return Promise.reject(new Error('offline'));
    loading = (async () => {
      for (const cdn of CDNS) {
        try {
          if (!document.querySelector('link[data-fbf-leaflet="css"]')) await addAsset('css', cdn('leaflet.css'));
          if (!(window.L && window.L.map)) await loadPatchedJs(cdn('leaflet.js'));
          if (window.L && window.L.map) return hardenLeaflet(window.L);
        } catch { /* volgende CDN */ }
      }
      throw new Error('cdn');
    })();
    loading.catch(() => { failedAt = Date.now(); loading = null; });
    return loading;
  };
  FBFMap.ready = () => !!(window.L && window.L.map);
  /* Leaflet leest _leaflet_pos op een icoon/pane dat al weg is als een geofence- of kaartweergave
     tijdens een zoom vernietigd wordt. Null-guards houden die race stil. */
  function hardenLeaflet(L) {
    if (!L || L.__fbfHardened) return L;
    L.__fbfHardened = true;
    const Point = L.Point;
    const blank = () => new Point(0, 0);
    const getP = L.DomUtil.getPosition;
    L.DomUtil.getPosition = function (el) {
      if (!el) return blank();
      try { return getP.call(L.DomUtil, el) || blank(); } catch { return blank(); }
    };
    const setP = L.DomUtil.setPosition;
    L.DomUtil.setPosition = function (el, point) {
      if (!el || !point) return el;
      try { return setP.call(L.DomUtil, el, point); } catch { return el; }
    };
    const marker = L.Marker && L.Marker.prototype;
    if (marker && marker._setPos) {
      const setPos = marker._setPos;
      marker._setPos = function (pos) {
        if (!this._icon || !this._map || !this._map._mapPane) return;
        try { return setPos.call(this, pos); } catch { /* kaart net weg */ }
      };
    }
    if (marker && marker._animateZoom) {
      const anim = marker._animateZoom;
      marker._animateZoom = function (opt) {
        if (!this._icon || !this._map || !this._map._mapPane) return;
        try { return anim.call(this, opt); } catch { /* zoom na destroy */ }
      };
    }
    for (const C of [L.Popup, L.Tooltip]) {
      if (!C || !C.prototype._animateZoom) continue;
      const anim = C.prototype._animateZoom;
      C.prototype._animateZoom = function (e) {
        if (!this._container || !this._map || !this._map._mapPane) return;
        try { return anim.call(this, e); } catch { /* overlay na destroy */ }
      };
    }
    if (L.Renderer && L.Renderer.prototype._updateTransform) {
      const ut = L.Renderer.prototype._updateTransform;
      L.Renderer.prototype._updateTransform = function (center, zoom) {
        if (!this._container || !this._map) return;
        try { return ut.call(this, center, zoom); } catch { /* renderer na clearLayers */ }
      };
    }
    return L;
  }
  FBFMap.harden = hardenLeaflet;

  /* ---------- laagkeuze ---------- */
  const OVR = 'flottebf.maplayer';
  FBFMap.layers = ['dark', 'osm', 'satellite'];
  FBFMap.defaultLayer = function (want) {
    const s = settings(), base = s.mapLayer || 'auto';
    let m = want || null;
    if (!m) {
      try { const o = JSON.parse(localStorage.getItem(OVR) || 'null'); if (o && o.base === base && (LAYERS[o.layer] || o.layer === 'google')) m = o.layer; } catch { /* negeren */ }
    }
    m = m || base;
    if (m === 'auto' || !(LAYERS[m] || m === 'google')) m = theme() === 'light' ? 'osm' : 'dark';
    if (m === 'google' && !s.googleMapsKey) m = 'osm';
    return m;
  };
  const rememberLayer = layer => { try { localStorage.setItem(OVR, JSON.stringify({ base: settings().mapLayer || 'auto', layer })); } catch { /* negeren */ } };

  /* ---------- weergave onthouden per viewKey ---------- */
  const VIEWS = {};
  FBFMap.views = VIEWS;
  const registry = new Set();

  /* ---------- markers ---------- */
  const ARROW = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="11" class="fbfm-halo"/><path d="M12 3.5 18 19l-6-3.2L6 19z" class="fbfm-arrowp"/></svg>';
  const TRUCK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>';
  function iconFor(L, m) {
    const c = esc(m.color || '#3b82f6'), kind = m.kind || 'pin';
    if (kind === 'vehicle') return L.divIcon({ className: 'bf-veh fbfm-m' + (m.selected ? ' sel' : ''), iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -14], html: `<div class="fbfm-veh" style="--c:${c}"><span class="fbfm-arrow" style="transform:rotate(${Number(m.heading || 0).toFixed(0)}deg)">${ARROW}</span><span class="fbfm-lab">${esc(m.label || '')}</span></div>` });
    if (kind === 'truck') return L.divIcon({ className: 'bf-truck fbfm-m', iconSize: [34, 34], iconAnchor: [17, 17], popupAnchor: [0, -16], html: `<div class="fbfm-truck" style="--c:${c}">${TRUCK}</div>` });
    if (kind === 'dot') return L.divIcon({ className: 'bf-dot fbfm-m', iconSize: [14, 14], iconAnchor: [7, 7], popupAnchor: [0, -8], html: `<div class="fbfm-dot" style="--c:${c}"></div>` });
    if (kind === 'depot' || kind === 'workshop') return L.divIcon({ className: 'bf-depot fbfm-m', iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -16], html: `<div class="fbfm-depot" style="--c:${c}"><span class="fbfm-mark">${kind === 'workshop' ? 'W' : 'B'}</span><span class="fbfm-lab">${esc(m.label || '')}</span></div>` });
    return L.divIcon({ className: 'bf-pin fbfm-m', iconSize: [26, 26], iconAnchor: [13, 13], popupAnchor: [0, -13], html: `<div class="fbfm-pin" style="--c:${c}">${esc(m.label || '')}</div>` });
  }

  /* ---------- handle ---------- */
  FBFMap.create = function (el, o) {
    o = o || {};
    if (!el) return null;
    registry.forEach(h => { if (!h.el.isConnected) h.destroy(); });
    const h = {
      el, opts: o, mode: 'loading', map: null, layerId: null, restored: false, destroyed: false,
      data: { markers: [], routes: [], geofences: [] }, mk: new Map(), tile: null, tileOk: 0, tileErr: 0, readyFns: [], _ro: null
    };
    registry.add(h); FBFMap.last = h;
    el.classList.add('fbf-map');
    el.innerHTML = '';
    el.dataset.fbfMode = 'loading';
    const note = text => {
      let n = el.querySelector(':scope > .fbf-map-note');
      if (!text) { if (n) n.remove(); return; }
      if (!n) { n = document.createElement('div'); n.className = 'fbf-map-note'; n.setAttribute('role', 'status'); n.dataset.testid = 'map-note'; el.appendChild(n); }
      n.textContent = text;
    };
    h.note = note;
    note(t('map.loading'));

    /* --- SVG-terugval --- */
    function renderSvg() {
      const U = window.FBFUI;
      if (h.destroyed || !U || !U.bfMap) return;
      const vehicles = [], pins = [], routes = [];
      h.data.markers.forEach(m => {
        if (m.kind === 'vehicle') vehicles.push({ id: m.id, lat: m.lat, lon: m.lon, heading: m.heading, color: m.color || '#3b82f6', label: m.label });
        else pins.push({ lat: m.lat, lon: m.lon, label: String(m.label || '').slice(0, 2), color: m.color });
      });
      h.data.routes.forEach(r => {
        const pts = r.points || (r.from && r.to ? [r.from, r.to] : []);
        for (let i = 1; i < pts.length; i++) routes.push({ from: pts[i - 1], to: pts[i], color: r.color });
      });
      let svg = U.bfMap({ vehicles, pins, routes, cls: 'fallback' });
      const k = U.MAPW / ((2.7 + 5.8) * 0.976);
      const circles = h.data.geofences.map(g => { const p = U.proj(g.lat, g.lon); return `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${Math.max(5, g.radius / 111320 * k).toFixed(1)}" class="bf-geofence"${g.color ? ` style="stroke:${esc(g.color)};fill:${esc(g.color)}"` : ''}><title>${esc(g.name || '')}</title></circle>`; }).join('');
      svg = svg.replace(/<text[^>]*class="bf-scale"/, m => circles + m);
      const keepNote = el.querySelector(':scope > .fbf-map-note');
      el.innerHTML = svg;
      el.querySelectorAll('.bf-veh').forEach(g => { g.style.cursor = 'pointer'; });
      if (keepNote) el.appendChild(keepNote);
    }
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-map-act]');
      if (b && o.onAction) { o.onAction(b.dataset.mapAct, b.dataset.mapId, b); return; }
      if (h.mode !== 'svg') return;
      const g = e.target.closest('[data-veh]');
      const old = el.querySelector(':scope > .fbfm-fbpop'); if (old) old.remove();
      if (!g) return;
      const spec = h.data.markers.find(m => String(m.id) === g.dataset.veh);
      if (!spec) return;
      if (spec.onClick) spec.onClick(spec);
      if (spec.popup) { const d = document.createElement('div'); d.className = 'fbfm-fbpop'; d.innerHTML = spec.popup + '<button type="button" class="fbfm-fbclose" aria-label="×">×</button>'; el.appendChild(d); d.querySelector('.fbfm-fbclose').onclick = () => d.remove(); }
    });

    /* --- Leaflet --- */
    let L = null, gMarkers, gRoutes, gGeo;
    const fire = () => { h.readyFns.splice(0).forEach(fn => { try { fn(h); } catch (e) { console.warn(e); } }); };
    function syncPicker() {
      el.querySelectorAll('.fbf-layers button').forEach(b => { const on = b.dataset.layer === h.layerId; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    }
    function addBase(id) {
      if (!h.map) return;
      const def = LAYERS[id] || LAYERS.osm;
      if (h.tile) h.map.removeLayer(h.tile);
      if (h.tile2) { h.map.removeLayer(h.tile2); h.tile2 = null; }
      h.tileOk = 0; h.tileErr = 0; h._fbUsed = false;
      const tl = L.tileLayer(def.url, Object.assign({ keepBuffer: 2 }, def.opts, {}));
      if (def.overlay) h.tile2 = L.tileLayer(def.overlay.url, Object.assign({ keepBuffer: 2 }, def.overlay.opts)).addTo(h.map);
      tl.on('tileload', () => { h.tileOk++; if (h.tileOk === 1) note(''); });
      tl.on('tileerror', () => {
        h.tileErr++;
        if (def.fallbackUrl && !h._fbUsed && h.tileOk === 0 && h.tileErr >= 3) {
          h._fbUsed = true;
          if (h.tile) h.map.removeLayer(h.tile);
          const fb = L.tileLayer(def.fallbackUrl, Object.assign({ keepBuffer: 2 }, def.fallbackOpts || {}));
          fb.on('tileload', () => { h.tileOk++; if (h.tileOk === 1) note(''); });
          fb.addTo(h.map); fb.bringToBack();
          h.tile = fb;
        }
      });
      tl.addTo(h.map); tl.bringToBack();
      h.tile = tl; h.layerId = def.key;
      el.dataset.mapLayer = def.key;
      el.classList.toggle('is-sat', def.key === 'satellite');
      el.classList.toggle('is-dark-tiles', def.key === 'dark');
      clearTimeout(h._tileTimer);
      h._tileTimer = setTimeout(() => { if (!h.destroyed && h.tileOk === 0 && h.tileErr > 0) note(t('map.tilesFail')); }, 7000);
      syncPicker();
    }
    async function addGoogle(key) {
      try {
        const r = await fetch('https://tile.googleapis.com/v1/createSession?key=' + encodeURIComponent(key), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mapType: 'roadmap', language: 'nl', region: 'BF' }) });
        if (!r.ok) throw new Error('google');
        const j = await r.json();
        if (h.destroyed || !h.map) return;
        if (h.tile) h.map.removeLayer(h.tile);
        if (h.tile2) { h.map.removeLayer(h.tile2); h.tile2 = null; }
        h.tile = L.tileLayer(`https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=${j.session}&key=${encodeURIComponent(key)}`, { maxZoom: 20, attribution: '&copy; Google' }).addTo(h.map);
        h.layerId = 'google'; el.dataset.mapLayer = 'google'; syncPicker();
      } catch { note(t('map.googleFail')); if (!h.destroyed) addBase('osm'); }
    }
    h.setLayer = function (id, remember) {
      if (!h.map) { o.layer = id; return; }
      if (id === 'google' && settings().googleMapsKey) { addBase('osm'); addGoogle(settings().googleMapsKey); h.layerId = 'google'; syncPicker(); }
      else addBase(LAYERS[id] ? id : FBFMap.defaultLayer());
      if (remember) rememberLayer(id);
    };
    function picker() {
      const C = L.Control.extend({
        options: { position: 'topright' },
        onAdd() {
          const d = L.DomUtil.create('div', 'fbf-layers leaflet-bar');
          d.setAttribute('role', 'group'); d.setAttribute('aria-label', t('map.layers'));
          const ids = ['dark', 'osm', 'satellite'].concat(settings().googleMapsKey ? ['google'] : []);
          d.innerHTML = ids.map(id => `<button type="button" data-layer="${id}" data-testid="map-layer-${id}" aria-pressed="false">${esc(id === 'google' ? 'Google' : t(LAYERS[id].label))}</button>`).join('');
          L.DomEvent.disableClickPropagation(d); L.DomEvent.disableScrollPropagation(d);
          d.addEventListener('click', e => { const b = e.target.closest('button[data-layer]'); if (b) h.setLayer(b.dataset.layer, true); });
          return d;
        }
      });
      new C().addTo(h.map);
    }
    function alive() {
      return !h.destroyed && !!h.map && !!h.map._mapPane && el.isConnected;
    }
    function init() {
      if (h.destroyed || !el.isConnected) return;
      hardenLeaflet(L);
      el.innerHTML = '';
      const saved = o.viewKey && VIEWS[o.viewKey];
      const map = L.map(el, { zoomControl: true, attributionControl: true, minZoom: 3, maxZoom: 18, zoomSnap: 0.5, worldCopyJump: false });
      map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
      h.map = map; h.L = L; h.mode = 'leaflet'; el.dataset.fbfMode = 'leaflet';
      if (saved && o.restoreView !== false) { map.setView(saved.c, saved.z, { animate: false }); h.restored = true; }
      else if (o.center) map.setView(o.center, o.zoom || 7, { animate: false });
      else map.fitBounds(BF.bounds, { animate: false });
      map.createPane('fbfLabels').style.zIndex = 250; map.getPane('fbfLabels').style.pointerEvents = 'none';
      gGeo = L.layerGroup().addTo(map); gRoutes = L.layerGroup().addTo(map); gMarkers = L.layerGroup().addTo(map);
      picker();
      h.setLayer(FBFMap.defaultLayer(o.layer));
      map.on('click', e => { if (o.onClick) o.onClick({ lat: e.latlng.lat, lon: e.latlng.lng, originalEvent: e.originalEvent }); });
      if (o.viewKey) map.on('moveend', () => { const c = map.getCenter(); VIEWS[o.viewKey] = { c: [c.lat, c.lng], z: map.getZoom() }; });
      if (window.ResizeObserver) {
        h._ro = new ResizeObserver(() => { if (alive()) { try { h.map.invalidateSize({ animate: false }); } catch { /* negeren */ } } });
        h._ro.observe(el);
      }
      syncMarkers(); syncRoutes(); syncGeo();
      requestAnimationFrame(() => { if (alive()) { try { h.map.invalidateSize({ animate: false }); } catch { /* negeren */ } } });
      fire();
    }
    function fail() {
      if (h.destroyed) return;
      h.mode = 'svg'; el.dataset.fbfMode = 'svg';
      el.innerHTML = '';
      note(t('map.offline'));
      renderSvg();
      fire();
    }
    function syncMarkers() {
      if (!alive() || !gMarkers) return;
      try {
        const seen = new Set();
        h.data.markers.forEach((m, i) => {
          if (!Number.isFinite(+m.lat) || !Number.isFinite(+m.lon)) return;
          const key = m.id != null ? String(m.id) : 'm' + i; seen.add(key);
          const sig = [m.kind, m.color, m.label, m.selected ? 1 : 0].join('|');
          let rec = h.mk.get(key);
          if (rec && rec.sig !== sig) { try { gMarkers.removeLayer(rec.lm); } catch { /* negeren */ } rec = null; h.mk.delete(key); }
          if (!rec) {
            const lm = L.marker([m.lat, m.lon], { icon: iconFor(L, m), keyboard: true, title: m.title || m.label || '', zIndexOffset: m.kind === 'vehicle' ? 1000 : m.kind === 'truck' ? 1500 : 500 }).addTo(gMarkers);
            rec = { lm, sig, popup: null, spec: m };
            lm.on('click', () => { if (rec.spec.onClick) rec.spec.onClick(rec.spec); });
            h.mk.set(key, rec);
          }
          rec.spec = m;
          if (rec.lm._map) rec.lm.setLatLng([m.lat, m.lon]);
          const node = rec.lm.getElement();
          if (node) { const a = node.querySelector('.fbfm-arrow'); if (a) a.style.transform = `rotate(${Number(m.heading || 0).toFixed(0)}deg)`; }
          if (m.popup && rec.popup !== m.popup && rec.lm._map) {
            if (rec.lm.getPopup()) rec.lm.setPopupContent(m.popup); else rec.lm.bindPopup(m.popup, { className: 'fbfm-popup', maxWidth: 270, minWidth: 190, autoPanPaddingTopLeft: [20, 56], autoPanPaddingBottomRight: [20, 24] });
            rec.popup = m.popup;
          } else if (!m.popup && rec.popup && rec.lm._map) { rec.lm.unbindPopup(); rec.popup = null; }
        });
        h.mk.forEach((rec, key) => { if (!seen.has(key)) { try { gMarkers.removeLayer(rec.lm); } catch { /* negeren */ } h.mk.delete(key); } });
      } catch { /* marker-update op een kaart die net weg is */ }
    }
    function syncRoutes() {
      if (!alive() || !gRoutes) return;
      try {
        gRoutes.clearLayers();
        h.data.routes.forEach(r => {
          const pts = r.points || (r.from && r.to ? [r.from, r.to] : []);
          if (pts.length < 2) return;
          L.polyline(pts, { color: r.color || '#3b82f6', weight: r.weight || 4, opacity: r.opacity ?? 0.85, dashArray: r.dashed ? '8 8' : null, lineJoin: 'round', className: 'fbfm-route' }).addTo(gRoutes);
        });
      } catch { /* route op vernietigde kaart */ }
    }
    function syncGeo() {
      if (!alive() || !gGeo) return;
      try {
        gGeo.clearLayers();
        h.data.geofences.forEach(g => {
          if (!Number.isFinite(+g.lat) || !Number.isFinite(+g.lon)) return;
          const c = g.color || '#f59e0b';
          const ci = L.circle([g.lat, g.lon], { radius: g.radius || 500, color: c, weight: 2, fillColor: c, fillOpacity: g.draft ? 0.08 : 0.16, dashArray: g.draft ? '6 6' : null, className: 'fbfm-geo' }).addTo(gGeo);
          if (g.name) ci.bindTooltip(esc(g.name), { direction: 'top', className: 'fbfm-geotip', sticky: true });
          if (g.onClick) ci.on('click', ev => { L.DomEvent.stopPropagation(ev); g.onClick(g); });
        });
      } catch { /* geofence op vernietigde kaart */ }
    }
    h.setMarkers = list => { h.data.markers = list || []; if (h.mode === 'leaflet') syncMarkers(); else if (h.mode === 'svg') renderSvg(); return h; };
    h.setRoutes = list => { h.data.routes = list || []; if (h.mode === 'leaflet') syncRoutes(); else if (h.mode === 'svg') renderSvg(); return h; };
    h.setGeofences = list => { h.data.geofences = list || []; if (h.mode === 'leaflet') syncGeo(); else if (h.mode === 'svg') renderSvg(); return h; };
    const later = go => { if (h.mode === 'leaflet') go(); else if (h.mode === 'loading') h.readyFns.push(go); return h; };
    h.fitTo = function (spec, fo) {
      fo = fo || {};
      return later(() => {
        if (!h.map) return;
        let pts = [];
        if (spec === 'bf' || !spec) { h.map.fitBounds(BF.bounds, { animate: false, padding: [8, 8] }); return; }
        if (spec === 'markers') pts = h.data.markers.map(m => [m.lat, m.lon]);
        else if (spec === 'all') pts = h.data.markers.map(m => [m.lat, m.lon]).concat(h.data.routes.flatMap(r => r.points || [r.from, r.to].filter(Boolean)));
        else pts = spec;
        pts = pts.filter(p => p && Number.isFinite(+p[0]) && Number.isFinite(+p[1]));
        if (!pts.length) return;
        if (pts.length === 1) { h.map.setView(pts[0], fo.maxZoom || 11, { animate: false }); return; }
        h.map.fitBounds(L.latLngBounds(pts), { animate: fo.animate === true, padding: fo.padding || [30, 30], maxZoom: fo.maxZoom || 12 });
      });
    };
    h.focus = (lat, lon, zoom) => later(() => { if (h.map) h.map.setView([lat, lon], zoom || 11, { animate: true }); });
    h.openPopup = id => { const rec = h.mk.get(String(id)); if (alive() && rec && rec.lm._map && rec.lm.getPopup()) { try { rec.lm.openPopup(); } catch { /* popup na destroy */ } } return h; };
    h.invalidate = () => { if (alive()) { try { h.map.invalidateSize({ animate: false }); } catch { /* negeren */ } } return h; };
    h.onReady = fn => { if (h.mode === 'loading') h.readyFns.push(fn); else fn(h); return h; };
    h.alive = () => !h.destroyed && el.isConnected;
    h.destroy = function () {
      if (h.destroyed) return;
      h.destroyed = true; registry.delete(h);
      clearTimeout(h._tileTimer);
      try { if (h._ro) h._ro.disconnect(); } catch { /* negeren */ }
      try {
        if (h.map) {
          try { h.map.stop(); } catch { /* negeren */ }
          try { h.map.closePopup(); } catch { /* negeren */ }
          try { h.map.off(); } catch { /* negeren */ }
          h.map.remove();
        }
      } catch { /* negeren */ }
      h.map = null; h.mk.clear(); gMarkers = null; gRoutes = null; gGeo = null;
    };
    if (FBFMap.ready()) { L = hardenLeaflet(window.L); init(); }
    else FBFMap.load().then(l => { L = l; init(); }, fail);
    return h;
  };
  FBFMap.BF = BF;
})();
