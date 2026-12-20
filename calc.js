/*
 * calc.js — Warabandi core calculations (no DOM, works in browser and Node)
 *
 * Units: everything is converted to MARLA internally.
 *   1 kanal = 20 marla, 1 acre = 8 kanal = 160 marla, 1 marla = 9 sarsahi
 */
(function (root) {
  'use strict';

  var MARLA_PER_KANAL = 20;
  var MARLA_PER_ACRE = 160;
  var SARSAHI_PER_MARLA = 9;

  // Gurmukhi / Devanagari digits -> ASCII digits
  function normDigits(s) {
    return String(s)
      .replace(/[\u0A66-\u0A6F]/g, function (d) { return String(d.charCodeAt(0) - 0x0A66); })
      .replace(/[\u0966-\u096F]/g, function (d) { return String(d.charCodeAt(0) - 0x0966); });
  }

  function trimNum(x, dp) {
    return String(parseFloat(x.toFixed(dp)));
  }

  var NUM = /^(\d+\.?\d*|\.\d+)$/;

  /**
   * parseArea("5-12", "kanal") -> {ok, empty, marla}
   * kanal mode accepts: "5-12", "5 12", "5K-12M", "5-12-3" (sarsahi), "5.5" (decimal kanal)
   * acre mode accepts decimal numbers: "2.5", "2,5"
   */
  function parseArea(raw, unit) {
    if (raw === null || raw === undefined) return { ok: true, empty: true, marla: 0 };
    var s = normDigits(raw).trim();
    if (s === '') return { ok: true, empty: true, marla: 0 };
    var bad = { ok: false, empty: false, marla: 0 };
    s = s.replace(/,/g, '.');
    if (unit === 'acre') {
      if (!NUM.test(s)) return bad;
      return { ok: true, empty: false, marla: parseFloat(s) * MARLA_PER_ACRE };
    }
    // kanal-marla(-sarsahi)
    s = s.replace(/[A-Za-z\u0900-\u097F\u0A00-\u0A7F]+/g, ' ');
    if (/[^\d.\s\-\/:]/.test(s)) return bad;
    var tok = s.split(/[\s\-\/:]+/).filter(Boolean);
    if (!tok.length || tok.length > 3) return bad;
    for (var i = 0; i < tok.length; i++) if (!NUM.test(tok[i])) return bad;
    var k = parseFloat(tok[0]);
    var m = tok.length > 1 ? parseFloat(tok[1]) : 0;
    var sr = tok.length > 2 ? parseFloat(tok[2]) : 0;
    return { ok: true, empty: false, marla: k * MARLA_PER_KANAL + m + sr / SARSAHI_PER_MARLA };
  }

  function formatArea(marla, unit) {
    if (!isFinite(marla)) return '';
    if (unit === 'acre') return trimNum(marla / MARLA_PER_ACRE, 4);
    var k = Math.floor(marla / MARLA_PER_KANAL + 1e-9);
    var m = Math.round((marla - k * MARLA_PER_KANAL) * 100) / 100;
    if (m >= MARLA_PER_KANAL) { k += 1; m -= MARLA_PER_KANAL; }
    if (m < 0) m = 0;
    return k + '-' + trimNum(m, 2);
  }

  // re-express a typed value in another unit (leaves empty / unreadable values untouched)
  function convertRaw(raw, from, to) {
    var p = parseArea(raw, from);
    if (!p.ok || p.empty) return raw;
    return formatArea(p.marla, to);
  }

  function splitKM(raw) {
    var p = String(raw === null || raw === undefined ? '' : raw).split('-');
    return [p[0] || '', p[1] || ''];
  }

  /**
   * Manual wari time: "2:30" (h:mm) | "2h30" | "150" (minutes)
   */
  function parseManual(raw) {
    if (raw === null || raw === undefined) return { ok: true, empty: true, min: 0 };
    var s = normDigits(raw).trim();
    if (s === '') return { ok: true, empty: true, min: 0 };
    var m = s.match(/^(\d+)\s*:\s*(\d{1,2})$/);
    if (m && +m[2] < 60) return { ok: true, empty: false, min: +m[1] * 60 + +m[2] };
    m = s.match(/^(\d+)\s*[hH]\s*(\d{0,2})$/);
    if (m && (m[2] === '' || +m[2] < 60)) return { ok: true, empty: false, min: +m[1] * 60 + (m[2] === '' ? 0 : +m[2]) };
    m = s.match(/^\d+$/);
    if (m) return { ok: true, empty: false, min: +s };
    return { ok: false, empty: false, min: 0 };
  }

  /**
   * Split a cycle (minutes) between rows in proportion to `weight`.
   * rows: [{weight, manualMin|null}]
   * Uses the largest-remainder method so that the minutes always add up EXACTLY.
   */
  function allocate(rows, opts) {
    var step = (opts && opts.step) || 1;
    var totalUnits = Math.round(opts.cycleMin / step);
    var out = rows.map(function () { return { units: 0, manual: false }; });
    var manualUnits = 0;
    rows.forEach(function (r, i) {
      if (r.manualMin !== null && r.manualMin !== undefined) {
        out[i].manual = true;
        out[i].units = Math.round(r.manualMin / step);
        manualUnits += out[i].units;
      }
    });
    var remaining = totalUnits - manualUnits;
    var autoIdx = [];
    rows.forEach(function (r, i) { if (!out[i].manual && r.weight > 0) autoIdx.push(i); });
    var W = autoIdx.reduce(function (a, i) { return a + rows[i].weight; }, 0);
    var given = 0;
    if (remaining > 0 && W > 0) {
      var parts = autoIdx.map(function (i) {
        var exact = rows[i].weight / W * remaining;
        var fl = Math.floor(exact + 1e-9);
        return { i: i, fl: fl, fr: exact - fl };
      });
      var left = remaining - parts.reduce(function (a, p) { return a + p.fl; }, 0);
      parts.slice().sort(function (a, b) { return (b.fr - a.fr) || (a.i - b.i); })
        .forEach(function (p) { if (left > 0) { p.fl += 1; left -= 1; } });
      parts.forEach(function (p) { out[p.i].units = p.fl; given += p.fl; });
    }
    return {
      items: out.map(function (o) { return { min: o.units * step, manual: o.manual }; }),
      totalMin: totalUnits * step,
      usedMin: (manualUnits + given) * step,
      leftMin: (totalUnits - manualUnits - given) * step,
      poolMin: Math.max(remaining, 0) * step,
      autoWeight: W,
      overManual: remaining < 0
    };
  }

  /**
   * Turn durations into start/end times, one after another.
   * order 'head' = first row gets water first; 'tail' = last row first.
   */
  function schedule(items, order, startDate) {
    var idx = items.map(function (_, i) { return i; });
    if (order === 'tail') idx.reverse();
    var t = startDate.getTime();
    var res = new Array(items.length);
    idx.forEach(function (i) {
      var m = items[i].min;
      res[i] = m > 0 ? { start: new Date(t), end: new Date(t + m * 60000) } : null;
      t += m * 60000;
    });
    return res;
  }

  function fmtDur(min, lab) {
    min = Math.round(min);
    if (!(min > 0)) return '—';
    var h = Math.floor(min / 60), m = min % 60, a = [];
    if (h) a.push(h + ' ' + lab.h);
    if (m) a.push(m + ' ' + lab.m);
    return a.join(' ');
  }

  function fmtMinSec(minFloat, lab) {
    if (!(minFloat > 0)) return '—';
    var total = Math.round(minFloat * 60);
    var m = Math.floor(total / 60), s = total % 60, h = 0;
    if (m >= 60) { h = Math.floor(m / 60); m = m % 60; }
    var out = [];
    if (h) out.push(h + ' ' + lab.h);
    if (m) out.push(m + ' ' + lab.m);
    if (s && !h) out.push(s + ' ' + lab.s);   // seconds only matter for short times
    return out.length ? out.join(' ') : (s + ' ' + lab.s);
  }

  // ---------------- paste / CSV import ----------------

  function csvSplit(line) {
    var out = [], cur = '', q = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (q) {
        if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { out.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    out.push(cur.trim());
    return out;
  }

  function splitLine(line) {
    if (line.indexOf('\t') >= 0) return line.split('\t').map(function (s) { return s.trim(); });
    if (line.indexOf(';') >= 0) return line.split(';').map(function (s) { return s.trim(); });
    if (line.indexOf(',') >= 0) return csvSplit(line);
    var two = line.trim().split(/\s{2,}/);
    if (two.length > 1) return two.map(function (s) { return s.trim(); });
    var tok = line.trim().split(/\s+/), at = -1;
    for (var i = 1; i < tok.length; i++) {
      if (/^[\d.\-\/]+$/.test(normDigits(tok[i]))) { at = i; break; }
    }
    if (at > 0) return [tok.slice(0, at).join(' ')].concat(tok.slice(at));
    return [line.trim()];
  }

  function cleanCell(c) {
    c = String(c === undefined || c === null ? '' : c).trim();
    var m = c.match(/^="(.*)"$/);   // our own CSV export protects "5-12" from Excel this way
    if (m) return m[1];
    m = c.match(/^=(\d[\d.\-\/ ]*)$/); // same thing after a CSV reader has already stripped the quotes
    return m ? m[1] : c;
  }

  var HEAD = [
    ['father', /father|pita|ਪਿਤਾ|पिता|s\/o|ਵਲਦੀਅਤ|वल्दियत/i],
    ['khewat', /khewat|khatauni|ਖੇਵਟ|ਖਤੌਨੀ|ਖਤੌਣੀ|खेवट|खतौनी/i],
    ['khasra', /khasra|killa|kila|ਖਸਰਾ|ਕਿੱਲਾ|खसरा|किल्ला/i],
    ['remarks', /remark|tippani|ਟਿੱਪਣੀ|टिप्पणी/i],
    ['nakad', /nakad|nakd|ਨਕਦ|नकद/i],
    ['vca', /vca/i],
    ['cca', /cca|culturable|commanded/i],
    ['ga', /^\s*ga\s*$|gross/i],
    ['name', /name|naam|owner|malik|ਨਾਮ|ਮਾਲਕ|नाम|मालिक/i]
  ];
  var DEFAULT_ORDER = ['name', 'ga', 'vca', 'cca', 'nakad'];

  function looksNum(c) {
    return /^[\d.,\-\/\s:]*\d[\d.,\-\/\s:]*$/.test(normDigits(c || ''));
  }

  function parsePaste(text) {
    var lines = String(text || '').split(/\r?\n/)
      .map(function (l) { return l.replace(/\u00a0/g, ' '); })
      .filter(function (l) { return l.trim() !== ''; });
    if (!lines.length) return { rows: [], header: false };
    var cells = lines.map(function (l) { return splitLine(l).map(cleanCell); });

    // header?
    var map = null, header = false;
    var first = cells[0];
    if (!first.some(looksNum)) {
      var m = {}, n = 0;
      first.forEach(function (c, i) {
        for (var h = 0; h < HEAD.length; h++) {
          if (HEAD[h][1].test(c) && m[HEAD[h][0]] === undefined) { m[HEAD[h][0]] = i; n++; break; }
        }
      });
      if (n >= 2) { map = m; header = true; }
    }
    var body = header ? cells.slice(1) : cells;
    var rows = [];
    body.forEach(function (c) {
      if (!header && c.length >= 2 && /^\d+\.?$/.test(normDigits(c[0])) && !looksNum(c[1])) c = c.slice(1); // Sr No
      var r = { name: '', father: '', khewat: '', khasra: '', ga: '', vca: '', cca: '', nakad: '', remarks: '' };
      if (header) {
        Object.keys(map).forEach(function (k) { r[k] = c[map[k]] || ''; });
      } else {
        DEFAULT_ORDER.forEach(function (k, i) { r[k] = c[i] || ''; });
      }
      var any = ['name', 'ga', 'vca', 'cca', 'nakad'].some(function (k) { return String(r[k]).trim() !== ''; });
      if (!any) return;
      // skip a "Total" line, wherever the word sits (Sr No column or Name column)
      if (c.slice(0, 2).concat([r.name]).some(function (x) { return /^(total|kul|sum|ਕੁੱਲ|कुल)\b/i.test(String(x).trim()); })) return;
      if (/\b(vca|cca)\b/i.test(r.name)) return;  // stray header text
      rows.push(r);
    });
    return { rows: rows, header: header };
  }

  var api = {
    MARLA_PER_KANAL: MARLA_PER_KANAL,
    MARLA_PER_ACRE: MARLA_PER_ACRE,
    normDigits: normDigits,
    parseArea: parseArea,
    formatArea: formatArea,
    convertRaw: convertRaw,
    splitKM: splitKM,
    parseManual: parseManual,
    allocate: allocate,
    schedule: schedule,
    fmtDur: fmtDur,
    fmtMinSec: fmtMinSec,
    parsePaste: parsePaste,
    trimNum: trimNum
  };

  root.WB = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
