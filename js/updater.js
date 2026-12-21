/* Versiecheck tegen version.json. Windows: Tauri-commando. Android: FlotteAndroid.installApk. Web: downloadlink. */
(function () {
  'use strict';
  const cmp = (a, b) => {
    const x = String(a || '0').split('.').map(n => parseInt(n, 10) || 0);
    const y = String(b || '0').split('.').map(n => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
    return 0;
  };
  const localVersion = () => (window.FBF_BUILD && FBF_BUILD.version) || '0.0.0';
  const lang = () => { try { const l = window.FBF.getSettings().lang; return l === 'fr' || l === 'en' ? l : 'nl'; } catch { return 'nl'; } };
  // Notities in de gekozen taal; Engels valt terug op Frans (version.json en changelog.json hebben nl en fr).
  const notesOf = spec => (spec && (spec[lang()] || (lang() === 'en' && spec.fr) || spec.nl)) || [];
  // localStorage: welke versie de popup al vanzelf toonde ('Later'), en op welke versie de app vorige keer draaide.
  const SEEN = 'flottebf.upd.seen', LAST = 'flottebf.upd.lastRun';
  const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* privémodus */ } } };
  let remote = null, busy = false;
  function updateUrl() {
    const c = window.FBFAuth ? FBFAuth.cfg() : {};
    return c.updateUrl || (window.FBF_BUILD && FBF_BUILD.updateUrl) || './version.json';
  }
  async function check() {
    const res = await fetch(updateUrl() + (updateUrl().includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const got = await res.json();
    // Alleen een gewoon versienummer (1.2.3) telt; iets anders is geen update.
    if (!got || typeof got.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(got.version)) throw new Error('version.json: geen geldige versie');
    remote = got;
    const newer = cmp(remote.version, localVersion()) > 0;
    return { local: localVersion(), remote: remote.version, newer, notes: notesOf(remote), apk: remote.apk || '', exe: remote.exe || '', date: remote.date || '' };
  }
  function platform() {
    if (window.FlotteAndroid && typeof FlotteAndroid.installApk === 'function') return 'android';
    if (window.__TAURI_INTERNALS__ || window.__TAURI__) return 'windows';
    return 'web';
  }
  async function install(info) {
    const spec = info || remote;
    if (!spec) return { ok: false, error: 'none' };
    if (platform() === 'android' && spec.apk) {
      const r = FlotteAndroid.installApk(spec.apk);
      return { ok: !!r, detail: r || '' };
    }
    if (platform() === 'windows' && spec.exe) {
      const tauri = window.__TAURI_INTERNALS__ || window.__TAURI__;
      const invoke = tauri?.core?.invoke || tauri?.invoke;
      if (invoke) {
        await invoke('install_windows_update', { url: spec.exe });
        return { ok: true };
      }
    }
    if (platform() === 'web') {
      try { location.reload(); } catch (e) { /* geen venster */ }
      return { ok: true, reloaded: true };
    }
    const url = platform() === 'windows' ? spec.exe : spec.apk;
    if (url) window.open(url, '_blank', 'noopener');
    return { ok: true, external: true, url };
  }
  function barHtml() {
    if (!remote || cmp(remote.version, localVersion()) <= 0) return '';
    const t = (k, v) => (window.FBFUI && FBFUI.t ? FBFUI.t(k, v) : k);
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    return `<button type="button" class="updatebar" data-update-open data-testid="update-bar">${esc(t('upd.available', { version: remote.version }))}</button>`;
  }
  const newer = () => !!(remote && cmp(remote.version, localVersion()) > 0);
  const info = () => ({ local: localVersion(), remote: remote.version, newer: newer(), notes: notesOf(remote), apk: remote.apk, exe: remote.exe });
  // Vaste ronde knop met pijl omhoog en stip; alleen als er echt een nieuwere versie is.
  function badgeHtml() {
    if (!newer()) return '';
    const U = window.FBFUI, label = U.t('upd.badge');
    return `<button type="button" class="icon-btn upd-badge" data-update-open data-testid="update-badge" title="${U.esc(label)} (${U.esc(remote.version)})" aria-label="${U.esc(label)}: ${U.esc(remote.version)}">${U.icon('arrowup')}<span class="upd-dot" aria-hidden="true"></span></button>`;
  }
  // Vanzelf één keer per nieuwe versie. Later of sluiten onthoudt de versie; het teken blijft.
  let popTries = 0;
  function autoPopup() {
    const U = window.FBFUI;
    if (!U || !newer() || ls.get(SEEN) === remote.version) return false;
    // Niet over een ander venster of het inlogscherm heen: later nog eens proberen.
    if (document.querySelector('#overlay.open') || !document.getElementById('page')) {
      if (popTries++ < 20) setTimeout(autoPopup, 3000);
      return false;
    }
    popTries = 0;
    const i = info(), t = U.t;
    ls.set(SEEN, i.remote);
    const notes = i.notes.slice(0, 5).map(n => `<li>${U.esc(n)}</li>`).join('');
    U.dialog({
      title: t('upd.popTitle', { version: i.remote }),
      body: `<div data-testid="update-popup"><p>${U.esc(t('upd.now', { version: i.local }))}</p>${notes ? `<ul class="upd-notes">${notes}</ul>` : ''}</div>`,
      actions: [
        { label: t('upd.later') },
        { label: t('upd.install'), kind: 'btn-primary', icon: 'arrowup', onClick: () => { install(i).catch(e => U.toast(e.message || t('upd.fail'), 'error')); } }
      ]
    });
    return true;
  }
  // Na bijwerken: één keer 'Bijgewerkt naar X' met de notities uit de meegeleverde changelog.json
  // (zit in de web-, Windows- en Android-bundel). Lukt dat niet, dan zonder notities.
  async function bundledNotes(version) {
    try {
      const res = await fetch('./changelog.json?t=' + Date.now(), { cache: 'no-store' });
      const list = res.ok ? await res.json() : [];
      return notesOf(Array.isArray(list) ? list.find(c => c && c.version === version) : null);
    } catch { return []; }
  }
  async function afterUpdate() {
    const now = localVersion(), last = ls.get(LAST);
    ls.set(LAST, now);
    if (!last || cmp(now, last) <= 0) return false;
    const U = window.FBFUI;
    if (!U) return false;
    const notes = (await bundledNotes(now)).slice(0, 5).map(n => `<li>${U.esc(n)}</li>`).join('');
    U.dialog({
      title: U.t('upd.doneTitle', { version: now }),
      body: `<div data-testid="update-done">${notes ? `<ul class="upd-notes">${notes}</ul>` : `<p>${U.esc(U.t('upd.none'))}</p>`}</div>`,
      actions: [{ label: U.t('a.ok'), kind: 'btn-primary' }]
    });
    return true;
  }
  // Stil: offline of een fout bij version.json geeft geen melding en geen teken.
  async function auto() {
    const had = newer();
    try { await check(); } catch { return false; }
    if (had !== newer() && window.FBFUI?.refresh) window.FBFUI.refresh();
    autoPopup();
    return newer();
  }
  function openDialog(info) {
    const U = window.FBFUI;
    if (!U) return;
    const t = U.t;
    const notes = (info.notes || []).map(n => `<li>${U.esc(n)}</li>`).join('');
    U.dialog({
      title: t('upd.title', { version: info.remote }),
      body: `<p>${U.esc(t('upd.now', { version: info.local }))}</p><ul class="upd-notes">${notes || `<li>${U.esc(t('upd.none'))}</li>`}</ul>`,
      actions: [
        { label: t('a.close') },
        { label: t('upd.install'), kind: 'btn-primary', onClick: () => { install(info).catch(e => U.toast(e.message || t('upd.fail'), 'error')); } }
      ]
    });
  }
  async function manual() {
    if (busy) return;
    busy = true;
    try {
      const info = await check();
      if (window.FBFUI) {
        if (info.newer) openDialog(info);
        else window.FBFUI.toast(window.FBFUI.t('upd.uptodate', { version: info.local }));
      }
      if (window.FBFUI && window.FBFUI.refresh) window.FBFUI.refresh();
      return info;
    } finally { busy = false; }
  }
  function start() {
    if (start.done) return;
    start.done = true;
    document.addEventListener('click', e => {
      if (e.target.closest('[data-update-open]') && remote) openDialog(info());
    });
    // Onder webdriver (browsertests) niets vanzelf: de tests roepen auto() en afterUpdate() zelf aan.
    if (!navigator.webdriver) {
      afterUpdate();
      let lastRun = 0;
      const run = () => { lastRun = Date.now(); auto(); };
      setTimeout(run, 1200);
      setInterval(run, 60 * 60 * 1000);
      // Terug naar de app: opnieuw kijken, hooguit eens per 5 minuten.
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastRun > 5 * 60 * 1000) run(); });
    }
  }
  window.FBFUpdate = { check, install, start, manual, barHtml, badgeHtml, auto, autoPopup, afterUpdate, localVersion, platform, cmp, KEYS: { SEEN, LAST } };
})();
