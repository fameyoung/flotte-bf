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
  const lang = () => { try { return window.FBF.getSettings().lang === 'fr' ? 'fr' : 'nl'; } catch { return 'nl'; } };
  let remote = null, busy = false;
  function updateUrl() {
    const c = window.FBFAuth ? FBFAuth.cfg() : {};
    return c.updateUrl || (window.FBF_BUILD && FBF_BUILD.updateUrl) || './version.json';
  }
  async function check() {
    const res = await fetch(updateUrl() + (updateUrl().includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    remote = await res.json();
    const newer = cmp(remote.version, localVersion()) > 0;
    return { local: localVersion(), remote: remote.version, newer, notes: remote[lang()] || remote.nl || [], apk: remote.apk || '', exe: remote.exe || '', date: remote.date || '' };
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
    return `<button type="button" class="updatebar" data-update-open data-testid="update-bar">${t('upd.available', { version: remote.version })}</button>`;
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
      if (e.target.closest('[data-update-open]') && remote) openDialog({ local: localVersion(), remote: remote.version, notes: remote[lang()] || [], apk: remote.apk, exe: remote.exe });
    });
    if (!navigator.webdriver) {
      const run = () => check().then(info => { if (info.newer && window.FBFUI?.refresh) window.FBFUI.refresh(); }).catch(() => {});
      setTimeout(run, 1200);
      setInterval(run, 30 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') run(); });
    }
  }
  window.FBFUpdate = { check, install, start, manual, barHtml, localVersion, platform, cmp };
})();
