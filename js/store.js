/* Shared Roadlog/Fleetbase application state. Money is stored in integer XOF. */
window.FBF = (() => {
  'use strict';
  const KEY = 'flottebf.v3', DEMO_KEY = 'flottebf.demo.v3', DAY = 86400000;
  const clone = x => JSON.parse(JSON.stringify(x));
  const uid = () => Date.now().toString(36)+Math.random().toString(36).slice(2,10);
  const now = () => new Date().toISOString().slice(0,16); // Burkina Faso runs on UTC.
  const today = () => now().slice(0,10);
  const text = x => typeof x === 'string';
  const nonempty = x => text(x) && !!x.trim();
  const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const finite = (n,min=0,max=Infinity) => Number.isFinite(n) && n>=min && n<=max;
  const xof = (n,min=0) => Number.isSafeInteger(n) && n>=min;
  const numeric = x => typeof x==='number' || nonempty(x)?Number(x):NaN;
  const money = x => Math.round(numeric(x));
  const validId = x => text(x) && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(x) && x!=='constructor';
  const isDate = x => {
    if (!text(x) || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(x) || !Number.isFinite(Date.parse(x))) return false;
    return new Date(`${x.slice(0,10)}T00:00:00Z`).toISOString().slice(0,10)===x.slice(0,10);
  };
  const dateOrder = (a,b) => Date.parse(a.date)-Date.parse(b.date);
  const photoOK = x => x==null || (text(x) && /^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(x));
  const sum = a => a.reduce((n,x)=>n+x,0);
  const BASE=['dashboard','vehicles','fillups','expenses','recurring','receipts','fuel_alert','history'];
  const OPS=['trips','flow','livemap','orchestrator','gps','geofences','playback','planner','driver','maintenance','depots'];
  const ADMIN=['ledger','relations','issues','tariffs','reports','accounts','roles','ideas','bugs'];
  const OLD_IDS=[...BASE,'trips','flow','livemap','orchestrator','ledger','gps','reports','roles'];
  const NEW_IDS=['relations','issues','geofences','playback','planner','driver','tariffs','accounts','dashlayout','ideas','bugs','maintenance','depots'];
  const presets = {bare:['dashboard','vehicles','fillups','expenses','receipts'],roadlog_basic:[...BASE,'dashlayout','bugs','maintenance','depots'],roadlog_gps:[],full_pro:[],driver_mobile:['driver','issues','fillups','expenses','receipts','trips','livemap','history','bugs','ideas','maintenance']};
  presets.roadlog_gps=[...presets.roadlog_basic,'gps','livemap','geofences','playback'];
  presets.full_pro=[...BASE,'dashlayout',...OPS,...ADMIN];
  const ids=presets.full_pro;
  const PRESETS=Object.freeze(Object.fromEntries(Object.entries(presets).map(([id,modules])=>[id,Object.freeze({labelKey:'preset.'+id,modules:Object.freeze(modules)})])));
  const MODULES=Object.freeze(ids.map(id=>Object.freeze({id,group:OPS.includes(id)?'ops':ADMIN.includes(id)?'admin':'roadlog',labelKey:'module.'+id,descKey:'module.'+id+'.desc',default:presets.roadlog_basic.includes(id)})));
  const WIDGETS=Object.freeze(['due_soon','period_total','spending_chart','vehicle_cards','money_breakdown','averages','recent','planner_w','map_mini','workshop','fuel_board','depot_board','inbox_w']);
  const CITIES=Object.freeze([
    {name:'Ouagadougou',lat:12.3714,lon:-1.5197},{name:'Bobo-Dioulasso',lat:11.1772,lon:-4.2979},{name:'Kaya',lat:13.0917,lon:-1.0844},
    {name:'Koudougou',lat:12.2526,lon:-2.3627},{name:'Boromo',lat:11.7454,lon:-2.9301},{name:'Dédougou',lat:12.4634,lon:-3.4608}
  ].map(Object.freeze));
  const CORRIDORS=Object.freeze([['Ouagadougou','Koudougou'],['Koudougou','Boromo'],['Boromo','Bobo-Dioulasso'],['Ouagadougou','Kaya'],['Boromo','Dédougou']].map(Object.freeze));
  const MAP_LAYERS=['auto','dark','osm','satellite','google'], LOC_TYPES=['depot','customer','weighbridge','fuel'], DRIVER_STATUSES=['active','inactive'];
  const ISSUE_TYPES=['breakdown','damage','tire','fine','other'], PRIORITIES=['low','medium','high','critical'], ISSUE_STATUSES=['open','progress','resolved'];
  const ACCOUNT_ROLES=['admin','dispatcher','driver','accountant','viewer'], PERMS=['costs','admin','dispatch','ownOnly','export'], ALERTS=['enter','exit','both'];
  const ROLE_PERMS=Object.freeze({admin:{costs:true,admin:true,dispatch:true,ownOnly:false,export:true},dispatcher:{costs:false,admin:false,dispatch:true,ownOnly:false,export:false},driver:{costs:false,admin:false,dispatch:false,ownOnly:true,export:false},accountant:{costs:true,admin:false,dispatch:false,ownOnly:false,export:true},viewer:{costs:false,admin:false,dispatch:false,ownOnly:false,export:false}});
  const STEP_STATUS=Object.freeze(['assigned','started','started','enroute','enroute','delivered']), STATUS_STEP=Object.freeze({created:0,assigned:0,started:1,enroute:3,delivered:5});
  const ORDER_STATUSES=Object.freeze(['created','assigned','started','enroute','delivered']);
  const INVOICE_STATUSES=['draft','sent','paid','overdue','cancelled'];
  const PERIODS=['month','quarter','year','all'], INTERVALS=['weekly','monthly','quarterly','yearly'];
  const FUELS=['diesel','petrol','lpg','electric'], COLORS=['amber','blue','green','purple','red','cyan'];
  const presetFlags = id => Object.fromEntries(ids.map(key=>[key,PRESETS[id].modules.includes(key)]));
  const widgetDefaults = () => Object.fromEntries(WIDGETS.map(key=>[key,true]));
  const demo = () => ({...window.FBF_SEED(), modules:presetFlags('roadlog_basic'),widgets:widgetDefaults(),bugs:[],ideas:[],ops:{depots:[],jobs:[],places:{}},trash:[],trashGone:[]});
  const widgetOrderOK = a => Array.isArray(a) && a.length===WIDGETS.length && new Set(a).size===a.length && a.every(x=>WIDGETS.includes(x));
  const flagsOK = (flags, keys) => object(flags) && keys.every(k=>typeof flags[k]==='boolean');
  const gpsUrl = value => {
    if(!text(value)) return false;
    if(!value) return true;
    try {const u=new URL(value);return ['http:','https:'].includes(u.protocol) && !u.username && !u.password && !u.search && !u.hash;} catch {return false;}
  };
  const settingsOK = s => object(s) && ['XOF','EUR'].includes(s.currency) && finite(s.eurRate, Number.MIN_VALUE)
    && object(s.fuelPrices) && FUELS.every(k=>xof(s.fuelPrices[k])) && ['l100','kml'].includes(s.units) && finite(s.theftThreshold)
    && ['nl','fr','en','mos','dyu'].includes(s.lang) && ['dark','light'].includes(s.theme) && typeof s.sidebarCollapsed==='boolean' && PERIODS.includes(s.period)
    && ['owner','dispatcher','driver'].includes(s.role) && object(s.gpsServer) && gpsUrl(s.gpsServer.url)
    && Object.hasOwn(window.FBF_GPS?.adapters ?? {},s.gpsServer.protocol) && Number.isInteger(s.gpsServer.refreshSec) && finite(s.gpsServer.refreshSec,2,3600)
    && Array.isArray(s.chartVehicles) && s.chartVehicles.every(validId)
    && MAP_LAYERS.includes(s.mapLayer) && text(s.googleMapsKey) && s.googleMapsKey.length<=120 && !/\s/.test(s.googleMapsKey) && typeof s.requirePin==='boolean' && widgetOrderOK(s.widgetOrder);
  const validRows = (rows, rule) => Array.isArray(rows) && rows.every(r=>object(r)&&validId(r.id)&&rule(r)) && new Set(rows.map(r=>r.id)).size===rows.length;
  const flowOK = f => {
    if(!object(f) || !validRows(f.nodes,n=>nonempty(n.label) && finite(n.x,-1e5,1e5) && finite(n.y,-1e5,1e5) && ['start','step','end'].includes(n.kind)) || !Array.isArray(f.edges)) return false;
    const nodes=new Set(f.nodes.map(n=>n.id));
    return f.edges.every(e=>object(e) && nodes.has(e.from) && nodes.has(e.to));
  };
  const catOK = c => object(c.name) && nonempty(c.name.nl) && nonempty(c.name.fr) && /^#[0-9a-f]{6}$/i.test(c.color);
  const vehicleOK = v => nonempty(v.name) && nonempty(v.plate) && FUELS.includes(v.fuel) && COLORS.includes(v.color)
    && finite(v.startKm) && xof(v.fixedMonthly) && typeof v.archived==='boolean' && (v.year==null || Number.isInteger(v.year)) && (v.photo==null || photoOK(v.photo));
  const recurringOK = r => nonempty(r.title) && xof(r.amount,1) && INTERVALS.includes(r.interval)
    && isDate(r.nextDate) && r.nextDate.length===10 && typeof r.active==='boolean';
  const foldS = x => String(x??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  const placeOK = p => object(p) && nonempty(p.name) && (p.lat==null||finite(p.lat,-90,90)) && (p.lon==null||finite(p.lon,-180,180));
  const podOK = p => object(p) && photoOK(p.signature) && photoOK(p.photo) && (p.receiver==null||text(p.receiver)) && (p.note==null||text(p.note)) && (p.time==null||isDate(p.time));
  const orderOK = o => nonempty(o.trackingId) && nonempty(o.client) && placeOK(o.pickup) && placeOK(o.dropoff) && ORDER_STATUSES.includes(o.status)
    && xof(o.revenue) && xof(o.price) && isDate(o.createdAt) && (o.eta==null || isDate(o.eta)) && ['high','low'].includes(o.etaConfidence)
    && (o.plannedAt==null||isDate(o.plannedAt)) && finite(o.distanceKm) && finite(o.tonnage) && Number.isInteger(o.driverStep) && o.driverStep>=0 && o.driverStep<=5
    && (o.pod==null||podOK(o.pod)) && (o.priceBreakdown==null||object(o.priceBreakdown)) && (o.customerId==null||validId(o.customerId));
  const driverOK = d => nonempty(d.name) && xof(d.walletBalance) && typeof d.online==='boolean' && (d.licenseNo==null||text(d.licenseNo)) && (d.licenseExpiry==null||(isDate(d.licenseExpiry)&&d.licenseExpiry.length===10)) && DRIVER_STATUSES.includes(d.status??'active');
  const customerOK = c => nonempty(c.name) && Number.isInteger(c.paymentDays) && c.paymentDays>=0 && c.paymentDays<=365 && ['contact','phone','address'].every(k=>text(c[k]));
  const locationOK = l => nonempty(l.name) && LOC_TYPES.includes(l.type) && finite(l.lat,-90,90) && finite(l.lon,-180,180) && text(l.address);
  const tariffOK = t => nonempty(t.name) && text(t.from) && text(t.to) && xof(t.kmRate) && xof(t.tonRate) && xof(t.fixedFee) && finite(t.fuelPct,0,100) && typeof t.active==='boolean';
  const accountOK = a => nonempty(a.name) && ACCOUNT_ROLES.includes(a.role) && text(a.pin) && /^\d{4}$/.test(a.pin) && ['active','blocked','pending'].includes(a.status) && object(a.perms) && PERMS.every(k=>typeof a.perms[k]==='boolean') && text(a.contact??'');
  /* v3.5 #11 Bug-systeem en #12 Ideeënbus */
  const BUG_STATUSES=['open','closed'], IDEA_STATUSES=['new','considering','planned','built'], IDEA_CATS=['feature','improvement','ux','reports','other'];
  const bugOK = b => nonempty(b.title) && text(b.description) && PRIORITIES.includes(b.priority) && BUG_STATUSES.includes(b.status) && isDate(b.createdAt) && isDate(b.updatedAt) && photoOK(b.photo) && (b.context==null||object(b.context)) && (b.closedAt==null||isDate(b.closedAt));
  const ideaOK = i => nonempty(i.title) && text(i.description) && IDEA_CATS.includes(i.category) && IDEA_STATUSES.includes(i.status) && photoOK(i.photo) && text(i.reply)
    && Array.isArray(i.votes) && i.votes.every(validId) && new Set(i.votes).size===i.votes.length && isDate(i.createdAt) && isDate(i.updatedAt) && (i.authorId==null||validId(i.authorId));
  const geofenceOK = g => nonempty(g.name) && finite(g.lat,-90,90) && finite(g.lon,-180,180) && finite(g.radius,1) && /^#[0-9a-f]{6}$/i.test(g.color??'#3b82f6') && ALERTS.includes(g.alert??'both');
  /* Prullenbak: verwijderde items blijven 30 dagen terug te zetten (max 200, beperkte omvang). Nieuwste vooraan. */
  const TRASH_TYPES=['vehicles','drivers','categories','fillups','expenses','recurring','orders','customers','locations','geofences','issues','tariffs','accounts','bugs','ideas'];
  const TRASH_LIMITS=Object.freeze({days:30,max:200,bytes:1500000});
  const trashOK = list => Array.isArray(list) && list.every(e=>object(e)&&validId(e.id)&&TRASH_TYPES.includes(e.type)&&validId(e.rowId)&&object(e.data)&&e.data.id===e.rowId&&text(e.at)&&!Number.isNaN(Date.parse(e.at)));
  const bigValue = v => text(v) && v.startsWith('data:');
  const pruneTrash = list => {
    const cut=Date.now()-TRASH_LIMITS.days*864e5;
    const out=(Array.isArray(list)?list:[]).filter(e=>Date.parse(e.at)>=cut).slice(0,TRASH_LIMITS.max);
    let size=JSON.stringify(out).length;
    // Te groot: eerst foto's (data:-velden) van de oudste items loslaten, dan de oudste items zelf.
    for(let i=out.length-1;i>=0&&size>TRASH_LIMITS.bytes;i--){
      const e=out[i]; let dropped=false;
      for(const [k,v] of Object.entries(e.data)) if(bigValue(v)){e.data[k]=null;dropped=true;}
      if(dropped){e.photoDropped=true;size=JSON.stringify(out).length;}
    }
    while(out.length&&size>TRASH_LIMITS.bytes){out.pop();size=JSON.stringify(out).length;}
    return out;
  };
  // Ids van prullenbak-items die zijn teruggezet of definitief gewist. Synct mee, zodat een ander
  // apparaat ze bij een samenvoeging niet opnieuw in de prullenbak zet. Zelfde bewaartijd als de prullenbak.
  const goneOK = list => Array.isArray(list) && list.every(g=>object(g)&&validId(g.id)&&text(g.at)&&!Number.isNaN(Date.parse(g.at)));
  const pruneGone = list => {
    const cut=Date.now()-TRASH_LIMITS.days*864e5, seen=new Set();
    return (Array.isArray(list)?list:[]).filter(g=>g&&validId(g.id)&&Date.parse(g.at)>=cut&&!seen.has(g.id)&&seen.add(g.id)).slice(0,1000);
  };
  // Eén prullenbak-item per rij: verwijderden twee apparaten dezelfde rij, dan blijft het nieuwste item.
  const dedupeTrash = list => { const seen=new Set(); return list.filter(e=>{const k=e.type+'\u0000'+e.rowId; if(seen.has(k)) return false; seen.add(k); return true;}); };
  const newestFirst = (a,b) => String(b.at).localeCompare(String(a.at)) || String(a.id).localeCompare(String(b.id));
  const settleTrash = s => { const gone=new Set((s.trashGone||[]).map(g=>g.id)); s.trash=pruneTrash(dedupeTrash((s.trash||[]).filter(e=>!gone.has(e.id)).sort(newestFirst))); s.trashGone=pruneGone(s.trashGone); return s; };
  /* Wie verwijst naar wat (zelfde regels als deleteVehicle/deleteDriver/deleteCustomer/deleteCategory).
     hard: zolang zo'n rij bestaat, mag het item niet weg. soft: de verwijzing wordt leeg, met een link om terug te zetten. */
  const REFS = {
    vehicles:{hard:[['fillups','vehicleId'],['expenses','vehicleId'],['recurring','vehicleId'],['orders','vehicleId'],['issues','vehicleId']],soft:[['drivers','defaultVehicleId'],['accounts','vehicleId']]},
    drivers:{hard:[['orders','driverId'],['issues','driverId'],['accounts','driverId']],soft:[['vehicles','driverId'],['fillups','driverId']]},
    customers:{hard:[['orders','customerId']],soft:[]},
    categories:{hard:[['expenses','categoryId'],['recurring','categoryId']],soft:[]}
  };
  // Links in een prullenbak-item: alleen deze (key, veld) per soort mogen bij terugzetten iets invullen.
  const linkOK = (type,l) => object(l) && (type==='vehicles'&&l.key==='chartVehicles' ? Number.isInteger(l.index)&&l.index>=0
    : !!REFS[type]?.soft.some(([k,f])=>k===l.key&&f===l.field) && validId(l.id));
  const relink = (s,e) => {
    for(const l of Array.isArray(e.links)?e.links:[]){
      if(!linkOK(e.type,l)) continue;
      if(l.key==='chartVehicles'){ const cv=s.settings?.chartVehicles; if(Array.isArray(cv)&&!cv.includes(e.rowId)) cv.splice(Math.min(l.index,cv.length),0,e.rowId); continue; }
      const r=Array.isArray(s[l.key])&&s[l.key].find(x=>x&&x.id===l.id); if(r&&r[l.field]==null) r[l.field]=e.rowId;
    }
  };
  const inUse = (s,e) => (e.type==='categories'&&e.rowId==='fuel') || !!REFS[e.type]?.hard.some(([k,f])=>(s[k]||[]).some(r=>r&&r[f]===e.rowId));
  // Verwijzingen die nergens meer naartoe wijzen leegmaken (velden die leeg mogen zijn).
  const looseRefs = s => {
    const ids=k=>new Set((Array.isArray(s[k])?s[k]:[]).map(r=>r&&r.id));
    const vIds=ids('vehicles'), dIds=ids('drivers'), cIds=ids('customers');
    const clear=(k,f,set)=>{ if(Array.isArray(s[k])) s[k].forEach(r=>{ if(r&&r[f]&&!set.has(r[f])) r[f]=null; }); };
    clear('vehicles','driverId',dIds); clear('fillups','driverId',dIds); clear('issues','driverId',dIds); clear('accounts','driverId',dIds);
    clear('orders','driverId',dIds); clear('orders','vehicleId',vIds); clear('orders','customerId',cIds);
    clear('drivers','defaultVehicleId',vIds); clear('accounts','vehicleId',vIds);
    if(object(s.settings)&&Array.isArray(s.settings.chartVehicles)) s.settings.chartVehicles=s.settings.chartVehicles.filter(id=>vIds.has(id));
    return s;
  };
  /* Na samenvoegen (sync, 409): items in de prullenbak uit hun lijst halen. Wordt een item nog gebruikt
     (bijv. een tankbeurt op een verwijderd voertuig, offline geboekt), dan verliest de verwijdering: de rij blijft
     (de nieuwste versie uit de lijst) en het prullenbak-item vervalt. Losse verwijzingen worden leeg, met links. */
  const settleMerged = s => {
    // Definitief gewist (op een ander apparaat): de rij gaat ook hier weg, tenzij ze nog gebruikt wordt.
    const purged=[];
    for(const g of s.trashGone||[]){
      if(!object(g)||!g.purged||g.type==='accounts'||!TRASH_TYPES.includes(g.type)||!Array.isArray(s[g.type])) continue;
      const i=s[g.type].findIndex(r=>r&&r.id===g.rowId); if(i>=0) purged.push({g,i,row:s[g.type].splice(i,1)[0]});
    }
    for(let changed=true;changed;){
      changed=false;
      for(const p of purged){ if(p.back||!inUse(s,{type:p.g.type,rowId:p.g.rowId})) continue; s[p.g.type].splice(Math.min(p.i,s[p.g.type].length),0,p.row); p.back=true; changed=true; delete p.g.purged; delete p.g.type; delete p.g.rowId; }
    }
    const binned=()=>s.trash||[], removed=new Map(), kept=new Set();
    for(const e of binned()){ const list=s[e.type]; if(!Array.isArray(list)) continue; const i=list.findIndex(r=>r&&r.id===e.rowId); if(i>=0){ removed.set(e.id,list[i]); list.splice(i,1); } }
    for(let changed=true;changed;){
      changed=false;
      for(const e of binned()){
        if(kept.has(e.id)||!Array.isArray(s[e.type])||!inUse(s,e)) continue;
        kept.add(e.id); changed=true;
        if(!s[e.type].some(r=>r&&r.id===e.rowId)) s[e.type].splice(Math.min(Math.max(0,Number(e.index)||0),s[e.type].length),0,clone(removed.get(e.id)||e.data));
        relink(s,e);
      }
    }
    if(kept.size){ s.trash=binned().filter(e=>!kept.has(e.id)); const at=new Date().toISOString(); s.trashGone=pruneGone([...[...kept].map(id=>({id,at})),...(s.trashGone||[])]); }
    for(const e of binned()){
      const add=l=>{ e.links=[...(Array.isArray(e.links)?e.links:[]),l].slice(0,50); };
      for(const [k,f] of REFS[e.type]?.soft||[]) (s[k]||[]).forEach(r=>{ if(r&&r[f]===e.rowId){ r[f]=null; add({key:k,id:r.id,field:f}); } });
      const cv=s.settings?.chartVehicles; if(e.type==='vehicles'&&Array.isArray(cv)){ const ci=cv.indexOf(e.rowId); if(ci>=0){ cv.splice(ci,1); add({key:'chartVehicles',index:ci}); } }
    }
    // Er moet een actieve beheerder blijven: anders verliest de verwijdering van de nieuwste beheerder.
    if(Array.isArray(s.accounts)&&!s.accounts.some(a=>a&&a.status==='active'&&a.perms?.admin)){
      const e=binned().find(x=>x.type==='accounts'&&x.data?.status==='active'&&x.data?.perms?.admin);
      if(e){ s.accounts.push(clone(e.data)); s.trash=binned().filter(x=>x!==e); s.trashGone=pruneGone([{id:e.id,at:new Date().toISOString()},...(s.trashGone||[])]); }
    }
    if(Array.isArray(s.accounts)&&!s.accounts.some(a=>a&&a.id===s.currentAccountId)) s.currentAccountId=(s.accounts.find(a=>a&&a.status==='active'&&a.perms?.admin)||s.accounts[0])?.id;
    return looseRefs(s);
  };
  // Zelfde controle als ophalen/import: is dit doc geldig?
  const docOK = doc => { try { return backupOK(migrate(clone(doc))); } catch { return false; } };
  const backupOK = s => {
    if(!object(s)||s.version!==3||!settingsOK(s.settings)||!flagsOK(s.modules,ids)||!flagsOK(s.widgets,WIDGETS)||!flowOK(s.flow)) return false;
    if(!validRows(s.vehicles,vehicleOK)||!validRows(s.drivers,driverOK)||!validRows(s.categories,catOK)) return false;
    if(!validRows(s.customers,customerOK)||!validRows(s.locations,locationOK)||!validRows(s.tariffs,tariffOK)||!validRows(s.accounts,accountOK)) return false;
    if(!s.accounts.some(a=>a.status==='active'&&a.perms.admin)||!text(s.currentAccountId)||!Array.isArray(s.geofenceEvents)) return false;
    const vs=new Set(s.vehicles.map(v=>v.id)),cs=new Set(s.categories.map(c=>c.id)),ds=new Set(s.drivers.map(d=>d.id)),cu=new Set(s.customers.map(c=>c.id));
    const categoryVehicle = r => vs.has(r.vehicleId) && cs.has(r.categoryId);
    return cs.has('fuel') && s.vehicles.every(v=>!v.driverId||ds.has(v.driverId))
      && validRows(s.fillups,f=>vs.has(f.vehicleId) && isDate(f.date) && finite(f.odometer) && finite(f.qty,Number.MIN_VALUE) && xof(f.unitPrice) && xof(f.total) && typeof f.fullTank==='boolean' && photoOK(f.photo))
      && validRows(s.expenses,e=>categoryVehicle(e) && isDate(e.date) && xof(e.amount,1) && photoOK(e.photo))
      && validRows(s.recurring,r=>categoryVehicle(r) && recurringOK(r))
      && validRows(s.orders,o=>orderOK(o) && (!o.vehicleId||vs.has(o.vehicleId)) && (!o.driverId||ds.has(o.driverId)) && (!o.customerId||cu.has(o.customerId)))
      && validRows(s.issues,i=>vs.has(i.vehicleId) && (!i.driverId||ds.has(i.driverId)) && ISSUE_TYPES.includes(i.type) && PRIORITIES.includes(i.priority) && ISSUE_STATUSES.includes(i.status) && nonempty(i.title) && xof(i.cost) && isDate(i.date) && photoOK(i.photo))
      && validRows(s.invoices,i=>xof(i.amount) && isDate(i.date) && isDate(i.dueDate) && INVOICE_STATUSES.includes(i.status))
      && validRows(s.geofences,geofenceOK) && validRows(s.bugs,bugOK) && validRows(s.ideas,ideaOK)
      && xof(s.gpsTick) && trashOK(s.trash) && (s.trashGone===undefined||goneOK(s.trashGone));
  };
  const CITYPOS=Object.fromEntries(CITIES.map(c=>[c.name,c]));
  const cityByText = txt => {const a=foldS(txt);return CITIES.find(c=>a===foldS(c.name))||CITIES.find(c=>a.includes(foldS(c.name)))||null;};
  const distKm = (a,b) => {const r=Math.PI/180,h=Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lon-a.lon)*r/2)**2;return 12742*Math.asin(Math.min(1,Math.sqrt(h)));};
  const hasXY = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && p.lat!==null && p.lon!==null;
  const routeKm = (a,b) => hasXY(a)&&hasXY(b)?Math.round(distKm(a,b)*1.25):0;
  const nearestCity = p => hasXY(p)?CITIES.reduce((m,c)=>distKm(p,c)<distKm(p,m)?c:m):null;
  const cityNameOf = p => cityByText(p?.name??'')?.name ?? (hasXY(p)&&distKm(p,nearestCity(p))<60?nearestCity(p).name:null);
  const numOr0 = x => x==null||x===''?0:Number(x);
  /* Globale foutenbuffer (max 50, in geheugen + sessionStorage). Raakt state/listeners niet, dus nooit een re-render. */
  const ERR_MAX=50, errLog=[], errKey=KEY+'.errors', cap=(x,n)=>String(x??'').slice(0,n);
  try {const raw=JSON.parse(sessionStorage.getItem(errKey)); if(Array.isArray(raw)) errLog.push(...raw.filter(e=>object(e)&&text(e.message)).slice(-ERR_MAX));} catch { /* geen sessionStorage */ }
  let logging=false;
  const logError = (kind,message,source='') => {
    if(logging) return null; logging=true;
    try {
      const e={time:new Date().toISOString().slice(0,19),kind:['error','unhandledrejection','console'].includes(kind)?kind:'error',message:cap(message,500),source:cap(source,800)};
      errLog.push(e); while(errLog.length>ERR_MAX) errLog.shift();
      try {sessionStorage.setItem(errKey,JSON.stringify(errLog));} catch { /* optioneel */ }
      return {...e};
    } catch {return null;} finally {logging=false;}
  };
  let state;
  const place = (x,locs=state?.locations) => {
    if(text(x)){const n=x.trim(),loc=locs?.find(l=>foldS(l.name)===foldS(n)),c=loc||cityByText(n);return {name:n,lat:c?c.lat:null,lon:c?c.lon:null};}
    if(object(x)) {const f=v=>v==null||v===''?null:Number(v);return {name:text(x.name)?x.name.trim():'',lat:f(x.lat),lon:f(x.lon)};}
    return {name:'',lat:null,lon:null};
  };
  /* Migratie: v3.0-opslag (zelfde key) krijgt v3.5-velden met standaardwaarden; bestaande data blijft ongemoeid. */
  const migrate = raw => {
    if(!object(raw)||raw.version!==3) return raw;
    const s=clone(raw), seed=window.FBF_SEED();
    if(object(s.settings)) for(const k of ['widgetOrder','mapLayer','googleMapsKey','requirePin']) if(!(k in s.settings)) s.settings[k]=clone(seed.settings[k]);
    if(object(s.modules)){const all=OLD_IDS.every(k=>s.modules[k]===true);for(const k of NEW_IDS) if(typeof s.modules[k]!=='boolean') s.modules[k]=all?true:presets.roadlog_basic.includes(k);}
    if(!object(s.widgets)) s.widgets={};
    for(const k of WIDGETS) if(typeof s.widgets[k]!=='boolean') s.widgets[k]=true;
    if(object(s.settings) && Array.isArray(s.settings.widgetOrder)) { for(const k of WIDGETS) if(!s.settings.widgetOrder.includes(k)) s.settings.widgetOrder.push(k); }
    if(!object(s.ops)) s.ops={depots:[],jobs:[],places:{}};
    for(const k of ['customers','locations','tariffs','issues','accounts']) if(!Array.isArray(s[k])) s[k]=clone(seed[k]);
    if(!Array.isArray(s.geofenceEvents)) s.geofenceEvents=[];
    for(const k of ['bugs','ideas']) if(!Array.isArray(s[k])) s[k]=[];
    if(!Array.isArray(s.trash)) s.trash=[];
    if(!Array.isArray(s.trashGone)) s.trashGone=[];
    if(!text(s.currentAccountId)) s.currentAccountId=(s.accounts.find(a=>a.perms?.admin)||s.accounts[0])?.id??'a1';
    const vs=Array.isArray(s.vehicles)?s.vehicles:[];
    if(Array.isArray(s.drivers)) for(const d of s.drivers){d.licenseNo??='';d.licenseExpiry??=null;d.defaultVehicleId??=vs.find(v=>v.driverId===d.id)?.id??null;d.status??='active';}
    if(Array.isArray(s.geofences)) for(const g of s.geofences){g.color??='#3b82f6';g.alert??='both';}
    if(Array.isArray(s.fillups)) for(const f of s.fillups) f.driverId??=vs.find(v=>v.id===f.vehicleId)?.driverId??null;
    if(Array.isArray(s.orders)) for(const o of s.orders){
      o.pickup=place(o.pickup,s.locations); o.dropoff=place(o.dropoff,s.locations);
      o.customerId??=s.customers.find(c=>c.name===o.client)?.id??null; o.price??=o.revenue; o.priceBreakdown??=null; o.plannedAt??=o.eta??null;
      o.distanceKm??=routeKm(o.pickup,o.dropoff); o.tonnage??=0; o.driverStep??=STATUS_STEP[o.status]??0; o.pod??=null;
    }
    // Herstel verwijzingen naar verwijderde voertuigen/chauffeurs (bijv. na een lege-vloot-import).
    const vIds=new Set(vs.map(v=>v.id)), dIds=new Set((s.drivers||[]).map(d=>d.id));
    s.issues=s.issues.filter(i=>vIds.has(i.vehicleId)); s.issues.forEach(i=>{if(i.driverId&&!dIds.has(i.driverId))i.driverId=null;});
    // Ook vehicles.driverId, fillups.driverId, opdrachten en grafiekvoertuigen (bijv. chauffeur verwijderd door de verkeersleider).
    looseRefs(s);
    s.schema=35; return s;
  };
  let storeKey = KEY;
  const demoSession = (() => { try { return localStorage.getItem('flottebf.demo') === '1'; } catch { return false; } })();
  if (demoSession) {
    storeKey = DEMO_KEY;
    try { const saved = migrate(JSON.parse(localStorage.getItem(DEMO_KEY))); if (backupOK(saved)) state = saved; } catch { /* demo-slot onleesbaar */ }
    if (!state) { state = demo(); state.modules = presetFlags('bare'); try { localStorage.setItem(DEMO_KEY, JSON.stringify(state)); } catch { /* opslag vol */ } }
  } else {
    try { const saved = migrate(JSON.parse(localStorage.getItem(KEY))); if (backupOK(saved)) state = saved; } catch { /* Start clean if storage is unavailable or malformed. */ }
    if (!state) { state = demo(); state.modules = presetFlags('bare'); }
  }
  settleTrash(state);
  const listeners=new Set();
  const dict=(lang,key)=>window.FBF_I18N_UI?.[lang]?.[key]??window.FBF_I18N?.[lang]?.[key]??window.FBF_I18N_EXTRA?.[lang]?.[key];
  const t = (key,vars={}) => {
    const lang=state.settings.lang;
    const raw=dict(lang,key)??((lang==='mos'||lang==='dyu')?dict('fr',key):null)??dict('en',key)??dict('nl',key)??key;
    return String(raw).replace(/\{(\w+)\}/g,(_,k)=>vars[k]??'');
  };
  const err = k => {throw new Error(t('err.'+k));};
  const transaction = (kind, edit) => {
    const next=clone(state), result=edit(next);
    try {localStorage.setItem(storeKey,JSON.stringify(next));} catch {err('storage');}
    state=next;
    for(const fn of listeners) {try {fn(clone(next),kind);} catch(e) {console.error(e);}}
    return result===undefined?undefined:clone(result);
  };
  const row = (key,id,s=state) => s[key].find(x=>x.id===id);
  const find = (key,id) => row(key,id)??err('notFound');
  const merged = (key,obj,defaults={}) => {
    if(!object(obj) || (obj.id!=null && obj.id!=='' && !validId(obj.id))) err('invalid');
    return {...defaults,...row(key,obj.id),...obj,id:obj.id||uid()};
  };
  const save = (key,data) => transaction(key,s=>{
    const i=s[key].findIndex(x=>x.id===data.id),v=clone(data);
    if(i<0) s[key].push(v); else s[key][i]=v;
    return v;
  });
  const who = () => {const a=currentAccount();return a?{id:a.id,name:a.name}:null;};
  // Verwijderen = naar de prullenbak; links onthoudt koppelingen die bij verwijderen leeg werden.
  const toTrash = (s,key,id,links=[]) => {
    const i=s[key].findIndex(x=>x.id===id), item=s[key][i];
    s[key].splice(i,1);
    s.trash=pruneTrash([{id:uid(),type:key,rowId:id,index:i,data:clone(item),at:new Date().toISOString(),by:who(),...(links.length?{links}:{})},...(s.trash||[])]);
  };
  const del = (key,id) => {find(key,id); transaction(key,s=>{toTrash(s,key,id);});};
  // Eén notatie in NL én FR: spatie (vaste spatie) als duizendtalscheiding, komma als decimaalteken.
  const fmtNum = (n,d=0) => new Intl.NumberFormat('fr-FR',{minimumFractionDigits:d,maximumFractionDigits:d}).format(Number(n)||0).replace(/[\u202f\u00a0]/g,'\u00a0');
  const displayMoney = (n,c) => c==='EUR'?fmtNum(n/state.settings.eurRate,2)+' €':fmtNum(Math.round(n))+' FCFA';
  const fmtMoney = (n,{both=false}={}) => {const c=state.settings.currency;return displayMoney(n,c)+(both?' ('+displayMoney(n,c==='EUR'?'XOF':'EUR')+')':'');};
  const updateSettings = patch => {
    if(!object(patch) || Object.keys(patch).some(k=>!Object.hasOwn(state.settings,k)) || ('gpsServer' in patch && !object(patch.gpsServer)) || ('fuelPrices' in patch && !object(patch.fuelPrices))) err('invalid');
    const current=state.settings;
    if(Object.keys(patch.gpsServer??{}).some(k=>!Object.hasOwn(current.gpsServer,k)) || Object.keys(patch.fuelPrices??{}).some(k=>!FUELS.includes(k))) err('invalid');
    const next={...current,...patch, fuelPrices:{...current.fuelPrices,...patch.fuelPrices},gpsServer:{...current.gpsServer,...patch.gpsServer}};
    if(!settingsOK(next)) err('invalid');
    transaction('settings',s=>{s.settings=clone(next);});
  };
  const saveVehicle = data => {
    const v=merged('vehicles',data,{make:'',model:'',year:null,fuel:'diesel',color:'blue',startKm:0,fixedMonthly:0,trackerId:'',archived:false,driverId:null,photo:null});
    v.startKm=numeric(v.startKm); v.fixedMonthly=money(v.fixedMonthly);
    if(!vehicleOK(v)) err('invalid');
    if(v.driverId) find('drivers',v.driverId);
    if(state.fillups.some(f=>f.vehicleId===v.id && f.odometer<v.startKm)) err('odometer');
    return save('vehicles',v);
  };
  const deleteVehicle = id => {
    find('vehicles',id);
    if(['fillups','expenses','recurring','orders','issues'].some(key=>state[key].some(r=>r.vehicleId===id))) err('vehicleInUse');
    transaction('vehicles',s=>{
      const links=[];const ci=s.settings.chartVehicles.indexOf(id);if(ci>=0)links.push({key:'chartVehicles',index:ci});
      s.settings.chartVehicles=s.settings.chartVehicles.filter(x=>x!==id);
      s.drivers.forEach(d=>{if(d.defaultVehicleId===id){d.defaultVehicleId=null;links.push({key:'drivers',id:d.id,field:'defaultVehicleId'});}});
      s.accounts.forEach(a=>{if(a.vehicleId===id){a.vehicleId=null;links.push({key:'accounts',id:a.id,field:'vehicleId'});}});
      toTrash(s,'vehicles',id,links);
    });
  };
  const bounds = (period='month',offset=0) => {
    if(period==='all') return [-Infinity,Infinity];
    const date=new Date(), y=date.getUTCFullYear(),m=date.getUTCMonth();
    if(period==='year') return [Date.UTC(y+offset,0,1),Date.UTC(y+offset+1,0,1)];
    const step=period==='quarter'?3:1, month=Math.floor(m/step)*step+offset*step;
    return [Date.UTC(y,month,1),Date.UTC(y,month+step,1)];
  };
  const inside = (date,[from,to]) => {const d=Date.parse(date);return d>=from && d<to;};
  const filtered = (key,f={}) => {
    const b=bounds(f.period||'all');
    return state[key].filter(x=>(!f.vehicleId||x.vehicleId===f.vehicleId)&&(!f.categoryId||f.categoryId===(x.categoryId??'fuel'))&&inside(x.date,b));
  };
  const fillups = (f={}) => clone(filtered('fillups',f).sort(dateOrder));
  const expenses = (f={}) => clone(filtered('expenses',f));
  const fillupDefaults = id => {
    const v=find('vehicles',id),last=fillups({vehicleId:id}).at(-1);
    const regional = (typeof window !== 'undefined' && window.FBFV5 && FBFV5.priceOf) ? FBFV5.priceOf(v.fuel) : null;
    const unitPrice = regional || state.settings.fuelPrices[v.fuel];
    return {date:now(),odometer:last?.odometer??v.startKm,lastOdometer:last?.odometer??v.startKm,unitPrice,priceSource:regional?'sonabhy':(last?'last':'sonabhy'),station:last?.station??'',unit:v.fuel==='electric'?'kWh':'L'};
  };
  const consumption = entries => {
    let total=0,dist=0,last=null,qty=0;
    for(const f of entries) {if(last) qty+=f.qty; if(f.fullTank){if(last&&f.odometer>last.odometer){total+=qty;dist+=f.odometer-last.odometer;} last=f;qty=0;}}
    return dist?total/dist*100:null;
  };
  const fillupInsights = f => {
    const a=fillups({vehicleId:f.vehicleId}).filter(x=>x.id!==f.id && (!f.date||Date.parse(x.date)<=Date.parse(f.date)));
    const last=a.at(-1), avg=consumption(a), base=a.findLastIndex(x=>x.fullTank), since=base>=0?numeric(f.odometer)-a[base].odometer:0, qty=numeric(f.qty), price=numeric(f.unitPrice);
    const one=f.fullTank&&since>0&&finite(qty,Number.MIN_VALUE)?(sum(a.slice(base+1).map(x=>x.qty))+qty)/since*100:null;
    const theftAlert=state.modules.fuel_alert && find('vehicles',f.vehicleId).fuel!=='electric' && one!=null && avg!=null && one>avg+state.settings.theftThreshold;
    return {priceDelta:last&&Number.isFinite(price)?price-last.unitPrice:null,avgConsumption:avg,consumption:one,rangeKm:avg&&finite(qty)?qty/avg*100:null,theftAlert,theftReason:theftAlert?t('fuel.alertReason'):null};
  };
  const saveFillup = data => {
    const f=merged('fillups',data,{station:'',photo:null,note:'',fullTank:false,driverId:null}), v=find('vehicles',f.vehicleId);
    f.driverId=f.driverId||v.driverId||null; if(f.driverId) find('drivers',f.driverId);
    if(!isDate(f.date)||!photoOK(f.photo)) err('invalid');
    f.qty=numeric(f.qty); f.odometer=numeric(f.odometer); f.unitPrice=money(f.unitPrice); f.total=Math.round(f.qty*f.unitPrice);
    if(!finite(f.qty,Number.MIN_VALUE)) err('quantity');
    if(!xof(f.unitPrice)||!xof(f.total)) err('price');
    f.fullTank=Boolean(f.fullTank);
    if(!finite(f.odometer,v.startKm) || state.fillups.some(x=>x.vehicleId===f.vehicleId && x.id!==f.id && (dateOrder(x,f)<=0?x.odometer>f.odometer:x.odometer<f.odometer))) err('odometer');
    return save('fillups',f);
  };
  const saveExpense = data => {
    const e=merged('expenses',data,{date:today(),note:'',photo:null});
    find('vehicles',e.vehicleId);find('categories',e.categoryId);
    e.amount=money(e.amount);
    if(!isDate(e.date)||!xof(e.amount,1)||!photoOK(e.photo)) err('invalid');
    return save('expenses',e);
  };
  const saveCategory = data => {
    const c=merged('categories',data);
    if(!catOK(c)) err('invalid');
    if(c.id==='fuel') err('systemCategory');
    return save('categories',c);
  };
  const deleteCategory = id => {
    if(id==='fuel') err('systemCategory');
    if(state.expenses.some(x=>x.categoryId===id)||state.recurring.some(x=>x.categoryId===id)) err('categoryInUse');
    del('categories',id);
  };
  const recurringView = r => {
    const lang = state.settings.lang;
    const pack = r.titleI18n;
    const title = !pack ? r.title : (pack[lang] || ((lang === 'mos' || lang === 'dyu') ? pack.fr : null) || pack.en || r.title);
    return { ...clone(r), title };
  };
  const saveRecurring = data => {
    const previous=data?.id?row('recurring',data.id):null;
    const r=merged('recurring',data,{active:true});r.amount=money(r.amount);
    // Een gewijzigde titel is eigen invoer; een wijziging van andere velden behoudt vertalingen.
    if(previous?.titleI18n) {
      r.titleI18n = data.title !== undefined && data.title !== recurringView(previous).title ? null : previous.titleI18n;
    } else { delete r.titleI18n; }
    if(!recurringOK(r)) err('invalid');
    find('vehicles',r.vehicleId);find('categories',r.categoryId);
    return recurringView(save('recurring',r));
  };
  const dueSoon = (days=45) => state.recurring.filter(x=>x.active).map(x=>{
    const daysLeft=(Date.parse(x.nextDate)-Date.parse(today()))/DAY;
    return {...recurringView(x),daysLeft,overdue:daysLeft<0};
  }).filter(x=>x.daysLeft<=days).sort((a,b)=>a.daysLeft-b.daysLeft);
  const checkOffRecurring = id => {
    const r=find('recurring',id);if(!r.active) err('invalid');
    const d=new Date(r.nextDate+'T00:00:00Z');
    if(r.interval==='weekly') d.setUTCDate(d.getUTCDate()+7);
    else {const day=d.getUTCDate(), add={monthly:1,quarterly:3,yearly:12}[r.interval];d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+add);d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));}
    return transaction('recurring',s=>{
      s.expenses.push({id:uid(),vehicleId:r.vehicleId,date:today(),categoryId:r.categoryId,amount:r.amount,note:recurringView(r).title,photo:null,recurringId:id});
      const v=row('recurring',id,s);v.nextDate=d.toISOString().slice(0,10);return v;
    });
  };
  const trendPct = (a,b) => b?(a-b)/b*100:null;
  const periodStats = (period='month',vehicleId) => {
    const eligible=x=>!vehicleId||x.vehicleId===vehicleId;
    const ins=(key,b)=>state[key].filter(x=>eligible(x)&&inside(x.date,b));
    const cost = b=>({fuel:sum(ins('fillups',b).map(x=>x.total)),expenses:sum(ins('expenses',b).map(x=>x.amount))});
    const b=bounds(period), current=cost(b), previous=period==='all'?{fuel:0,expenses:0}:cost(bounds(period,-1));
    const total=current.fuel+current.expenses,prevTotal=previous.fuel+previous.expenses, all=period==='all'?current:cost(bounds('all'));
    const km=sum(state.vehicles.filter(v=>!vehicleId||v.id===vehicleId).map(v=>{
      const a=state.fillups.filter(x=>x.vehicleId===v.id).sort(dateOrder),last=a.filter(x=>inside(x.date,b)).at(-1),prior=a.filter(x=>Date.parse(x.date)<b[0]).at(-1);
      return last?Math.max(0,last.odometer-(prior?.odometer??v.startKm)):0;
    }));
    return {...current,total,km,fillups:ins('fillups',b).length,prevTotal,trendPct:trendPct(total,prevTotal),fuelTrendPct:trendPct(current.fuel,previous.fuel),expTrendPct:trendPct(current.expenses,previous.expenses),allTime:all.fuel+all.expenses};
  };
  const monthLabel = key => key.slice(5)+'/'+key.slice(2,4);
  const monthlySpending = (period='year',vehicleIds) => {
    const b=bounds(period), map=new Map();
    for(const x of [...state.fillups,...state.expenses]){
      if(!inside(x.date,b)||(vehicleIds?.length&&!vehicleIds.includes(x.vehicleId))) continue;
      const key=x.date.slice(0,7);
      if(!map.has(key)) map.set(key,{key,label:monthLabel(key),byVehicle:Object.create(null),total:0});
      const month=map.get(key),val=x.total??x.amount;
      month.byVehicle[x.vehicleId]=(month.byVehicle[x.vehicleId]??0)+val;month.total+=val;
    }
    return [...map.values()].sort((a,b)=>a.key.localeCompare(b.key));
  };
  const vehicleStats = (id,period='month') => {
    const v=find('vehicles',id),p=periodStats(period,id),a=fillups({vehicleId:id}),last=a.at(-1);
    return {spend:p.total,consumption:consumption(a),perKm:p.km?p.total/p.km:0,kmTotal:last?.odometer??v.startKm,kmDriven:p.km,fillupCount:p.fillups,lastFillup:last??null};
  };
  const categoryBreakdown = (period='month',vehicleId) => {
    const f={period,vehicleId}, e=expenses(f);
    const rows=state.categories.map(c=>({categoryId:c.id,name:c.name[state.settings.lang],color:c.color,
      amount:sum(e.filter(x=>x.categoryId===c.id).map(x=>x.amount))+(c.id==='fuel'?sum(fillups(f).map(x=>x.total)):0)}));
    const total=sum(rows.map(x=>x.amount));return rows.filter(x=>x.amount).map(x=>({...x,pct:x.amount/total*100}));
  };
  const fold = x => String(x??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  const history = (f={}) => {
    const query=fold(f.q).trim(),lang=state.settings.lang;
    const hits=(x,values)=>!query||fold([row('vehicles',x.vehicleId)?.name,row('vehicles',x.vehicleId)?.plate,x.note,x.date,...values].join(' ')).includes(query);
    const a=[];
    if(!f.type||f.type==='fillup') for(const x of fillups(f))      if(hits(x,[x.station,row('categories','fuel')?.name[lang]])) a.push({type:'fillup',id:x.id,date:x.date,vehicleId:x.vehicleId,title:x.station,amount:x.total,categoryId:'fuel',photo:x.photo||null,qty:x.qty,unitPrice:x.unitPrice});
    if(!f.type||f.type==='expense') for(const x of expenses(f)) {
      const category=row('categories',x.categoryId)?.name[lang]??'';
      if(hits(x,[category])) a.push({type:'expense',id:x.id,date:x.date,vehicleId:x.vehicleId,title:x.note||category,amount:x.amount,categoryId:x.categoryId,photo:x.photo||null,qty:null,unitPrice:null});
    }
    return a.sort((a,b)=>dateOrder(b,a));
  };
  const averages = (period='month') => {
    const [start,end]=bounds(period), now=Date.now();
    const first=period==='all'?[...state.fillups,...state.expenses].reduce((n,x)=>Math.min(n,Date.parse(x.date)),now):start;
    const days=Math.max(1,(Math.min(now,end)-first)/DAY),p=periodStats(period);
    return {days,perDay:p.total/days,perMonth:p.total/days*30.4375,kmPerMonth:p.km/days*30.4375,yearForecast:p.total/days*365};
  };
  const orders = (filter={}) => clone(state.orders.filter(x=>(!filter.status||x.status===filter.status)&&(!filter.vehicleId||x.vehicleId===filter.vehicleId)&&(!filter.driverId||x.driverId===filter.driverId)));
  const saveOrder = data => {
    const o=merged('orders',data,{trackingId:'BF-'+uid().toUpperCase(),vehicleId:null,driverId:null,customerId:null,status:'created',revenue:0,createdAt:now(),eta:null,etaConfidence:'low',plannedAt:null,distanceKm:0,tonnage:0,priceBreakdown:null,driverStep:0,pod:null,pickup:'',dropoff:''});
    if(object(data)&&data.price!==undefined&&data.revenue===undefined) o.revenue=data.price;
    o.revenue=money(o.revenue); o.price=o.revenue;
    o.pickup=place(o.pickup); o.dropoff=place(o.dropoff);
    o.distanceKm=numOr0(o.distanceKm); o.tonnage=numOr0(o.tonnage);
    if(!(o.distanceKm>0)) o.distanceKm=routeKm(o.pickup,o.dropoff);
    if(o.customerId===''||o.customerId===undefined) o.customerId=null;
    if(o.plannedAt==='') o.plannedAt=null;
    if(o.customerId){const c=find('customers',o.customerId); if(!nonempty(o.client)) o.client=c.name;}
    const prevO=object(data)&&data.id?row('orders',data.id):null;
    if(object(data)&&data.status!==undefined&&data.driverStep===undefined&&(!prevO||prevO.status!==o.status)) o.driverStep=STATUS_STEP[o.status]??0;
    if(!orderOK(o)) err('invalid');
    if(o.vehicleId) find('vehicles',o.vehicleId);
    if(o.driverId) find('drivers',o.driverId);
    return save('orders',o);
  };
  const availableOrder = o => !o.vehicleId && o.status!=='delivered';
  const assignOrders = (orderIds,vehicleId,driverId) => {
    if(!Array.isArray(orderIds)||!orderIds.length||find('vehicles',vehicleId).archived) err('invalid');
    find('drivers',driverId);
    const chosen=[...new Set(orderIds)].map(id=>find('orders',id));
    if(chosen.some(x=>!availableOrder(x))) err('orderAssigned');
    return transaction('orders',s=>{
      for(const {id} of chosen) Object.assign(row('orders',id,s),{vehicleId,driverId,status:'assigned'});
      return {assigned:chosen.length,route:chosen.flatMap(x=>[x.pickup,x.dropoff])};
    });
  };
  const livePositions = () => {
    const rad=Math.PI/180;
    return state.vehicles.filter(v=>!v.archived).map((v,i)=>{
      const [from,to]=CORRIDORS[i%CORRIDORS.length],a=CITIES.find(c=>c.name===from),b=CITIES.find(c=>c.name===to);
      const phase=((state.gpsTick+i*17)%200)/100, p=phase<=1?phase:2-phase;
      const lat=a.lat+(b.lat-a.lat)*p,lon=a.lon+(b.lon-a.lon)*p;
      const bearing=(Math.atan2((b.lon-a.lon)*Math.cos(lat*rad),b.lat-a.lat)/rad+360)%360;
      const online=!!v.trackerId && row('drivers',v.driverId)?.online!==false;
      const inGeofence=state.geofences.some(g=>{
        const h=Math.sin((lat-g.lat)*rad/2)**2+Math.cos(lat*rad)*Math.cos(g.lat*rad)*Math.sin((lon-g.lon)*rad/2)**2;
        return 12742000*Math.asin(Math.min(1,Math.sqrt(h)))<=g.radius;
      });
      return {vehicleId:v.id,lat,lon,speed:online?45+i*5:0,heading:(bearing+(phase>1?180:0))%360,online,inGeofence};
    });
  };
  const ledger = (period='all') => {
    const b=bounds(period),invoices=state.invoices.filter(x=>inside(x.date,b)),paid=invoices.filter(x=>x.status==='paid');
    const open=invoices.filter(x=>['sent','overdue'].includes(x.status)), pipeline=Object.fromEntries(INVOICE_STATUSES.map(k=>[k,invoices.filter(x=>x.status===k).length]));
    const revenue=sum(paid.map(x=>x.amount)),expenses=periodStats(period).total,outstanding=sum(open.map(x=>x.amount));
    const aging={current:0,d30:0,d60:0,d90:0}, date=Date.parse(today());let overdue=0;
    for(const i of open){const d=(date-Date.parse(i.dueDate.slice(0,10)))/DAY; aging[d<=0?'current':d<=30?'d30':d<=60?'d60':'d90']+=i.amount;if(d>0||i.status==='overdue') overdue+=i.amount;}
    const wallets=state.drivers.map(d=>({driverId:d.id,name:d.name,balance:d.walletBalance}));
    const trend=new Map(monthlySpending(period).map(m=>[m.key,{label:m.label,revenue:0,expense:m.total}]));
    for(const i of paid){const key=i.date.slice(0,7);if(!trend.has(key)) trend.set(key,{label:monthLabel(key),revenue:0,expense:0});trend.get(key).revenue+=i.amount;}
    return {revenue,expenses,net:revenue-expenses,outstanding,overdue,invoiceCount:invoices.length,walletTotal:sum(wallets.map(x=>x.balance)),walletCount:wallets.length,trend:[...trend.keys()].sort().map(k=>trend.get(k)),pipeline,aging,wallets};
  };
  const testGpsServer = async () => {
    const {url,protocol}=state.settings.gpsServer, start=Date.now(), G=window.FBF_GPS;
    const response=(ok,message,simulated=false)=>({ok,latencyMs:Date.now()-start,message,simulated});
    if(!url){const sample=G.sampleFor(protocol),r=G.decode(protocol,sample);return response(r.ok,t(r.ok?'gps.localOk':'gps.invalid'),true);}
    try {
      const endpoint=new URL(url), path=endpoint.pathname.replace(/\/+$/,'');
      endpoint.pathname=path.endsWith('/api/server')?path:path+'/api/server';
      const res=await fetch(endpoint,{headers:{Accept:'application/json'},cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(6000)});
      if(!res.ok) return response(false,t('gps.httpError',{status:res.status}));
      const info=await res.json();
      return object(info)&&nonempty(info.version)?response(true,'Traccar '+info.version):response(false,t('gps.serverInvalid'));
    } catch {return response(false,t('gps.serverUnavailable'));}
  };
  const exportCSV = () => {
    const escape = x => {let s=String(x??'');if(typeof x==='string' && /^[\s]*[=+@-]|^[\t\r\n]/.test(s)) s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
    return '\ufeff'+[['type','date','vehicleId','category','qty','unitPrice','amount','note'],
      ...state.fillups.map(x=>['fillup',x.date,x.vehicleId,'fuel',x.qty,x.unitPrice,x.total,x.station]),
      ...state.expenses.map(x=>['expense',x.date,x.vehicleId,x.categoryId,'','',x.amount,x.note])].map(r=>r.map(escape).join(';')).join('\r\n');
  };
  /* ---------- v3.5: relaties, issues, geofences, tarieven, accounts, POD ---------- */
  const strIn = (x,max=120) => text(x)?x.trim().slice(0,max):'';
  const saveDriver = data => {
    const d=merged('drivers',data,{phone:'',fleet:'Burkina Faso',online:false,walletBalance:0,licenseNo:'',licenseExpiry:null,defaultVehicleId:null,status:'active'});
    d.walletBalance=money(d.walletBalance); if(d.licenseExpiry==='') d.licenseExpiry=null; if(d.defaultVehicleId==='') d.defaultVehicleId=null;
    if(!driverOK(d)) err('invalid'); if(d.defaultVehicleId) find('vehicles',d.defaultVehicleId);
    return save('drivers',d);
  };
  const deleteDriver = id => {
    find('drivers',id);
    if(state.orders.some(o=>o.driverId===id)||state.issues.some(i=>i.driverId===id)||state.accounts.some(a=>a.driverId===id)) err('driverInUse');
    transaction('drivers',s=>{
      const links=[];
      s.vehicles.forEach(v=>{if(v.driverId===id){v.driverId=null;links.push({key:'vehicles',id:v.id,field:'driverId'});}});
      s.fillups.forEach(f=>{if(f.driverId===id){f.driverId=null;links.push({key:'fillups',id:f.id,field:'driverId'});}});
      toTrash(s,'drivers',id,links);
    });
  };
  const saveCustomer = data => {
    const c=merged('customers',data,{contact:'',phone:'',address:'',paymentDays:30});
    c.name=strIn(c.name); c.paymentDays=Math.round(numOr0(c.paymentDays)); for(const k of ['contact','phone','address']) c[k]=strIn(c[k],200);
    if(!customerOK(c)) err('invalid');
    return transaction('customers',s=>{
      const i=s.customers.findIndex(x=>x.id===c.id),prev=i<0?null:s.customers[i];
      if(i<0) s.customers.push(c); else s.customers[i]=c;
      if(prev&&prev.name!==c.name) s.orders.forEach(o=>{if(o.customerId===c.id)o.client=c.name;});
      return c;
    });
  };
  const deleteCustomer = id => {find('customers',id); if(state.orders.some(o=>o.customerId===id)) err('customerInUse'); del('customers',id);};
  const saveLocation = data => {
    const l=merged('locations',data,{address:'',type:'depot'});
    l.name=strIn(l.name); l.address=strIn(l.address,200); l.lat=numeric(l.lat); l.lon=numeric(l.lon);
    if(!locationOK(l)) err('invalid');
    return save('locations',l);
  };
  const saveGeofence = data => {
    const g=merged('geofences',data,{color:'#3b82f6',alert:'both'});
    g.name=strIn(g.name,60); g.lat=numeric(g.lat); g.lon=numeric(g.lon); g.radius=numeric(g.radius);
    if(!geofenceOK(g)) err('invalid');
    return save('geofences',g);
  };
  const geofenceEvents = () => clone(state.geofenceEvents);
  const logGeofenceEvent = ev => {
    if(!object(ev)||!['enter','exit'].includes(ev.kind)) err('invalid');
    find('vehicles',ev.vehicleId); find('geofences',ev.geofenceId);
    return transaction('geofence',s=>{
      const e={id:uid(),time:new Date().toISOString().slice(0,19),vehicleId:ev.vehicleId,geofenceId:ev.geofenceId,kind:ev.kind};
      s.geofenceEvents.unshift(e); s.geofenceEvents.length=Math.min(s.geofenceEvents.length,200); return e;
    });
  };
  const issues = (f={}) => clone(state.issues.filter(i=>(!f.vehicleId||i.vehicleId===f.vehicleId)&&(!f.driverId||i.driverId===f.driverId)&&(!f.status||i.status===f.status)).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)));
  const saveIssue = data => {
    const i=merged('issues',data,{driverId:null,type:'other',priority:'medium',status:'open',note:'',cost:0,photo:null,date:today(),expenseId:null});
    i.title=strIn(i.title,120); i.note=strIn(i.note,500); i.cost=money(numOr0(i.cost)); if(i.driverId==='') i.driverId=null;
    if(!i.expenseId||!row('expenses',i.expenseId)) i.expenseId=null;
    if(!nonempty(i.title)||!ISSUE_TYPES.includes(i.type)||!PRIORITIES.includes(i.priority)||!ISSUE_STATUSES.includes(i.status)||!xof(i.cost)||!isDate(i.date)||!photoOK(i.photo)) err('invalid');
    find('vehicles',i.vehicleId); if(i.driverId) find('drivers',i.driverId);
    return save('issues',i);
  };
  const ISSUE_CAT={breakdown:'maintenance',damage:'maintenance',tire:'tires',fine:'other',other:'other'};
  const bookIssueExpense = id => {
    const i=find('issues',id);
    if(i.expenseId&&row('expenses',i.expenseId)) err('issueBooked');
    if(!xof(i.cost,1)) err('issueCostZero');
    const categoryId=row('categories',ISSUE_CAT[i.type])?ISSUE_CAT[i.type]:'other';
    find('categories',categoryId);
    return transaction('issues',s=>{
      const e={id:uid(),vehicleId:i.vehicleId,date:i.date,categoryId,amount:i.cost,note:i.title,photo:i.photo??null,issueId:i.id};
      s.expenses.push(e); const r=row('issues',id,s); r.expenseId=e.id; return {issue:r,expense:e};
    });
  };
  /* Tarieven & automatische ritprijs */
  const saveTariff = data => {
    const t=merged('tariffs',data,{from:'',to:'',kmRate:0,tonRate:0,fixedFee:0,fuelPct:0,active:true});
    t.name=strIn(t.name,80); t.from=strIn(t.from,60); t.to=strIn(t.to,60);
    for(const k of ['kmRate','tonRate','fixedFee']) t[k]=money(numOr0(t[k])); t.fuelPct=numOr0(t.fuelPct); t.active=t.active!==false;
    if(!tariffOK(t)) err('invalid');
    return save('tariffs',t);
  };
  const matchTariff = (pickup,dropoff) => {
    const a=cityNameOf(place(pickup)),b=cityNameOf(place(dropoff));let best=null,score=-1;
    for(const t of state.tariffs){
      if(!t.active) continue;
      const fw=(!t.from||t.from===a)&&(!t.to||t.to===b), rv=(!t.from||t.from===b)&&(!t.to||t.to===a);
      if(!fw&&!rv) continue;
      const sc=(t.from?1:0)+(t.to?1:0); if(sc>score){best=t;score=sc;}
    }
    return best;
  };
  const calcOrderPrice = (input={}) => {
    const pickup=place(input.pickup),dropoff=place(input.dropoff);
    const t=input.tariffId?find('tariffs',input.tariffId):matchTariff(pickup,dropoff); if(!t) err('noTariff');
    const km=numOr0(input.distanceKm)>0?numOr0(input.distanceKm):routeKm(pickup,dropoff), ton=numOr0(input.tonnage);
    if(!finite(km)||!finite(ton)) err('invalid');
    const kmAmount=Math.round(km*t.kmRate),tonAmount=Math.round(ton*t.tonRate),fixedAmount=t.fixedFee,fuelAmount=Math.round((kmAmount+tonAmount)*t.fuelPct/100);
    return {tariffId:t.id,tariffName:t.name,distanceKm:km,tonnage:ton,kmRate:t.kmRate,tonRate:t.tonRate,fixedFee:t.fixedFee,fuelPct:t.fuelPct,kmAmount,tonAmount,fixedAmount,fuelAmount,total:kmAmount+tonAmount+fixedAmount+fuelAmount};
  };
  /* Chauffeur-modus & POD */
  const setDriverStep = (orderId,step) => {
    if(!Number.isInteger(step)||step<0||step>5) err('invalid'); find('orders',orderId);
    return transaction('orders',s=>{const o=row('orders',orderId,s);o.driverStep=step;o.status=step===0&&!o.vehicleId?'created':STEP_STATUS[step];return o;});
  };
  const savePod = (orderId,pod) => {
    find('orders',orderId); if(!object(pod)) err('invalid');
    const p={signature:pod.signature||null,photo:pod.photo||null,receiver:strIn(pod.receiver,80),note:strIn(pod.note,300),time:pod.time||now()};
    if(!p.signature&&!p.photo&&!p.receiver) err('podEmpty');
    if(!podOK(p)) err('invalid');
    return transaction('orders',s=>{const o=row('orders',orderId,s);o.pod=p;o.status='delivered';o.driverStep=5;return o;});
  };
  /* Accounts & rechten */
  const activeAdmins = list => list.filter(a=>a.status==='active'&&a.perms.admin);
  const currentAccount = () => {
    const a=row('accounts',state.currentAccountId);
    return clone(a&&a.status==='active'?a:activeAdmins(state.accounts)[0]??state.accounts[0]??null);
  };
  const can = perm => {
    if(!PERMS.includes(perm)) return false;
    if(!state.modules.accounts){
      if(perm==='ownOnly') return state.modules.roles===true && state.settings.role==='driver';
      return true;
    }
    const a=currentAccount(); if(!a) return false;
    if(perm==='ownOnly') return a.perms.ownOnly===true && !a.perms.admin;
    return a.perms.admin===true || a.perms[perm]===true;
  };
  const saveAccount = data => {
    const prev=object(data)&&data.id?row('accounts',data.id):null;
    const a=merged('accounts',data,{contact:'',role:'viewer',pin:'',status:'active',driverId:null,vehicleId:null});
    a.name=strIn(a.name,80); a.contact=strIn(a.contact,120); a.pin=String(a.pin??'').trim();
    if(!object(data.perms)&&(!prev||prev.role!==a.role||!object(a.perms))) a.perms={...ROLE_PERMS[a.role]??ROLE_PERMS.viewer};
    else a.perms=Object.fromEntries(PERMS.map(k=>[k,Boolean(a.perms?.[k])]));
    if(a.role!=='driver'){a.driverId=null;a.vehicleId=null;} else {a.driverId=a.driverId||null;a.vehicleId=a.vehicleId||null;}
    if(!nonempty(a.name)||!ACCOUNT_ROLES.includes(a.role)||!['active','blocked'].includes(a.status)) err('invalid');
    if(!/^\d{4}$/.test(a.pin)) err('pin');
    if(a.driverId) find('drivers',a.driverId); if(a.vehicleId) find('vehicles',a.vehicleId);
    const list=state.accounts.filter(x=>x.id!==a.id).concat(a);
    if(!activeAdmins(list).length) err('lastAdmin');
    return transaction('accounts',s=>{
      const i=s.accounts.findIndex(x=>x.id===a.id);if(i<0)s.accounts.push(a);else s.accounts[i]=a;
      const cur=row('accounts',s.currentAccountId,s); if(!cur||cur.status!=='active') s.currentAccountId=activeAdmins(s.accounts)[0].id;
      return a;
    });
  };
  const deleteAccount = id => {
    find('accounts',id);
    if(!activeAdmins(state.accounts.filter(x=>x.id!==id)).length) err('lastAdmin');
    transaction('accounts',s=>{toTrash(s,'accounts',id);if(s.currentAccountId===id||!row('accounts',s.currentAccountId,s))s.currentAccountId=activeAdmins(s.accounts)[0].id;});
  };
  const switchAccount = (id,pin) => {
    const a=row('accounts',id);
    if(!a) return {ok:false,error:t('err.notFound')};
    if(a.status!=='active') return {ok:false,error:t('err.accountBlocked')};
    if(state.settings.requirePin&&String(pin??'')!==a.pin) return {ok:false,error:t('err.pinWrong')};
    const viewRole=a.role==='driver'?'driver':a.role==='dispatcher'?'dispatcher':'owner';
    transaction('account',s=>{s.currentAccountId=id;s.settings.role=viewRole;});
    return {ok:true};
  };
  /* Dashboard-layout */
  const resetWidgetLayout = () => transaction('settings',s=>{s.settings.widgetOrder=[...WIDGETS];s.widgets=widgetDefaults();});
  /* Gesimuleerde GPS-historie langs de N1/N3/N14-corridors (deterministisch) */
  const hash = str => {let h=2166136261;for(const c of String(str)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
  const prng = seed => {let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)|0;let x=Math.imul(a^(a>>>15),1|a);x=(x+Math.imul(x^(x>>>7),61|x))^x;return((x^(x>>>14))>>>0)/4294967296;};};
  const cityPath = (from,to) => {
    const q=[[from]],seen=new Set([from]);
    while(q.length){const p=q.shift(),last=p.at(-1);if(last===to) return p;for(const [x,y] of CORRIDORS){const n=x===last?y:y===last?x:null;if(n&&!seen.has(n)){seen.add(n);q.push([...p,n]);}}}
    return [from,to];
  };
  const trackHistory = (vehicleId,ref) => {
    find('vehicles',vehicleId);
    const ord=text(ref)?state.orders.find(o=>o.id===ref):null, vi=Math.max(0,state.vehicles.findIndex(v=>v.id===vehicleId));
    let start,end,day;
    if(ord&&hasXY(ord.pickup)&&hasXY(ord.dropoff)){start=ord.pickup;end=ord.dropoff;day=(ord.plannedAt||ord.createdAt).slice(0,10);}
    else {
      day=isDate(ref)?ref.slice(0,10):today();
      const h=hash(vehicleId+day),[a,b]=CORRIDORS[(vi+(h%2?1:0))%CORRIDORS.length],ca=CITYPOS[a],cb=CITYPOS[b];
      [start,end]=h%3===0?[cb,ca]:[ca,cb];
    }
    const rnd=prng(hash(vehicleId+'|'+(ord?ord.id:day)));
    const names=cityPath(nearestCity(start).name,nearestCity(end).name);
    const way=[start,...names.slice(1,-1).map(n=>CITYPOS[n]),end].filter((p,i,a)=>i===0||p.lat!==a[i-1].lat||p.lon!==a[i-1].lon);
    if(way.length<2) way.push({lat:end.lat+0.05,lon:end.lon+0.05});
    const seg=[];let total=0;for(let i=1;i<way.length;i++){const d=distKm(way[i-1],way[i]);seg.push(d);total+=d;}
    const MOVE=58,pts=[],phase=rnd()*6.28;
    for(let k=0;k<MOVE;k++){
      let d=total*k/(MOVE-1),i=0;while(i<seg.length-1&&d>seg[i]){d-=seg[i];i++;}
      const f=seg[i]?Math.min(1,d/seg[i]):0,a=way[i],b=way[i+1],wob=Math.sin(k/6+phase)*0.012*Math.sin(Math.PI*k/(MOVE-1));
      const lat=a.lat+(b.lat-a.lat)*f+wob, lon=a.lon+(b.lon-a.lon)*f-wob*0.6;
      pts.push({lat:+lat.toFixed(5),lon:+lon.toFixed(5),speed:k===0||k===MOVE-1?0:Math.round(52+rnd()*28)});
    }
    const stops=[Math.floor(MOVE*0.32),Math.floor(MOVE*0.66)], out=[];
    pts.forEach((p,k)=>{out.push(p);if(stops.includes(k)) for(let j=0;j<3;j++) out.push({lat:p.lat,lon:p.lon,speed:0,stop:true});});
    let ms=Date.UTC(+day.slice(0,4),+day.slice(5,7)-1,+day.slice(8,10),6,0,0);
    return out.map(p=>{const r={lat:p.lat,lon:p.lon,speed:p.speed,time:new Date(ms).toISOString().slice(0,19)};ms+=(p.stop?4:6)*60000;return r;});
  };
  /* ---------- #11 Bug-systeem ---------- */
  const bugContext = (ui={}) => {
    const a=currentAccount(), u=object(ui)?ui:{};
    return {app:'FlotteBF Pro v3.5',route:strIn(u.route,200),screen:strIn(u.screen,60),userAgent:strIn(u.userAgent,200),lang:state.settings.lang,theme:state.settings.theme,
      account:a?{id:a.id,name:a.name,role:a.role}:null,viewRole:state.settings.role,modules:ids.filter(id=>state.modules[id]===true),errors:errLog.slice(-10).map(e=>({...e}))};
  };
  const bugs = (f={}) => clone(state.bugs.filter(b=>(!f.status||b.status===f.status)&&(!f.priority||b.priority===f.priority)).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)));
  const saveBug = data => {
    const prev=object(data)&&data.id?row('bugs',data.id):null;
    const b=merged('bugs',data,{description:'',priority:'medium',status:'open',photo:null,context:null,createdAt:now(),reporterId:null,closedAt:null});
    b.title=strIn(b.title,120); b.description=strIn(b.description,2000); if(b.photo==='') b.photo=null;
    if(!prev){b.reporterId=currentAccount()?.id??null; b.createdAt=now(); if(!object(b.context)) b.context=bugContext({});}
    b.updatedAt=now(); b.closedAt=b.status==='closed'?(prev?.closedAt??now()):null;
    if(!bugOK(b)) err('invalid');
    return save('bugs',b);
  };
  const setBugStatus = (id,status) => {if(!BUG_STATUSES.includes(status)) err('invalid'); return saveBug({id:find('bugs',id).id,status});};
  const bugData = b => ({id:b.id,title:b.title,description:b.description,priority:b.priority,status:b.status,createdAt:b.createdAt,hasPhoto:!!b.photo,context:b.context});
  const errLine = e => `[${e.time}] ${e.kind}: ${e.message}${e.source?' @ '+e.source.split('\n')[0]:''}`;
  const bugMarkdown = b => {
    const c=b.context??{}, errs=(c.errors??[]);
    return [`## ${b.title}`,'',`- ${t('bug.priority')}: ${t('iss.prio.'+b.priority)}`,`- ${t('bug.status')}: ${t('bug.st.'+b.status)}`,`- ${t('bug.date')}: ${b.createdAt}`,
      `- ${t('bug.route')}: ${c.route||'—'}`,`- ${t('bug.screen')}: ${c.screen||'—'}`,`- ${t('bug.account')}: ${c.account?c.account.name+' ('+c.account.role+')':'—'}`,
      `- ${t('bug.modules')}: ${(c.modules??[]).join(', ')||'—'}`,`- ${t('bug.photo')}: ${b.photo?t('common.yes'):t('common.no')}`,'',
      `### ${t('bug.description')}`,b.description||'—','',`### ${t('bug.errors')}`,errs.length?'```\n'+errs.map(errLine).join('\n')+'\n```':'—','',
      '### JSON','```json',JSON.stringify(bugData(b),null,2),'```'].join('\n');
  };
  const bugWhatsApp = b => {
    const c=b.context??{}, errs=c.errors??[];
    return [`*FlotteBF — ${t('bug.report')}*`,`*${b.title}*`,`${t('bug.priority')}: ${t('iss.prio.'+b.priority)} · ${t('bug.status')}: ${t('bug.st.'+b.status)}`,b.description,`${t('bug.route')}: ${c.route||'—'} · ${c.screen||'—'}`,
      errs.length?`${t('bug.errors')}: ${errs.slice(-3).map(e=>e.message).join(' | ')}`:''].filter(Boolean).join('\n');
  };
  const bugExport = (format,idList) => {
    const list=(Array.isArray(idList)?idList.map(id=>find('bugs',id)):state.bugs.filter(b=>b.status==='open')).map(clone);
    if(format==='json') return JSON.stringify({app:'FlotteBF Pro v3.5',exportedAt:now(),bugs:list.map(bugData)},null,2);
    if(format==='wa') return list.map(bugWhatsApp).join('\n\n———\n\n');
    if(format==='md') return `# FlotteBF — ${t('bug.aiIntro')}\n\n`+list.map(bugMarkdown).join('\n\n---\n\n');
    return err('invalid');
  };
  /* ---------- #12 Ideeënbus ---------- */
  const ideaView = i => ({...clone(i),votes:i.votes.filter(v=>row('accounts',v))});
  const ideas = (f={}) => state.ideas.filter(i=>(!f.status||i.status===f.status)&&(!f.category||i.category===f.category)).map(ideaView)
    .sort((a,b)=>f.sort==='newest'?Date.parse(b.createdAt)-Date.parse(a.createdAt):(b.votes.length-a.votes.length)||(Date.parse(b.createdAt)-Date.parse(a.createdAt)));
  const canEditIdea = i => can('admin')||(i.authorId!=null&&i.authorId===currentAccount()?.id);
  const saveIdea = data => {
    const prev=object(data)&&data.id?row('ideas',data.id):null, cur=currentAccount();
    if(prev&&!canEditIdea(prev)) err('forbidden'); if(!prev&&!cur) err('invalid');
    const lock=prev?{status:prev.status,reply:prev.reply,votes:prev.votes,authorId:prev.authorId,createdAt:prev.createdAt}:{status:'new',reply:'',votes:[],authorId:cur.id,createdAt:now()};
    const i=merged('ideas',{...data,...lock},{category:'other',description:'',photo:null});
    i.title=strIn(i.title,120); i.description=strIn(i.description,1000); if(i.photo==='') i.photo=null; i.updatedAt=now();
    if(!ideaOK(i)) err('invalid');
    return save('ideas',i);
  };
  const voteIdea = id => {
    const i=find('ideas',id), cur=currentAccount();
    if(!cur||cur.status!=='active') err('invalid');
    return transaction('ideas',s=>{
      const r=row('ideas',id,s), has=r.votes.includes(cur.id);
      r.votes=has?r.votes.filter(v=>v!==cur.id):[...r.votes,cur.id];
      return {voted:!has,count:r.votes.length};
    });
  };
  const setIdeaStatus = (id,status,reply) => {
    if(!can('admin')) err('forbidden');
    const i=find('ideas',id); if(!IDEA_STATUSES.includes(status)) err('invalid');
    return transaction('ideas',s=>{const r=row('ideas',id,s);r.status=status;if(reply!==undefined)r.reply=strIn(reply,500);r.updatedAt=now();return r;});
  };
  const deleteIdea = id => {if(!canEditIdea(find('ideas',id))) err('forbidden'); del('ideas',id);};
  const ideaData = i => ({id:i.id,title:i.title,description:i.description,category:i.category,status:i.status,votes:i.votes.length,reply:i.reply,createdAt:i.createdAt,hasPhoto:!!i.photo});
  const ideaMarkdown = i => [`## ${i.title}`,'',`- ${t('idea.category')}: ${t('idea.cat.'+i.category)}`,`- ${t('idea.status')}: ${t('idea.st.'+i.status)}`,`- ${t('idea.votes')}: ${i.votes.length}`,`- ${t('bug.date')}: ${i.createdAt}`,'',i.description||'—',
    ...(i.reply?['',`> ${t('idea.reply')}: ${i.reply}`]:[])].join('\n');
  const ideaWhatsApp = i => [`*${i.title}*`,`${t('idea.cat.'+i.category)} · ${t('idea.st.'+i.status)} · 👍 ${i.votes.length}`,i.description,i.reply?`${t('idea.reply')}: ${i.reply}`:''].filter(Boolean).join('\n');
  const ideaExport = (format,idList) => {
    const list=Array.isArray(idList)?idList.map(id=>ideaView(find('ideas',id))):ideas();
    if(format==='json') return JSON.stringify({app:'FlotteBF Pro v3.5',exportedAt:now(),ideas:list.map(ideaData)},null,2);
    if(format==='wa') return `*FlotteBF — ${t('nav.ideas')}*\n\n`+list.map(ideaWhatsApp).join('\n\n');
    if(format==='md') return `# FlotteBF — ${t('nav.ideas')}\n\n`+list.map(ideaMarkdown).join('\n\n');
    return err('invalid');
  };
  const trashList = () => pruneTrash(clone(state.trash||[]));
  // Terugzetten: zelfde plek, koppelingen terug, en daarna moet de hele staat geldig zijn (zoals bij aanmaken/import).
  const restoreTrash = id => {
    const e=(state.trash||[]).find(x=>x.id===id); if(!e) err('notFound');
    if(state[e.type].some(x=>x.id===e.rowId)) err('trashExists');
    return transaction('trash',s=>{
      const list=s[e.type]; list.splice(Math.min(Math.max(0,Number(e.index)||0),list.length),0,clone(e.data));
      relink(s,e); // alleen links die bij deze soort horen (zie REFS); vreemde links doen niets
      // Een account wees misschien naar een chauffeur of voertuig dat intussen weg is: die koppeling leegmaken.
      if(e.type==='accounts'){ const a=row('accounts',e.rowId,s); if(a.driverId&&!s.drivers.some(d=>d.id===a.driverId)) a.driverId=null; if(a.vehicleId&&!s.vehicles.some(v=>v.id===a.vehicleId)) a.vehicleId=null; }
      s.trash=s.trash.filter(x=>x.id!==id);
      s.trashGone=pruneGone([{id,at:new Date().toISOString()},...(s.trashGone||[])]);
      if(!backupOK(s)) err('trashRefs');
      return {type:e.type,id:e.rowId};
    });
  };
  // Definitief gewist: ook soort en rij-id onthouden (purged), zodat een apparaat dat achterliep de rij bij
  // samenvoegen niet terugbrengt (zie settleMerged).
  const gone = (s,ids) => { const at=new Date().toISOString(), by=new Map((s.trash||[]).map(e=>[e.id,e])); s.trashGone=pruneGone([...ids.map(id=>{const e=by.get(id);return e&&e.type!=='accounts'?{id,at,purged:true,type:e.type,rowId:e.rowId}:{id,at};}),...(s.trashGone||[])]); };
  const purgeTrash = id => {if(!(state.trash||[]).some(x=>x.id===id)) err('notFound'); transaction('trash',s=>{gone(s,[id]);s.trash=s.trash.filter(x=>x.id!==id);});};
  const emptyTrash = () => transaction('trash',s=>{gone(s,(s.trash||[]).map(e=>e.id));s.trash=[];});
  const flags = (key,valid) => (id,v) => {if(!valid.includes(id)||typeof v!=='boolean') err('invalid');transaction(key,s=>{s[key][id]=v;});};
  const recActive = (id,active) => {find('recurring',id);transaction('recurring',s=>{row('recurring',id,s).active=active;});};
  return Object.freeze({
    MODULES,PRESETS,WIDGETS,CITIES,CORRIDORS,ORDER_STATUSES,ACCOUNT_ROLES,PERMS,ROLE_PERMS,ISSUE_TYPES,PRIORITIES,ISSUE_STATUSES,LOC_TYPES,MAP_LAYERS,
    saveDriver,deleteDriver,customers:()=>clone(state.customers),saveCustomer,deleteCustomer,locations:()=>clone(state.locations),saveLocation,deleteLocation:id=>del('locations',id),
    saveGeofence,deleteGeofence:id=>del('geofences',id),geofenceEvents,logGeofenceEvent,trackHistory,routeKm,
    issues,saveIssue,deleteIssue:id=>del('issues',id),bookIssueExpense,tariffs:()=>clone(state.tariffs),saveTariff,deleteTariff:id=>del('tariffs',id),calcOrderPrice,
    logError,errorLog:()=>errLog.map(e=>({...e})),bugContext,bugs,saveBug,setBugStatus,deleteBug:id=>del('bugs',id),bugExport,BUG_STATUSES,
    IDEA_STATUSES,IDEA_CATS,ideas,saveIdea,voteIdea,setIdeaStatus,deleteIdea,ideaExport,canEditIdea:id=>canEditIdea(find('ideas',id)),
    TRASH_TYPES,TRASH_LIMITS,trash:trashList,lastTrash:()=>trashList()[0]??null,restoreTrash,purgeTrash,emptyTrash,trashGone:()=>clone(state.trashGone||[]),settleMerged:doc=>settleMerged(doc),docOK,TRASH_REFS:REFS,
    setDriverStep,savePod,accounts:()=>clone(state.accounts),saveAccount,deleteAccount,currentAccount,switchAccount,can,resetWidgetLayout,
    get:()=>clone(state),subscribe:fn=>{if(typeof fn!=='function') err('invalid');listeners.add(fn);return ()=>listeners.delete(fn);},t,fmtMoney,fmtNum,
    fmtDate:d=>isDate(d)?new Intl.DateTimeFormat(state.settings.lang==='en'?'en-US':state.settings.lang==='nl'?'nl-NL':'fr-FR',{timeZone:'UTC',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(d)):'',
    fmtKm:n=>fmtNum(n)+' km',fmtConsumption:n=>n==null?'—':state.settings.units==='kml'?fmtNum(n?100/n:0,1)+' km/L':fmtNum(n,1)+' L/100 km',
    isOn:id=>state.modules[id]===true,setModule:flags('modules',ids),applyPreset:id=>{if(!Object.hasOwn(PRESETS,id)) err('invalid');transaction('modules',s=>{s.modules=presetFlags(id);});},
    activePreset:()=>Object.keys(PRESETS).find(id=>ids.every(x=>state.modules[x]===PRESETS[id].modules.includes(x)))??null,
    widgetOn:id=>state.widgets[id]===true,setWidget:flags('widgets',WIDGETS),getSettings:()=>clone(state.settings),updateSettings,
    vehicles:({includeArchived=false}={})=>clone(state.vehicles.filter(v=>includeArchived||!v.archived)),vehicle:id=>clone(find('vehicles',id)),saveVehicle,
    archiveVehicle:id=>saveVehicle({id:find('vehicles',id).id,archived:true}),deleteVehicle,
    fillups,saveFillup,deleteFillup:id=>del('fillups',id),fillupDefaults,fillupInsights,calcTotal:(q,p)=>Math.round(q*p),calcQty:(total,p)=>p?total/p:0,
    expenses,saveExpense,deleteExpense:id=>del('expenses',id),categories:()=>clone(state.categories),saveCategory,deleteCategory,
    recurring:()=>state.recurring.map(recurringView),saveRecurring,deleteRecurring:id=>del('recurring',id),stopRecurring:id=>recActive(id,false),resumeRecurring:id=>recActive(id,true),dueSoon,checkOffRecurring,
    periodStats,monthlySpending,vehicleStats,categoryBreakdown,averages,recent:(n=8)=>history().slice(0,n),history,
    orders,saveOrder,moveOrder:(id,status)=>{if(!ORDER_STATUSES.includes(status)) err('invalid');find('orders',id);transaction('orders',s=>{const r=row('orders',id,s);r.status=status;r.driverStep=STATUS_STEP[status];});},deleteOrder:id=>del('orders',id),
    drivers:()=>clone(state.drivers),
    flow:()=>clone(state.flow),saveFlow:f=>{if(!flowOK(f)) err('invalid');transaction('flow',s=>{s.flow=clone(f);});},resetFlow:()=>transaction('flow',s=>{s.flow=window.FBF_SEED().flow;}),
    addFlowStep:label=>{if(!nonempty(label)) err('invalid');return transaction('flow',s=>{const n={id:uid(),label:label.trim(),x:100,y:300,kind:'step'};s.flow.nodes.push(n);return n;});},
    tidyFlow:()=>transaction('flow',s=>{s.flow.nodes.forEach((n,i)=>{n.x=60+(i<5?i:Math.min(4,3+(i-5)%2))*230;n.y=i<5?100:270+Math.floor((i-5)/2)*170;});}),
    geofences:()=>state.geofences.map(g=>({color:'#3b82f6',alert:'both',...clone(g)})),livePositions,tickGps:()=>{transaction('gps',s=>{s.gpsTick=(s.gpsTick+1)%200;});return livePositions();},
    unassignedOrders:()=>clone(state.orders.filter(availableOrder)),assignOrders,ledger,testGpsServer,
    exportJSON:()=>JSON.stringify(state,null,2),importJSON:str=>{
      let incoming;try {incoming=migrate(JSON.parse(str));if(!backupOK(incoming)) return {ok:false,error:t('err.version')};settleTrash(incoming);} catch {return {ok:false,error:t('err.version')};}
      try {transaction('import',s=>{Object.assign(s,incoming);});return {ok:true};} catch(e) {return {ok:false,error:e.message};}
    },exportCSV,whatsappSummary:(p='month')=>{const s=periodStats(p);return `FlotteBF — ${t('period.'+p)}\n${t('common.total')}: ${fmtMoney(s.total)}\n${t('widget.fuel')}: ${fmtMoney(s.fuel)}\n${t('widget.expenses')}: ${fmtMoney(s.expenses)}`;},
    resetDemo:()=>{ if(storeKey!==DEMO_KEY) return; transaction('reset',s=>{const lang=s.settings.lang, theme=s.settings.theme; for(const k of Object.keys(s)) delete s[k]; Object.assign(s,demo()); s.settings.lang=lang; s.settings.theme=theme;}); },
    enterDemo:()=>{
      let next;
      try { const parsed=migrate(JSON.parse(localStorage.getItem(DEMO_KEY))); if(backupOK(parsed)&&parsed.accounts.some(a=>a.id==='a6'&&a.status==='active')) next=parsed; } catch { /* lege demo-slot */ }
      if(!next){ next=demo(); next.modules=presetFlags('bare'); }
      else {
        const seedRec=(window.FBF_SEED().recurring||[]);
        for(const row of next.recurring||[]){
          const src=seedRec.find(s=>s.id===row.id);
          if(src?.titleI18n?.en && row.titleI18n && row.title===src.title && !row.titleI18n.en) row.titleI18n={...row.titleI18n,en:src.titleI18n.en};
        }
      }
      try { localStorage.setItem(DEMO_KEY,JSON.stringify(next)); } catch { err('storage'); }
      storeKey=DEMO_KEY; state=next;
      for(const fn of listeners){ try { fn(clone(next),'demo-enter'); } catch(e){ console.error(e); } }
      return {ok:true};
    },
    exitDemo:()=>{
      let next;
      try { const parsed=migrate(JSON.parse(localStorage.getItem(KEY))); if(backupOK(parsed)) next=parsed; } catch { /* geen echte staat */ }
      storeKey=KEY;
      if(!next){ next=demo(); next.modules=presetFlags('bare'); try { localStorage.setItem(KEY,JSON.stringify(next)); } catch { err('storage'); } }
      state=next;
      for(const fn of listeners){ try { fn(clone(next),'demo-exit'); } catch(e){ console.error(e); } }
      return {ok:true};
    },
    resetClean:()=>transaction('reset',s=>{
      const lang=s.settings.lang, theme=s.settings.theme, id=s.currentAccountId;
      const admins=s.accounts.filter(a=>a.status==='active'&&a.perms&&a.perms.admin);
      const blank=demo();
      for(const k of Object.keys(s)) delete s[k];
      Object.assign(s, blank);
      s.vehicles=[]; s.fillups=[]; s.expenses=[]; s.recurring=[]; s.orders=[]; s.drivers=[]; s.customers=[]; s.issues=[]; s.invoices=[]; s.geofences=[]; s.geofenceEvents=[]; s.bugs=[]; s.ideas=[]; s.locations=[]; s.tariffs=[];
      s.accounts=(admins.length?admins:blank.accounts.filter(a=>a.perms.admin)).map(a=>({...a,driverId:null,vehicleId:null}));
      s.currentAccountId=s.accounts.some(a=>a.id===id)?id:s.accounts[0].id;
      s.settings.lang=lang; s.settings.theme=theme;
      s.ops={depots:[],jobs:[],places:{}};
      s.modules=presetFlags('bare');
    }),
    saveOps:ops=>transaction('ops',s=>{s.ops=ops;return ops;}),
  });
})();
