/* Inloggen: lokale PIN-sessie (offline) en optioneel de sync-server (scrypt op de server). */
(function () {
  'use strict';
  const KEY = 'flottebf.auth';
  const SES = 'flottebf.session';
  const read = (k, mem) => { try { return JSON.parse((mem || localStorage).getItem(k) || 'null'); } catch { return null; } };
  const write = (k, v, mem) => { try { (mem || localStorage).setItem(k, JSON.stringify(v)); } catch { /* privémodus */ } };
  const VPS = 'https://flotte.213-136-83-202.sslip.io';
  const cfg = () => {
    const saved = read(KEY) || {};
    const base = { serverUrl: VPS, token: '', username: '', lock: true, updateUrl: (window.FBF_BUILD && FBF_BUILD.updateUrl) || (VPS + '/releases/version.json'), ...saved };
    if (!String(base.serverUrl || '').trim()) base.serverUrl = VPS;
    if (!String(base.updateUrl || '').trim()) base.updateUrl = (window.FBF_BUILD && FBF_BUILD.updateUrl) || (VPS + '/releases/version.json');
    return base;
  };
  const saveCfg = patch => write(KEY, { ...cfg(), ...patch });
  const session = () => read(SES, sessionStorage);
  const norm = s => String(s || '').trim().toLowerCase();
  const accounts = () => { try { return window.FBF.accounts(); } catch { return []; } };
  const match = (user) => {
    const q = norm(user);
    return accounts().find(a => norm(a.contact) === q || norm(a.name) === q || norm(a.id) === q) || null;
  };
  // De server bepaalt wie je bent. Kent dit apparaat het account nog niet, dan komt het erbij.
  // Nooit op naam zoeken: een nieuwe "giorgio" mag niet in het voorbeeldaccount van de beheerder belanden.
  // Een voorbeeldaccount telt alleen mee bij dezelfde rol; een zelf aangemaakt account met dit adres is dezelfde persoon.
  function sameAccount(list, who) {
    const contact = norm(who.contact);
    const sample = new Set(window.FBF_SEED().accounts.map(a => a.id));
    return list.find(a => a.id === who.id)
      || list.find(a => contact && norm(a.contact) === contact && (a.role === who.role || !sample.has(a.id)));
  }
  function localAccount(sa) {
    return sameAccount(accounts(), { id: sa.id, contact: sa.username, role: sa.role })
      || window.FBF.saveAccount({ id: sa.id, name: sa.name, contact: sa.username, role: sa.role, pin: '0000' });
  }
  function mustLock() {
    if (navigator.webdriver) return false;
    if (session() && session().id) return false;
    const keep = read('flottebf.keep');
    const apk = !!(window.FlotteAndroid);
    if (keep && keep.id && apk && localStorage.getItem('flottebf.bio') === '1') return true;
    if (keep && keep.id) { write(SES, keep, sessionStorage); return false; }
    const c = cfg();
    return c.lock !== false;
  }
  function rememberPin(id, pin) {
    const box = read('flottebf.pins') || {};
    if (/^\d{4}$/.test(String(pin || ''))) box[id] = String(pin);
    write('flottebf.pins', box);
  }
  function openSession(acc) {
    write(SES, { id: acc.id, name: acc.name, role: acc.role, at: Date.now() }, sessionStorage);
  }
  // Alleen het demo-account heeft een vast wachtwoord; echte accounts loggen in via de server.
  const DEMO = {
    'demo@flottebf.bf': ['Demo2026!', 'a6']
  };
  const isDemoLogin = user => { const u = norm(user); return u === 'demo' || u === 'demo@flottebf.bf'; };
  async function serverLogin(url, user, password) {
    const base = String(url || VPS).replace(/\/$/, '');
    const res = await fetch(base + '/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: user, password, remember: true })
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 403 && data.error === 'pending') return { pending: true };
    if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
    return data;
  }
  function rememberDevice(token, expires, username) {
    try { localStorage.setItem('flottebf.device', JSON.stringify({ token, expires, username })); } catch { /* negeren */ }
  }
  async function login(user, password) {
    const F = window.FBF;
    if (!F) throw new Error('store');
    const typed = String(password || '');
    if (isDemoLogin(user)) {
      if (typed !== '1234' && typed !== 'Demo2026!') return { ok: false, error: 'pin' };
      const entered = F.enterDemo ? F.enterDemo() : { ok: false };
      if (!entered || !entered.ok) return { ok: false, error: 'unknown' };
      const acc = accounts().find(a => a.id === 'a6');
      if (!acc || acc.status !== 'active') return { ok: false, error: 'unknown' };
      const sw = F.switchAccount(acc.id, F.getSettings().requirePin ? acc.pin : undefined);
      if (!sw.ok) return sw;
      try { localStorage.setItem('flottebf.demo', '1'); localStorage.removeItem('flottebf.tourDone'); } catch { /* negeren */ }
      try { F.applyPreset('bare'); } catch { /* preset */ }
      openSession(F.currentAccount());
      const cur = F.currentAccount();
      write('flottebf.keep', { id: cur.id, name: cur.name, role: cur.role, at: Date.now() });
      saveCfg({ serverUrl: VPS, token: '', username: 'demo@flottebf.bf' });
      return { ok: true, account: F.currentAccount(), remote: false };
    }
    if (typed.length < 6) return { ok: false, error: 'short' };
    let remote = null;
    const url = VPS;
    try { remote = await serverLogin(url, user, typed); }
    catch (e) { if (navigator.onLine !== false) remote = { offline: true, error: e.message }; }
    if (remote && remote.pending) return { ok: false, error: 'pending' };
    const demo = DEMO[String(user || '').trim().toLowerCase()] || DEMO[String(user || '').trim()];
    const acc = remote && remote.account ? localAccount(remote.account) : (demo && demo[1] && accounts().find(a => a.id === demo[1])) || match(user);
    if (!acc) return { ok: false, error: remote && remote.error ? remote.error : 'unknown' };
    if (acc.status === 'pending') return { ok: false, error: 'pending' };
    if (acc.status !== 'active') return { ok: false, error: 'blocked' };
    if (!(demo && demo[0] === typed) && !(remote && remote.token)) return { ok: false, error: 'pin' };
    const sw = F.switchAccount(acc.id, F.getSettings().requirePin ? acc.pin : undefined);
    if (!sw.ok) return sw;
    openSession(F.currentAccount());
    if (!isDemoLogin(user)) {
      try { localStorage.removeItem('flottebf.demo'); } catch { /* negeren */ }
    }
    const cur = F.currentAccount();
    write('flottebf.keep', { id: cur.id, name: cur.name, role: cur.role, at: Date.now() });
    if (remote && remote.token) { saveCfg({ serverUrl: url, token: remote.token, username: user, expires: remote.expires }); rememberDevice(remote.token, remote.expires, user); }
    else saveCfg({ serverUrl: url, username: user });
    try {
      const pending = JSON.parse(localStorage.getItem('flottebf.welcomeUsers') || '[]');
      const u = norm(user);
      if (!navigator.webdriver && pending.map(norm).includes(u) && norm(user) !== 'demo@flottebf.bf') {
        localStorage.setItem('flottebf.welcomeUsers', JSON.stringify(pending.filter(x => norm(x) !== u)));
        localStorage.removeItem('flottebf.tourDone');
        localStorage.setItem('flottebf.tourPending', '1');
      }
    } catch { /* negeren */ }
    return { ok: true, account: F.currentAccount(), remote: !!(remote && remote.token) };
  }
  function logout() {
    const c = cfg();
    const demoOn = (() => { try { return localStorage.getItem('flottebf.demo') === '1'; } catch { return false; } })();
    if (c.token && c.serverUrl && !demoOn) fetch(c.serverUrl.replace(/\/$/, '') + '/api/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + c.token } }).catch(() => {});
    if (demoOn && window.FBF && window.FBF.exitDemo) window.FBF.exitDemo();
    saveCfg({ token: '' });
    try { sessionStorage.removeItem(SES); localStorage.removeItem('flottebf.keep'); localStorage.removeItem('flottebf.demo'); } catch { /* negeren */ }
    location.hash = '#/';
    location.reload();
  }
  function gate(done) {
    const shell = document.getElementById('shell');
    if (!shell) { done(); return; }
    const t = (k) => (window.FBFUI && FBFUI.t ? FBFUI.t(k) : k);
    const c = cfg();
    const apk = !!(window.FlotteAndroid);
    const keep = read('flottebf.keep');
    shell.innerHTML = `<div class="login-wrap"><form class="login-card" id="loginForm" data-testid="login-form">
      <div class="login-brand"><svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" class="logo-bg"/><path d="M8 21a8 8 0 0 1 16 0" class="logo-arc"/><path d="M16 21l5-6" class="logo-needle"/></svg>
      <div><h1>FlotteBF Pro</h1><p>${t('auth.sub')}</p></div></div>
      <label>${t('auth.user')}<input class="input" name="user" autocomplete="username" required data-testid="login-user" value="${(c.username || '').replace(/"/g, '&quot;')}"></label>
      <label>${t('auth.password')}<input class="input" name="password" type="password" autocomplete="current-password" minlength="4" required data-testid="login-password"></label>
      <p class="muted small" data-testid="login-demo-hint">${t('auth.demoHint')}</p>
      <p class="login-err" data-testid="login-error" role="alert"></p>
      <button type="submit" class="btn btn-primary btn-block" data-testid="login-submit">${t('auth.in')}</button>
      ${apk && keep && keep.id ? `<button type="button" class="btn btn-ghost btn-block" data-bio data-testid="login-bio">${t('auth.bio')}</button>` : ''}
      <button type="button" class="btn btn-ghost btn-block" data-register data-testid="login-register">${t('auth.create')}</button>
    </form></div>`;
    const form = document.getElementById('loginForm');
    const finish = () => done();
    window.__fbfBio = ok => {
      const keep = read('flottebf.keep');
      const err = form.querySelector('.login-err');
      if (!ok || !keep || !keep.id) { if (err) err.textContent = t('auth.bioFail'); return; }
      try { window.FBF.switchAccount(keep.id); } catch { /* lokaal account */ }
      write(SES, keep, sessionStorage);
      finish();
    };
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const err = form.querySelector('.login-err');
      err.textContent = t('auth.busy');
      const r = await login(form.user.value, form.password.value);
      if (!r.ok) { err.textContent = r.error === 'pending' ? t('auth.pending') : r.error === 'short' ? t('auth.short') : r.error === 'pin' ? t('auth.badPass') : (t('auth.fail') + ' ' + (r.error || '')); return; }
      finish();
    });
    form.querySelector('[data-register]').onclick = () => { shell.querySelector('#loginForm').outerHTML = registerForm(); bindRegister(done); };
    const bio = form.querySelector('[data-bio]');
    if (bio) bio.onclick = () => {
      try { localStorage.setItem('flottebf.bio', '1'); } catch { /* negeren */ }
      if (window.FlotteAndroid && FlotteAndroid.authenticate) FlotteAndroid.authenticate('FlotteBF');
      else form.querySelector('.login-err').textContent = t('auth.bioFail');
    };
    if (apk && localStorage.getItem('flottebf.bio') === '1' && read('flottebf.keep')) {
      setTimeout(() => { if (window.FlotteAndroid && FlotteAndroid.authenticate) FlotteAndroid.authenticate('FlotteBF'); }, 350);
    }
  }
  function registerForm() {
    const t = (k) => (window.FBFUI && FBFUI.t ? FBFUI.t(k) : k);
    const cur = (window.FBF && FBF.getSettings && FBF.getSettings().lang) || 'fr';
    return `<form class="login-card" id="regForm" data-testid="register-form">
      <button type="button" class="btn btn-ghost" data-reg-back data-testid="reg-back">${t('auth.back')}</button>
      <h1>${t('auth.create')}</h1>
      <label>${t('auth.name')}<input class="input" name="name" required data-testid="reg-name"></label>
      <label>${t('auth.user')}<input class="input" name="user" required data-testid="reg-user"></label>
      <label>${t('auth.password')}<input class="input" name="password" type="password" minlength="6" required data-testid="reg-pass"></label>
      <label>${t('auth.pass2')}<input class="input" name="password2" type="password" minlength="6" required data-testid="reg-pass2"></label>
      <label>${t('set.lang')}<select class="input" name="lang" data-testid="reg-lang"><option value="en"${cur==='en'?' selected':''}>English</option><option value="fr"${cur==='fr'?' selected':''}>Français</option><option value="nl"${cur==='nl'?' selected':''}>Nederlands</option><option value="mos"${cur==='mos'?' selected':''}>Mooré</option><option value="dyu"${cur==='dyu'?' selected':''}>Dioula</option></select></label>
      <p class="login-err" data-testid="reg-error"></p>
      <button class="btn btn-primary btn-block" type="submit" data-testid="reg-submit">${t('auth.create')}</button></form>`;
  }
  function bindRegister(done) {
    const t = (k) => (window.FBFUI && FBFUI.t ? FBFUI.t(k) : k);
    const form = document.getElementById('regForm');
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const err = form.querySelector('.login-err');
      if (form.password.value !== form.password2.value) { err.textContent = t('auth.mismatch'); return; }
      if (form.password.value.length < 6) { err.textContent = t('auth.short'); return; }
      const r = await register({ name: form.name.value.trim(), username: form.user.value.trim(), password: form.password.value, lang: form.lang.value });
      err.textContent = r.ok ? t('auth.pending') : r.error === 'offline' ? t('auth.offline') : r.error;
    });
    form.querySelector('[data-reg-back]').onclick = () => { location.reload(); };
  }
  async function register({ name, username, password, lang }) {
    let res;
    try { res = await fetch(VPS + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, username, password, lang }) }); }
    catch { return { ok: false, error: 'offline' }; }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.account) return { ok: false, error: data.error || ('HTTP ' + res.status) };
    try { const users = JSON.parse(localStorage.getItem('flottebf.welcomeUsers') || '[]'); users.push(norm(username)); localStorage.setItem('flottebf.welcomeUsers', JSON.stringify(users)); } catch { /* negeren */ }
    return { ok: true };
  }
  // Aanvragen staan op de server; 'flottebf.pending' is alleen de kopie die de schermen van de beheerder tonen.
  async function refreshRequests() {
    const token = cfg().token;
    const res = token ? await fetch(VPS + '/api/users/pending', { headers: { Authorization: 'Bearer ' + token } }).catch(() => null) : null;
    if (!res || (!res.ok && res.status !== 403)) return { ok: false, changed: false };
    const data = res.ok ? await res.json().catch(() => ({})) : {};
    const rows = (data.users || []).map(u => ({ id: u.id, name: u.name, user: u.username }));
    const changed = JSON.stringify(rows) !== (localStorage.getItem('flottebf.pending') || '[]');
    localStorage.setItem('flottebf.pending', JSON.stringify(rows));
    return { ok: res.ok, changed };
  }
  async function decide(row, role, ok) {
    if (ok && !['admin', 'dispatcher', 'driver', 'accountant'].includes(role)) return { ok: false, error: 'role' };
    const token = cfg().token;
    if (!row || !row.id || !token) return { ok: false, error: 'server' };
    const res = await fetch(VPS + (ok ? '/api/users/approve' : '/api/users/reject'), { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: row.id, role }) }).catch(() => null);
    if (!res || !res.ok) return { ok: false, error: 'server' };
    if (ok) {
      const acc = localAccount({ id: row.id, name: row.name, username: row.user, role });
      if (acc.role !== role) window.FBF.saveAccount({ id: acc.id, role, perms: { ...window.FBF.ROLE_PERMS[role] } });
    }
    const rest = JSON.parse(localStorage.getItem('flottebf.pending') || '[]').filter(x => x.id !== row.id);
    localStorage.setItem('flottebf.pending', JSON.stringify(rest));
    return { ok: true };
  }
  async function passkey(username) {
    if (!window.PublicKeyCredential) return { ok: false };
    const challenge = new Uint8Array(16); crypto.getRandomValues(challenge);
    try {
      const cred = await navigator.credentials.get({ publicKey: { challenge, timeout: 60000, userVerification: 'required', rpId: location.hostname } });
      if (!cred) return { ok: false };
      rememberDevice('passkey', Date.now() + 30 * 864e5, username);
      return { ok: true };
    } catch { return { ok: false }; }
  }
  window.FBFAuth = { cfg, saveCfg, mustLock, login, logout, gate, session, match, register, refreshRequests, decide, sameAccount, DEMO };
})();
