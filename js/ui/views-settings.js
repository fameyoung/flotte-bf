/* FlotteBF Pro v3 — Instellingen: modules & presets, algemeen & Burkina Faso, beheer (CRUD), data & backup. */
(function (U) {
  const V = U.views, Fo = U.forms, t = U.t, esc = U.esc, icon = U.icon;
  const F = () => window.FBF;
  const setRow = (title, desc, ctrl, extra) => `<div class="set-row"><div class="set-txt"><b>${title}</b>${desc ? `<div class="muted small">${desc}</div>` : ''}</div><div class="set-ctrl">${ctrl || ''}</div>${extra || ''}</div>`;
  const numField = (label, key, val, unit, attrs = 'min="0" step="1"') => U.field(label, U.unitInput(key, unit, `type="number" required data-set data-testid="inp-${key === 'gpsRefresh' ? 'gps-refresh' : key}" ${attrs}`, val));

  /* ---- Prullenbak (6.0.14): alleen voor wie mag beheren ---- */
  const trashName = (f, e) => {
    const d = e.data || {}, lang = U.settings().lang;
    const n = d.name ?? d.title ?? d.client ?? d.trackingId ?? d.plate ?? d.contact;
    if (n && typeof n === 'object') return n[lang] || n.fr || n.nl || e.rowId;
    if (n) return String(n);
    if (d.date) { const v = f.get().vehicles.find(x => x.id === d.vehicleId); return [f.fmtDate(String(d.date).slice(0, 10)), v && v.name, f.fmtMoney(d.total ?? d.amount ?? 0)].filter(Boolean).join(' · '); }
    return e.rowId;
  };
  const trashHtml = f => {
    if (!f.trash || !f.can('admin')) return '';
    const list = f.trash();
    const rows = list.map(e => `<div class="set-row" data-testid="trash-row-${esc(e.id)}"><div class="set-txt"><b>${esc(t('trash.type.' + e.type))}: ${esc(trashName(f, e))}</b><div class="muted small">${esc(t('trash.meta', { date: f.fmtDate(e.at.slice(0, 10)) + ' ' + e.at.slice(11, 16), who: (e.by && e.by.name) || '—' }))}${e.photoDropped ? ' · ' + esc(t('trash.noPhoto')) : ''}</div></div>
      <div class="set-ctrl"><button type="button" class="btn btn-ghost btn-sm" data-trash-restore="${esc(e.id)}" data-testid="trash-restore-${esc(e.id)}">${icon('refresh')}<span>${esc(t('trash.restore'))}</span></button><button type="button" class="btn btn-danger btn-sm" data-trash-purge="${esc(e.id)}" data-testid="trash-purge-${esc(e.id)}">${icon('trash')}<span>${esc(t('trash.purge'))}</span></button></div></div>`).join('');
    return `<section class="card" data-testid="settings-trash"><div class="card-head"><h2>${icon('trash')}<span>${esc(t('trash.title'))}</span></h2></div><div class="card-body">
      <p class="note">${esc(t('trash.note'))}</p><div class="set-list">${rows || U.empty(t('trash.empty'))}</div>
      ${list.length ? `<button type="button" class="btn btn-ghost btn-sm" data-trash-empty data-testid="btn-trash-empty">${icon('trash')}<span>${esc(t('trash.emptyAll'))}</span></button>` : ''}</div></section>`;
  };
  V.settings = {
    render(root) {
      const f = F(), s = U.settings(), mods = f.MODULES, presets = f.PRESETS, active = f.activePreset(), widgets = f.WIDGETS;
      const groups = [['roadlog', 'set.g.roadlog'], ['ops', 'set.g.ops'], ['admin', 'set.g.admin']].filter(g => mods.some(m => m.group === g[0]));
      const modRows = g => mods.filter(m => m.group === g).map(m => setRow(esc(t(m.labelKey)), esc(t(m.descKey)), U.sw('m_' + m.id, f.isOn(m.id), '', `data-mod="${m.id}" data-testid="toggle-module-${esc(m.id)}"`, esc(t(m.labelKey))))).join('');
      const presetsHtml = Object.keys(presets).map(id => `<button type="button" class="preset${active === id ? ' on' : ''}" data-preset="${esc(id)}" data-testid="preset-${esc(id)}"><b>${esc(t(presets[id].labelKey))}</b><small>${esc(t('set.presetCount', { n: presets[id].modules.length }))}</small>${active === id ? `<span class="badge st-delivered">${esc(t('set.active'))}</span>` : ''}</button>`).join('');
      const model=f.get(), cats=model.categories;
      const catRows = cats.map(c => { const sys = c.id === 'fuel'; const inUse = !sys && (model.expenses.some(e => e.categoryId === c.id) || model.recurring.some(r => r.categoryId === c.id)); return `<div class="set-row cat-row" data-testid="cat-${esc(c.id)}"><span class="swatch" style="background:${esc(c.color)}"></span><div class="set-txt"><b>${esc(c.name.nl)}</b><div class="muted small">${esc(c.name.fr)}${sys ? ' · ' + esc(t('set.systemCat')) : ''}</div></div>${sys ? '' : `<div class="btn-row"><button type="button" class="icon-btn" data-cat-edit="${esc(c.id)}" aria-label="${esc(t('a.edit'))}">${icon('edit')}</button><button type="button" class="icon-btn danger" data-cat-del="${esc(c.id)}" ${inUse ? 'disabled title="' + esc(t('err.categoryInUse')) + '"' : ''} aria-label="${esc(t('a.delete'))}">${icon('trash')}</button></div>`}</div>`; }).join('');
      const recs = f.recurring();
      const recRows = recs.map(r => `<div class="set-row" data-testid="rec-${esc(r.id)}"><div class="set-txt"><b>${esc(r.title)}</b><div class="muted small">${esc(U.vehName(r.vehicleId))} · ${esc(t('rec.' + r.interval))} · ${esc(r.active ? t('rec.next', { date: U.fmtDate(r.nextDate) }) : t('rec.paused'))} · ${esc(U.money(r.amount))}</div></div><div class="set-ctrl btn-row"><button type="button" class="icon-btn ok" data-rec-check="${esc(r.id)}" ${r.active ? '' : 'disabled'} title="${esc(t('due.checkOff'))}" aria-label="${esc(t('due.checkOff'))}">${icon('check')}</button><button type="button" class="icon-btn" data-rec-edit="${esc(r.id)}" title="${esc(t('a.edit'))}" aria-label="${esc(t('a.edit'))}">${icon('edit')}</button>${r.active ? `<button type="button" class="icon-btn" data-rec-pause="${esc(r.id)}" title="${esc(t('rec.pause'))}" aria-label="${esc(t('rec.pause'))}">${icon('pause')}</button>` : `<button type="button" class="icon-btn" data-rec-resume="${esc(r.id)}" title="${esc(t('rec.resume'))}" aria-label="${esc(t('rec.resume'))}">${icon('play')}</button>`}<button type="button" class="icon-btn danger" data-rec-del="${esc(r.id)}" title="${esc(t('a.delete'))}" aria-label="${esc(t('a.delete'))}">${icon('trash')}</button></div></div>`).join('');
      const vs = f.vehicles({ includeArchived: true });
      const G = window.FBF_GPS, adapters = G ? Object.values(G.adapters) : [];
      const gs = s.gpsServer || {};
      root.innerHTML = U.pageHead({ title: t('nav.settings'), sub: t('set.sub') }) +
        /* ---- 1. Modules & presets ---- */
        `<section class="card" data-testid="settings-modules"><div class="card-head"><h2>${icon('sliders')}<span>${esc(t('set.modules'))}</span></h2></div><div class="card-body">
          <h3 class="small">${esc(t('set.presets'))}</h3><div class="presets">${presetsHtml}</div>
          ${groups.map(g => `<h3 class="small">${esc(t(g[1]))}</h3><div class="set-list">${modRows(g[0])}</div>`).join('')}
          <h3 class="small">${esc(t('set.widgets'))}</h3><div class="wgrid-set">${widgets.map(w => `<label class="wchip${f.widgetOn(w) ? ' on' : ''}" data-testid="toggle-widget-${esc(w)}"><input type="checkbox" data-widget="${esc(w)}"${f.widgetOn(w) ? ' checked' : ''}><span>${esc(t('w.' + w))}</span></label>`).join('')}</div>
          <p class="note">${esc(t('set.modulesNote'))}</p></div></section>` +
        /* ---- 2. Algemeen & BF ---- */
        `<section class="card" data-testid="settings-general"><div class="card-head"><h2>${icon('globe')}<span>${esc(t('set.general'))}</span></h2></div><div class="card-body">
          ${setRow(esc(t('set.currency')), esc(t('set.currencyDesc')), U.seg('currency', [['XOF', 'FCFA (XOF)'], ['EUR', 'EUR (€)']], s.currency, 'data-segcur'))}
          ${numField(t('set.eurRate'), 'eurRate', s.eurRate, 'FCFA / EUR', 'min="0.001" step="any"')}
          <h3 class="small">${esc(t('set.sonabhy'))}</h3>
          <div class="form-grid-4">${numField(t('fuel.diesel'), 'fp_diesel', s.fuelPrices.diesel, 'FCFA/L')}${numField(t('fuel.petrol'), 'fp_petrol', s.fuelPrices.petrol, 'FCFA/L')}${numField(t('fuel.lpg'), 'fp_lpg', s.fuelPrices.lpg, 'FCFA/L')}${numField(t('fuel.electric'), 'fp_electric', s.fuelPrices.electric, 'FCFA/kWh')}</div>
          ${setRow(esc(t('set.units')), esc(t('set.unitsDesc')), U.seg('units', [['l100', t('set.l100')], ['kml', t('set.kml')]], s.units, 'data-segunits'))}
          ${numField(t('set.theft'), 'theftThreshold', s.theftThreshold, 'L/100km', 'min="0" step="0.5"')}
          ${setRow(esc(t('set.lang')), esc(t('set.langDesc')), `<div data-testid="set-lang">${U.seg('lang', [['nl', 'Nederlands'], ['en', 'English'], ['fr', 'Français'], ['mos', 'Mooré'], ['dyu', 'Dioula']], s.lang, 'wrap data-seglang')}</div>`, '')}
          ${setRow(esc(t('set.theme')), esc(t('set.themeDesc')), U.seg('theme', [['dark', t('set.dark'), 'moon'], ['light', t('set.light'), 'sun']], s.theme, 'data-segtheme'), '')}
          ${f.isOn('roles') && ((a => a && (a.role === 'admin' || (a.perms && a.perms.admin)))(f.currentAccount && f.currentAccount())) ? setRow(esc(t('set.role')), esc(t('set.roleDesc')), U.select('role', [['owner', t('set.role.owner')], ['dispatcher', t('set.role.dispatcher')], ['driver', t('set.role.driver')]], s.role, 'data-set data-testid="sel-role"')) : ''}
        </div></section>` +
        /* ---- 3. Beheer ---- */
        `<section class="card" data-testid="settings-categories"><div class="card-head"><h2>${icon('sliders')}<span>${esc(t('set.manage'))}</span></h2></div><div class="card-body">
          <h3 class="small">${esc(t('set.categories'))}</h3><div class="set-list">${catRows}</div>
          <form class="inline-form cat-form" data-cat-add data-testid="cat-add">${U.input('nl', `placeholder="${esc(t('set.catNameNl'))}" required maxlength="30" data-testid="inp-cat-nl"`)}${U.input('fr', `placeholder="${esc(t('set.catNameFr'))}" required maxlength="30" data-testid="inp-cat-fr"`)}<input type="color" name="color" value="#3b82f6" class="color" aria-label="${esc(t('set.color'))}"><button type="submit" class="btn btn-primary btn-sm">${icon('plus')}<span>${esc(t('a.add'))}</span></button></form>
          ${f.isOn('recurring') ? `<h3 class="small">${esc(t('set.recurring'))}</h3><div class="set-list">${recRows || U.empty(t('rec.empty'))}</div><button type="button" class="btn btn-ghost btn-sm" data-rec-add data-testid="btn-add-recurring">${icon('plus')}<span>${esc(t('rec.add'))}</span></button>` : ''}
          <h3 class="small">${esc(t('nav.vehicles'))}</h3><div class="set-list">${vs.map(v => `<div class="set-row"><i class="dot" style="background:${U.vehColor(v)}"></i><div class="set-txt"><b>${esc(v.name)}</b><div class="muted small">${esc(v.plate)}${v.archived ? ' · ' + esc(t('veh.archived')) : ''}</div></div></div>`).join('')}</div><button type="button" class="btn btn-ghost btn-sm" data-nav-veh>${icon('car')}<span>${esc(t('veh.manage'))}</span></button>
        </div></section>` +
        /* ---- 3b. Kaart & GPS ---- */
        `<section class="card" data-testid="settings-map"><div class="card-head"><h2>${icon('map')}<span>${esc(t('set.mapGps'))}</span></h2></div><div class="card-body">
          ${setRow(esc(t('set.mapLayer')), esc(t('set.mapLayerDesc')), `<div class="seg wrap" role="group" data-testid="sel-maplayer">${f.MAP_LAYERS.map(id => `<button type="button" class="${s.mapLayer === id ? 'on' : ''}" data-maplayer="${id}" aria-pressed="${s.mapLayer === id}" data-testid="maplayer-${id}">${esc(t('set.layer.' + id))}</button>`).join('')}</div>`)}
          <h3 class="small">${esc(t('set.gpsServer'))}</h3>
          ${U.field(t('set.gpsUrl'), U.input('gpsUrl', 'type="url" placeholder="https://traccar.example.org" data-set data-testid="inp-gps-url"', gs.url || ''))}
          <div class="form-grid-2">${U.field(t('set.gpsProtocol'), U.select('gpsProto', adapters.map(a => [a.id, `${a.name} (${a.transport}/${a.port})`]), gs.protocol, 'data-set data-testid="sel-gps-proto"'))}${numField(t('set.gpsRefresh'), 'gpsRefresh', gs.refreshSec || 10, 's', 'min="2" step="1"')}</div>
          <div class="btn-row"><button type="button" class="btn btn-ghost btn-sm" data-gps-test data-testid="btn-gps-test">${icon('zap')}<span>${esc(t('set.gpsTest'))}</span></button><span class="muted small" id="gpsTestRes" data-testid="gps-test-result" role="status"></span></div>
        </div></section>` +
        /* ---- 3c. Accounts ---- */
        `<section class="card" data-testid="settings-accounts"><div class="card-head"><h2>${icon('shield')}<span>${esc(t('set.accounts'))}</span></h2></div><div class="card-body">${f.isOn('accounts') ? U.accountsHtml() : `<p class="muted">${esc(t('set.accountsOff'))}</p><button type="button" class="btn btn-ghost" data-mod-on="accounts" data-testid="acc-enable">${icon('play')}<span>${esc(t('off.enable'))}</span></button>`}</div></section>` +
        /* ---- 4. Sync, sessie en updates ---- */
        `<section class="card" data-testid="settings-sync"><div class="card-head"><h2>${icon('refresh')}<span>${esc(t('sync.title'))}</span></h2></div><div class="card-body">
          <p class="note" data-testid="sync-status">${esc(t('sync.hint'))}</p>
          <div class="btn-row"><button type="button" class="btn btn-ghost btn-sm" data-sync-now data-testid="btn-sync-now">${icon('refresh')}<span>${esc(t('sync.now'))}</span></button><button type="button" class="btn btn-ghost btn-sm" data-update-check data-testid="btn-update-check">${icon('download')}<span>${esc(t('upd.check'))}</span></button><button type="button" class="btn btn-ghost btn-sm" data-tour-restart data-testid="btn-tour">${icon('info')}<span>${esc(t('set.tour'))}</span></button><button type="button" class="btn btn-danger-ghost btn-sm" data-clean-app data-testid="btn-clean">${esc(t('set.clean'))}</button><span class="muted small" data-testid="app-version">v${esc(window.FBF_BUILD?.version || '')}</span></div>
          <div data-testid="i18n-review"></div>
          </div></section>` +
        /* ---- 5. Data ---- */
        `<section class="card" data-testid="settings-data"><div class="card-head"><h2>${icon('database')}<span>${esc(t('set.data'))}</span></h2></div><div class="card-body">
          <div class="btn-grid"><button type="button" class="btn btn-ghost" data-backup data-testid="btn-backup">${icon('download')}<span>${esc(t('set.backup'))}</span></button><label class="btn btn-ghost file-btn">${icon('upload')}<span>${esc(t('set.restore'))}</span><input type="file" accept="application/json,.json" data-restore data-testid="inp-restore"></label><button type="button" class="btn btn-ghost" data-csv data-testid="btn-csv">${icon('table')}<span>${esc(t('set.csv'))}</span></button>${f.isOn('reports') ? `<button type="button" class="btn btn-ghost" data-wa data-testid="btn-whatsapp">${icon('chat')}<span>${esc(t('set.whatsapp'))}</span></button>` : ''}${(window.FBFSync?.conflicts?.() || []).length ? `<button type="button" class="btn btn-ghost" data-conflict-copy data-testid="btn-conflict-copy">${icon('download')}<span>${esc(t('sync.conflictCopy'))}</span></button>` : ''}<button type="button" class="btn btn-danger-ghost" data-reset data-testid="btn-reset">${icon('refresh')}<span>${esc(t('set.reset'))}</span></button></div>
          <p class="note">${esc(t('set.dataNote'))}</p></div></section>` + trashHtml(f);
    },
    after(root) {
      const f = F();
      const st = U.rs('setpage', () => ({ cat: navigator.webdriver ? 'modules' : 'general', picked: !!(navigator.webdriver || window.matchMedia('(min-width:861px)').matches) }));
      const MAP = { 'settings-modules': 'modules', 'settings-general': 'general', 'settings-categories': 'fleet', 'settings-map': 'fleet', 'settings-accounts': 'accounts', 'settings-sync': 'about', 'settings-data': 'data', 'settings-trash': 'data' };
      const labels = [['general', 'set.cat.general', 'globe'], ['modules', 'set.cat.modules', 'sliders'], ['fleet', 'set.cat.fleet', 'fuel'], ['accounts', 'set.cat.accounts', 'shield'], ['data', 'set.cat.data', 'database'], ['about', 'set.cat.about', 'info']];
      if (!root.querySelector('[data-setcat]')) {
        const nav = document.createElement('nav');
        nav.className = 'set-nav'; nav.dataset.testid = 'set-nav';
        nav.innerHTML = labels.map(([id, key, ic]) => `<button type="button" class="set-card${st.cat === id ? ' on' : ''}" data-setcat="${id}" data-testid="setcat-${id}">${icon(ic)}<span><b>${esc(t(key))}</b></span></button>`).join('');
        const head = root.querySelector('.page-head');
        (head || root).insertAdjacentElement(head ? 'afterend' : 'afterbegin', nav);
        root.querySelectorAll('section.card[data-testid]').forEach(sec => {
          const cat = MAP[sec.dataset.testid];
          if (!cat) return;
          sec.dataset.setSec = cat;
          sec.hidden = !(st.picked && st.cat === cat);
        });
        if (window.matchMedia('(max-width:860px)').matches && st.picked) {
          const back = document.createElement('button');
          back.type = 'button'; back.className = 'btn btn-ghost set-back'; back.dataset.setBack = '1'; back.dataset.testid = 'set-back'; back.textContent = t('set.back');
          const first = root.querySelector(`section[data-set-sec="${st.cat}"]`);
          if (first) first.before(back);
        }
      }
      U.delegate(root, 'click', '[data-setcat]', el => { st.cat = el.dataset.setcat; st.picked = true; try { localStorage.setItem('flottebf.langChosen', localStorage.getItem('flottebf.langChosen') || 'auto'); } catch (e) {} U.refresh(); });
      U.delegate(root, 'click', '[data-set-back]', () => { st.picked = false; U.refresh(); });
      /* modules */
      U.delegate(root, 'change', '[data-mod] input', el => { const id=el.closest('[data-mod]').dataset.mod; const was=f.isOn(id); try { f.setModule(id, el.checked); if (el.checked && !was) { const box=JSON.parse(localStorage.getItem('flottebf.pendingTips')||'{}'); box[id]=1; localStorage.setItem('flottebf.pendingTips', JSON.stringify(box)); } U.toast(t('msg.module' + (el.checked ? 'On' : 'Off'), { name:t('module.' + id) })); } catch (e) { el.checked=f.isOn(id); U.err(e); } });
      U.delegate(root, 'change', '[data-widget]', el => { f.setWidget(el.dataset.widget, el.checked); });
      U.delegate(root, 'click', '[data-preset]', el => { f.applyPreset(el.dataset.preset); U.toast(t('msg.preset', { name: t(f.PRESETS[el.dataset.preset].labelKey) })); });
      /* general */
      U.bindSeg(root, (name, val) => { if (name === 'lang') { try { localStorage.setItem('flottebf.langChosen', 'user'); } catch (e) {} f.updateSettings({ lang: val }); document.documentElement.lang = (val === 'mos' || val === 'dyu') ? 'fr' : val; U.refresh(); return; } if (name === 'currency') f.updateSettings({ currency: val }); else if (name === 'units') f.updateSettings({ units: val }); else if (name === 'theme') f.updateSettings({ theme: val }); });
      U.delegate(root, 'change', '[data-set]', el => { const k = el.name; const v = el.type === 'number' ? el.valueAsNumber : el.value.trim(); try {
        if (!el.reportValidity()) return;
        U.localSettingInput = k !== 'role';
        if (k === 'eurRate') f.updateSettings({ eurRate: v });
        else if (k.startsWith('fp_')) f.updateSettings({ fuelPrices: { [k.slice(3)]: v } });
        else if (k === 'theftThreshold') f.updateSettings({ theftThreshold: v });
        else if (k === 'role') f.updateSettings({ role: v });
        else if (k === 'googleMapsKey') f.updateSettings({ googleMapsKey: v });
        else if (k === 'gpsUrl' || k === 'gpsProto' || k === 'gpsRefresh') f.updateSettings({ gpsServer: { [k === 'gpsUrl' ? 'url' : k === 'gpsProto' ? 'protocol' : 'refreshSec']: v } });
        U.toast(t('msg.saved'));
      } catch (e) { U.err(e); } finally { U.localSettingInput = false; } });
      U.delegate(root, 'click', '[data-maplayer]', el => { try { f.updateSettings({ mapLayer: el.dataset.maplayer }); U.toast(t('msg.saved')); } catch (e) { U.err(e); } });
      if (f.isOn('accounts')) U.bindAccounts(root);
      /* categories */
      const ca = root.querySelector('[data-cat-add]');
      if (ca) ca.addEventListener('submit', e => { e.preventDefault(); try { f.saveCategory({ name: { nl: ca.elements.nl.value.trim(), fr: ca.elements.fr.value.trim() }, color: ca.elements.color.value }); U.toast(t('msg.saved')); } catch (err) { U.err(err); } });
      U.delegate(root, 'click', '[data-cat-edit]', el => {
        const cat=f.categories().find(c=>c.id===el.dataset.catEdit);
        U.dialog({ title:t('a.edit')+' · '+cat.name[U.settings().lang], body:`<form data-edit-category>${U.field(t('set.catNameNl'), U.input('nl','required maxlength="30"',cat.name.nl))}${U.field(t('set.catNameFr'), U.input('fr','required maxlength="30"',cat.name.fr))}${U.field(t('set.color'), `<input type="color" name="color" value="${esc(cat.color)}" aria-label="${esc(t('set.color'))}">`)}</form>`, actions:[{label:t('a.cancel')},{label:t('a.save'),kind:'btn-primary',onClick:dlg=>{
          const form=dlg.querySelector('form'); if(!form.reportValidity()) return false;
          const d=new FormData(form); try {f.saveCategory({...cat,name:{nl:d.get('nl').trim(),fr:d.get('fr').trim()},color:d.get('color')}); U.toast(t('msg.saved'));} catch(e){U.err(e);return false;}
        }}]});
      });
      U.delegate(root, 'click', '[data-cat-del]', el => U.confirm({ title: t('a.delete'), message: t('set.catDelMsg'), ok: t('a.delete'), danger: true, undo: 'trash' }).then(ok => { if (ok) { try { f.deleteCategory(el.dataset.catDel); U.toastDeleted(); } catch (e) { U.err(e); } } }));
      /* recurring */
      U.delegate(root, 'click', '[data-rec-add]', () => Fo.recurring(null));
      U.delegate(root, 'click', '[data-rec-edit]', el => Fo.recurring(f.recurring().find(r => r.id === el.dataset.recEdit)));
      U.delegate(root, 'click', '[data-rec-check]', el => { try { f.checkOffRecurring(el.dataset.recCheck); U.toast(t('msg.checkedOffSimple')); } catch (e) { U.err(e); } });
      U.delegate(root, 'click', '[data-rec-pause]', el => { f.stopRecurring(el.dataset.recPause); U.toast(t('msg.paused')); });
      U.delegate(root, 'click', '[data-rec-resume]', el => { f.resumeRecurring(el.dataset.recResume); U.toast(t('msg.resumed')); });
      U.delegate(root, 'click', '[data-rec-del]', el => U.confirm({ title: t('a.delete'), message: t('rec.delMsg'), ok: t('a.delete'), danger: true, undo: 'trash' }).then(ok => { if (ok) { try { f.deleteRecurring(el.dataset.recDel); U.toastDeleted(); } catch (e) { U.err(e); } } }));
      U.delegate(root, 'click', '[data-nav-veh]', () => { U.go('#/vehicles'); });
      U.delegate(root, 'change', '[data-lang-set]', el => { try { localStorage.setItem('flottebf.langChosen', 'user'); } catch (e) {} f.updateSettings({ lang: el.value }); document.documentElement.lang = el.value === 'mos' || el.value === 'dyu' ? 'fr' : el.value; U.toast(t('msg.lang')); });
      U.delegate(root, 'click', '[data-tour-restart]', () => { localStorage.removeItem('flottebf.tourDone'); window.FBFV5?.tour(0); });
      U.delegate(root, 'click', '[data-clean-app]', () => U.confirm({ title: t('set.clean'), message: t('set.clean'), ok: t('set.clean'), danger: true }).then(ok => { if (ok && f.resetClean) { f.resetClean(); localStorage.setItem('flottebf.demo', '0'); U.toast(t('msg.reset')); U.go('#/dashboard'); } }));
      U.delegate(root, 'click', '[data-sync-now]', () => {
        const S = window.FBFSync; if (!S) return;
        const out = root.querySelector('[data-testid="btn-sync-now"]');
        S.push().then(r => U.toast(r.ok ? t('sync.ok') : t('sync.err'))).catch(e => U.toast(e.message || t('sync.err'), 'error')).finally(() => { if (out) out.blur(); });
      });
      U.delegate(root, 'click', '[data-update-check]', () => { window.FBFUpdate?.manual(); });
      /* gps test */
      U.delegate(root, 'click', '[data-gps-test]', () => { const out = root.querySelector('#gpsTestRes'); out.textContent = t('set.gpsTesting'); f.testGpsServer().then(r => { out.textContent = r.simulated && r.ok ? r.message : r.ok ? t('set.gpsOk', { ms: r.latencyMs, msg: r.message }) : t('set.gpsFail', { msg: r.message }); }).catch(e => { out.textContent = t('set.gpsFail', { msg: e.message }); }); });
      /* data */
      U.delegate(root, 'click', '[data-backup]', () => { U.download(`flottebf-backup-${new Date().toISOString().slice(0, 10)}.json`, f.exportJSON(), 'application/json'); U.toast(t('msg.backup')); });
      U.delegate(root, 'click', '[data-conflict-copy]', () => U.downloadConflict());
      U.delegate(root, 'click', '[data-csv]', () => { U.download(`flottebf-export-${new Date().toISOString().slice(0, 10)}.csv`, f.exportCSV(), 'text/csv;charset=utf-8'); U.toast(t('msg.csv')); });
      U.delegate(root, 'click', '[data-wa]', () => U.reportDialog(U.settings().period));
      U.delegate(root, 'click', '[data-trash-restore]', el => { try { f.restoreTrash(el.dataset.trashRestore); U.toast(t('trash.restored')); } catch (e) { U.err(e); } });
      U.delegate(root, 'click', '[data-trash-purge]', el => { const e = f.trash().find(x => x.id === el.dataset.trashPurge); if (!e) return; U.confirm({ title: t('trash.purge'), message: t('trash.purgeMsg', { name: trashName(f, e) }), ok: t('trash.purge'), danger: true }).then(ok => { if (ok) { try { f.purgeTrash(e.id); U.toast(t('trash.purged')); } catch (err) { U.err(err); } } }); });
      U.delegate(root, 'click', '[data-trash-empty]', () => U.confirm({ title: t('trash.emptyAll'), message: t('trash.emptyMsg'), ok: t('trash.emptyAll'), danger: true }).then(ok => { if (ok) { f.emptyTrash(); U.toast(t('trash.emptied')); } }));
      U.delegate(root, 'click', '[data-reset]', () => U.confirm({ title: t('set.reset'), message: t('set.resetMsg'), ok: t('set.reset'), danger: true }).then(ok => { if (ok) { f.resetDemo(); U.toast(t('msg.reset')); } }));
      U.delegate(root, 'change', '[data-restore]', el => { const file = el.files && el.files[0]; if (!file) return; U.confirm({ title: t('set.restore'), message: t('set.restoreMsg'), ok: t('set.restore'), danger: true }).then(ok => { if (!ok) { el.value = ''; return; } el.value=''; U.readText(file).then(txt => { const r = f.importJSON(txt); if (r.ok) U.toast(t('msg.restored')); else U.toast(r.error || t('err.version'), 'error'); }).catch(() => U.toast(t('err.version'), 'error')); }); });
    }
  };
})(window.FBFUI);