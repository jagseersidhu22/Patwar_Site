/* app.js — Warabandi Assistant UI */
(function () {
  'use strict';

  var W = window.WB, I = window.I18N;
  var STORE_KEY = 'warabandi.v1';
  var AREA_KEYS = ['ga', 'vca', 'cca', 'nakad'];

  // ---------------------------------------------------------------- helpers
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var uid = function () { return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); };
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var esc = function (s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  // ---------------------------------------------------------------- state
  function blankRow() {
    return { id: uid(), name: '', father: '', khewat: '', khasra: '', ga: '', vca: '', cca: '', nakad: '', remarks: '', manual: '' };
  }
  function blankOutlet() {
    return {
      id: uid(),
      meta: { rd: '', canal: '', village: '', hadbast: '', tehsil: '', district: '', patwari: '', season: 'rabi', date: todayISO() },
      cfg: {
        unit: 'kanal', basis: 'cca', cycleHours: 168, startDate: todayISO(), startTime: '06:00',
        order: 'head', step: 1, cols: { father: false, khewat: false, khasra: false, remarks: false }
      },
      rows: [0, 1, 2, 3, 4, 5, 6].map(blankRow)
    };
  }
  function migrate(j) {
    var d = blankOutlet();
    j.outlets.forEach(function (o) {
      o.id = o.id || uid();
      o.meta = Object.assign({}, d.meta, o.meta);
      o.cfg = Object.assign({}, d.cfg, o.cfg);
      o.cfg.cols = Object.assign({}, d.cfg.cols, o.cfg.cols);
      o.rows = (o.rows || []).map(function (r) { return Object.assign(blankRow(), r); });
      if (!o.rows.length) o.rows.push(blankRow());
    });
    if (!j.outlets.some(function (o) { return o.id === j.active; })) j.active = j.outlets[0].id;
    j.lang = I[j.lang] ? j.lang : 'pa';
    return j;
  }
  function load() {
    try {
      var j = JSON.parse(localStorage.getItem(STORE_KEY));
      if (j && Array.isArray(j.outlets) && j.outlets.length) return migrate(j);
    } catch (e) { /* ignore */ }
    var o = blankOutlet();
    return { lang: 'pa', active: o.id, outlets: [o] };
  }

  var S = load();
  var undoStack = [], lastSnap = JSON.stringify(S), lastPush = 0, lastC = null;

  function cur() {
    return S.outlets.filter(function (o) { return o.id === S.active; })[0] || S.outlets[0];
  }

  function t(key, vars) {
    var d = I[S.lang] || I.en;
    var s = d[key];
    if (s === undefined) s = I.en[key];
    if (s === undefined) s = key;
    if (vars) s = s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] !== undefined ? vars[k] : m; });
    return s;
  }
  function DL() { return { h: t('hr'), m: t('mn'), s: t('sc') }; }

  function persist() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* private mode etc. */ }
    var d = new Date();
    $('#savedAt').textContent = '✓ ' + t('saved') + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function updateUndoBtn() { $('#btnUndo').disabled = !undoStack.length; }

  // save + keep undo history (typing within 1.2 s is merged into one undo step)
  function commit(force) {
    var snap = JSON.stringify(S);
    if (snap === lastSnap) return;
    var now = Date.now();
    if (force || now - lastPush > 1200) {
      undoStack.push(lastSnap);
      if (undoStack.length > 60) undoStack.shift();
      lastPush = now;
    }
    lastSnap = snap;
    persist();
    updateUndoBtn();
  }
  function undo() {
    if (!undoStack.length) return;
    var keepLang = S.lang;
    S = JSON.parse(undoStack.pop());
    S.lang = keepLang;
    if (!S.outlets.some(function (o) { return o.id === S.active; })) S.active = S.outlets[0].id;
    lastSnap = JSON.stringify(S);
    lastPush = 0;
    persist();
    fullRender();
    toast(t('undone'));
    updateUndoBtn();
  }

  // ---------------------------------------------------------------- toast
  var toastTimer;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2300);
  }

  // ---------------------------------------------------------------- i18n / bindings
  function applyI18n() {
    $$('[data-i18n]').forEach(function (el) { el.textContent = t(el.dataset.i18n); });
    $$('#stepSel option').forEach(function (o) { o.textContent = o.value + ' ' + t('minWord'); });
    document.documentElement.lang = S.lang;
    document.title = t('appTitle');
    $('#lang').value = S.lang;
  }
  function getPath(o, p) { return p.split('.').reduce(function (a, k) { return a === undefined || a === null ? a : a[k]; }, o); }
  function setPath(o, p, v) {
    var ks = p.split('.'), last = ks.pop();
    ks.reduce(function (a, k) { return a[k]; }, o)[last] = v;
  }
  function syncBindings() {
    var o = cur();
    $$('[data-bind]').forEach(function (el) {
      var v = getPath(o, el.dataset.bind);
      if (el.type === 'checkbox') el.checked = !!v;
      else el.value = v === undefined || v === null ? '' : v;
    });
  }
  function onBind(e) {
    var el = e.target.closest ? e.target.closest('[data-bind]') : null;
    if (!el) return;
    var o = cur(), path = el.dataset.bind, v;
    if (el.type === 'checkbox') v = el.checked;
    else v = el.value;
    if (el.dataset.type === 'number') {
      v = parseFloat(v);
      if (!isFinite(v)) { if (e.type === 'change') syncBindings(); return; }
    }
    if (path === 'cfg.unit') {
      var old = o.cfg.unit;
      if (old === v) return;
      o.rows.forEach(function (r) { AREA_KEYS.forEach(function (k) { r[k] = W.convertRaw(r[k], old, v); }); });
      o.cfg.unit = v;
      commit(true);
      syncBindings();
      renderTable();
      recalc();
      return;
    }
    if (getPath(o, path) === v) return;
    setPath(o, path, v);
    commit(false);
    if (path.indexOf('cfg.cols.') === 0 || path === 'cfg.basis') { syncBindings(); renderTable(); }
    if (path.indexOf('meta.') === 0) refreshOutletSelect();
    recalc();
  }

  // ---------------------------------------------------------------- computation
  function compute(o) {
    var cfg = o.cfg, unit = cfg.unit;
    var parsed = o.rows.map(function (r) {
      return {
        ga: W.parseArea(r.ga, unit), vca: W.parseArea(r.vca, unit),
        cca: W.parseArea(r.cca, unit), nakad: W.parseArea(r.nakad, unit),
        man: W.parseManual(r.manual)
      };
    });
    var bk = cfg.basis;
    var weights = parsed.map(function (p) { return p[bk].ok ? p[bk].marla : 0; });
    var hours = (cfg.cycleHours > 0 && isFinite(cfg.cycleHours)) ? cfg.cycleHours : 168;
    var cycleMin = Math.round(hours * 60);
    var step = [1, 2, 5, 10, 15].indexOf(+cfg.step) >= 0 ? +cfg.step : 1;
    var alloc = W.allocate(o.rows.map(function (r, i) {
      return { weight: weights[i], manualMin: (parsed[i].man.ok && !parsed[i].man.empty) ? parsed[i].man.min : null };
    }), { cycleMin: cycleMin, step: step });
    var start = new Date((cfg.startDate || todayISO()) + 'T' + (cfg.startTime || '06:00') + ':00');
    if (isNaN(start.getTime())) { start = new Date(); start.setHours(6, 0, 0, 0); }
    var sched = W.schedule(alloc.items, cfg.order, start);
    var tot = {};
    AREA_KEYS.forEach(function (k) {
      tot[k] = parsed.reduce(function (a, p) { return a + (p[k].ok ? p[k].marla : 0); }, 0);
    });
    var Wsum = weights.reduce(function (a, b) { return a + b; }, 0);
    return { parsed: parsed, weights: weights, W: Wsum, hours: hours, cycleMin: cycleMin, alloc: alloc, sched: sched, start: start, tot: tot, step: step };
  }

  function fieldLabel(k) {
    return { ga: 'GA', vca: 'VCA', cca: 'CCA', nakad: t('colNakad') }[k];
  }
  function isEmptyRow(r) {
    return !r.name.trim() && !AREA_KEYS.some(function (k) { return String(r[k]).trim(); }) && !String(r.manual).trim();
  }

  function warnings(o, C) {
    var out = [], bk = o.cfg.basis, names = {};
    o.rows.forEach(function (r, i) {
      var n = i + 1, p = C.parsed[i];
      AREA_KEYS.forEach(function (k) { if (!p[k].ok) out.push(t('wBad', { n: n, f: fieldLabel(k) })); });
      if (!p.man.ok) out.push(t('wManualFmt', { n: n }));
      var anyArea = AREA_KEYS.some(function (k) { return p[k].ok && p[k].marla > 0; });
      if (!r.name.trim() && anyArea) out.push(t('wNoName', { n: n }));
      if (p.cca.ok && p.ga.ok && p.cca.marla > p.ga.marla + 1e-6) out.push(t('wCcaGa', { n: n }));
      if (r.name.trim() && !(C.weights[i] > 0) && !C.alloc.items[i].manual && p[bk].ok) {
        out.push(t('wZero', { n: n, f: fieldLabel(bk) }));
      }
      var key = r.name.trim().toLowerCase();
      if (key) names[key] = (names[key] || []).concat([r.name.trim()]);
    });
    Object.keys(names).forEach(function (k) { if (names[k].length > 1) out.push(t('wDup', { name: names[k][0] })); });
    if (C.alloc.overManual) out.push(t('wOver'));
    if (!(C.W > 0) && !C.alloc.items.some(function (x) { return x.manual; }) && o.rows.some(function (r) { return !isEmptyRow(r); })) {
      out.push(t('wNoBasis'));
    }
    return out;
  }

  // ---------------------------------------------------------------- date/time format
  function fmtDT(d, withDate) {
    var s = I[S.lang].days[d.getDay()] + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    if (withDate) s = I[S.lang].days[d.getDay()] + ' ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    return s;
  }
  function fmtFull(d) {
    return I[S.lang].days[d.getDay()] + ' ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function areaStr(marla, unit) { return W.formatArea(marla, unit); }
  function equivStr(marla, unit) {
    return unit === 'kanal'
      ? '= ' + W.formatArea(marla, 'acre') + ' ' + t('uAcreS')
      : '= ' + W.formatArea(marla, 'kanal') + ' ' + t('uKanalS');
  }

  // ---------------------------------------------------------------- outlet select
  function outletLabel(o, i) {
    var a = o.meta.rd.trim(), b = o.meta.village.trim();
    if (a && b) return a + ' · ' + b;
    return a || b || (t('outlet') + ' ' + (i + 1));
  }
  function refreshOutletSelect() {
    var sel = $('#outletSel');
    sel.innerHTML = S.outlets.map(function (o, i) {
      return '<option value="' + esc(o.id) + '"' + (o.id === S.active ? ' selected' : '') + '>' + esc(outletLabel(o, i)) + '</option>';
    }).join('');
  }

  // ---------------------------------------------------------------- table
  var thead = $('#tbl thead'), tbody = $('#tbl tbody'), tfoot = $('#tbl tfoot');

  function colList(o) {
    var c = o.cfg.cols, L = ['sr', 'name'];
    if (c.father) L.push('father');
    if (c.khewat) L.push('khewat');
    if (c.khasra) L.push('khasra');
    L.push('ga', 'vca', 'cca', 'wari', 'nakad');
    if (c.remarks) L.push('remarks');
    L.push('act');
    return L;
  }
  function colLabel(k) {
    return {
      sr: t('colSr'), name: t('colName'), father: t('fFather'), khewat: t('fKhewat'), khasra: t('fKhasra'),
      ga: 'GA', vca: 'VCA', cca: 'CCA', wari: t('colWari'), nakad: t('colNakad'), remarks: t('fRemarks'), act: ''
    }[k];
  }
  function stick(k) { return k === 'sr' ? ' sticky s1' : k === 'name' ? ' sticky s2' : ''; }

  function areaInput(r, k, unit) {
    var id = esc(r.id), raw = r[k];
    if (unit === 'acre') {
      return '<input type="text" inputmode="decimal" class="ar" data-id="' + id + '" data-k="' + k + '" data-nav="' + k + '" value="' + esc(raw) + '" placeholder="0.00" autocomplete="off">';
    }
    var km = W.splitKM(raw);
    return '<div class="km" data-id="' + id + '" data-k="' + k + '">' +
      '<input type="text" inputmode="numeric" class="kn" data-km="k" data-id="' + id + '" data-k="' + k + '" data-nav="' + k + '-k" value="' + esc(km[0]) + '" placeholder="' + esc(t('phK')) + '" autocomplete="off">' +
      '<span>-</span>' +
      '<input type="text" inputmode="decimal" class="mr" data-km="m" data-id="' + id + '" data-k="' + k + '" data-nav="' + k + '-m" value="' + esc(km[1]) + '" placeholder="' + esc(t('phM')) + '" autocomplete="off">' +
      '</div>';
  }

  function cell(k, r, i, o) {
    var id = esc(r.id);
    switch (k) {
      case 'sr': return '<td class="c-sr' + stick(k) + '">' + (i + 1) + '</td>';
      case 'name':
        return '<td class="c-name' + stick(k) + '"><input type="text" class="tx" data-id="' + id + '" data-k="name" data-nav="name" value="' + esc(r.name) + '" autocomplete="off"></td>';
      case 'father': case 'khewat': case 'khasra': case 'remarks':
        return '<td><input type="text" class="tx" data-id="' + id + '" data-k="' + k + '" data-nav="' + k + '" value="' + esc(r[k]) + '" autocomplete="off"></td>';
      case 'ga': case 'vca': case 'cca': case 'nakad':
        return '<td class="c-area' + (k === o.cfg.basis ? ' basiscol' : '') + '">' + areaInput(r, k, o.cfg.unit) + '</td>';
      case 'wari':
        return '<td class="c-wari" data-wari="' + id + '"><div class="w-main"></div><div class="w-sub"></div>' +
          '<input type="text" class="w-man" data-id="' + id + '" data-k="manual" data-nav="manual" value="' + esc(r.manual) + '" placeholder="' + esc(t('autoPh')) + '" title="' + esc(t('manualHint')) + '" autocomplete="off"></td>';
      case 'act':
        return '<td class="c-act"><button class="ib" data-act="up" data-id="' + id + '" title="' + esc(t('rowUp')) + '">▲</button>' +
          '<button class="ib" data-act="down" data-id="' + id + '" title="' + esc(t('rowDown')) + '">▼</button>' +
          '<button class="ib del" data-act="del" data-id="' + id + '" title="' + esc(t('rowDel')) + '">✕</button></td>';
    }
    return '<td></td>';
  }
  function totCell(k) {
    if (k === 'sr') return '<td class="sticky s1"></td>';
    if (k === 'name') return '<td class="sticky s2 c-total">' + esc(t('total')) + '</td>';
    if (AREA_KEYS.indexOf(k) >= 0) return '<td class="t-area" data-tot="' + k + '"></td>';
    if (k === 'wari') return '<td class="t-area" data-tot="wari"></td>';
    return '<td></td>';
  }

  function renderTable() {
    var o = cur(), cols = colList(o), bk = o.cfg.basis;
    thead.innerHTML = '<tr>' + cols.map(function (k) {
      var isB = k === bk;
      return '<th class="h-' + k + stick(k) + (isB ? ' basis' : '') + '"' + (isB ? ' title="' + esc(t('basisTip')) + '"' : '') + '>' +
        esc(colLabel(k)) + (isB ? ' <span class="bdg">⚖</span>' : '') + '</th>';
    }).join('') + '</tr>';
    tbody.innerHTML = o.rows.map(function (r, i) {
      return '<tr data-id="' + esc(r.id) + '">' + cols.map(function (k) { return cell(k, r, i, o); }).join('') + '</tr>';
    }).join('');
    tfoot.innerHTML = '<tr>' + cols.map(totCell).join('') + '</tr>';
  }

  // update everything that is calculated (never touches the inputs, so typing is not interrupted)
  function recalc() {
    var o = cur(), C = compute(o), unit = o.cfg.unit, bk = o.cfg.basis;
    lastC = C;
    var idIdx = {};
    o.rows.forEach(function (r, i) { idIdx[r.id] = i; });

    // per-row wari
    $$('[data-wari]', tbody).forEach(function (td) {
      var i = idIdx[td.dataset.wari];
      if (i === undefined) return;
      var a = C.alloc.items[i], s = C.sched[i];
      $('.w-main', td).textContent = a.min > 0 ? W.fmtDur(a.min, DL()) : '—';
      $('.w-sub', td).textContent = s ? fmtDT(s.start, C.hours > 168) + ' → ' + fmtDT(s.end, C.hours > 168) : '';
      td.classList.toggle('is-manual', a.manual);
      $('.w-man', td).classList.toggle('bad', !C.parsed[i].man.ok);
    });
    // invalid area highlighting
    $$('.ar, .km', tbody).forEach(function (el) {
      var i = idIdx[el.dataset.id];
      if (i === undefined) return;
      el.classList.toggle('bad', !C.parsed[i][el.dataset.k].ok);
    });
    // footer totals
    $$('[data-tot]', tfoot).forEach(function (td) {
      var k = td.dataset.tot;
      if (k === 'wari') { td.innerHTML = '<b>' + esc(W.fmtDur(C.alloc.usedMin, DL())) + '</b>'; return; }
      td.innerHTML = '<b>' + esc(areaStr(C.tot[k], unit)) + '</b><small>' + esc(equivStr(C.tot[k], unit)) + '</small>';
    });

    // summary cards
    var owners = o.rows.filter(function (r) { return !isEmptyRow(r); }).length;
    var basisName = fieldLabel(bk);
    var rate = (C.alloc.poolMin > 0 && C.alloc.autoWeight > 0) ? C.alloc.poolMin / C.alloc.autoWeight : 0; // minutes per marla
    var cards = [
      { l: t('sOwners'), v: String(owners) },
      { l: t('sTotalArea', { x: basisName }), v: areaStr(C.W, unit) + ' ' + (unit === 'kanal' ? t('uKanalS') : t('uAcreS')), s: equivStr(C.W, unit) },
      { l: t('sCycleTotal'), v: W.fmtDur(C.alloc.totalMin, DL()) },
      { l: t('sAllocated'), v: W.fmtDur(C.alloc.usedMin, DL()) },
      { l: t('sLeft'), v: C.alloc.leftMin > 0 ? W.fmtDur(C.alloc.leftMin, DL()) : '—', cls: C.alloc.leftMin > 0 ? 'warnc' : '' },
      { l: t('sPerAcre'), v: W.fmtMinSec(rate * 160, DL()) },
      { l: t('sPerKanal'), v: W.fmtMinSec(rate * 20, DL()) },
      { l: t('sPerMarla'), v: W.fmtMinSec(rate, DL()) }
    ];
    $('#summary').innerHTML = cards.map(function (c) {
      return '<div class="stat ' + (c.cls || '') + '"><span>' + esc(c.l) + '</span><b>' + esc(c.v) + '</b>' + (c.s ? '<small>' + esc(c.s) + '</small>' : '') + '</div>';
    }).join('');

    // settings one-liner
    $('#setSummary').textContent = ' — ' + basisName + ' · ' + C.hours + ' ' + t('hr') + ' · ' + fmtDT(C.start, false) + ' · ' + (unit === 'kanal' ? t('uKanal') : t('uAcre'));

    // warnings
    var W_ = warnings(o, C), box = $('#warnings');
    box.classList.toggle('ok', !W_.length);
    box.innerHTML = W_.length
      ? '<h2>⚠ ' + esc(t('warnTitle')) + '</h2><ul>' + W_.slice(0, 40).map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul>'
      : '<h2>✓ ' + esc(t('wOk')) + '</h2>';
  }

  function fullRender() {
    applyI18n();
    refreshOutletSelect();
    syncBindings();
    renderTable();
    recalc();
    updateUndoBtn();
  }

  // ---------------------------------------------------------------- table events
  tbody.addEventListener('input', function (e) {
    var el = e.target, o = cur();
    if (!el.dataset || !el.dataset.id) return;
    var row = o.rows.filter(function (r) { return r.id === el.dataset.id; })[0];
    if (!row) return;
    var k = el.dataset.k;
    if (el.dataset.km) {
      var w = el.closest('.km');
      var kv = w.querySelector('.kn').value.trim(), mv = w.querySelector('.mr').value.trim();
      row[k] = (kv === '' && mv === '') ? '' : ((kv || '0') + '-' + (mv || '0'));
    } else {
      row[k] = el.value;
    }
    commit(false);
    recalc();
    if (k === 'name') { /* label of outlet not affected */ }
  });

  tbody.addEventListener('focusin', function (e) {
    if (e.target.matches && e.target.matches('input')) {
      var el = e.target;
      setTimeout(function () { try { el.select(); } catch (err) { /* ignore */ } }, 0);
    }
  });

  tbody.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !e.target.dataset || !e.target.dataset.nav) return;
    e.preventDefault();
    var nav = e.target.dataset.nav, tr = e.target.closest('tr'), next = tr.nextElementSibling;
    if (!next) { addRows(1, nav); return; }
    var inp = next.querySelector('[data-nav="' + nav + '"]');
    if (inp) { inp.focus(); }
  });

  tbody.addEventListener('paste', function (e) {
    var txt = (e.clipboardData || window.clipboardData).getData('text');
    if (txt && /[\t\n]/.test(txt.trim())) { e.preventDefault(); openPaste(txt); }
  });

  tbody.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var o = cur(), id = b.dataset.id;
    var i = o.rows.map(function (r) { return r.id; }).indexOf(id);
    if (i < 0) return;
    var act = b.dataset.act;
    if (act === 'up' && i > 0) { var a = o.rows[i - 1]; o.rows[i - 1] = o.rows[i]; o.rows[i] = a; }
    else if (act === 'down' && i < o.rows.length - 1) { var c = o.rows[i + 1]; o.rows[i + 1] = o.rows[i]; o.rows[i] = c; }
    else if (act === 'del') {
      o.rows.splice(i, 1);
      if (!o.rows.length) o.rows.push(blankRow());
      toast(t('rowDeleted'));
    } else return;
    commit(true);
    renderTable();
    recalc();
  });

  function addRows(n, focusNav) {
    var o = cur(), first = null;
    for (var j = 0; j < n; j++) { var r = blankRow(); if (!first) first = r; o.rows.push(r); }
    commit(true);
    renderTable();
    recalc();
    var tr = tbody.querySelector('tr[data-id="' + first.id + '"]');
    if (tr) {
      var inp = tr.querySelector('[data-nav="' + (focusNav || 'name') + '"]') || tr.querySelector('input');
      if (inp) { inp.focus(); }
      tr.scrollIntoView({ block: 'nearest' });
    }
  }

  $('#btnAddRow').onclick = function () { addRows(1); };
  $('#btnAdd5').onclick = function () { addRows(5); };

  $('#sortSel').addEventListener('change', function (e) {
    var v = e.target.value, o = cur();
    if (!v) return;
    var loc = S.lang === 'en' ? 'en' : S.lang;
    var withIdx = o.rows.map(function (r, i) { return { r: r, i: i, p: W.parseArea(r.cca, o.cfg.unit) }; });
    withIdx.sort(function (a, b) {
      if (v === 'name') {
        var an = a.r.name.trim(), bn = b.r.name.trim();
        if (!an !== !bn) return an ? -1 : 1;
        return an.localeCompare(bn, loc) || a.i - b.i;
      }
      var ac = a.p.ok ? a.p.marla : 0, bc = b.p.ok ? b.p.marla : 0;
      return (bc - ac) || (a.i - b.i);
    });
    o.rows = withIdx.map(function (x) { return x.r; });
    e.target.value = '';
    commit(true);
    renderTable();
    recalc();
  });

  $('#moreSel').addEventListener('change', function (e) {
    var v = e.target.value, o = cur();
    e.target.value = '';
    if (v === 'clear') {
      if (!confirm(t('confirmClear'))) return;
      o.rows = [0, 1, 2, 3, 4, 5, 6].map(blankRow);
    } else if (v === 'empty') {
      o.rows = o.rows.filter(function (r) { return !isEmptyRow(r); });
      if (!o.rows.length) o.rows.push(blankRow());
    } else return;
    commit(true);
    renderTable();
    recalc();
  });

  // ---------------------------------------------------------------- outlets
  $('#outletSel').addEventListener('change', function (e) {
    S.active = e.target.value;
    persist();
    lastSnap = JSON.stringify(S);
    fullRender();
  });
  $('#btnNew').onclick = function () {
    var c = cur(), o = blankOutlet();
    o.cfg = clone(c.cfg);
    ['patwari', 'tehsil', 'district', 'season'].forEach(function (k) { o.meta[k] = c.meta[k]; });
    S.outlets.push(o);
    S.active = o.id;
    commit(true);
    fullRender();
  };
  $('#btnDup').onclick = function () {
    var o = clone(cur());
    o.id = uid();
    o.rows.forEach(function (r) { r.id = uid(); });
    o.meta.rd = (o.meta.rd ? o.meta.rd + ' ' : '') + '(2)';
    S.outlets.push(o);
    S.active = o.id;
    commit(true);
    fullRender();
  };
  $('#btnDel').onclick = function () {
    if (!confirm(t('confirmDel'))) return;
    var id = S.active;
    S.outlets = S.outlets.filter(function (o) { return o.id !== id; });
    if (!S.outlets.length) S.outlets.push(blankOutlet());
    S.active = S.outlets[0].id;
    commit(true);
    fullRender();
  };
  $('#btnUndo').onclick = undo;
  $('#lang').addEventListener('change', function (e) {
    S.lang = e.target.value;
    lastSnap = JSON.stringify(S);
    persist();
    fullRender();
  });
  document.addEventListener('input', onBind);
  document.addEventListener('change', onBind);

  // ---------------------------------------------------------------- export builders
  function tableMatrix(o, C, forPrint) {
    var unit = o.cfg.unit, c = o.cfg.cols;
    var head = [t('colSr'), t('colName')], kinds = ['num', 'text'];
    if (c.father) { head.push(t('fFather')); kinds.push('text'); }
    if (c.khewat) { head.push(t('fKhewat')); kinds.push('text'); }
    if (c.khasra) { head.push(t('fKhasra')); kinds.push('text'); }
    head.push('GA', 'VCA', 'CCA'); kinds.push('area', 'area', 'area');
    head.push(t('colWari')); kinds.push('text');
    if (!forPrint) { head.push(t('colMin')); kinds.push('num'); }
    head.push(t('colFrom'), t('colTo')); kinds.push('text', 'text');
    head.push(t('colNakad')); kinds.push('area');
    if (c.remarks) { head.push(t('fRemarks')); kinds.push('text'); }

    var body = [], n = 0;
    o.rows.forEach(function (r, i) {
      if (isEmptyRow(r)) return;
      n += 1;
      var p = C.parsed[i], a = C.alloc.items[i], s = C.sched[i];
      var ar = function (k) { return p[k].ok && !p[k].empty ? W.formatArea(p[k].marla, unit) : String(r[k] || ''); };
      var row = [n, r.name];
      if (c.father) row.push(r.father);
      if (c.khewat) row.push(r.khewat);
      if (c.khasra) row.push(r.khasra);
      row.push(ar('ga'), ar('vca'), ar('cca'));
      row.push(a.min > 0 ? W.fmtDur(a.min, DL()) : '');
      if (!forPrint) row.push(a.min > 0 ? a.min : '');
      row.push(s ? (forPrint ? fmtDT(s.start, C.hours > 168) : fmtFull(s.start)) : '', s ? (forPrint ? fmtDT(s.end, C.hours > 168) : fmtFull(s.end)) : '');
      row.push(ar('nakad'));
      if (c.remarks) row.push(r.remarks);
      body.push(row);
    });
    var foot = ['', t('total')];
    if (c.father) foot.push('');
    if (c.khewat) foot.push('');
    if (c.khasra) foot.push('');
    foot.push(W.formatArea(C.tot.ga, unit), W.formatArea(C.tot.vca, unit), W.formatArea(C.tot.cca, unit));
    foot.push(W.fmtDur(C.alloc.usedMin, DL()));
    if (!forPrint) foot.push(C.alloc.usedMin);
    foot.push('', '');
    foot.push(W.formatArea(C.tot.nakad, unit));
    if (c.remarks) foot.push('');
    return { head: head, kinds: kinds, body: body, foot: foot };
  }

  function toCSV(m, unit) {
    function q(v, kind) {
      var s = String(v === null || v === undefined ? '' : v);
      if (kind === 'area' && unit === 'kanal' && s) s = '="' + s + '"';       // stop Excel turning 5-12 into a date
      else if (kind === 'text' && /^[=+@]/.test(s)) s = "'" + s;             // no accidental formulas
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }
    var lines = [m.head.map(function (h) { return q(h, 'text'); }).join(',')];
    m.body.concat([m.foot]).forEach(function (r) {
      lines.push(r.map(function (v, i) { return q(v, m.kinds[i]); }).join(','));
    });
    return '\ufeff' + lines.join('\r\n');
  }

  function metaLines(o, C) {
    var m = o.meta, L = [];
    var push = function (k, v) { if (String(v || '').trim()) L.push([t(k), String(v).trim()]); };
    push('fRd', m.rd); push('fCanal', m.canal); push('fVillage', m.village); push('fHadbast', m.hadbast);
    push('fTehsil', m.tehsil); push('fDistrict', m.district);
    L.push([t('fSeason'), m.season === 'kharif' ? t('sKharif') : t('sRabi')]);
    push('fDate', m.date); push('fPatwari', m.patwari);
    return L;
  }

  function buildPrint() {
    var o = cur(), C = compute(o), m = tableMatrix(o, C, true), unit = o.cfg.unit;
    var meta = metaLines(o, C).map(function (x) { return '<span><i>' + esc(x[0]) + ':</i> <b>' + esc(x[1]) + '</b></span>'; }).join('');
    var rate = (C.alloc.poolMin > 0 && C.alloc.autoWeight > 0) ? C.alloc.poolMin / C.alloc.autoWeight : 0;
    var info = '<span><i>' + esc(t('pCycle')) + ':</i> <b>' + C.hours + ' ' + esc(t('hr')) + '</b></span>' +
      '<span><i>' + esc(t('pStart')) + ':</i> <b>' + esc(fmtFull(C.start)) + '</b></span>' +
      '<span><i>' + esc(t('pBasis')) + ':</i> <b>' + esc(fieldLabel(o.cfg.basis)) + '</b></span>' +
      (rate ? '<span><i>' + esc(t('sPerKanal')) + ':</i> <b>' + esc(W.fmtMinSec(rate * 20, DL())) + '</b></span>' : '');
    var num = function (i) { return m.kinds[i] === 'area' || i === 0 ? ' class="r"' : ''; };
    var thead_ = '<tr>' + m.head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr>';
    var tbody_ = m.body.map(function (r) {
      return '<tr>' + r.map(function (v, i) { return '<td' + num(i) + '>' + esc(v) + '</td>'; }).join('') + '</tr>';
    }).join('');
    var tfoot_ = '<tr class="tot">' + m.foot.map(function (v, i) { return '<td' + num(i) + '>' + esc(v) + '</td>'; }).join('') + '</tr>';
    return '<div class="pr-head"><h2>' + esc(t('printTitle')) + '</h2><div class="pr-meta">' + meta + '</div><div class="pr-meta pr-info">' + info + '</div></div>' +
      '<table class="pr-tbl"><thead>' + thead_ + '</thead><tbody>' + tbody_ + '</tbody><tfoot>' + tfoot_ + '</tfoot></table>' +
      '<div class="pr-sign"><div>' + esc(t('signPatwari')) + '</div><div>' + esc(t('signKanungo')) + '</div><div>' + esc(t('signSdo')) + '</div></div>';
  }

  function shareText(o, C) {
    var unit = o.cfg.unit, bk = o.cfg.basis, L = [];
    L.push('*' + t('printTitle') + '*');
    var meta = metaLines(o, C).filter(function (x) { return x[0] !== t('fSeason'); })
      .map(function (x) { return x[0] + ': ' + x[1]; });
    if (meta.length) L.push(meta.join(' | '));
    L.push(t('pCycle') + ': ' + C.hours + ' ' + t('hr') + ' | ' + t('pStart') + ': ' + fmtFull(C.start) + ' | ' + t('pBasis') + ': ' + fieldLabel(bk));
    L.push('');
    var n = 0;
    o.rows.forEach(function (r, i) {
      if (isEmptyRow(r)) return;
      n += 1;
      var a = C.alloc.items[i], s = C.sched[i], p = C.parsed[i][bk];
      var line = n + '. ' + (r.name.trim() || '—') + ' — ' + fieldLabel(bk) + ' ' + (p.ok && !p.empty ? W.formatArea(p.marla, unit) : '—') + ' — *' + W.fmtDur(a.min, DL()) + '*';
      if (s) line += ' (' + fmtDT(s.start, C.hours > 168) + ' → ' + fmtDT(s.end, C.hours > 168) + ')';
      L.push(line);
    });
    L.push('');
    L.push(t('total') + ' ' + fieldLabel(bk) + ': ' + W.formatArea(C.W, unit) + ' ' + (unit === 'kanal' ? t('uKanalS') : t('uAcreS')));
    return L.join('\n');
  }

  function download(name, text, type) {
    var b = new Blob([text], { type: type + ';charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 600);
  }
  function fname(o, ext) {
    var base = (o.meta.rd || o.meta.village || 'outlet').trim().replace(/[^\w\u0900-\u097F\u0A00-\u0A7F-]+/g, '_');
    return 'warabandi_' + base + '_' + (o.meta.date || todayISO()) + '.' + ext;
  }

  $('#btnPrint').onclick = function () { $('#printArea').innerHTML = buildPrint(); window.print(); };
  window.addEventListener('beforeprint', function () { $('#printArea').innerHTML = buildPrint(); });

  $('#btnCsv').onclick = function () {
    var o = cur(), C = compute(o);
    download(fname(o, 'csv'), toCSV(tableMatrix(o, C, false), o.cfg.unit), 'text/csv');
  };
  $('#btnTemplate').onclick = function () {
    var csv = '\ufeff' + ['Sr No', 'Name', 'GA', 'VCA', 'CCA', 'Wari', 'Nakad rakba'].join(',') + '\r\n';
    download('warabandi_template.csv', csv, 'text/csv');
  };
  $('#btnWa').onclick = function () {
    var o = cur();
    window.open('https://wa.me/?text=' + encodeURIComponent(shareText(o, compute(o))), '_blank', 'noopener');
  };
  $('#btnCopy').onclick = function () {
    var o = cur(), txt = shareText(o, compute(o));
    var done = function () { toast(t('copied')); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, fallback);
    else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = txt; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { /* ignore */ }
      ta.remove();
    }
  };
  $('#btnBackup').onclick = function () {
    download('warabandi_backup_' + todayISO() + '.json', JSON.stringify(S, null, 1), 'application/json');
  };
  $('#btnRestore').onclick = function () { $('#restoreFile').click(); };
  $('#restoreFile').addEventListener('change', function (e) {
    var f = e.target.files[0];
    if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      try {
        var j = JSON.parse(String(rd.result));
        if (!j || !Array.isArray(j.outlets) || !j.outlets.length) throw new Error('bad');
        j = migrate({ lang: S.lang, active: '', outlets: j.outlets });
        var have = {};
        S.outlets.forEach(function (o) { have[o.id] = 1; });
        j.outlets.forEach(function (o) {
          if (have[o.id]) o.id = uid();
          o.rows.forEach(function (r) { r.id = uid(); });
          S.outlets.push(o);
        });
        S.active = j.outlets[0].id;
        commit(true);
        fullRender();
        toast(t('restored', { n: j.outlets.length }));
      } catch (err) { toast(t('badFile')); }
    };
    rd.readAsText(f, 'utf-8');
    e.target.value = '';
  });

  // ---------------------------------------------------------------- paste / import dialog
  var dlg = $('#pasteDlg');
  function updatePasteInfo() {
    var p = W.parsePaste($('#pasteTxt').value);
    $('#pasteInfo').textContent = t('pasteFound', { n: p.rows.length });
    $('#pasteGo').disabled = !p.rows.length;
  }
  function openPaste(text) {
    $('#pasteTxt').value = text || '';
    $('#pasteUnit').value = cur().cfg.unit;
    updatePasteInfo();
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
  }
  function closePaste() { if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open'); }
  $('#btnPaste').onclick = function () { openPaste(''); };
  $('#pasteCancel').onclick = closePaste;
  $('#pasteTxt').addEventListener('input', updatePasteInfo);
  $('#pasteFile').addEventListener('change', function (e) {
    var f = e.target.files[0];
    if (!f) return;
    var rd = new FileReader();
    rd.onload = function () { $('#pasteTxt').value = String(rd.result).replace(/^\ufeff/, ''); updatePasteInfo(); };
    rd.readAsText(f, 'utf-8');
    e.target.value = '';
  });
  $('#pasteGo').onclick = function () {
    var o = cur(), p = W.parsePaste($('#pasteTxt').value), from = $('#pasteUnit').value, to = o.cfg.unit;
    var mode = ($('input[name="pmode"]:checked') || {}).value || 'append';
    var rows = p.rows.map(function (x) {
      var r = blankRow();
      ['name', 'father', 'khewat', 'khasra', 'remarks'].forEach(function (k) { r[k] = x[k] || ''; });
      AREA_KEYS.forEach(function (k) { r[k] = W.convertRaw(x[k] || '', from, to); });
      return r;
    });
    if (!rows.length) return;
    if (mode === 'replace') o.rows = rows;
    else {
      var keep = o.rows.filter(function (r) { return !isEmptyRow(r); });
      o.rows = keep.concat(rows);
    }
    commit(true);
    renderTable();
    recalc();
    closePaste();
    toast(t('imported', { n: rows.length }));
  };

  // ---------------------------------------------------------------- PWA
  var deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    $('#btnInstall').hidden = false;
  });
  $('#btnInstall').onclick = function () {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function () { deferredPrompt = null; $('#btnInstall').hidden = true; });
  };
  window.addEventListener('appinstalled', function () { $('#btnInstall').hidden = true; });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* ignore */ }); });
  }

  // ---------------------------------------------------------------- go
  // on phones keep the details card folded so the table is visible straight away
  if (window.innerWidth < 640 && cur().meta.rd) $('#infoCard').removeAttribute('open');
  fullRender();
  persist();

  // tiny hook for automated tests
  window.__WB_DEBUG = { state: function () { return S; }, compute: function () { return compute(cur()); } };
})();
