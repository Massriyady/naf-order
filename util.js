/* NAF Order — fungsi bantu: format angka/tanggal, terbilang, hitungan, penomoran. */
(function () {
  'use strict';
  var NAF = (window.NAF = window.NAF || {});

  var MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTH_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var MONTH_ID_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  var numberStyle = 'en';

  // ---------- umum ----------
  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }
  function clone(o) {
    return o == null ? o : JSON.parse(JSON.stringify(o));
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function getPath(obj, path) {
    return path.split('.').reduce(function (o, k) {
      return o == null ? undefined : o[k];
    }, obj);
  }
  function setPath(obj, path, val) {
    var ks = path.split('.');
    var o = obj;
    for (var i = 0; i < ks.length - 1; i++) {
      if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {};
      o = o[ks[i]];
    }
    o[ks[ks.length - 1]] = val;
  }
  function debounce(fn, ms) {
    var t;
    var d = function () {
      var self = this;
      var args = arguments;
      clearTimeout(t);
      t = setTimeout(function () {
        fn.apply(self, args);
      }, ms);
    };
    d.flush = function () {
      clearTimeout(t);
      fn();
    };
    return d;
  }
  function isPlainObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }
  function mergeDeep(base, over) {
    if (!isPlainObject(over)) return base;
    Object.keys(over).forEach(function (k) {
      var v = over[k];
      if (isPlainObject(v) && isPlainObject(base[k])) mergeDeep(base[k], v);
      else if (v !== undefined) base[k] = v;
    });
    return base;
  }

  // ---------- angka ----------
  function setNumberStyle(s) {
    numberStyle = s === 'id' ? 'id' : 'en';
  }
  function parseMoney(v) {
    if (typeof v === 'number') return isFinite(v) ? Math.round(v) : 0;
    var s = String(v == null ? '' : v).trim();
    if (!s) return 0;
    var neg = /^-/.test(s);
    var frac = 0;
    var m = /^(.*?\d)[.,](\d{1,2})$/.exec(s);
    if (m) {
      s = m[1];
      frac = parseInt(m[2], 10) / Math.pow(10, m[2].length);
    }
    var d = s.replace(/[^\d]/g, '');
    var n = (d ? parseInt(d, 10) : 0) + (frac >= 0.5 ? 1 : 0);
    return neg ? -n : n;
  }
  function parseNum(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var s = String(v == null ? '' : v).trim().replace(/\s/g, '');
    if (!s) return 0;
    if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
      else s = s.replace(/,/g, '');
    } else if (s.indexOf(',') >= 0) {
      s = s.replace(',', '.');
    }
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  function fmtNum(n, decimals) {
    var v = Number(n) || 0;
    var dec = decimals || 0;
    var fixed = Math.abs(v).toFixed(dec);
    var parts = fixed.split('.');
    var sep = numberStyle === 'id' ? '.' : ',';
    var dsep = numberStyle === 'id' ? ',' : '.';
    var int = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, sep);
    return (v < 0 && Number(fixed) !== 0 ? '-' : '') + int + (parts[1] ? dsep + parts[1] : '');
  }
  function fmtQty(n) {
    var v = Number(n) || 0;
    if (Number.isInteger(v)) return fmtNum(v);
    var s = fmtNum(v, 3);
    return s.replace(/0+$/, '').replace(/[.,]$/, '');
  }
  function fmtPct(n) {
    var v = Math.round((Number(n) || 0) * 100) / 100;
    var s = String(v);
    if (numberStyle === 'id') s = s.replace('.', ',');
    return s + '%';
  }
  function fmtRp(n) {
    return 'Rp ' + fmtNum(Math.round(Number(n) || 0));
  }

  // ---------- tanggal (disimpan sebagai 'YYYY-MM-DD') ----------
  function pad2(n) {
    return String(n).padStart(2, '0');
  }
  function toISO(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function todayISO() {
    return toISO(new Date());
  }
  function parseISO(s) {
    if (!s) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3]);
  }
  function addDays(iso, n) {
    var d = parseISO(iso);
    if (!d) return '';
    d.setDate(d.getDate() + (parseInt(n, 10) || 0));
    return toISO(d);
  }
  function diffDays(a, b) {
    var da = parseISO(a);
    var db = parseISO(b);
    if (!da || !db) return 0;
    return Math.round((db - da) / 86400000);
  }
  function fmtDate(iso) {
    var d = parseISO(iso);
    if (!d) return '';
    return d.getDate() + '-' + MONTH_EN[d.getMonth()] + '-' + d.getFullYear();
  }
  function fmtDateID(iso) {
    var d = parseISO(iso);
    if (!d) return '';
    return d.getDate() + ' ' + MONTH_ID[d.getMonth()] + ' ' + d.getFullYear();
  }
  function fmtDateShort(iso) {
    var d = parseISO(iso);
    if (!d) return '';
    return d.getDate() + ' ' + MONTH_ID_SHORT[d.getMonth()] + ' ' + d.getFullYear();
  }
  function yearOf(iso) {
    var d = parseISO(iso);
    return d ? d.getFullYear() : null;
  }
  function roman(m) {
    return ROMAN[(((m - 1) % 12) + 12) % 12];
  }
  function parseIndoDate(text) {
    var s = String(text || '');
    var m = /(\d{1,2})\s*[-\s]\s*([A-Za-z]+)\s*[-\s]\s*(\d{4})/.exec(s);
    if (!m) return '';
    var name = m[2].toLowerCase().slice(0, 3);
    var idx = MONTH_ID.findIndex(function (x) {
      return x.toLowerCase().slice(0, 3) === name;
    });
    if (idx < 0) {
      idx = MONTH_EN.findIndex(function (x) {
        return x.toLowerCase() === name;
      });
    }
    if (idx < 0) {
      var alt = { agu: 7, okt: 9, des: 11, mei: 4 };
      idx = alt[name] != null ? alt[name] : -1;
    }
    if (idx < 0) return '';
    return m[3] + '-' + pad2(idx + 1) + '-' + pad2(+m[1]);
  }

  // ---------- terbilang ----------
  var SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
  function tb(n) {
    if (n < 12) return SATUAN[n];
    if (n < 20) return tb(n - 10) + ' belas';
    if (n < 100) return tb(Math.floor(n / 10)) + ' puluh ' + tb(n % 10);
    if (n < 200) return 'seratus ' + tb(n - 100);
    if (n < 1000) return tb(Math.floor(n / 100)) + ' ratus ' + tb(n % 100);
    if (n < 2000) return 'seribu ' + tb(n - 1000);
    if (n < 1e6) return tb(Math.floor(n / 1000)) + ' ribu ' + tb(n % 1000);
    if (n < 1e9) return tb(Math.floor(n / 1e6)) + ' juta ' + tb(n % 1e6);
    if (n < 1e12) return tb(Math.floor(n / 1e9)) + ' miliar ' + tb(n % 1e9);
    if (n < 1e15) return tb(Math.floor(n / 1e12)) + ' triliun ' + tb(n % 1e12);
    return String(n);
  }
  function terbilang(n) {
    var v = Math.floor(Math.abs(Number(n) || 0));
    if (v === 0) return 'nol';
    return (Number(n) < 0 ? 'minus ' : '') + tb(v).replace(/\s+/g, ' ').trim();
  }
  function titleCase(s) {
    return String(s || '').replace(/\S+/g, function (w) {
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    });
  }
  function rupiahWords(n) {
    return '# ' + titleCase(terbilang(n) + ' rupiah') + ' #';
  }

  // ---------- hitungan ----------
  function lineTotal(it) {
    return Math.round(parseNum(it.qty) * parseMoney(it.price));
  }
  function isItemEmpty(it) {
    return !String(it.name || '').trim() && !String(it.desc || '').trim() && !parseMoney(it.price);
  }
  function activeItems(order) {
    return (order.items || []).filter(function (it) {
      return !isItemEmpty(it);
    });
  }
  function calcTotals(order) {
    var items = activeItems(order);
    var subtotal = 0;
    var cost = 0;
    var hasCost = false;
    items.forEach(function (it) {
      subtotal += lineTotal(it);
      var c = parseMoney(it.cost);
      if (c > 0) hasCost = true;
      cost += Math.round(parseNum(it.qty) * c);
    });
    var discPct = parseNum(order.discountPct);
    var ppnPct = parseNum(order.ppnPct);
    var discount = Math.round((subtotal * discPct) / 100);
    var dpp = subtotal - discount;
    var ppn = Math.round((dpp * ppnPct) / 100);
    return {
      subtotal: subtotal,
      discPct: discPct,
      discount: discount,
      dpp: dpp,
      ppnPct: ppnPct,
      ppn: ppn,
      total: dpp + ppn,
      cost: cost,
      hasCost: hasCost,
      profit: dpp - cost
    };
  }

  // ---------- penomoran dokumen ----------
  function formatDocNo(fmt, seq, iso) {
    var d = parseISO(iso) || new Date();
    return String(fmt || '{NO}')
      .replace(/\{NO(?::(\d+))?\}/g, function (_, w) {
        return String(seq).padStart(parseInt(w, 10) || 0, '0');
      })
      .replace(/\{BLN2\}/g, pad2(d.getMonth() + 1))
      .replace(/\{BLN\}/g, roman(d.getMonth() + 1))
      .replace(/\{THN2\}/g, String(d.getFullYear()).slice(-2))
      .replace(/\{THN\}/g, String(d.getFullYear()));
  }
  function seqFromNo(fmt, no) {
    var s = String(no || '').trim();
    if (!s) return 0;
    try {
      var parts = String(fmt || '{NO}').split(/(\{NO(?::\d+)?\}|\{BLN2?\}|\{THN2?\})/);
      var re = '^';
      var hasNo = false;
      parts.forEach(function (p) {
        if (!p) return;
        if (/^\{NO/.test(p)) {
          re += '(\\d+)';
          hasNo = true;
        } else if (p === '{BLN}') re += '[IVXLC]+';
        else if (p === '{BLN2}') re += '\\d{1,2}';
        else if (p === '{THN}') re += '\\d{4}';
        else if (p === '{THN2}') re += '\\d{2}';
        else re += p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      });
      re += '$';
      var m = new RegExp(re, 'i').exec(s);
      if (m && hasNo) return parseInt(m[1], 10);
    } catch (e) {
      /* format tidak valid: pakai angka pertama */
    }
    var f = /\d+/.exec(s);
    return f ? parseInt(f[0], 10) : 0;
  }
  function nextSeq(type, iso, orders, settings, excludeId) {
    var nb = settings.numbering || {};
    var cfg = nb[type] || { format: '{NO}', start: 1 };
    var year = (parseISO(iso) || new Date()).getFullYear();
    var max = 0;
    (orders || []).forEach(function (o) {
      if (o.id === excludeId) return;
      var d = o[type];
      if (!d || !d.no) return;
      if (nb.resetYearly) {
        var y = yearOf(d.date) || yearOf(String(o.createdAt || '').slice(0, 10));
        if (y !== year) return;
      }
      var s = seqFromNo(cfg.format, d.no);
      if (s > max) max = s;
    });
    var start = parseInt(cfg.start, 10) || 1;
    if (nb.resetYearly && parseInt(nb.startYear, 10) && year !== parseInt(nb.startYear, 10)) start = 1;
    return Math.max(max + 1, start);
  }
  function previewNextNo(type, settings, orders) {
    var iso = todayISO();
    var seq = nextSeq(type, iso, orders, settings);
    return formatDocNo((settings.numbering[type] || {}).format, seq, iso);
  }

  // ---------- order ----------
  function newItem(extra) {
    return mergeDeep(
      {
        id: uid(),
        name: '',
        desc: '',
        qty: 1,
        unit: '',
        price: 0,
        cost: 0,
        ship: true,
        delivered: 'Yes',
        condition: ''
      },
      extra || {}
    );
  }
  function newOrder(settings) {
    var d = settings.defaults;
    var now = new Date().toISOString();
    return {
      id: uid(),
      createdAt: now,
      updatedAt: now,
      cancelled: false,
      customer: { name: '', contact: '' },
      pic: { name: d.picName || '', phone: d.picPhone || '' },
      items: [newItem()],
      discountPct: parseNum(d.discountPct),
      ppnPct: parseNum(d.ppnPct),
      quote: { no: '', date: todayISO(), validDays: parseInt(d.quoteValidDays, 10) || 0, notes: d.quoteNotes || '' },
      invoice: { no: '', date: '', dueDays: parseInt(d.invoiceDueDays, 10) || 0 },
      do: { no: '', date: '', poNumber: '', driverName: '', policeNumber: '', driverContact: '', senderName: '', recipientName: '' },
      bast: { no: '', date: '', picName: '', picPhone: '', pihak1: '', pihak2: '' },
      kuitansi: { no: '', date: '', receivedFrom: '', forPayment: '', amount: '' },
      memo: ''
    };
  }
  function normalizeOrder(o, settings) {
    var base = newOrder(settings);
    base.items = [];
    var out = mergeDeep(base, clone(o) || {});
    out.items = (Array.isArray(o && o.items) ? o.items : []).map(function (it) {
      return newItem(it);
    });
    if (!out.items.length) out.items.push(newItem());
    return out;
  }
  function duplicateOrder(o, settings) {
    var n = newOrder(settings);
    n.customer = clone(o.customer);
    n.pic = clone(o.pic);
    n.items = (o.items || []).map(function (it) {
      var c = clone(it);
      c.id = uid();
      return newItem(c);
    });
    n.discountPct = o.discountPct;
    n.ppnPct = o.ppnPct;
    n.quote.notes = o.quote && o.quote.notes != null ? o.quote.notes : n.quote.notes;
    n.quote.validDays = o.quote ? o.quote.validDays : n.quote.validDays;
    n.invoice.dueDays = o.invoice ? o.invoice.dueDays : n.invoice.dueDays;
    return n;
  }
  function orderStatus(o) {
    if (o.cancelled) return 'cancelled';
    if (o.kuitansi && o.kuitansi.no) return 'paid';
    if (o.bast && o.bast.no) return 'bast';
    if (o.do && o.do.no) return 'do';
    if (o.invoice && o.invoice.no) return 'invoice';
    if (o.quote && o.quote.no) return 'quote';
    return 'draft';
  }
  function dueDate(o) {
    if (!o.invoice || !o.invoice.no) return '';
    return addDays(o.invoice.date || todayISO(), o.invoice.dueDays);
  }
  function isReceivable(o) {
    return !o.cancelled && o.invoice && o.invoice.no && !(o.kuitansi && o.kuitansi.no);
  }
  function overdueDays(o, today) {
    if (!isReceivable(o)) return 0;
    var due = dueDate(o);
    var d = diffDays(due, today || todayISO());
    return d > 0 ? d : 0;
  }
  function mainDate(o) {
    return (o.invoice && o.invoice.no && o.invoice.date) || (o.quote && o.quote.date) || String(o.createdAt || '').slice(0, 10);
  }
  function mainNo(o) {
    if (o.invoice && o.invoice.no) return o.invoice.no;
    if (o.quote && o.quote.no) return o.quote.no;
    return '';
  }
  function autoForPayment(o) {
    var items = activeItems(o);
    if (!items.length) return '';
    var parts = items.map(function (it) {
      var desc = String(it.desc || '').trim();
      if (desc === '-') desc = '';
      return [fmtQty(parseNum(it.qty)), it.unit, String(it.name || '').trim(), desc.replace(/\s+/g, ' ')]
        .filter(function (x) {
          return x !== '' && x != null;
        })
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    });
    if (parts.length <= 3) return parts.join('\n');
    var prefix = o.invoice && o.invoice.no ? 'Pembayaran Invoice No. ' + o.invoice.no + ': ' : '';
    return prefix + parts.join(', ');
  }
  function splitLines(s) {
    return String(s || '')
      .split(/\r?\n/)
      .map(function (x) {
        return x.trim();
      })
      .filter(function (x) {
        return x;
      });
  }

  // ---------- file ----------
  function safeFileName(s) {
    return String(s || '')
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
  }
  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1500);
  }
  function readFileAs(file, how) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () {
        resolve(r.result);
      };
      r.onerror = function () {
        reject(r.error);
      };
      if (how === 'text') r.readAsText(file);
      else if (how === 'dataurl') r.readAsDataURL(file);
      else r.readAsArrayBuffer(file);
    });
  }

  NAF.util = {
    MONTH_EN: MONTH_EN,
    MONTH_ID: MONTH_ID,
    uid: uid,
    clone: clone,
    esc: esc,
    getPath: getPath,
    setPath: setPath,
    debounce: debounce,
    mergeDeep: mergeDeep,
    setNumberStyle: setNumberStyle,
    parseMoney: parseMoney,
    parseNum: parseNum,
    fmtNum: fmtNum,
    fmtQty: fmtQty,
    fmtPct: fmtPct,
    fmtRp: fmtRp,
    toISO: toISO,
    todayISO: todayISO,
    parseISO: parseISO,
    addDays: addDays,
    diffDays: diffDays,
    fmtDate: fmtDate,
    fmtDateID: fmtDateID,
    fmtDateShort: fmtDateShort,
    yearOf: yearOf,
    roman: roman,
    parseIndoDate: parseIndoDate,
    terbilang: terbilang,
    titleCase: titleCase,
    rupiahWords: rupiahWords,
    lineTotal: lineTotal,
    isItemEmpty: isItemEmpty,
    activeItems: activeItems,
    calcTotals: calcTotals,
    formatDocNo: formatDocNo,
    seqFromNo: seqFromNo,
    nextSeq: nextSeq,
    previewNextNo: previewNextNo,
    newItem: newItem,
    newOrder: newOrder,
    normalizeOrder: normalizeOrder,
    duplicateOrder: duplicateOrder,
    orderStatus: orderStatus,
    dueDate: dueDate,
    isReceivable: isReceivable,
    overdueDays: overdueDays,
    mainDate: mainDate,
    mainNo: mainNo,
    autoForPayment: autoForPayment,
    splitLines: splitLines,
    safeFileName: safeFileName,
    downloadBlob: downloadBlob,
    readFileAs: readFileAs
  };
})();
