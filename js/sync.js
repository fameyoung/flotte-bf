/* Offline-first sync. De app blijft op localStorage werken; met server-URL en token gaat de vloot live mee. */
(function () {
  'use strict';
  const KEYS = ['vehicles', 'categories', 'fillups', 'expenses', 'recurring', 'drivers', 'customers', 'locations', 'tariffs', 'issues', 'accounts', 'orders', 'geofences', 'invoices', 'bugs', 'ideas', 'geofenceEvents', 'trash', 'trashGone'];
  const stamp = () => new Date().toISOString();
  function byId(list) {
    const m = new Map();
    // Een kapotte lijst (geen array) telt als leeg, zodat samenvoegen nooit vastloopt.
    (Array.isArray(list) ? list : []).forEach(row => { if (row && row.id != null) m.set(String(row.id), row); });
    return m;
  }
  // Prullenbak na samenvoegen: wat (hier of daar) is teruggezet of definitief gewist, blijft uit de prullenbak;
  // per rij één item (twee apparaten verwijderden dezelfde rij: het nieuwste blijft); wat in de prullenbak staat,
  // komt niet via de lijst van het andere apparaat terug. Verwijzingen ernaar regelt FBF.settleMerged
  // (nog gebruikt: de verwijdering verliest; losse verwijzingen worden leeg).
  function settleTrash(doc) {
    if (!Array.isArray(doc.trashGone)) doc.trashGone = [];
    const gone = new Set(doc.trashGone.map(g => g && String(g.id)));
    const seen = new Set();
    doc.trash = (Array.isArray(doc.trash) ? doc.trash : []).filter(e => e && !gone.has(String(e.id)))
      .sort((a, b) => String(b.at).localeCompare(String(a.at)) || String(a.id).localeCompare(String(b.id)))
      .filter(e => { const k = e.type + '\u0000' + e.rowId; if (seen.has(k)) return false; seen.add(k); return true; });
    if (window.FBF && window.FBF.settleMerged) return window.FBF.settleMerged(doc);
    const binned = new Map();
    for (const e of doc.trash) { if (!binned.has(e.type)) binned.set(e.type, new Set()); binned.get(e.type).add(String(e.rowId)); }
    binned.forEach((ids, key) => { if (Array.isArray(doc[key])) doc[key] = doc[key].filter(r => !r || !ids.has(String(r.id))); });
    return doc;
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
    settleTrash(out);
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
  // Verwijderde accounts in de prullenbak hebben ook een pincode: die blijft op dit apparaat (kluis), nooit op de server.
  const trashAccounts = doc => (doc.trash || []).filter(e => e && e.type === 'accounts' && e.data).map(e => e.data);
  function restorePins(doc) {
    const box = vault();
    [...(doc.accounts || []), ...trashAccounts(doc)].forEach(a => { if (!/^\d{4}$/.test(String(a.pin || ''))) a.pin = box[a.id] || '0000'; });
    return doc;
  }
  function stripPins(doc) {
    const copy = JSON.parse(JSON.stringify(doc));
    (copy.accounts || []).forEach(a => { a.pin = ''; });
    const gone = trashAccounts(copy);
    if (gone.some(a => /^\d{4}$/.test(String(a.pin || '')))) {
      const box = vault();
      gone.forEach(a => { if (/^\d{4}$/.test(String(a.pin || ''))) box[a.id] = String(a.pin); });
      try { localStorage.setItem('flottebf.pins', JSON.stringify(box)); } catch { /* opslag vol */ }
    }
    gone.forEach(a => { a.pin = ''; });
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
      if (key === 'accounts' || key === 'geofenceEvents' || key === 'trash' || key === 'trashGone') continue;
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
  // Terugval bij een ongeldig samengevoegd doc: de server-staat, plus wat hier in de prullenbak stond en wat hier
  // nieuw was (als prullenbak-item, terug te zetten). De volledige lokale staat blijft als kopie op dit apparaat.
  const CONFLICT_COPY = 'flottebf.conflict';
  let conflictMemory = [];
  function conflicts() {
    try {
      const raw = JSON.parse(localStorage.getItem(CONFLICT_COPY) || 'null');
      const list = Array.isArray(raw) ? raw : raw && raw.doc ? [raw] : [];
      if (list.length) return list;
    } catch { /* onleesbaar */ }
    return conflictMemory;
  }
  // Hooguit 3 kopieën. Valt een oudere kopie af (4e conflict, of opslag vol), dan gaat wat alleen daarin stond
  // (rijen en prullenbak-items) mee naar de nieuwste kopie, als prullenbak-item: na importeren terug te zetten.
  // Zo raakt een volgende geweigerde opslag nooit de eerste kwijt. Lukt opslaan helemaal niet, dan alleen in het
  // geheugen (te downloaden zolang de app open is). Geeft terug of de kopie blijvend is bewaard.
  const CONFLICT_KEEP = 3;
  function carryInto(target, old) {
    const list = x => (Array.isArray(x) ? x : []);
    const doc = target.doc, from = (old && old.doc) || {};
    if (!doc || typeof doc !== 'object') return;
    doc.trash = list(doc.trash);
    const have = key => new Set(list(doc[key]).map(r => r && String(r.id)));
    const binned = new Set(doc.trash.filter(Boolean).map(e => e.type + '\u0000' + e.rowId));
    for (const e of list(from.trash)) {
      if (!e || binned.has(e.type + '\u0000' + e.rowId) || have(e.type).has(String(e.rowId))) continue;
      doc.trash.push(e); binned.add(e.type + '\u0000' + e.rowId);
    }
    for (const key of (window.FBF && FBF.TRASH_TYPES) || []) {
      if (key === 'accounts') continue;
      const ids = have(key);
      for (const row of list(from[key])) {
        if (!row || row.id == null || ids.has(String(row.id)) || binned.has(key + '\u0000' + row.id)) continue;
        doc.trash.push({ id: 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), type: key, rowId: String(row.id), index: 0, data: row, at: String(old.at || stamp()), conflict: true });
        binned.add(key + '\u0000' + row.id);
      }
    }
  }
  function saveConflict(local, reason) {
    let list = [{ at: stamp(), reason: String(reason || ''), doc: JSON.parse(JSON.stringify(local)) }, ...conflicts()];
    while (list.length > CONFLICT_KEEP) carryInto(list[0], list.pop());
    conflictMemory = list;
    for (;;) {
      try { localStorage.setItem(CONFLICT_COPY, JSON.stringify(list)); return true; } catch { /* opslag vol: minder kopieën */ }
      if (list.length <= 1) break;
      list = list.slice(); carryInto(list[0], list.pop());
    }
    try { localStorage.removeItem(CONFLICT_COPY); } catch { /* negeren */ }
    return false;
  }
  // Meldingen voor de gebruiker (de app toont ze als toast). Ook bewaard, zodat tests en Instellingen ze zien.
  const noticeList = [], listeners = [];
  function notice(kind, extra) {
    const n = { kind, at: stamp(), ...(extra || {}) };
    noticeList.push(n); while (noticeList.length > 20) noticeList.shift();
    listeners.forEach(fn => { try { fn(n); } catch { /* negeren */ } });
    return n;
  }
  // copy(): bewaart de lokale staat als conflictkopie (één keer per push).
  function fallback(local, server, copy = () => saveConflict(local, 'fallback')) {
    copy();
    const F = window.FBF;
    const doc = restorePins(JSON.parse(JSON.stringify(server)));
    keepDeviceSettings(doc, local);
    if ((doc.accounts || []).some(a => a.id === local.currentAccountId)) doc.currentAccountId = local.currentAccountId;
    const types = new Set(F.TRASH_TYPES || []);
    const list = x => (Array.isArray(x) ? x : []);
    const gone = new Set(list(doc.trashGone).map(g => g && String(g.id)));
    const known = new Set(list(doc.trash).filter(Boolean).map(e => e.type + '\u0000' + e.rowId));
    const onServer = key => new Set(list(doc[key]).map(r => r && String(r.id)));
    const extra = [];
    for (const e of list(local.trash)) {
      if (!e || gone.has(String(e.id)) || known.has(e.type + '\u0000' + e.rowId)) continue; // rij nog op de server: de verwijdering van hier telt (settleTrash)
      extra.push(e); known.add(e.type + '\u0000' + e.rowId);
    }
    const me = list(local.accounts).find(a => a && a.id === local.currentAccountId);
    // Rijen die definitief gewist zijn, zijn niet "nieuw hier".
    const purged = new Set(list(doc.trashGone).filter(g => g && g.purged).map(g => g.type + '\u0000' + g.rowId));
    for (const key of KEYS) {
      if (!types.has(key) || key === 'accounts') continue;
      const ids = onServer(key);
      for (const row of list(local[key])) {
        if (!row || row.id == null || ids.has(String(row.id)) || known.has(key + '\u0000' + row.id) || purged.has(key + '\u0000' + row.id)) continue;
        extra.push({ id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), type: key, rowId: String(row.id), index: 0, data: row, at: stamp(), by: me ? { id: me.id, name: me.name } : null, conflict: true });
        known.add(key + '\u0000' + row.id);
      }
    }
    doc.trash = [...extra, ...list(doc.trash)];
    settleTrash(doc);
    if (F.docOK && !F.docOK(doc)) throw new Error('conflict: samenvoegen ongeldig en de server-staat ook; niets verstuurd');
    return doc;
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
    const send = async (rev, doc) => {
      const res = await fetch(base + '/api/sync/state', { method: 'PUT', headers: headers(), body: JSON.stringify({ baseRev: rev, doc: stripPins(doc) }) });
      return { res, data: await res.json().catch(() => ({})) };
    };
    const local = JSON.parse(F.exportJSON());
    let { res, data } = await send(meta().rev || 0, local);
    // 409 (iemand anders sloeg eerst op, of iets waar dit naar verwijst is intussen verwijderd) of 400 (de server
    // keurt het doc af): ophalen, samenvoegen, opnieuw proberen. Hooguit twee keer; daarna stoppen met een melding.
    let merged = null, fellBack = false, serverDoc = null, serverRev = 0, copied;
    const copy = reason => (copied === undefined ? (copied = saveConflict(local, reason)) : copied);
    for (let round = 0; round < 2 && (res.status === 409 || res.status === 400); round++) {
      if (res.status === 409 && data.doc) { serverDoc = data.doc; serverRev = data.rev; }
      else {
        const got = await fetch(base + '/api/sync/state', { headers: headers() });
        const cur = await got.json().catch(() => ({}));
        if (!got.ok) break;
        serverDoc = cur.doc || {}; serverRev = cur.rev || 0;
      }
      try {
        if (res.status === 400 || data.code === 'refs') { merged = fallback(local, serverDoc, () => copy('fallback')); fellBack = true; }
        else {
          merged = restorePins(mergePreferLocal(local, serverDoc));
          merged.currentAccountId = local.currentAccountId || merged.currentAccountId;
          if (local.settings && local.settings.lang) merged.settings = { ...(merged.settings || {}), lang: local.settings.lang };
          if (F.settleMerged) merged = F.settleMerged(merged);
          // Ongeldig samengevoegd doc: NIET wegschrijven. Terug naar de server-staat + de prullenbak van hier.
          if (F.docOK && !F.docOK(merged)) { merged = fallback(local, serverDoc, () => copy('fallback')); fellBack = true; }
        }
      } catch (e) { return giveUp(local, serverDoc, serverRev, { error: String(e.message || e) }, copy); }
      ({ res, data } = await send(serverRev, merged));
    }
    if (res.status === 409 || res.status === 400) return giveUp(local, serverDoc, serverRev, data, copy);
    if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
    // De melding komt er altijd, ook als lokaal opslaan daarna mislukt (opslag vol).
    if (fellBack) notice('conflict', { saved: copy('fallback') });
    if (merged) {
      const r = apply(restorePins({ ...merged, accounts: merged.accounts, currentAccountId: merged.currentAccountId }));
      if (!r.ok) throw new Error(r.error || 'import');
    }
    saveMeta({ rev: data.rev, at: stamp(), dirty: false, error: '' });
    status = 'ok';
    return { ok: true, rev: data.rev, ...(merged ? { merged: true } : {}), ...(fellBack ? { fallback: true } : {}) };
  }
  // Na twee pogingen nog steeds geweigerd: niet eindeloos opnieuw sturen. De lokale staat gaat als conflictkopie
  // opzij, het apparaat neemt de server-staat over (zodat het weer kan synchroniseren) en de gebruiker krijgt een melding.
  async function giveUp(local, serverDoc, serverRev, data, copy = reason => saveConflict(local, reason)) {
    const saved = copy(data.code || data.error || 'refused');
    status = 'err';
    // Eerst de melding (ook als hieronder lokaal opslaan mislukt omdat de opslag vol is).
    notice('refused', { saved, message: String(data.message || data.error || '') });
    const msg = String(data.message || data.error || '');
    if (serverDoc) {
      const doc = restorePins(JSON.parse(JSON.stringify(serverDoc)));
      const id = keepMe(doc, local);
      if (id) doc.currentAccountId = id;
      keepDeviceSettings(doc, local);
      const r = apply(doc);
      if (r.ok) saveMeta({ rev: serverRev, at: stamp(), dirty: false, error: msg });
      else saveMeta({ dirty: false, error: msg });
    } else saveMeta({ dirty: false, error: msg });
    return { ok: false, refused: true, saved, error: String(data.message || data.error || 'refused') };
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
  window.FBFSync = {
    start, push, pull, barHtml, mergePreferLocal, settleTrash, stripPins, restorePins, isDemoSession, status: () => status, meta,
    conflicts: () => JSON.parse(JSON.stringify(conflicts())), notices: () => noticeList.slice(), onNotice: fn => { listeners.push(fn); }
  };
})();
