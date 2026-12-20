/* Offline-first sync. De app blijft op localStorage werken; met server-URL en token gaat de vloot live mee. */
(function () {
  'use strict';
  const KEYS = ['vehicles', 'categories', 'fillups', 'expenses', 'recurring', 'drivers', 'customers', 'locations', 'tariffs', 'issues', 'accounts', 'orders', 'geofences', 'invoices', 'bugs', 'ideas', 'geofenceEvents'];
  const stamp = () => new Date().toISOString();
  function byId(list) {
    const m = new Map();
    (list || []).forEach(row => { if (row && row.id != null) m.set(String(row.id), row); });
    return m;
  }
  function mergePreferLocal(local, remote) {
    const out = JSON.parse(JSON.stringify(remote || {}));
    const L = local || {};
    for (const key of KEYS) {
      const loc = byId(L[key]);
      const rem = byId(out[key]);
      rem.forEach((row, id) => { if (!loc.has(id)) loc.set(id, row); });
      out[key] = [...loc.values()];
    }
    out.settings = { ...(out.settings || {}), ...(L.settings || {}) };
    if (L.settings) {
      out.settings.lang = L.settings.lang;
      out.settings.theme = L.settings.theme;
      out.settings.sidebarCollapsed = L.settings.sidebarCollapsed;
    }
    out.modules = L.modules || out.modules;
    out.widgets = L.widgets || out.widgets;
    out.currentAccountId = L.currentAccountId || out.currentAccountId;
    out.flow = L.flow || out.flow;
    out.syncStamp = stamp();
    return out;
  }
  function vault() { try { return JSON.parse(localStorage.getItem('flottebf.pins') || '{}'); } catch { return {}; } }
  function restorePins(doc) {
    const box = vault();
    (doc.accounts || []).forEach(a => { if (!/^\d{4}$/.test(String(a.pin || ''))) a.pin = box[a.id] || '0000'; });
    return doc;
  }
  function stripPins(doc) {
    const copy = JSON.parse(JSON.stringify(doc));
    (copy.accounts || []).forEach(a => { a.pin = ''; });
    return copy;
  }
  const meta = () => { try { return JSON.parse(localStorage.getItem('flottebf.syncmeta') || 'null') || {}; } catch { return {}; } };
  const saveMeta = (p) => localStorage.setItem('flottebf.syncmeta', JSON.stringify({ ...meta(), ...p }));
  let timer = null, pulling = false, applying = false, status = 'offline';
  function auth() { return window.FBFAuth ? FBFAuth.cfg() : {}; }
  function isDemoSession() {
    try { if (localStorage.getItem('flottebf.demo') === '1') return true; } catch { /* negeren */ }
    return String(auth().username || '').toLowerCase() === 'demo@flottebf.bf';
  }
  // Chauffeur en kijker mogen de vloot alleen lezen: de server weigert hun PUT.
  const READ_ONLY = ['driver', 'viewer'];
  function readOnly() {
    try { const me = window.FBF && FBF.currentAccount(); return !!me && READ_ONLY.includes(me.role); } catch { return false; }
  }
  // Instellingen die bij dit apparaat horen en niet door de gedeelde vloot worden overschreven.
  const DEVICE_SETTINGS = ['lang', 'theme', 'sidebarCollapsed'];
  function keepDeviceSettings(doc, local) {
    const mine = {};
    for (const k of DEVICE_SETTINGS) if (local.settings && local.settings[k] !== undefined) mine[k] = local.settings[k];
    if (Object.keys(mine).length) doc.settings = { ...(doc.settings || {}), ...mine };
  }
  function headers() {
    const c = auth();
    return { 'Content-Type': 'application/json', ...(c.token ? { Authorization: 'Bearer ' + c.token } : {}) };
  }
  // Het account waarmee hier is ingelogd mag niet verdwijnen als de gedeelde lijst het nog niet kent:
  // anders valt de app terug op het eerste beheerdersaccount. Geeft het id terug dat nu "ik" is.
  function keepMe(doc, local) {
    const me = (local.accounts || []).find(a => a.id === local.currentAccountId);
    if (!me) return local.currentAccountId;
    const known = window.FBFAuth && FBFAuth.sameAccount(doc.accounts || [], me);
    if (known) return known.id;
    doc.accounts = [...(doc.accounts || []), me];
    return me.id;
  }
  // Rijen die iemand hier zelf maakte: niet op de server en niet uit de voorbeeldgegevens.
  function ownRows(local, remote) {
    const seed = window.FBF_SEED();
    const out = {};
    for (const key of KEYS) {
      if (key === 'accounts' || key === 'geofenceEvents') continue;
      const skip = new Set([...(seed[key] || []), ...(remote[key] || [])].map(r => String(r.id)));
      const rows = (local[key] || []).filter(r => r && r.id != null && !skip.has(String(r.id)));
      if (rows.length) out[key] = rows;
    }
    return out;
  }
  // Wat van de server komt, mag niet meteen weer als wijziging worden teruggestuurd.
  function apply(doc) {
    applying = true;
    try { return window.FBF.importJSON(JSON.stringify(doc)); }
    finally { applying = false; }
  }
  function barHtml() {
    if (navigator.onLine !== false && status !== 'offline') return '';
    return '<span class="offline-pip" data-testid="offline-pip" role="status" aria-label="offline" title="offline"></span>';
  }
  async function push() {
    if (isDemoSession()) return { ok: false, skipped: true, demo: true };
    const F = window.FBF, c = auth();
    if (!F || !c.serverUrl || !c.token) return { ok: false, skipped: true };
    if (readOnly()) { saveMeta({ dirty: false }); return { ok: false, skipped: true, readOnly: true }; }
    // Een apparaat dat nog nooit heeft opgehaald, heeft alleen voorbeeldgegevens: eerst ophalen, nooit samenvoegen.
    if (!meta().at) {
      const first = await pull();
      if (!(first.ok && first.empty)) return first;
    }
    status = 'busy';
    const base = c.serverUrl.replace(/\/$/, '');
    const body = { baseRev: meta().rev || 0, doc: stripPins(JSON.parse(F.exportJSON())) };
    const res = await fetch(base + '/api/sync/state', { method: 'PUT', headers: headers(), body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (res.status === 409 && data.doc) {
      const local = JSON.parse(F.exportJSON());
      const merged = restorePins(mergePreferLocal(local, data.doc));
      merged.currentAccountId = local.currentAccountId || merged.currentAccountId;
      if (local.settings && local.settings.lang) merged.settings = { ...(merged.settings || {}), lang: local.settings.lang };
      const again = await fetch(base + '/api/sync/state', { method: 'PUT', headers: headers(), body: JSON.stringify({ baseRev: data.rev, doc: stripPins(merged) }) });
      const data2 = await again.json().catch(() => ({}));
      if (!again.ok) throw new Error(data2.error || 'conflict');
      apply(restorePins({ ...merged, ...data2.doc, accounts: merged.accounts, currentAccountId: local.currentAccountId || merged.currentAccountId }));
      saveMeta({ rev: data2.rev, at: stamp(), dirty: false });
      status = 'ok';
      return { ok: true, rev: data2.rev, merged: true };
    }
    if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
    saveMeta({ rev: data.rev, at: stamp(), dirty: false });
    status = 'ok';
    return { ok: true, rev: data.rev };
  }
  async function pull() {
    if (isDemoSession()) return { ok: false, skipped: true, demo: true };
    const F = window.FBF, c = auth();
    if (!F || !c.serverUrl || !c.token || pulling) return { ok: false, skipped: true };
    const firstTime = !meta().at;
    if (meta().dirty && !firstTime && !readOnly()) return push();
    pulling = true; status = 'busy';
    try {
      const res = await fetch(c.serverUrl.replace(/\/$/, '') + '/api/sync/state', { headers: headers() });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) { status = 'err'; return { ok: false, error: 'auth' }; }
      if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
      if (!data.doc) { status = 'ok'; saveMeta({ rev: data.rev || 0, at: stamp() }); return { ok: true, empty: true }; }
      let carried = false;
      if ((data.rev || 0) !== (meta().rev || 0)) {
        const local = JSON.parse(F.exportJSON());
        const doc = restorePins(data.doc);
        const localId = keepMe(doc, local);
        if (firstTime) { try { localStorage.setItem('flottebf.voorsync', JSON.stringify(local)); } catch { /* opslag vol */ } }
        if (localId) doc.currentAccountId = localId;
        keepDeviceSettings(doc, local);
        const me = (doc.accounts || []).find(a => a.id === localId);
        const own = firstTime && me && me.role === 'admin' ? ownRows(local, doc) : {};
        if (Object.keys(own).length) {
          const plus = { ...doc };
          for (const key of Object.keys(own)) plus[key] = [...(doc[key] || []), ...own[key]];
          carried = apply(plus).ok;
        }
        if (!carried) {
          const r = apply(doc);
          if (!r.ok) throw new Error(r.error || 'import');
        }
      }
      saveMeta({ rev: data.rev || 0, at: stamp(), dirty: carried });
      status = 'ok';
      if (carried) return await push();
      return { ok: true, rev: data.rev };
    } finally { pulling = false; }
  }
  function schedule() {
    if (isDemoSession()) return;
    saveMeta({ dirty: true });
    status = navigator.onLine === false ? 'offline' : 'idle';
    clearTimeout(timer);
    timer = setTimeout(() => { push().catch(e => { status = 'err'; saveMeta({ error: String(e.message || e) }); }); }, 700);
  }
  function start() {
    const F = window.FBF;
    if (!F || start.done) { start.done = true; return; }
    start.done = true;
    F.subscribe((_s, kind) => { if (kind === 'gps' || applying) return; schedule(); });
    window.addEventListener('online', () => pull().catch(() => { status = 'err'; }));
    setInterval(() => { if (auth().token) pull().catch(() => { status = 'err'; }); }, 12000);
    if (auth().token) pull().catch(() => { status = 'offline'; });
  }
  window.FBFSync = { start, push, pull, barHtml, mergePreferLocal, stripPins, restorePins, isDemoSession, status: () => status, meta };
})();
