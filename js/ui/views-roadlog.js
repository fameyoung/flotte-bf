/* FlotteBF Pro v3 — Roadlog-core views: dashboard, vehicles, vehicle detail, fill-up, expense, history. */
(function (U) {
  const V = U.views, Fo = U.forms, t = U.t, esc = U.esc, icon = U.icon;
  const F = () => window.FBF;
  const worder = () => { const w = F().WIDGETS; return Array.isArray(w) && w.length ? [...w] : ['due_soon', 'period_total', 'spending_chart', 'vehicle_cards', 'money_breakdown', 'averages', 'recent']; };
  /* v3.5: module-check die onbekende modules (oudere store) als 'aan' behandelt */
  U.modOn = U.modOn || (id => { const f = window.FBF; return !f || !(f.MODULES || []).some(m => m.id === id) ? true : f.isOn(id); });
  /* #10 dashboard-layout: volgorde in settings.widgetOrder (store), terugval op lokale voorkeur */
  const getOrder = () => { const so = F().getSettings().widgetOrder, src = Array.isArray(so) && so.length ? so : (U.prefs.widgetOrder || []), base = worder(), o = []; src.forEach(k => { if (base.includes(k) && !o.includes(k)) o.push(k); }); base.forEach(k => { if (!o.includes(k)) o.push(k); }); return o; };
  const setOrder = o => { const f = F(); if (Object.hasOwn(f.getSettings(), 'widgetOrder')) { try { f.updateSettings({ widgetOrder: o }); return; } catch (e) { /* terugval */ } } U.prefs.widgetOrder = o; U.savePrefs(); U.refresh(); };
  const moveWidget = (id, toId) => { const o = getOrder(), a = o.indexOf(id), b = o.indexOf(toId); if (a < 0 || b < 0 || a === b) return; o.splice(a, 1); o.splice(b, 0, id); setOrder(o); };
  const shiftWidget = (id, d, visible) => { const o = getOrder(); let j = o.indexOf(id) + d; while (j >= 0 && j < o.length && !visible(o[j])) j += d; if (j < 0 || j >= o.length) return; moveWidget(id, o[j]); };
  const WKEY = { due_soon: 'w.due_soon', period_total: 'w.period_total', spending_chart: 'w.spending_chart', vehicle_cards: 'w.vehicle_cards', money_breakdown: 'w.money_breakdown', averages: 'w.averages', recent: 'w.recent', planner_w: 'w.planner_w', map_mini: 'w.map_mini', workshop: 'w.workshop', fuel_board: 'w.fuel_board', depot_board: 'w.depot_board', inbox_w: 'w.inbox_w' };
  const FUELS = [['diesel', 'fuel.diesel'], ['petrol', 'fuel.petrol'], ['lpg', 'fuel.lpg'], ['electric', 'fuel.electric']];
  const MAINT = ['maintenance', 'tires'], DOCS = ['insurance', 'inspection', 'other'];

  U.formVals = root => { const o = {}; root.querySelectorAll('[name]').forEach(el => { if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; } else if (el.type === 'checkbox') o[el.name] = el.checked; else o[el.name] = el.value; }); return o; };
  const dlSpend = pct => { if (pct == null || !isFinite(pct) || Math.abs(pct) > 300) return ''; const up = pct > 0; return `<span class="dl ${up ? 'up' : 'down'}">${up ? '▲' : '▼'}${Math.abs(pct).toFixed(0)}%</span>`; };
  const unitOf = v => (v && v.fuel === 'electric') ? 'kWh' : 'L';
  const consLabel = v => U.settings().units === 'kml' ? 'KM/L' : (v && v.fuel === 'electric') ? 'KWH/100KM' : 'L/100KM';

  /* ======================= DASHBOARD ======================= */
  function chartMonths(period, visibleIds) {
    const f = F(), pad = n => String(n).padStart(2, '0'), now = new Date();
    const mk = (y, m) => `${y}-${pad(m + 1)}`;
    let keys = [];
    if (period === 'year') { for (let m = 0; m < 12; m++) keys.push(mk(now.getFullYear(), m)); }
    else if (period === 'quarter') { const q = Math.floor(now.getMonth() / 3) * 3; for (let i = 0; i < 3; i++) keys.push(mk(now.getFullYear(), q + i)); }
    else if (period === 'month') { for (let i = 11; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); keys.push(mk(d.getFullYear(), d.getMonth())); } }
    else { const all = f.monthlySpending('all'); const first = all.length ? all[0].key : mk(now.getFullYear(), now.getMonth()); let y = +first.slice(0, 4), m = +first.slice(5) - 1; const end = mk(now.getFullYear(), now.getMonth()); while (keys.length < 24 && `${y}-${pad(m + 1)}` <= end) { keys.push(mk(y, m)); m++; if (m > 11) { m = 0; y++; } } }
    const data = f.monthlySpending((period === 'month' || period === 'all') ? 'all' : period, visibleIds);
    const byKey = Object.fromEntries(data.map(d => [d.key, d]));
    return keys.map(k => ({ key: k, label: k.slice(5) + '/' + k.slice(2, 4), byVehicle: byKey[k] ? byKey[k].byVehicle : {}, total: byKey[k] ? byKey[k].total : 0 }));
  }
  function chartSvg(months, vehs, valMode) {
    const gw = 56, padL = 8, W = months.length * gw + padL + 8, H = 232, base = 198, maxH = 150;
    let max = 1; months.forEach(m => vehs.forEach(v => { max = Math.max(max, m.byVehicle[v.id] || 0); }));
    const bw = Math.min(16, Math.max(5, Math.floor((gw - 12) / Math.max(1, vehs.length)) - 3));
    const totalW = vehs.length * bw + (vehs.length - 1) * 3;
    let bars = '', labels = '';
    months.forEach((m, i) => {
      const cx = padL + gw * i + gw / 2; let x = cx - totalW / 2, colMax = 0;
      vehs.forEach(v => {
        const val = m.byVehicle[v.id] || 0, h = val > 0 ? Math.max(2, val / max * maxH) : 2, y = base - h, c = U.vehColor(v);
        bars += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" rx="3" fill="${c}" opacity="${val > 0 ? 1 : .2}"><title>${esc(v.name)} · ${esc(m.label)}: ${esc(U.money(val))}</title></rect>`;
        colMax = Math.max(colMax, h); x += bw + 3;
      });
      if (m.total > 0) bars += `<text class="cval" x="${cx.toFixed(1)}" y="${Math.max(14, base - colMax - 8).toFixed(1)}" text-anchor="middle">${esc(U.compact(m.total))}</text>`;
      labels += `<text class="clab" x="${cx.toFixed(1)}" y="${base + 16}" text-anchor="middle">${esc(m.label)}</text>`;
    });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" style="min-width:${Math.min(W, 720)}px" role="img" aria-label="${esc(t('w.spending_chart'))}"><line x1="${padL}" y1="${base}" x2="${W - 8}" y2="${base}" class="cbase"/>${bars}${labels}</svg>`;
  }
  function dueSoonHtml() {
    const f = F(), rows = f.dueSoon(45);
    const body = rows.length ? rows.map(r => { const v = U.veh(r.vehicleId); const b = r.overdue ? `<span class="badge st-overdue">${esc(t('due.overdue', { n: -r.daysLeft }))}</span>` : r.daysLeft <= 7 ? `<span class="badge st-soon">${r.daysLeft === 0 ? esc(t('due.today')) : esc(t('due.inDays', { n: r.daysLeft }))}</span>` : `<span class="badge st-later">${esc(t('due.inDays', { n: r.daysLeft }))}</span>`;
      return `<div class="due-row" data-testid="due-row"><span class="list-ic g">${icon('repeat')}</span><div class="t" title="${esc(r.title)} · ${esc(v ? v.name : '—')} · ${esc(U.fmtDate(r.nextDate))} · ${esc(U.money(r.amount))}"><strong>${esc(r.title)}</strong> ${b}<div class="due-meta"><span>${esc(v ? v.name : '—')}</span><span>${esc(U.fmtDate(r.nextDate))} · ${esc(U.money(r.amount))}</span></div></div><div class="due-actions"><button type="button" class="icon-btn ok" data-act="checkoff" data-id="${esc(r.id)}" title="${esc(t('due.checkOff'))}" aria-label="${esc(t('due.checkOff'))}">${icon('check')}</button><button type="button" class="icon-btn" data-act="editrec" data-id="${esc(r.id)}" title="${esc(t('a.edit'))}" aria-label="${esc(t('a.edit'))}">${icon('edit')}</button><button type="button" class="icon-btn danger" data-act="stoprec" data-id="${esc(r.id)}" title="${esc(t('due.stop'))}" aria-label="${esc(t('due.stop'))}">${icon('stop')}</button></div></div>`; }).join('') : U.empty(t('due.empty'));
    return `<section class="card" data-testid="card-due"><div class="card-head"><h2>${icon('calendar')}<span>${esc(t('w.due_soon'))}</span></h2></div><div class="card-body due-list">${body}</div></section>`;
  }
  function summaryHtml(ps) {
    const mp = U.moneyParts(ps.total);
    return `<section class="card summary" data-testid="card-summary"><div class="sum-hero"><div class="big">${U.moneyHtml(ps.total)}<span class="alt">${esc(mp.sub)}</span>${dlSpend(ps.trendPct)}</div><div class="sub">${esc(t('dash.thisPeriod'))} · ${esc(t('dash.allTime'))} ${esc(U.money(ps.allTime))}</div><div class="sub">${esc(t('dash.vsPrevNote', { prev: U.money(ps.prevTotal) }))}</div></div><div class="sum-mini"><div class="m"><div class="mv fuel">${U.moneyHtml(ps.fuel)}${dlSpend(ps.fuelTrendPct)}</div><div class="ml">${esc(t('dash.fuel'))}</div></div><div class="m"><div class="mv exp">${U.moneyHtml(ps.expenses)}${dlSpend(ps.expTrendPct)}</div><div class="ml">${esc(t('dash.expenses'))}</div></div><div class="m"><div class="mv">${esc(U.fmtNum(ps.km))}</div><div class="ml">${esc(t('dash.km'))}</div></div><div class="m"><div class="mv">${esc(U.fmtNum(ps.fillups))}</div><div class="ml">${esc(t('dash.fillups'))}</div></div></div></section>`;
  }
  function chartHtml() {
    const f = F(), vehs = U.vehs(), s = U.settings();
    const sel = (s.chartVehicles || []).filter(id => vehs.some(v => v.id === id));
    const shown = sel.length ? vehs.filter(v => sel.includes(v.id)) : vehs;
    const months = chartMonths(s.period, sel);
    const vals = U.prefs.chartVals;
    const legend = vehs.map(v => { const on = shown.includes(v); const tot = months.reduce((a, m) => a + (m.byVehicle[v.id] || 0), 0); return `<button type="button" class="chip${on ? '' : ' off'}" data-chipveh="${esc(v.id)}" aria-pressed="${on}"><i class="dot" style="background:${U.vehColor(v)}"></i><strong>${esc(v.name)}</strong><span>${esc(U.money(tot))}</span></button>`; }).join('');
    const foot = months.reduce((a, m) => a + m.total, 0);
    const gear = U.dropdown({ id: 'chartvals', align: 'right', btnClass: 'icon-btn', label: '', aria: t('chart.menu'), icon: 'settings', testid: 'chart-gear', items: [['bar', t('chart.valBar')], ['total', t('chart.valTotal')], ['off', t('chart.valOff')]], value: vals });
    return `<section class="card" data-testid="card-chart"><div class="card-head"><h2><span>${esc(t('w.spending_chart'))}</span></h2>${gear}</div><div class="card-body"><div class="legend">${legend}</div>${vehs.length ? `<div class="chart-wrap">${chartSvg(months, shown, vals)}</div><div class="chart-foot">${s.period === 'month' ? esc(t('chart.last12')) + ' · ' : ''}${esc(t('chart.shownTotal'))}: <b>${esc(U.money(foot))}</b></div>` : U.empty(t('dash.noVehicles'))}</div></section>`;
  }
  function vcard(v, s) {
    const ev = v.fuel === 'electric', last = s.lastFillup;
    return `<button type="button" class="vcard" style="--cc:${U.vehColor(v)}" data-nav="#/vehicle/${esc(v.id)}" data-testid="vcard-${esc(v.id)}"><div class="top"><strong>${esc(v.name)}</strong><span class="amt">${esc(U.money(s.spend))}</span></div><div class="kv">${U.tile(s.consumption ? U.fmtNum(U.settings().units === 'kml' ? 100 / s.consumption : s.consumption, 1) : '—', consLabel(v))}${U.tile(s.perKm ? U.money(s.perKm) : '—', t('veh.perKm'))}${U.tile(U.fmtNum(s.kmTotal), t('veh.totalKm'))}</div><div class="last">${icon(ev ? 'zap' : 'fuel')}<span>${last ? `${esc(U.fmtDate(last.date))} · ${esc(U.money(last.unitPrice))}/${unitOf(v)}${last.station ? ' · ' + esc(last.station) : ''}` : esc(t('dash.noFillups'))}</span></div></button>`;
  }
  function vehicleCardsHtml(period) {
    const f = F(), vs = U.vehs();
    return `<section class="card" data-testid="card-vehicles"><div class="card-head"><h2>${icon('car')}<span>${esc(t('w.vehicle_cards'))}</span></h2></div><div class="card-body"><div class="vcards">${vs.length ? vs.map(v => vcard(v, f.vehicleStats(v.id, period))).join('') : `<button type="button" class="btn btn-ghost" data-nav="#/vehicles">${icon('plus')}<span>${esc(t('veh.add'))}</span></button>`}</div></div></section>`;
  }
  function breakdownHtml(period) {
    const f = F(), rows = f.categoryBreakdown(period);
    return `<section class="card" data-testid="card-breakdown"><div class="card-head"><h2><span>${esc(t('w.money_breakdown'))}</span></h2></div><div class="card-body">${rows.length ? rows.map(r => `<div class="cat-row"><span class="nm">${esc(r.name)}</span><span class="bar-track"><i style="width:${Math.min(100, r.pct).toFixed(1)}%;background:${esc(r.color)}"></i></span><span class="v">${esc(U.money(r.amount))}<small>${Math.round(r.pct)}%</small></span></div>`).join('') : U.empty(t('dash.nothingSpent'))}</div></section>`;
  }
  function averagesHtml(period) {
    const a = F().averages(period);
    return `<section class="card" data-testid="card-averages"><div class="card-head"><h2><span>${esc(t('w.averages'))}</span></h2></div><div class="card-body"><div class="big-kpis">${U.tile(U.money(a.perMonth), t('avg.perMonth'))}${U.tile(U.money(a.perDay), t('avg.perDay'))}${U.tile(a.kmPerMonth ? U.fmtNum(a.kmPerMonth) : '—', t('avg.kmPerMonth'))}${U.tile(U.money(a.yearForecast), t('avg.forecast'))}</div><p class="note">${esc(t('avg.note', { days: U.fmtNum(Math.round(a.days)) }))}</p></div></section>`;
  }
  function recentHtml() {
    const f = F(), rows = f.recent(6), fills = f.fillups();
    const body = rows.length ? rows.map(r => { const fill = r.type === 'fillup', v = U.veh(r.vehicleId), fu = fill ? fills.find(x => x.id === r.id) : null; const target = fill ? `#/fillup?id=${encodeURIComponent(r.id)}` : `#/expense?id=${encodeURIComponent(r.id)}`; return `<button type="button" class="mini-row" data-nav="${target}"><span class="list-ic${fill ? '' : ' g'}">${icon(fill ? (v && v.fuel === 'electric' ? 'zap' : 'fuel') : 'receipt')}</span><div class="t"><strong>${esc(r.title || (fill ? t('hist.fillup') : t('hist.expense')))}</strong><div>${esc(v ? v.name : '—')} · ${esc(U.fmtDate(r.date))}${fu ? ' · ' + esc(U.fmtNum(fu.qty, 1)) + ' ' + unitOf(v) : ''}</div></div><div class="r">${esc(U.money(r.amount))}${fu ? `<small>${esc(U.money(fu.unitPrice))}/${unitOf(v)}</small>` : ''}</div></button>`; }).join('') : U.empty(t('hist.empty'));
    return `<section class="card" data-testid="card-recent"><div class="card-head"><h2><span>${esc(t('w.recent'))}</span></h2><button type="button" class="linkbtn" data-nav="#/history">${esc(t('hist.all'))} →</button></div><div class="card-body">${body}</div></section>`;
  }
  const layoutPanel = (order, visible) => `<section class="card layout-panel" data-testid="layout-panel"><div class="card-head"><h2>${icon('sliders')}<span>${esc(t('layout.title'))}</span></h2><div class="layout-acts"><button type="button" class="btn btn-ghost btn-sm" data-layout-reset data-testid="layout-reset">${icon('refresh')}<span>${esc(t('layout.reset'))}</span></button><button type="button" class="btn btn-primary btn-sm" data-layout-done data-testid="layout-done">${icon('check')}<span>${esc(t('layout.done'))}</span></button></div></div><div class="card-body"><p class="note layout-hint">${esc(t('layout.hint'))}</p><ul class="layout-list" data-testid="layout-list">${order.map((id, i) => { const on = F().widgetOn(id); return `<li class="layout-row${on ? '' : ' off'}" draggable="true" data-layout-id="${esc(id)}" data-testid="layout-row-${esc(id)}"><span class="grip" title="${esc(t('layout.drag'))}" aria-hidden="true">${icon('grip')}</span><label class="layout-sw"><input type="checkbox" data-layout-toggle="${esc(id)}" data-testid="layout-toggle-${esc(id)}"${on ? ' checked' : ''}><span>${esc(t(WKEY[id]))}</span></label><button type="button" class="icon-btn" data-layout-up="${esc(id)}" data-testid="layout-up-${esc(id)}"${i === 0 ? ' disabled' : ''} title="${esc(t('layout.up'))}" aria-label="${esc(t('layout.up'))}">${icon('arrowup')}</button><button type="button" class="icon-btn" data-layout-down="${esc(id)}" data-testid="layout-down-${esc(id)}"${i === order.length - 1 ? ' disabled' : ''} title="${esc(t('layout.down'))}" aria-label="${esc(t('layout.down'))}">${icon('arrowdown')}</button></li>`; }).join('')}</ul></div></section>`;
  V.dashboard = {
    module: 'dashboard',
    render(root) {
      const f = F(), st = U.rs('dash', () => ({ editing: false })), period = U.settings().period, ps = f.periodStats(period), editing = st.editing;
      const visible = id => f.widgetOn(id) && (id !== 'due_soon' || f.isOn('recurring'));
      const order = getOrder();
      const bodies = { due_soon: dueSoonHtml, period_total: () => summaryHtml(ps), spending_chart: chartHtml, vehicle_cards: () => vehicleCardsHtml(period), money_breakdown: () => breakdownHtml(period), averages: () => averagesHtml(period), recent: recentHtml };
      const wide = new Set(['spending_chart', 'vehicle_cards', 'map_mini', 'planner_w']);
      const widths = (() => { try { return JSON.parse(localStorage.getItem('flottebf.widgetWidths') || '{}'); } catch { return {}; } })();
      const wrap = (id, html) => { if (!html) return ''; const span = widths[id] === 2 || (widths[id] !== 1 && wide.has(id)); return `<div class="widget${editing ? ' editing' : ''}${span ? ' w-span2' : ''}" draggable="true" data-widget="${esc(id)}" data-testid="widget-${esc(id)}"><div class="wtools"><span class="grip" draggable="true" data-grip="${esc(id)}" title="${esc(t('layout.drag'))}">${icon('grip')}</span><span class="wname">${esc(t(WKEY[id] || ('w.' + id)))}</span><button type="button" class="icon-btn" data-wup="${esc(id)}" aria-label="${esc(t('dash.moveUp'))}">${icon('arrowup')}</button><button type="button" class="icon-btn" data-wdown="${esc(id)}" aria-label="${esc(t('dash.moveDown'))}">${icon('arrowdown')}</button><button type="button" class="icon-btn" data-wwide="${esc(id)}" aria-label="breedte">${span ? '▭' : '▬'}</button>${editing ? `<button type="button" class="icon-btn danger" data-woff="${esc(id)}" aria-label="${esc(t('dash.hideWidget'))}">${icon('eyeoff')}</button>` : ''}</div>${html}</div>`; };
      let grid = '', skip = false;
      const narrow = window.matchMedia('(max-width:860px)').matches && !editing;
      const pillSet = { kern: ['due_soon', 'period_total', 'averages'], fleet: ['vehicle_cards', 'spending_chart', 'money_breakdown'], ops: ['recent', 'planner_w', 'map_mini', 'workshop', 'fuel_board', 'depot_board', 'inbox_w'] };
      if (narrow && !pillSet[st.pill]) st.pill = 'kern';
      const allow = narrow ? new Set(pillSet[st.pill]) : null;
      order.forEach((id, i) => { if (skip) { skip = false; return; } if (!visible(id) || (allow && !allow.has(id))) return; const html = bodies[id] ? bodies[id]() : (window.FBFV5 ? FBFV5.widget(id) : ''); if (!html) return; if (!allow && id === 'money_breakdown' && order[i + 1] === 'averages' && visible('averages')) { grid += `<div class="dash-two">${wrap('money_breakdown', bodies.money_breakdown())}${wrap('averages', bodies.averages())}</div>`; skip = true; } else grid += wrap(id, html); });
      const hidden = worder().filter(id => !visible(id));
      const head = U.pageHead({ title: t('nav.dashboard'), actions: `${f.isOn('reports') ? `<button type="button" class="icon-btn" data-report title="${esc(t('report.title'))}" aria-label="${esc(t('report.title'))}" data-testid="btn-report">${icon('share')}</button>` : ''}<button type="button" class="icon-btn${editing ? ' on' : ''}" data-edit title="${esc(editing ? t('dash.done') : t('dash.edit'))}" aria-label="${esc(editing ? t('dash.done') : t('dash.edit'))}" data-testid="btn-edit-dash">${icon(editing ? 'check' : 'edit')}</button>${U.dropdown({ id: 'period', label: U.periodLabel(period), items: U.periods.map(p => [p[0], U.t(p[1])]), value: period, testid: 'dd-period' })}` });
      const pillBar = narrow ? `<div class="dash-pills" role="tablist" data-testid="dash-pills">${[['kern', 'dash.pill.kern'], ['fleet', 'dash.pill.fleet'], ['ops', 'dash.pill.ops']].map(([id, key]) => `<button type="button" class="pill${st.pill === id ? ' on' : ''}" data-pill="${id}" data-testid="pill-${id}" aria-selected="${st.pill === id}">${esc(t(key))}</button>`).join('')}</div>` : '';
      root.innerHTML = head + pillBar + (editing ? `<p class="edit-hint">${esc(t('dash.editHint'))}</p>` + layoutPanel(order, visible) : '') + `<div class="dash-bento">${grid}</div>` + (editing && hidden.length ? `<div class="wadd">${hidden.map(id => `<button type="button" class="btn btn-ghost btn-sm" data-won="${esc(id)}">${icon('plus')}<span>${esc(t(WKEY[id] || ('w.' + id)))}</span></button>`).join('')}</div>` : '');
    },
    after(root) {
      const f = F(), st = U.rs('dash');
      U.delegate(root, 'click', '[data-edit]', () => { st.editing = !st.editing; U.refresh(); });
      U.delegate(root, 'click', '[data-pill]', el => { st.pill = el.dataset.pill; U.refresh(); });
      const vis = id => f.widgetOn(id) && (id !== 'due_soon' || f.isOn('recurring'));
      U.delegate(root, 'click', '[data-wup], [data-wdown]', el => { const id = el.dataset.wup || el.dataset.wdown; shiftWidget(id, el.dataset.wup ? -1 : 1, vis); });
      U.delegate(root, 'click', '[data-layout-up], [data-layout-down]', el => { const id = el.dataset.layoutUp || el.dataset.layoutDown, o = getOrder(), i = o.indexOf(id), j = i + (el.dataset.layoutUp ? -1 : 1); if (j >= 0 && j < o.length) moveWidget(id, o[j]); });
      U.delegate(root, 'change', '[data-layout-toggle]', el => { try { f.setWidget(el.dataset.layoutToggle, el.checked); } catch (e) { U.err(e); } });
      U.delegate(root, 'click', '[data-layout-done]', () => { st.editing = false; U.refresh(); });
      U.delegate(root, 'click', '[data-layout-reset]', () => { try { if (f.resetWidgetLayout) f.resetWidgetLayout(); else { U.prefs.widgetOrder = null; U.savePrefs(); worder().forEach(id => f.setWidget(id, true)); U.refresh(); } U.toast(t('layout.resetDone')); } catch (e) { U.err(e); } });
      let dragId = null;
      const dz = e => e.target.closest && e.target.closest('[data-layout-id],[data-widget]');
      const idOf = el => el.dataset.layoutId || el.dataset.widget;
      root.addEventListener('dragstart', e => { const grip = e.target.closest && e.target.closest('[data-grip]'); const el = (st.editing && dz(e)) || (grip && grip.closest('[data-widget]')); if (!el) return; dragId = idOf(el); el.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragId); } catch (x) { /* negeren */ } });
      root.addEventListener('dragover', e => { const el = dragId && dz(e); if (!el || idOf(el) === dragId) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; root.querySelectorAll('.drop-over').forEach(x => x !== el && x.classList.remove('drop-over')); el.classList.add('drop-over'); });
      root.addEventListener('dragend', () => { dragId = null; root.querySelectorAll('.dragging,.drop-over').forEach(x => x.classList.remove('dragging', 'drop-over')); });
      root.addEventListener('drop', e => { const el = dragId && dz(e); if (!el) return; e.preventDefault(); const from = dragId; dragId = null; moveWidget(from, idOf(el)); });
      U.delegate(root, 'click', '[data-wwide]', el => { const id = el.dataset.wwide; let box = {}; try { box = JSON.parse(localStorage.getItem('flottebf.widgetWidths') || '{}'); } catch { box = {}; } box[id] = box[id] === 2 ? 1 : 2; localStorage.setItem('flottebf.widgetWidths', JSON.stringify(box)); U.refresh(); });
      U.delegate(root, 'click', '[data-woff]', el => { f.setWidget(el.dataset.woff, false); U.toast(t('msg.widgetHidden')); });
      U.delegate(root, 'click', '[data-won]', el => f.setWidget(el.dataset.won, true));
      U.delegate(root, 'click', '[data-chipveh]', el => { const s = U.settings(), id = el.dataset.chipveh, all = U.vehs().map(v => v.id); const sel = (s.chartVehicles || []).length ? s.chartVehicles : all; const next = sel.includes(id) ? sel.filter(x => x !== id) : sel.concat([id]); f.updateSettings({ chartVehicles: next.length === all.length ? [] : next }); });
      U.delegate(root, 'click', '[data-report]', () => U.reportDialog(U.settings().period));
      U.delegate(root, 'click', '[data-act]', el => { const id = el.dataset.act;
        if (id === 'checkoff') { try { const r = f.checkOffRecurring(el.dataset.id); U.toast(t('msg.checkedOff', { title: r.title, date: U.fmtDate(r.nextDate) })); } catch (e) { U.err(e); } }
        else if (id === 'editrec') { const r = f.recurring().find(x => x.id === el.dataset.id); if (r) Fo.recurring(r); }
        else if (id === 'stoprec') U.confirm({ title: t('due.stopTitle'), message: t('due.stopMsg'), ok: t('due.stop'), danger: true, undo: 'resume' }).then(ok => { if (ok) { try { f.stopRecurring(el.dataset.id); U.toast(t('msg.stopped')); } catch (e) { U.err(e); } } });
      });
      U.bindDd(root, (dd, val) => { if (dd === 'period') { f.updateSettings({ period: val }); } else if (dd === 'chartvals') { U.prefs.chartVals = val; U.savePrefs(); U.refresh(); } });
    }
  };

  /* ======================= RECURRING FORM (dashboard + settings) ======================= */
  Fo.recurring = function (r) {
    const f = F(); const isNew = !r; r = r || { interval: 'monthly', active: true, vehicleId: (U.vehs()[0] || {}).id, categoryId: 'maintenance', nextDate: U.nowLocal().slice(0, 10) };
    const cats = U.cats();
    U.dialog({ title: isNew ? t('rec.add') : t('rec.edit'), wide: true, body: `<form class="form-grid">
      ${U.field(t('rec.title'), U.input('title', 'required', r.title))}
      ${U.field(t('rec.amount'), U.unitInput('amount', U.cur(), 'required', U.fromXof(r.amount)))}
      ${U.field(t('veh.name'), U.select('vehicleId', U.vehs().map(v => [v.id, v.name]), r.vehicleId))}
      ${U.field(t('exp.category'), U.select('categoryId', cats.map(c => [c.id, U.catName(c)]), r.categoryId))}
      ${U.field(t('rec.interval'), U.select('interval', ['weekly', 'monthly', 'quarterly', 'yearly'].map(i => [i, t('rec.' + i)]), r.interval))}
      ${U.field(t('rec.nextDate'), U.input('nextDate', 'type="date" required', r.nextDate))}
    </form>`, actions: [{ label: t('a.cancel') }, { label: t('a.save'), kind: 'btn-primary', icon: 'check', onClick: dlg => {
        const v = U.formVals(dlg);
        try { f.saveRecurring({ id: isNew ? undefined : r.id, title: v.title.trim(), amount: Math.round(U.toXof(U.num(v.amount))), vehicleId: v.vehicleId, categoryId: v.categoryId, interval: v.interval, nextDate: v.nextDate, active: isNew ? true : !!r.active }); U.toast(t('msg.saved')); } catch (e) { U.err(e); return false; }
      } }] });
  };

  /* ======================= VEHICLES ======================= */
  Fo.vehicle = function (v) {
    const f = F(), isNew = !v; v = v || { fuel: 'diesel', color: 'blue', startKm: 0, fixedMonthly: 0 }; let photo = v.photo || null;
    const drivers = f.drivers ? f.drivers() : [];
    U.dialog({ title: isNew ? t('veh.add') : t('veh.edit'), wide: true, body: `<form class="form-grid">
      ${U.field(t('veh.name'), U.input('name', 'required maxlength="60"', v.name))}
      ${U.field(t('veh.plate'), U.input('plate', 'required maxlength="20"', v.plate))}
      ${U.field(t('veh.make'), U.input('make', 'maxlength="40"', v.make))}
      ${U.field(t('veh.model'), U.input('model', 'maxlength="40"', v.model))}
      ${U.field(t('veh.year'), U.input('year', 'type="number" min="1900" max="2100"', v.year))}
      ${U.field(t('veh.fuel'), U.select('fuel', FUELS.map(x => [x[0], t(x[1])]), v.fuel))}
      ${U.field(t('veh.color'), `<div class="swatches">${Object.keys(U.CL).map(c => `<label class="swatch${v.color === c ? ' on' : ''}" title="${c}"><input type="radio" name="color" value="${c}"${v.color === c ? ' checked' : ''}><i style="background:${U.CL[c]}"></i></label>`).join('')}</div>`)}
      ${U.field(t('veh.startKm'), U.unitInput('startKm', 'km', 'type="number" min="0" step="1"', v.startKm))}
      ${U.field(t('veh.fixedMonthly'), U.unitInput('fixedMonthly', U.cur(), 'type="number" min="0" step="1"', U.fromXof(v.fixedMonthly || 0)))}
      ${U.field(t('veh.trackerId'), U.input('trackerId', 'maxlength="30"', v.trackerId))}
      ${U.field(t('veh.driver'), U.select('driverId', [['', t('none')]].concat(drivers.map(d => [d.id, d.name])), v.driverId || ''))}
      ${U.field(t('photo.label'), `<div class="photo-row">${v.photo ? `<img class="photo-prev" src="${esc(v.photo)}" alt="" data-photo-zoom>` : ''}<label class="btn btn-ghost btn-sm file-btn">${icon('camera')}<span>${esc(t('photo.camera'))}</span><input type="file" accept="image/*" capture="environment" data-veh-photo></label><label class="btn btn-ghost btn-sm file-btn">${icon('upload')}<span>${esc(t('photo.file'))}</span><input type="file" accept="image/*" data-veh-file></label></div>`)}
    </form>`, actions: [{ label: t('a.cancel') }, { label: t('a.save'), kind: 'btn-primary', icon: 'check', onClick: dlg => {
        const v2 = U.formVals(dlg);
        try { f.saveVehicle({ ...(isNew ? {} : { id: v.id }), name: v2.name.trim(), plate: v2.plate.trim(), make: v2.make.trim(), model: v2.model.trim(), year: U.num(v2.year), fuel: v2.fuel, color: v2.color, startKm: U.num(v2.startKm), fixedMonthly: Math.round(U.toXof(U.num(v2.fixedMonthly))), trackerId: v2.trackerId.trim(), driverId: v2.driverId || null, photo }); U.toast(t('msg.saved')); } catch (e) { U.err(e); return false; }
      } }], onOpen: dlg => { dlg.querySelectorAll('[data-veh-photo],[data-veh-file]').forEach(inp => inp.addEventListener('change', () => { const file = inp.files && inp.files[0]; if (!file) return; U.readFile(file).then(U.shrinkImage).then(url => { photo = url; let img = dlg.querySelector('.photo-prev'); if (!img) { img = document.createElement('img'); img.className = 'photo-prev'; img.alt = ''; dlg.querySelector('.photo-row').prepend(img); } img.src = url; }); })); } });
  };
  V.vehicles = {
    module: 'vehicles',
    render(root) {
      const f = F(), st = U.rs('veh', () => ({ showArchived: !!U.prefs.vehShowArchived })), period = U.settings().period;
      const all = f.vehicles({ includeArchived: true }), list = st.showArchived ? all : all.filter(v => !v.archived), arch = all.filter(v => v.archived).length;
      const rows = list.map(v => {
        const stt = f.vehicleStats(v.id, period);
        const unit = v.fuel === 'electric' ? 'kWh' : 'L';
        const meta = [v.year, v.make, v.model].filter(Boolean).join(' · ');
        const photo = v.photo ? `<img class="fleet-photo" src="${esc(v.photo)}" alt="">` : `<span class="fleet-photo empty">${icon('car')}</span>`;
        const cons = stt.consumption ? `${U.fmtNum(stt.consumption, 1)} ${unit}/100km` : '—';
        const per = stt.perKm ? `${U.money(stt.perKm)}/km` : '—';
        return `<article class="fleet-card${v.archived ? ' archived' : ''}" data-testid="vrow-${esc(v.id)}" style="--strip:${U.vehColor(v)}"><button type="button" class="fleet-main" data-nav="#/vehicle/${esc(v.id)}">${photo}<span class="fleet-id"><strong>${esc(v.name)}</strong><span class="plate">${esc(v.plate)}</span><span class="fleet-meta">${esc(meta)}${meta ? ' · ' : ''}${esc(t('fuel.' + v.fuel))}</span></span></button><div class="fleet-metrics"><div><small>${esc(t('veh.totalKm'))}</small><b>${esc(U.fmtNum(stt.kmTotal))} km</b></div><div><small>L/100km</small><b>${esc(cons)}</b></div><div><small>${esc(t('veh.perKm'))}</small><b>${esc(per)}</b></div></div><div class="fleet-spend" data-testid="vspend-${esc(v.id)}"><b>${esc(U.money(stt.spend))}</b><small>${esc(U.periodLabel(period))}</small></div><div class="fleet-acts"><a class="btn btn-ghost btn-sm" href="#/vehicle/${esc(v.id)}" data-nav="#/vehicle/${esc(v.id)}">${esc(t('common.details'))}</a><a class="btn btn-primary btn-sm" href="#/fillup?vehicle=${esc(v.id)}" data-nav="#/fillup?vehicle=${esc(v.id)}">+ ${esc(t('nav.fillup'))}</a><a class="btn btn-ok btn-sm" href="#/expense?vehicle=${esc(v.id)}" data-nav="#/expense?vehicle=${esc(v.id)}">+ ${esc(t('nav.expense'))}</a><button type="button" class="icon-btn" data-act="edit" data-id="${esc(v.id)}" aria-label="${esc(t('a.edit'))}" title="${esc(t('a.edit'))}">${icon('edit')}</button><button type="button" class="icon-btn danger" data-act="delete" data-id="${esc(v.id)}" aria-label="${esc(t('a.delete'))}" title="${esc(t('a.delete'))}">${icon('trash')}</button></div></article>`;
      }).join('');
      root.innerHTML = U.pageHead({ title: t('nav.vehicles'), sub: t('veh.count', { n: list.length }), actions: `<button type="button" class="btn btn-primary btn-sm" data-act="add" data-testid="btn-add-vehicle">${icon('plus')}<span>${esc(t('veh.add'))}</span></button>` }) +
        (arch ? `<div class="row-between"><span class="muted">${esc(t('veh.archivedCount', { n: arch }))}</span>${U.sw('showArchived', st.showArchived, t('veh.showArchived'), 'data-act="toggle-arch"')}</div>` : '') +
        `<div class="fleet-grid">${rows || U.empty(t('veh.empty'), `<button type="button" class="btn btn-primary btn-sm" data-act="add">${icon('plus')}<span>${esc(t('veh.add'))}</span></button>`)}</div>`;
    },
    after(root) {
      const f = F(), st = U.rs('veh');
      U.delegate(root, 'change', '[data-act="toggle-arch"] input', el => { st.showArchived = el.checked; U.prefs.vehShowArchived = el.checked; U.savePrefs(); U.refresh(); });
      U.delegate(root, 'click', '[data-act]', el => { const id = el.dataset.id, a = el.dataset.act;
        if (a === 'add') Fo.vehicle(null);
        else if (a === 'edit') Fo.vehicle(U.veh(id));
        else if (a === 'archive') U.confirm({ title: t('veh.archive'), message: t('veh.archiveMsg'), ok: t('veh.archive') }).then(ok => { if (ok) { f.archiveVehicle(id); U.toast(t('msg.archived')); } });
        else if (a === 'delete') U.confirm({ title: t('veh.delete'), message: t('veh.deleteMsg'), ok: t('a.delete'), danger: true, undo: 'trash' }).then(ok => { if (ok) { try { f.deleteVehicle(id); U.toastDeleted(); } catch (e) { U.err(e); } } });
        else if (a === 'unarchive') { try { f.saveVehicle({ id, archived: false }); U.toast(t('msg.unarchived')); } catch (e) { U.err(e); } }
      });
    }
  };
  function consumptionRows(fills, v) {
    const out = []; let prevFull = null, qty = 0;
    fills.forEach(x => { if (prevFull) qty += Number(x.qty); if (x.fullTank) { if (prevFull && x.odometer > prevFull.odometer) out.push({ date: x.date, val: qty / (x.odometer - prevFull.odometer) * 100, qty }); prevFull = x; qty = 0; } });
    return out.slice(-8);
  }
  V.vehicle_detail = {
    module: 'vehicles',
    render(root, ctx) {
      const f = F(), v = U.veh(ctx.id), period = U.settings().period;
      if (!v) { root.innerHTML = U.pageHead({ title: t('nav.vehicles'), back: true }) + U.notice(t('err.notFound'), '', `<a class="btn btn-primary" href="#/vehicles" data-nav="#/vehicles">${esc(t('a.back'))}</a>`); return; }
      const s = f.vehicleStats(v.id, period), all = f.vehicleStats(v.id, 'all'), fills = f.fillups({ vehicleId: v.id }), exps = f.expenses({ vehicleId: v.id }), recs = f.recurring().filter(r => r.vehicleId === v.id), cats = U.cats();
      const ev = v.fuel === 'electric', unit = unitOf(v);
      const consRows = consumptionRows(fills, v), maxC = Math.max(1, ...consRows.map(r => r.val));
      const expRow = e => { const c = cats.find(x => x.id === e.categoryId); return `<button type="button" class="mini-row" data-nav="#/expense?id=${encodeURIComponent(e.id)}"><span class="list-ic g">${icon(e.recurringId ? 'repeat' : 'receipt')}</span><div class="t"><strong>${esc(e.note || (c ? U.catName(c) : t('hist.expense')))}</strong><div>${esc(U.fmtDate(e.date))}</div></div><div class="r">${esc(U.money(e.amount))}</div></button>`; };
      const fillRow = x => `<button type="button" class="mini-row" data-nav="#/fillup?id=${encodeURIComponent(x.id)}"><span class="list-ic">${icon(ev ? 'zap' : 'fuel')}</span><div class="t"><strong>${esc(x.station || t('hist.fillup'))}</strong><div>${esc(U.fmtDT(x.date))} · ${esc(U.fmtNum(x.odometer))} km · ${esc(U.fmtNum(x.qty, 1))} ${unit}</div></div><div class="r">${esc(U.money(x.total))}<small>${esc(U.money(x.unitPrice))}/${unit}</small></div></button>`;
      const group = ids => exps.filter(e => ids.includes(e.categoryId)).slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
      const listHtml = (title, rows, cls) => `<div class="sub-col"><h3>${esc(title)}</h3>${rows.length ? rows.join('') : `<p class="muted small">${esc(t('veh.noItems'))}</p>`}</div>`;
      const stats = U.stat('wallet', esc(U.money(s.spend)), `${esc(U.periodLabel(period))} · ${esc(t('dash.allTime'))} ${esc(U.money(all.spend))}`, '', 'wide') + U.stat('fuel', String(s.fillupCount), t('dash.fillups'), 'g') + U.stat('gauge', U.fmtCons(s.consumption), t('veh.avgCons'), 'o') + U.stat('route', U.fmtNum(s.kmDriven), t('dash.km'), 'p') + U.stat(ev ? 'zap' : 'fuel', s.perKm ? U.money(s.perKm) : '—', t('veh.perKm'), 'g');
      const more = U.dropdown({ id: 'vmore', align: 'right', btnClass: 'icon-btn', label: '', aria: t('veh.more'), icon: 'more', items: [['edit', t('veh.edit')], ['archive', t('veh.archive')], ['delete', t('a.delete')]], value: '' });
      root.innerHTML = U.pageHead({ back: true, dot: U.vehColor(v), title: v.name, sub: `${[v.year, v.make, v.model].filter(Boolean).map(x => esc(x)).join(' ')} · ${esc(v.plate)} · ${esc(t('fuel.' + v.fuel))}${v.trackerId ? ' · ' + esc(v.trackerId) : ''}`, actions: more }) +
        (f.isOn('fillups') || f.isOn('expenses') ? `<div class="actions">${f.isOn('fillups') ? `<a class="btn btn-primary" href="#/fillup?vehicle=${esc(v.id)}" data-nav="#/fillup?vehicle=${esc(v.id)}" data-testid="btn-fillup">${icon('fuel')}<span>${esc(t('nav.fillup'))}</span></a>` : ''}${f.isOn('expenses') ? `<a class="btn btn-ok" href="#/expense?vehicle=${esc(v.id)}" data-nav="#/expense?vehicle=${esc(v.id)}" data-testid="btn-expense">${icon('receipt')}<span>${esc(t('nav.expense'))}</span></a>` : ''}</div>` : '') +
        U.pageHead({ title: t('veh.overview'), actions: U.dropdown({ id: 'period', label: U.periodLabel(period), items: U.periods.map(p => [p[0], U.t(p[1])]), value: period, testid: 'dd-period' }) }) +
        `<div class="stats">${stats}</div>` +
        U.card(ev ? t('veh.energy') : t('veh.consumption'), ev ? 'zap' : 'gauge', consRows.length ? `<div class="hbars">${consRows.map(r => `<div class="hbar"><span class="d">${esc(U.fmtDate(r.date))}</span><span class="bar-track"><i style="width:${(r.val / maxC * 100).toFixed(1)}%"></i></span><span class="v">${esc(U.fmtNum(r.val, 1))} <small>${esc(ev ? 'kWh' : 'L')}/100km</small></span></div>`).join('')}</div><p class="note">${esc(t('veh.consNote'))}</p>` : U.empty(t('veh.noCons')), '', { testid: 'card-cons' }) +
        `<section class="card" data-testid="card-maint"><div class="card-head"><h2>${icon('wrench')}<span>${esc(t('veh.maint'))}</span></h2></div><div class="card-body two-col">${listHtml(t('veh.maintList'), group(MAINT).map(expRow))}${listHtml(t('veh.docsList'), [...group(DOCS).map(expRow), ...recs.map(r => `<div class="mini-row"><span class="list-ic g">${icon('repeat')}</span><div class="t"><strong>${esc(r.title)}</strong><div>${esc(r.active ? t('rec.next', { date: U.fmtDate(r.nextDate) }) : t('rec.paused'))}</div></div><div class="r">${esc(U.money(r.amount))}</div></div>`)])}</div></section>` +
        U.card(t('veh.fillupsTitle'), ev ? 'zap' : 'fuel', fills.length ? fills.slice().reverse().slice(0, 8).map(fillRow).join('') : U.empty(t('dash.noFillups')), `<button type="button" class="linkbtn" data-nav="#/history?vehicle=${esc(v.id)}">${esc(t('hist.all'))} →</button>`, { testid: 'card-fills' }) +
        U.card(t('veh.expensesTitle'), 'receipt', exps.length ? exps.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8).map(expRow).join('') : U.empty(t('veh.noExpenses')), '', { testid: 'card-exps' });
    },
    after(root, ctx) {
      const f = F(), v = U.veh(ctx.id);
      U.bindDd(root, (dd, val) => { if (dd === 'period') f.updateSettings({ period: val }); else if (dd === 'vmore') { if (val === 'edit') Fo.vehicle(v); else if (val === 'archive') U.confirm({ title: t('veh.archive'), message: t('veh.archiveMsg'), ok: t('veh.archive') }).then(ok => { if (ok) { f.archiveVehicle(v.id); U.go('#/vehicles'); } }); else if (val === 'delete') U.confirm({ title: t('veh.delete'), message: t('veh.deleteMsg'), ok: t('a.delete'), danger: true, undo: 'trash' }).then(ok => { if (ok) { try { f.deleteVehicle(v.id); U.toastDeleted(); U.go('#/vehicles'); } catch (e) { U.err(e); } } }); } });
    }
  };

  const afterEntry=(f,id,editing)=>editing&&f.isOn('vehicles')?`#/vehicle/${id}`:f.isOn('dashboard')?'#/dashboard':f.isOn('history')?'#/history':'#/settings';

  /* ======================= FILL-UP FORM ======================= */
  V.fillup = {
    module: 'fillups',
    render(root, ctx) {
      const f = F(), q = ctx.query, editId = q.get('id'), existing = editId ? f.fillups().find(x => x.id === editId) : null, editing = !!existing;
      const vs = U.vehs();
      const back = editing ? `#/vehicle/${existing.vehicleId}` : '#/dashboard';
      if (!vs.length && !editing) { root.innerHTML = U.pageHead({ title: t('nav.fillup'), back: true }) + U.notice(t('fill.noVehiclesTitle'), t('fill.noVehicles'), `<a class="btn btn-primary" href="#/vehicles" data-nav="#/vehicles">${icon('plus')}<span>${esc(t('veh.add'))}</span></a>`); return; }
      const vid = existing ? existing.vehicleId : (vs.some(v => v.id === q.get('vehicle')) ? q.get('vehicle') : vs[0].id);
      const v = U.veh(vid), d = editing ? {} : f.fillupDefaults(vid), unit = unitOf(v);
      const st = U.rs('fill', () => ({ photo: existing ? existing.photo : null, last: 'qty', vid }));
      if (st.vid !== vid && !editing) { st.photo = null; st.vid = vid; }
      const stations = [...new Set(f.fillups().filter(x => x.station).map(x => x.station))].slice(0, 12);
      const src = editing ? '' : d.priceSource === 'sonabhy' ? t('fill.prefillSonabhy') : t('fill.prefillLast');
      root.innerHTML = U.pageHead({ back: true, title: editing ? t('fill.edit') : t('nav.fillup'), sub: `${esc(v.name)} · ${esc(v.plate)}` }) +
        `<form class="card form" id="fillForm" novalidate data-testid="fill-form">
          ${editing ? '' : vs.length > 1 ? U.field(t('fill.vehicle'), U.select('vehicleSel', vs.map(x => [x.id, `${x.name} · ${x.plate}`]), vid), '', 'data-testid="sel-vehicle"') : ''}
          ${U.field(t('fill.date'), U.input('date', 'type="datetime-local" required', editing ? existing.date : d.date))}
          ${U.field(t('fill.odometer'), U.unitInput('odometer', 'km', 'type="number" min="0" step="1" required inputmode="numeric" data-testid="inp-odometer"', editing ? existing.odometer : d.odometer), editing ? '' : t('fill.odometerHint', { km: U.fmtNum(d.lastOdometer) }))}
          ${U.field(t('fill.qty', { unit }), U.unitInput('qty', unit, `type="text" inputmode="decimal" required placeholder="0" data-testid="inp-qty"`, editing ? existing.qty : ''))}
          ${U.field(t('fill.price', { unit }), U.unitInput('price', `${U.cur()}/${unit}`, 'type="text" inputmode="decimal" required data-testid="inp-price"', editing ? U.fromXof(existing.unitPrice) : U.fromXof(d.unitPrice)), src)}
          ${U.field(t('fill.total'), U.unitInput('total', U.cur(), 'type="text" inputmode="decimal" placeholder="0" data-testid="inp-total"', editing ? U.fromXof(existing.total) : ''))}
          <div class="calc-hints" id="calcHints" data-testid="calc-hints"></div>
          ${U.field(t('fill.station'), `<input class="input" name="station" list="stations" value="${esc(editing ? existing.station : d.station)}" autocomplete="off" placeholder="${esc(t('fill.stationPh'))}" data-testid="inp-station"><datalist id="stations">${stations.map(s => `<option value="${esc(s)}">`).join('')}</datalist>`, (editing || d.station) ? '' : t('fill.stationHint'))}
          <div class="field"><label>${esc(t('fill.fullTank'))}</label>${U.sw('fullTank', editing ? !!existing.fullTank : true, t('fill.fullTankHint'))}</div>
          ${f.isOn('fillups') ? `<div class="field"><label>${esc(t('fill.photo'))}</label><div class="photo-row">${st.photo ? `<img class="photo-prev" src="${st.photo}" alt="">` : ''}<label class="btn btn-ghost btn-sm file-btn">${icon('camera')}<span>${esc(t(st.photo ? 'fill.photoReplace' : 'fill.photoAdd'))}</span><input type="file" accept="image/*" capture="environment" data-photo data-testid="inp-photo"></label><label class="btn btn-ghost btn-sm file-btn">${icon('upload')}<span>${esc(t('photo.file'))}</span><input type="file" accept="image/*" data-photo-file data-testid="inp-photo-file"></label>${st.photo ? `<button type="button" class="icon-btn danger" data-photo-del title="${esc(t('a.delete'))}" aria-label="${esc(t('a.delete'))}">${icon('x')}</button>` : ''}</div></div>` : ''}
          ${U.field(t('fill.note'), `<textarea class="input" name="note" rows="2" maxlength="300">${esc(editing ? existing.note : '')}</textarea>`)}
          ${editing ? `<div class="submit-row"><button type="button" class="btn btn-danger" data-del>${icon('trash')}<span>${esc(t('a.delete'))}</span></button><button type="submit" class="btn btn-primary">${icon('check')}<span>${esc(t('a.save'))}</span></button></div>` : `<button type="submit" class="btn btn-primary btn-block btn-lg" data-testid="btn-save-fillup">${icon('check')}<span>${esc(t('fill.save'))}</span></button>`}
        </form>`;
    },
    after(root, ctx) {
      const form = root.querySelector('#fillForm'); if(!form) return;
      const f = F(), q = ctx.query, editId = q.get('id'), existing = editId ? f.fillups().find(x => x.id === editId) : null;
      const vid = existing?.vehicleId ?? root.querySelector('[name=vehicleSel]')?.value ?? U.vehs()[0]?.id;
      const v = U.veh(vid), unit = unitOf(v), st = U.rs('fill');
      const recalc = () => {
        const qi = form.querySelector('[name=qty]'), pi = form.querySelector('[name=price]'), ti = form.querySelector('[name=total]'), oi = form.querySelector('[name=odometer]'), fi = form.querySelector('[name=fullTank]');
        let qty = U.num(qi.value), price = U.num(pi.value), total = U.num(ti.value); const ux = U.toXof(price);
        if (st.last === 'total') { qty = ux > 0 ? f.calcQty(U.toXof(total), ux) : 0; qi.value = qty > 0 ? String(Math.round(qty * 100) / 100) : ''; }
        else { const tx = qty > 0 && ux > 0 ? f.calcTotal(qty, ux) : 0; ti.value = tx > 0 ? String(Math.round(U.fromXof(tx) * 100) / 100) : ''; }
        const out = [];
        if (qty > 0 && price > 0) {
          const ins = f.fillupInsights({ id:existing?.id, date:form.elements.date.value, vehicleId:vid, odometer:U.num(oi.value), qty, unitPrice:ux, fullTank:fi.checked });
          if (ins.priceDelta != null) { const d = ins.priceDelta; out.push(Math.abs(d) < 0.5 ? `<span class="chip" data-testid="chip-price">${esc(t('fill.samePrice'))}</span>` : `<span class="chip ${d > 0 ? 'up' : 'down'}" data-testid="chip-price">${d > 0 ? '▲' : '▼'} ${esc(U.money(Math.abs(d)))}/${esc(unit)} · ${esc(t('fill.vsLast', { price: U.money(ux - d) }))}</span>`); }
          if (ins.rangeKm && ins.rangeKm < 5000) out.push(`<span class="chip" data-testid="chip-range">${icon('route')} ${esc(t('fill.range', { km: U.fmtNum(Math.round(ins.rangeKm)) }))}</span>`);
          if (f.isOn('fuel_alert') && ins.theftAlert) out.push(`<span class="chip alert" data-testid="chip-theft">${icon('alert')} ${esc(t('fill.theft', { cons: U.fmtCons(ins.consumption), avg: U.fmtCons(ins.avgConsumption) }))}</span>`);
        }
        form.querySelector('#calcHints').innerHTML = out.join('');
      };
      form.addEventListener('input', e => { const n = e.target.name; if (n === 'total') st.last = 'total'; else if (n === 'qty' || n === 'price') st.last = n; if (n === 'total' || n === 'qty' || n === 'price' || n === 'odometer') recalc(); });
      form.addEventListener('change', e => { if (e.target.name === 'fullTank') recalc(); if (e.target.name === 'vehicleSel') U.go(`#/fillup?vehicle=${encodeURIComponent(e.target.value)}`); if (e.target.matches('[data-photo],[data-photo-file]') && e.target.files && e.target.files[0]) { U.readFile(e.target.files[0]).then(U.shrinkImage).then(url => { st.photo = url; U.refreshKeep('#fillForm'); }); } });
      U.delegate(root, 'click', '[data-photo-del]', () => { st.photo = null; U.refreshKeep('#fillForm'); });
      U.delegate(root, 'click', '[data-del]', () => U.confirm({ title: t('fill.delete'), message: t('fill.deleteMsg'), ok: t('a.delete'), danger: true, undo: 'trash' }).then(ok => { if (ok) { f.deleteFillup(existing.id); U.toastDeleted(); U.go(`#/vehicle/${vid}`); } }));
      form.addEventListener('submit', e => {
        e.preventDefault(); const val = U.formVals(form);
        try {
          if (!val.date) throw new Error(t('err.date'));
          const qty = U.num(val.qty), ux = U.toXof(U.num(val.price));
          f.saveFillup({ id: existing ? existing.id : undefined, vehicleId: vid, date: val.date, odometer: U.num(val.odometer), qty, unitPrice: ux, total: f.calcTotal(qty, ux), station: val.station.trim(), fullTank: !!val.fullTank, photo: st.photo, note: val.note.trim() });
          U.toast(t('msg.savedFillup')); U.go(afterEntry(f,vid,!!existing));
        } catch (err) { U.err(err); }
      });
      recalc();
    }
  };

  /* ======================= EXPENSE FORM ======================= */
  V.expense = {
    module: 'expenses',
    render(root, ctx) {
      const f = F(), q = ctx.query, editId = q.get('id'), existing = editId ? f.expenses().find(x => x.id === editId) : null, editing = !!existing;
      const vs = U.vehs();
      if (!vs.length && !editing) { root.innerHTML = U.pageHead({ title: t('nav.expense'), back: true }) + U.notice(t('fill.noVehiclesTitle'), t('fill.noVehicles'), `<a class="btn btn-primary" href="#/vehicles" data-nav="#/vehicles">${icon('plus')}<span>${esc(t('veh.add'))}</span></a>`); return; }
      const vid = existing ? existing.vehicleId : (vs.some(v => v.id === q.get('vehicle')) ? q.get('vehicle') : vs[0].id);
      const v = U.veh(vid), cats = U.cats().filter(c => c.id !== 'fuel');
      const st = U.rs('exp', () => ({ photo: existing ? existing.photo : null, cat: existing ? existing.categoryId : (cats[0] || {}).id, vid }));
      if (st.vid !== vid && !editing) { st.photo = null; st.cat = (cats[0] || {}).id; st.vid = vid; }
      root.innerHTML = U.pageHead({ back: true, title: editing ? t('exp.edit') : t('nav.expense'), sub: `${esc(v.name)} · ${esc(v.plate)}` }) +
        `<form class="card form" id="expForm" novalidate data-testid="expense-form">
          ${editing ? '' : vs.length > 1 ? U.field(t('fill.vehicle'), U.select('vehicleSel', vs.map(x => [x.id, `${x.name} · ${x.plate}`]), vid)) : ''}
          ${U.field(t('fill.date'), U.input('date', 'type="datetime-local" required', editing ? existing.date : U.nowLocal()))}
          ${U.field(t('exp.category'), `<div class="catchips" data-testid="cat-chips">${cats.map(c => `<button type="button" class="chip${st.cat === c.id ? ' on' : ''}" data-cat="${esc(c.id)}" aria-pressed="${st.cat === c.id}"><i class="dot" style="background:${esc(c.color)}"></i>${esc(U.catName(c))}</button>`).join('')}</div>`)}
          ${U.field(t('exp.amount'), U.unitInput('amount', U.cur(), 'type="text" inputmode="decimal" required data-testid="inp-amount"', editing ? U.fromXof(existing.amount) : ''), `<span id="amtHint"></span>`)}
          ${U.field(t('exp.note'), `<textarea class="input" name="note" rows="2" maxlength="300" placeholder="${esc(t('exp.notePh'))}">${esc(editing ? existing.note : '')}</textarea>`)}
          ${f.isOn('expenses') ? `<div class="field"><label>${esc(t('fill.photo'))}</label><div class="photo-row">${st.photo ? `<img class="photo-prev" src="${st.photo}" alt="">` : ''}<label class="btn btn-ghost btn-sm file-btn">${icon('camera')}<span>${esc(t(st.photo ? 'fill.photoReplace' : 'fill.photoAdd'))}</span><input type="file" accept="image/*" capture="environment" data-photo data-testid="exp-photo"></label><label class="btn btn-ghost btn-sm file-btn">${icon('upload')}<span>${esc(t('photo.file'))}</span><input type="file" accept="image/*" data-photo-file data-testid="exp-photo-file"></label>${st.photo ? `<button type="button" class="icon-btn danger" data-photo-del aria-label="${esc(t('a.delete'))}">${icon('x')}</button>` : ''}</div></div>` : ''}
          ${editing ? `<div class="submit-row"><button type="button" class="btn btn-danger" data-del>${icon('trash')}<span>${esc(t('a.delete'))}</span></button><button type="submit" class="btn btn-primary">${icon('check')}<span>${esc(t('a.save'))}</span></button></div>` : `<button type="submit" class="btn btn-ok btn-block btn-lg" data-testid="btn-save-expense">${icon('check')}<span>${esc(t('exp.save'))}</span></button>`}
        </form>`;
    },
    after(root, ctx) {
      const form = root.querySelector('#expForm'); if(!form) return;
      const f = F(), q = ctx.query, editId = q.get('id'), existing = editId ? f.expenses().find(x => x.id === editId) : null;
      const vid = existing?.vehicleId ?? root.querySelector('[name=vehicleSel]')?.value ?? U.vehs()[0]?.id;
      const st = U.rs('exp');
      const hint = () => { const el = form.querySelector('#amtHint'); const a = U.toXof(U.num(form.querySelector('[name=amount]').value)); el.textContent = a > 0 ? `≈ ${U.isEur() ? U.asXof(a) : U.asEur(a)}` : ''; };
      form.addEventListener('input', hint);
      form.addEventListener('change', e => { if (e.target.name === 'vehicleSel') U.go(`#/expense?vehicle=${encodeURIComponent(e.target.value)}`); if (e.target.matches('[data-photo],[data-photo-file]') && e.target.files && e.target.files[0]) { U.readFile(e.target.files[0]).then(U.shrinkImage).then(url => { st.photo = url; U.refreshKeep('#expForm'); }); } });
      U.delegate(root, 'click', '[data-cat]', el => { st.cat = el.dataset.cat; form.querySelectorAll('[data-cat]').forEach(b => { const on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); });
      U.delegate(root, 'click', '[data-photo-del]', () => { st.photo = null; U.refreshKeep('#expForm'); });
      U.delegate(root, 'click', '[data-del]', () => U.confirm({ title: t('exp.delete'), message: t('exp.deleteMsg'), ok: t('a.delete'), danger: true, undo: 'trash' }).then(ok => { if (ok) { f.deleteExpense(existing.id); U.toastDeleted(); U.go(`#/vehicle/${vid}`); } }));
      form.addEventListener('submit', e => {
        e.preventDefault(); const val = U.formVals(form);
        try { if (!val.date) throw new Error(t('err.date')); f.saveExpense({ id: existing ? existing.id : undefined, vehicleId: vid, date: val.date, categoryId: st.cat, amount: Math.round(U.toXof(U.num(val.amount))), note: val.note.trim(), photo: st.photo }); U.toast(t('msg.savedExpense')); U.go(afterEntry(f,vid,!!existing)); } catch (err) { U.err(err); }
      });
      hint();
    }
  };

  /* ======================= HISTORY ======================= */
  V.history = {
    module: 'history',
    render(root, ctx) {
      const f = F(), st = U.rs('hist', () => ({ q: '', type: '', vehicleId: (ctx && ctx.query.get('vehicle')) || '', categoryId: '', period: 'all' }));
      const vs = U.vehs(), cats = U.cats();
      const listHtml = () => { const rows = f.history({ q: st.q, vehicleId: st.vehicleId, type: st.type, categoryId: st.categoryId, period: st.period }); const shown = rows.slice(0, U.prefs.histLimit); const sum = rows.reduce((a, r) => a + r.amount, 0); const fills = f.fillups(), exps = f.expenses();
        const srcOf = r => r.type === 'fillup' ? fills.find(x => x.id === r.id) : exps.find(x => x.id === r.id);
        const line = r => { const fill = r.type === 'fillup', v = U.veh(r.vehicleId), src = srcOf(r) || {}, c = !fill && cats.find(x => x.id === r.categoryId); const photo = (r.photo || src.photo) ? `<button type="button" class="photo-badge" data-photo-zoom data-testid="hist-photo" aria-label="${esc(t('photo.view'))}"><img src="${esc(r.photo || src.photo)}" alt=""></button>` : ''; const detail = fill ? `${U.fmtNum(src.qty || r.qty, 1)} ${unitOf(v)} · ${U.money(src.unitPrice || r.unitPrice)}/${unitOf(v)}` : (c ? U.catName(c) : t('hist.expense')); const href = `${fill ? '#/fillup' : '#/expense'}?id=${encodeURIComponent(r.id)}`; return { fill, v, photo, detail, href, title: r.title || (fill ? t('hist.fillup') : c ? U.catName(c) : t('hist.expense')) }; };
        const sumKey = rows.length === 1 ? 'hist.summary1' : 'hist.summary';
        const head = `<div class="hist-sum">${esc(t(sumKey, { n: rows.length, total: U.money(sum) }))}</div>`;
        if (!shown.length) return head + U.empty(t('hist.empty'));
        const table = `<div class="hist-table tbl-wrap" data-testid="hist-table"><table class="tbl"><thead><tr><th>${esc(t('common.date'))}</th><th>${esc(t('common.vehicle'))}</th><th>${esc(t('hist.desc'))}</th><th>${esc(t('common.details'))}</th><th>${esc(t('photo.label'))}</th><th class="num">${esc(t('common.amount'))}</th><th></th></tr></thead><tbody>${shown.map(r => { const x = line(r); return `<tr data-testid="hist-row"><td class="num">${esc(U.fmtDT(r.date))}</td><td>${esc(x.v ? x.v.name : '—')}</td><td>${esc(x.title)}</td><td>${esc(x.detail)}</td><td>${x.photo}</td><td class="num">${esc(U.money(r.amount))}</td><td class="num"><a class="btn btn-ghost btn-sm" href="${x.href}" data-nav="${x.href}">${esc(t('a.edit'))}</a><button type="button" class="icon-btn danger" data-del="${esc(r.id)}" data-type="${r.type}" aria-label="${esc(t('a.delete'))}">${icon('trash')}</button></td></tr>`; }).join('')}</tbody></table></div>`;
        const cards = `<div class="hist-cards">${shown.map(r => { const x = line(r); return `<article class="hcard" data-testid="hist-row"><div class="hcard-top"><b>${esc(x.title)}</b><span class="num">${esc(U.money(r.amount))}</span></div><p>${esc(x.v ? x.v.name : '—')} · ${esc(U.fmtDT(r.date))}</p><p>${esc(x.detail)}</p><div class="hcard-acts">${x.photo}<a class="btn btn-ghost btn-sm" href="${x.href}" data-nav="${x.href}">${esc(t('a.edit'))}</a><button type="button" class="btn btn-ghost btn-sm" data-del="${esc(r.id)}" data-type="${r.type}">${esc(t('a.delete'))}</button></div></article>`; }).join('')}</div>`;
        return head + table + cards + (rows.length > shown.length ? `<button type="button" class="btn btn-ghost btn-block" data-more>${esc(t('hist.more', { n: rows.length - shown.length }))}</button>` : ''); };
      root.innerHTML = U.pageHead({ title: t('nav.history') }) +
        `<div class="card filters"><div class="search"><span>${icon('search')}</span><input type="search" name="q" value="${esc(st.q)}" placeholder="${esc(t('hist.search'))}" aria-label="${esc(t('hist.search'))}" data-testid="inp-hist-search"></div>
          <div class="frow">${U.seg('type', [['', t('hist.allTypes')], ['fillup', t('hist.fillup')], ['expense', t('hist.expense')]], st.type)}
          ${U.select('vehicleId', [['', t('hist.allVehicles')]].concat(vs.map(v => [v.id, v.name])), st.vehicleId)}
          ${U.select('categoryId', [['', t('hist.allCats')]].concat(cats.map(c => [c.id, U.catName(c)])), st.categoryId)}
          ${U.select('period', U.periods.map(p => [p[0], U.t(p[1])]), st.period)}
          <button type="button" class="btn btn-ghost btn-sm" data-clear>${esc(t('hist.clear'))}</button></div></div><div id="histList" class="hist-list">${listHtml()}</div>`;
      this._list = listHtml;
    },
    after(root) {
      const f = F(), st = U.rs('hist'), list = root.querySelector('#histList');
      const upd = () => { list.innerHTML = this._list(); };
      root.querySelector('[name=q]').addEventListener('input', e => { st.q = e.target.value; upd(); });
      root.querySelectorAll('select[name]').forEach(sel => sel.addEventListener('change', e => { st[e.target.name] = e.target.value; upd(); }));
      U.bindSeg(root, (name, val) => { st[name] = val; U.refresh(); });
      U.delegate(root, 'click', '[data-clear]', () => { Object.assign(st, { q: '', type: '', vehicleId: '', categoryId: '', period: 'all' }); U.refresh(); });
      U.delegate(root, 'click', '[data-more]', () => { U.prefs.histLimit += 30; U.savePrefs(); upd(); });
      U.delegate(root, 'click', '[data-del]', el => { const id = el.dataset.del, fill = el.dataset.type === 'fillup'; U.confirm({ title: t('a.delete'), message: fill ? t('fill.deleteMsg') : t('exp.deleteMsg'), ok: t('a.delete'), danger: true, undo: 'trash' }).then(ok => { if (ok) { try { if (fill) f.deleteFillup(id); else f.deleteExpense(id); U.toastDeleted(); } catch (e) { U.err(e); } } }); });
    }
  };

  /* ======================= WHATSAPP / REPORT DIALOG ======================= */
  U.reportDialog = function (period) {
    const f = F(), st = { period: period || 'all' };
    U.dialog({ title: t('report.title'), body: `<div class="field"><label>${esc(t('report.period'))}</label>${U.select('period', U.periods.map(p => [p[0], U.t(p[1])]), st.period)}</div><pre class="wa-preview" id="waText" data-testid="wa-text">${esc(f.whatsappSummary(st.period))}</pre>`,
      actions: [{ label: t('a.copy'), icon: 'copy', close: false, onClick: () => { const txt = f.whatsappSummary(st.period); const done = () => U.toast(t('msg.copied')); if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, () => U.toast(t('msg.copyFail'), 'error')); else U.toast(t('msg.copyFail'), 'error'); } }, { label: t('a.share'), kind: 'btn-primary', icon: 'share', onClick: () => { const txt = f.whatsappSummary(st.period); if (navigator.share) navigator.share({ title: 'FlotteBF', text: txt }).catch(() => {}); else window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank', 'noopener'); } }],
      onOpen(dlg) { dlg.querySelector('select[name=period]').addEventListener('change', e => { st.period = e.target.value; dlg.querySelector('#waText').textContent = f.whatsappSummary(st.period); }); } });
  };
})(window.FBFUI);