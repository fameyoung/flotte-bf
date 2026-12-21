/* Globale foutenbuffer: altijd actief (ook als de Bug-module uit staat), max. 50 items in FBF.errorLog(). */
(function () {
  const log = (kind, msg, src) => { try { window.FBF && window.FBF.logError(kind, msg, src); } catch (e) { /* de buffer mag nooit zelf crashen */ } };
  const prev = window.onerror;
  window.onerror = function (message, source, line, col, error) {
    log('error', message, (error && error.stack) || `${source || ''}:${line || 0}:${col || 0}`);
    return typeof prev === 'function' ? prev.apply(this, arguments) : false;
  };
  window.addEventListener('unhandledrejection', e => { const r = e.reason; log('unhandledrejection', (r && r.message) || String(r), (r && r.stack) || ''); });
  const orig = console.error.bind(console), show = a => { try { return a instanceof Error ? (a.stack || a.message) : typeof a === 'string' ? a : JSON.stringify(a); } catch (e) { return String(a); } };
  console.error = (...args) => { log('console', args.map(show).join(' '), ''); orig(...args); };
})();
/* FlotteBF Pro v3.5 — shared shell, grouped module-aware hash navigation, account switcher and live updates. */
(function (U) {
  const {t,esc,icon,F}=U;
  const ROUTES={
    dashboard:{view:'dashboard',module:'dashboard',title:'nav.dashboard'},
    vehicles:{view:'vehicles',module:'vehicles',title:'nav.vehicles'},
    vehicle:{view:'vehicle_detail',module:'vehicles',title:'nav.vehicles'},
    fillup:{view:'fillup',module:'fillups',title:'nav.fillup'},
    expense:{view:'expense',module:'expenses',title:'nav.expense'},
    history:{view:'history',module:'history',title:'nav.history'},
    trips:{view:'trips',module:'trips',title:'nav.trips'},
    flow:{view:'flow',module:'flow',title:'nav.flow'},
    map:{view:'livemap',module:'livemap',title:'nav.livemap'},
    orchestrator:{view:'orchestrator',module:'orchestrator',title:'nav.orchestrator'},
    ledger:{view:'ledger',module:'ledger',title:'nav.ledger'},
    gps:{view:'gps',module:'gps',title:'nav.gps'},
    relations:{view:'relations',module:'relations',title:'nav.relations'},
    issues:{view:'issues',module:'issues',title:'nav.issues'},
    planner:{view:'planner',module:'planner',title:'nav.planner'},
    tariffs:{view:'tariffs',module:'tariffs',title:'nav.tariffs'},
    reports:{view:'reports',module:'reports',title:'nav.reports'},
    accounts:{view:'accounts',module:'accounts',title:'nav.accounts'},
    driver:{view:'driver',module:'driver',title:'nav.driver'},
    bugs:{view:'bugs',module:'bugs',title:'nav.bugs'},
    ideas:{view:'ideas',module:'ideas',title:'nav.ideas'},
    maintenance:{view:'maintenance',module:'maintenance',title:'nav.maintenance'},
    depots:{view:'depots',module:'depots',title:'nav.depots'},
    inbox:{view:'inbox',module:null,title:'nav.inbox'},
    settings:{view:'settings',module:null,title:'nav.settings'}
  };
  /* Rustige navigatiegroepen: Overzicht/Roadlog · Operaties & Kaart · Beheer · Instellingen */
  const GROUPS=[
    ['overview','nav.g.overview',[['dashboard','dashboard'],['vehicles','car'],['maintenance','wrench'],['history','history']]],
    ['ops','nav.g.ops',[['trips','kanban'],['map','map'],['planner','calendar'],['depots','pin'],['driver','truck'],['flow','workflow'],['gps','radio']]],
    ['admin','nav.g.admin',[['relations','users'],['issues','alert'],['tariffs','banknote'],['reports','invoice'],['ledger','wallet'],['accounts','shield']]]
  ];
  const NAV=GROUPS.flatMap(g=>g[2]);
  const DRIVER_HIDDEN=['orchestrator','ledger','flow','gps'];
  /* Rechten per scherm (any-of); '*' = iedereen. Beheerder (perm admin) mag alles. */
  const NEED={dashboard:['costs'],vehicles:['costs','dispatch'],vehicle:['costs','dispatch'],fillup:['costs','dispatch','ownOnly'],expense:['costs','dispatch','ownOnly'],history:['costs'],flow:['dispatch'],orchestrator:['dispatch'],ledger:['costs'],gps:['admin'],settings:['admin'],accounts:['admin'],inbox:['admin'],relations:['dispatch'],planner:['dispatch'],tariffs:['costs'],reports:['costs','export']};
  const isAdminAccount=a=>!!(a&&(a.role==='admin'||(a.perms&&a.perms.admin)));
  const canSee=(id,s=U.settings())=>{
    const f=F(),a=f&&f.currentAccount?f.currentAccount():null;
    if(id==='inbox') return isAdminAccount(a);
    const route=ROUTES[id],module=route?.module??id;
    /* Beheerder ziet elke ingeschakelde module, ook als de voorbeeldrol 'driver' is. */
    if(!isAdminAccount(a) && f.isOn('roles') && s.role==='driver' && DRIVER_HIDDEN.includes(module)) return false;
    if(!f.isOn('accounts')) return true;
    const need=NEED[id];
    return !need||need.some(p=>f.can(p));
  };
  U.canSee=canSee;
  const enabledNav=()=>NAV.filter(([id])=>F().isOn(ROUTES[id].module) && canSee(id));
  const home=()=>{
    const a=F()&&F().currentAccount?F().currentAccount():null;
    if(a&&a.role==='driver'&&canSee('driver')) return 'driver';
    return enabledNav()[0]?.[0]??(canSee('settings')?'settings':'trips');
  };
  const LOGO='<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" class="logo-bg"/><path d="M8 21a8 8 0 0 1 16 0" class="logo-arc"/><path d="M16 21l5-6" class="logo-needle"/><path d="M9 25h5M18 25h5" class="logo-base"/></svg>';
  const parse=()=>{
    const [path,qs]=location.hash.replace(/^#\/?/,'').split('?');
    const seg=path.split('/').filter(Boolean);
    if(!Object.hasOwn(ROUTES,seg[0])) seg.splice(0,seg.length,home());
    if(seg[0]==='orchestrator'){ try { const st=U.rs('map',()=>({mode:'route'})); st.mode='route'; } catch(e){} seg.splice(0,seg.length,'map'); if(location.hash.startsWith('#/orchestrator')) history.replaceState(null,'','#/map'); }
    return {seg,query:new URLSearchParams(qs||''),path:seg[0]};
  };
  const linkSettings=()=>canSee('settings')?`<a class="btn btn-primary" href="#/settings" data-nav="#/settings" data-testid="off-to-settings">${icon('settings')}<span>${esc(t('nav.settings'))}</span></a>`:'';
  const moduleOff=mod=>U.notice(t('off.title',{name:t('module.'+mod)}),t('off.msg'),linkSettings()+(canSee('settings')?`<button type="button" class="btn btn-ghost" data-mod-on="${esc(mod)}" data-testid="off-enable">${icon('play')}<span>${esc(t('off.enable'))}</span></button>`:''));
  const acct=()=>F().isOn('accounts')?F().currentAccount():null;
  const roleLabel=a=>t('acc.role.'+a.role);
  const accountChip=(cls)=>{
    const a=acct(); if(!a) return '';
    const initials=a.name.split(/\s+/).map(x=>x.replace(/^[^A-Za-zÀ-ÿ0-9]+/,'')).filter(Boolean).map(x=>x[0]).join('').slice(0,2).toUpperCase()||'?';
    return `<button type="button" class="acc-switch ${cls||''}" data-acc-switch data-testid="acc-switch" aria-label="${esc(t('acc.switch'))}"><span class="acc-av">${esc(initials)}</span><span class="acc-meta"><b>${esc(a.name)}</b><small>${esc(roleLabel(a))}</small></span>${icon('down')}</button>`;
  };
  function renderShell(active){
    const navKeep = document.querySelector('#sidebar .nav');
    const navY = navKeep ? navKeep.scrollTop : 0;
    const f=F(),s=U.settings(),items=enabledNav(),brand=`<a class="brand" href="#/${home()}" data-nav="#/${home()}" aria-label="FlotteBF Pro">${LOGO}<span class="brand-name">FlotteBF<small>Pro</small></span></a>`;
    document.body.classList.toggle('is-collapsed',s.sidebarCollapsed);
    const item=([id,ic],kind='nav-item')=>{
      const logical=ROUTES[id].module??id, label=t(kind==='tab'&&id==='dashboard'?'nav.home':ROUTES[id].title);
      return `<a class="${kind}${active===id?' on':''}" href="#/${id}" data-nav="#/${id}" data-tour="tour-${id}" data-testid="${kind==='tab'?'tab':'nav'}-${logical}" title="${esc(label)}"${active===id?' aria-current="page"':''}>${icon(ic)}<span>${esc(label)}</span></a>`;
    };
    const lang='';
    const theme=(attrs)=>`<button type="button" class="icon-btn" data-theme-toggle ${attrs} aria-label="${esc(t('set.theme'))}">${icon(s.theme==='dark'?'moon':'sun')}</button>`;
    const quickAdd=(id,module,i,style)=>f.isOn(module)&&canSee(id)?`<a class="btn ${style} btn-block" href="#/${id}" data-nav="#/${id}" data-testid="btn-${id}" title="${esc(t(ROUTES[id].title))}">${icon(i)}<span>${esc(t(ROUTES[id].title))}</span></a>`:'';
    const settings=['settings','settings'], showSettings=canSee('settings');
    // Gegroepeerde zijbalk: elke groep krijgt een rustige kop; lege groepen verdwijnen.
    const nav=GROUPS.map(([gid,gkey,list])=>{
      const shown=list.filter(([id])=>items.some(x=>x[0]===id));
      return shown.length?`<div class="nav-group" data-testid="navgroup-${gid}"><div class="nav-gh">${esc(t(gkey))}</div>${shown.map(e=>item(e)).join('')}</div>`:'';
    }).join('');
    const bugBtn=`<button type="button" class="btn btn-ghost btn-block" data-feedback data-testid="btn-feedback" title="${esc(t('fb.report'))}">${icon('chat')}<span>${esc(t('fb.report'))}</span></button>`;
    const cmdk=`<button type="button" class="cmdk" data-cmdk data-testid="cmdk-open">${icon('search')}<span>${esc(t('cmdk.short'))}</span><kbd>Ctrl K</kbd></button>`;
    const helpBtn=()=>`<button type="button" class="icon-btn" data-tour-open data-testid="btn-help" aria-label="${esc(t('tour.help'))}" title="${esc(t('tour.help'))}">?</button>`;
    const quick=quickAdd('fillup','fillups','fuel','btn-primary')+quickAdd('expense','expenses','receipt','btn-ok')+bugBtn;
    const sidebar=`<aside class="sidebar" id="sidebar" aria-label="${esc(t('a.mainNav'))}">${brand}${cmdk}<nav class="nav">${nav}${canSee('inbox')?`<div class="nav-group" data-testid="navgroup-inbox"><a class="nav-item${active==='inbox'?' on':''}" href="#/inbox" data-nav="#/inbox" data-testid="nav-inbox">${icon('clipboard')}<span>${esc(t('nav.inbox'))}</span></a></div>`:''}</nav>
      ${showSettings?`<div class="side-pin">${item(settings)}</div>`:''}
      ${quick?`<div class="side-cta">${quick}</div>`:''}
      ${accountChip('side')}
      <div class="side-foot">${window.FBFUpdate?.badgeHtml?.()||''}${helpBtn()}${theme('id="themeBtn" data-testid="btn-theme"')}<button type="button" class="icon-btn" id="collapseBtn" title="${esc(t('a.collapse'))}" aria-label="${esc(t('a.collapse'))}" data-testid="btn-collapse">${icon('panel')}</button>${lang}</div></aside>`;
    // Vaste middenpositie voor de + FAB, ook als sommige modules uit staan.
    const short=items.slice(0,3),tab=i=>short[i]?item(short[i],'tab'):'<span class="tab" aria-hidden="true"></span>';
    const canAdd=['fillups','expenses','trips','issues','bugs'].some(m=>f.isOn(m));
    const add=`<button type="button" class="tab-add" data-fab aria-label="${esc(t('a.add'))}" data-testid="fab"${!canAdd?' disabled':''}>${icon('plus')}</button>`;
    const lastTab=showSettings?item(settings,'tab'):`<button type="button" class="tab" data-mobile-menu aria-label="${esc(t('a.mainNav'))}">${icon('more')}<span>${esc(t('a.more'))}</span></button>`;
    const mtop=`<header class="mtop"><button type="button" class="icon-btn" data-mobile-menu data-testid="mobile-modules" aria-label="${esc(t('a.mainNav'))}">${icon('menu')}</button>${brand}<div class="mtop-r">${window.FBFUpdate?.badgeHtml?.()||''}<button type="button" class="icon-btn" data-cmdk data-testid="cmdk-open-m" aria-label="${esc(t('cmdk.short'))}">${icon('search')}</button>${helpBtn()}${theme('')}${lang}</div></header>`;
    document.getElementById('shell').innerHTML=`${mtop}${window.FBFUpdate?.barHtml?.()||''}${window.FBFSync?.barHtml?.()||''}${sidebar}<main class="main" id="main"><div class="page" id="page" data-testid="page"></div></main><nav class="tabbar" aria-label="${esc(t('a.mainNav'))}">${tab(0)}${tab(1)}${add}${tab(2)}${lastTab}</nav>`;
    const navNow = document.querySelector('#sidebar .nav');
    if (navNow) navNow.scrollTop = navY;
  }
  /* ---------- Account-wisselaar (zijbalk én mobiel menu) ---------- */
  function accountSwitcher(){
    const f=F(),list=f.accounts(),cur=f.currentAccount(),needPin=U.settings().requirePin;
    const rows=list.map(a=>`<button type="button" class="acc-pick${cur&&a.id===cur.id?' on':''}" data-pick="${esc(a.id)}" data-testid="acc-pick-${esc(a.id)}"${a.status!=='active'?' disabled':''}><span class="acc-av">${esc(a.name.split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase())}</span><span class="acc-meta"><b>${esc(a.name)}</b><small>${esc(roleLabel(a))}${a.status!=='active'?' · '+esc(t('acc.status.blocked')):''}</small></span>${cur&&a.id===cur.id?icon('check'):''}</button>`).join('');
    U.dialog({title:t('acc.switch'),body:`<div class="acc-picklist" data-testid="acc-picklist">${rows}</div>${needPin?`<p class="note">${esc(t('acc.pinNote'))}</p>`:''}<div class="btn-row"><button type="button" class="btn btn-ghost" data-logout data-testid="btn-logout">${esc(t('auth.out'))}</button></div>`,autoFocus:false,
      onOpen:(dlg,close)=>{
        const body=dlg.querySelector('.dlg-body'),go=(id,pin)=>{const r=f.switchAccount(id,pin);if(r.ok){close();U.toast(t('acc.switched',{name:f.currentAccount().name}));const p=parse().path;if(!canSee(p==='vehicle'?'vehicles':p)&&home()!==p)U.go('#/'+home());}return r;};
        body.addEventListener('click',e=>{
          const out=e.target.closest('[data-logout]'); if(out){close(); window.FBFAuth?.logout(); return;}
          const b=e.target.closest('[data-pick]'); if(!b) return;
          const id=b.dataset.pick,acc=list.find(a=>a.id===id);
          if(!needPin){const r=go(id);if(!r.ok)U.toast(r.error,'error');return;}
          body.innerHTML=`<form class="acc-pinform" data-testid="acc-pinform"><p><b>${esc(acc.name)}</b></p>${U.field(t('acc.pin'),`<input class="input" name="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" required data-testid="acc-pin-input">`)}<div class="btn-row"><button type="button" class="btn btn-ghost" data-pin-back>${esc(t('a.back'))}</button><button type="submit" class="btn btn-primary" data-testid="acc-pin-ok">${icon('check')}<span>${esc(t('a.ok'))}</span></button></div><div class="acc-err" data-testid="acc-pin-error" role="alert"></div></form>`;
          const form=body.querySelector('form');form.pin.focus();
          form.addEventListener('submit',ev=>{ev.preventDefault();const r=go(id,form.pin.value);if(!r.ok){form.querySelector('.acc-err').textContent=r.error;form.pin.value='';form.pin.focus();}});
          form.querySelector('[data-pin-back]').addEventListener('click',()=>{close();accountSwitcher();});
        });
      }});
  }
  U.accountSwitcher=accountSwitcher;
  function bindShell(shell){
    const f=F();
    const change=patch=>{try{f.updateSettings(patch);}catch(e){U.err(e);}};
    U.delegate(shell,'click','[data-theme-toggle]',()=>{ const next=U.settings().theme==='dark'?'light':'dark'; change({theme:next}); try{ if(window.FlotteAndroid&&FlotteAndroid.setTheme) FlotteAndroid.setTheme(next); }catch(e){} });
    U.delegate(shell,'click','#collapseBtn',()=>change({sidebarCollapsed:!U.settings().sidebarCollapsed}));
    U.delegate(shell,'click','[data-cmdk]',()=>window.FBFV6&&FBFV6.open());
    U.delegate(shell,'click','[data-tour-open]',()=>{ window.__FBF_TOUR=true; window.FBFV5&&FBFV5.tour&&FBFV5.tour(0); });
    U.delegate(shell,'click','[data-lang]',el=>{if(el.dataset.lang!==U.settings().lang) change({lang:el.dataset.lang});});
    U.delegate(shell,'click','[data-acc-switch]',()=>accountSwitcher());
    U.delegate(shell,'click','[data-feedback]',()=>U.reportFeedback?.());
    U.delegate(shell,'click','[data-mobile-menu]',()=>{
      const a=acct(),menu=[];
      if(a) menu.push({label:a.name,sub:t('acc.switch')+' · '+roleLabel(a),icon:'shield',color:'var(--purple)',onClick:()=>accountSwitcher()});
      for(const [,,list] of GROUPS) for(const [id,ic] of list) if(enabledNav().some(x=>x[0]===id)) menu.push({label:t(ROUTES[id].title),icon:ic,color:'var(--accent)',onClick:()=>U.go('#/'+id)});
      if(canSee('inbox')) menu.push({label:t('nav.inbox'),icon:'clipboard',color:'var(--warn)',onClick:()=>U.go('#/inbox')});
      if(canSee('settings')) menu.push({label:t('nav.settings'),icon:'settings',color:'var(--accent)',onClick:()=>U.go('#/settings')});
      menu.push({label:t('fb.report'),icon:'chat',color:'var(--ok)',onClick:()=>U.reportFeedback?.()});
      menu.push({label:t('auth.out'),icon:'x',color:'var(--danger)',onClick:()=>window.FBFAuth?.logout()});
      U.sheet(menu,t('a.mainNav'),'drawer');
    });
    U.delegate(shell,'click','[data-fab]',()=>{
      const items=[];
      if(f.isOn('fillups')&&canSee('fillup')) items.push({label:t('nav.fillup'),sub:t('sheet.fillup'),icon:'fuel',color:'var(--accent)',onClick:()=>U.go('#/fillup')});
      if(f.isOn('expenses')&&canSee('expense')) items.push({label:t('nav.expense'),sub:t('sheet.expense'),icon:'receipt',color:'var(--ok)',onClick:()=>U.go('#/expense')});
      if(f.isOn('issues')) items.push({label:t('iss.new'),sub:t('sheet.issue'),icon:'alert',color:'var(--danger)',onClick:()=>{U.go('#/issues');setTimeout(()=>U.forms.issue?.(null),60);}});
      if(f.isOn('bugs')) items.push({label:t('bug.reportShort'),sub:t('bug.sheet'),icon:'alert',color:'var(--warn)',onClick:()=>U.reportBug?.()});
      if(f.isOn('trips')&&f.can('dispatch')) items.push({label:t('trips.newTrip'),sub:t('sheet.trip'),icon:'truck',color:'var(--warn)',onClick:()=>U.forms.order(null)});
      if(items.length) U.sheet(items,t('sheet.title'));
    });
  }
  let currentPath;
  function render(){
    const f=F(),shell=document.getElementById('shell');
    if(!f||!shell){if(shell)shell.innerHTML=U.notice('Backend niet geladen / Données indisponibles','js/store.js','');return;}
    const {seg,query,path}=parse(),route=ROUTES[path],s=U.settings();
    document.documentElement.dataset.theme=s.theme;
    document.documentElement.lang=s.lang;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content',s.theme==='light'?'#F4F6FA':'#080C15');
    try{ if(window.FlotteAndroid&&FlotteAndroid.setTheme) FlotteAndroid.setTheme(s.theme==='light'?'light':'dark'); }catch(e){}
    const off=route.module&&!f.isOn(route.module), restricted=!canSee(path==='vehicle'?'vehicles':path,s);
    if(path!==currentPath||off||restricted){U.updateLive=null;U.onGeofence=null;U.stopGps();U.stopGpsSim();U.onLeave?.();U.onLeave=null;}
    if(path!==currentPath){currentPath=path;U.routeState={};U.openDd=null;}
    renderShell(path==='vehicle'?'vehicles':path);
    const p=document.getElementById('page'),ctx={seg,query,id:seg[1],route},view=U.views[route.view];
    if(off||restricted){p.classList.add('page-narrow');p.innerHTML=restricted?U.notice(t('off.role'),t('off.roleDesc'),linkSettings()):moduleOff(route.module);}
    else if(view){p.classList.add(view.wide?'page-wide':'page-narrow');view.render(p,ctx);view.after?.(p,ctx);}
    else {p.classList.add('page-narrow');p.innerHTML=U.notice(t('mod.missing'),t('mod.missingMsg'),`<a class="btn btn-primary" href="#/${home()}" data-nav="#/${home()}">${icon('back')}<span>${esc(t('a.back'))}</span></a>`);}
    document.title=`${t(route.title)} · FlotteBF Pro`;
    if (window.__fbfNoteForm) window.__fbfNoteForm();
    if(U.pendingTop){U.pendingTop=false;window.scrollTo(0,0);}
  }
  U.refresh=()=>{
    const y=window.scrollY,active=document.activeElement, row=active?.closest?.('[data-testid]'), tid=row?.dataset.testid;
    const focusInside=tid && tid!=='page' && row!==active && active.matches('input,select,button,textarea'),tag=focusInside?active.tagName:null;
    const named=!focusInside&&tid==='page' && active.matches('input[name],select[name],textarea[name]')?active.name:null;
    const caret=named&&typeof active.selectionStart==='number'?[active.selectionStart,active.selectionEnd]:null;
    render();
    if(named){
      const next=document.querySelector(`#page ${active.tagName}[name="${CSS.escape(named)}"]`);
      next?.focus({preventScroll:true}); if(caret)next?.setSelectionRange(...caret);
    } else if(tid&&tid!=='page'){
      const next=document.querySelector(`[data-testid="${CSS.escape(tid)}"]`);
      (tag?next?.querySelector(tag):next)?.focus({preventScroll:true});
    }
    window.scrollTo(0,y);
  };
  U.render=render;
  function startApp(){
    if(!location.hash) U.pendingTop=true;
    if(F()) bindShell(document.getElementById('shell'));
    document.addEventListener('click',e=>{
      const nav=e.target.closest('[data-nav]');
      if(nav){e.preventDefault();const h=nav.dataset.nav;if(location.hash===h)U.refresh();else U.go(h);return;}
      const back=e.target.closest('[data-back]');
      if(back){e.preventDefault();if(history.length>1)history.back();else U.go('#/'+home());return;}
      const on=e.target.closest('[data-mod-on]');
      if(on){try{F().setModule(on.dataset.modOn,true);U.toast(t('msg.moduleOn',{name:t('module.'+on.dataset.modOn)}));}catch(err){U.err(err);}}
    });
    window.addEventListener('hashchange',()=>{U.pendingTop=true;U.render();});
    F()?.subscribe((_state,kind)=>{
      if(kind==='gps'){U.updateLive?.();return;}
      if(kind==='geofence'){U.onGeofence?.();U.updateLive?.();return;}
      if(kind==='settings'&&U.localSettingInput)return;
      U.refresh();
    });
    U.render();
    // Sync-conflict of geweigerde opslag: eerlijk melden, met de conflictkopie meteen te downloaden.
    window.FBFSync?.onNotice?.(n=>{
      const msg=(n.kind==='refused'?U.t('sync.refused',{msg:n.message||''}):U.t('sync.conflict'))+(n.saved===false?' '+U.t('sync.notSaved'):'');
      U.toast(msg,'error',{label:U.t('sync.conflictCopy'),onClick:()=>U.downloadConflict()});
    });
    window.FBFSync?.start?.();
    window.FBFUpdate?.start?.();
    const isNative=()=>!!(window.__TAURI_INTERNALS__||window.__TAURI__||window.FlotteAndroid||location.hostname==='tauri.localhost'||location.hostname==='appassets.local');
    if(isNative()&&'serviceWorker' in navigator){
      const hadCtrl=!!navigator.serviceWorker.controller;
      navigator.serviceWorker.getRegistrations().then(async rs=>{
        const removed=rs.length>0;
        await Promise.all(rs.map(r=>r.unregister().catch(()=>{})));
        if(window.caches){
          const ks=await caches.keys().catch(()=>[]);
          await Promise.all(ks.map(k=>caches.delete(k).catch(()=>{})));
        }
        if((hadCtrl||removed)&&!sessionStorage.getItem('flottebf.swCleared')){
          sessionStorage.setItem('flottebf.swCleared','1');
          location.reload();
        }
      }).catch(()=>{});
    }else if(!isNative()&&'serviceWorker' in navigator&&/^https?:/.test(location.protocol)) navigator.serviceWorker.register('./sw.js').catch(()=>{});
  }
  function applyDeviceLang(){
    let chosen='';
    try { chosen=localStorage.getItem('flottebf.langChosen')||''; } catch(e){ return; }
    if(chosen==='user') return;
    const nav=(navigator.languages&&navigator.languages[0])||navigator.language||(Intl.DateTimeFormat().resolvedOptions().locale)||'fr';
    const code=/^en/i.test(nav)?'en':/^nl/i.test(nav)?'nl':/^fr/i.test(nav)?'fr':'fr';
    try { F()?.updateSettings({lang:code}); localStorage.setItem('flottebf.langChosen','auto'); document.documentElement.lang=code; } catch(e){}
  }
  function boot(){
    const go=()=>startApp();
    applyDeviceLang();
    if(window.FBFAuth && FBFAuth.mustLock()) FBFAuth.gate(go);
    else go();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})(window.FBFUI);
