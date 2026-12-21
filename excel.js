/*
 * NAF Order — ekspor/impor Excel (.xlsx) memakai ExcelJS.
 * - exportOrder : 5 sheet (QUOTE, INVOICE, DO, BAST, KUITANSI) dengan format seperti file asli
 * - exportRekap : rekap semua order
 * - importLegacy: baca file Excel "PENAGIHAN" lama menjadi order
 */
(function () {
  'use strict';
  var NAF = (window.NAF = window.NAF || {});
  var loading = null;

  var FONT = 'Arial';
  var C_BRAND = 'FF843C0C';
  var C_TITLE = 'FF7F6000';
  var C_ZEBRA = 'FFD9D9D9';
  var C_WHITE = 'FFFFFFFF';
  var C_BLACK = 'FF000000';
  var C_GRAY = 'FFC0C0C0';
  var FMT_RP = '_-[$Rp-421]* #,##0_-;\\-[$Rp-421]* #,##0_-;_-[$Rp-421]* "-"??_-;_-@_-';
  var FMT_DATE = '[$-409]d-mmm-yyyy;@';
  var THIN = { style: 'thin', color: { argb: C_BLACK } };
  var MED = { style: 'medium', color: { argb: C_BLACK } };
  var EMU_PX = 9525;

  function load() {
    if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
    if (loading) return loading;
    loading = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = NAF.config.EXCELJS_URL;
      s.async = true;
      s.onload = function () {
        if (window.ExcelJS) resolve(window.ExcelJS);
        else reject(new Error('Pustaka Excel tidak termuat.'));
      };
      s.onerror = function () {
        loading = null;
        s.remove();
        reject(new Error('Gagal memuat pustaka Excel. Sambungkan internet sekali, setelah itu bisa dipakai offline.'));
      };
      document.head.appendChild(s);
    });
    return loading;
  }

  // ---------- bantuan gaya ----------
  function allBorders(side) {
    return { top: side, left: side, bottom: side, right: side };
  }
  function styleCell(c, st) {
    st = st || {};
    c.font = {
      name: st.font || FONT,
      size: st.size || 12,
      bold: !!st.bold,
      italic: !!st.italic,
      underline: st.underline || undefined,
      color: { argb: st.color || C_BLACK }
    };
    c.alignment = { horizontal: st.h || undefined, vertical: st.v || 'middle', wrapText: !!st.wrap };
    if (st.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: st.fill } };
    if (st.fmt) c.numFmt = st.fmt;
    if (st.border) c.border = st.border;
  }
  function put(ws, addr, value, st) {
    var c = ws.getCell(addr);
    if (value !== undefined) c.value = value;
    styleCell(c, st);
    return c;
  }
  /* gaya semua sel dalam range, isi nilai di sel kiri-atas, lalu gabungkan */
  function mput(ws, range, value, st) {
    var p = range.split(':');
    var a = ws.getCell(p[0]);
    var b = ws.getCell(p[1]);
    for (var r = a.row; r <= b.row; r++) {
      for (var col = a.col; col <= b.col; col++) styleCell(ws.getCell(r, col), st);
    }
    a.value = value;
    ws.mergeCells(range);
    return a;
  }
  function boxBorder(ws, r1, c1, r2, c2, side) {
    for (var r = r1; r <= r2; r++) {
      for (var c = c1; c <= c2; c++) {
        var cell = ws.getCell(r, c);
        var b = Object.assign({}, cell.border || {});
        if (r === r1) b.top = side;
        if (r === r2) b.bottom = side;
        if (c === c1) b.left = side;
        if (c === c2) b.right = side;
        cell.border = b;
      }
    }
  }
  function height(ws, r, h) {
    ws.getRow(r).height = h;
  }
  function xlDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return null;
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  }
  function pctFmt(p) {
    return Number.isInteger(p) ? '0%' : '0.00%';
  }
  function qtyFmt(q, unit) {
    var base = Number.isInteger(q) ? '#,##0' : '#,##0.###';
    var un = String(unit || '').replace(/["\\]/g, '').trim();
    return un ? base + ' "' + un + '"' : base;
  }
  function estLines(s, perLine) {
    return String(s || '')
      .split(/\n/)
      .reduce(function (n, line) {
        return n + Math.max(1, Math.ceil(line.length / perLine));
      }, 0);
  }
  function wrapWords(text, width) {
    var out = [];
    String(text || '')
      .split(/\n/)
      .forEach(function (para) {
        var line = '';
        para.split(/\s+/).forEach(function (w) {
          if (!w) return;
          if ((line + ' ' + w).trim().length > width && line) {
            out.push(line);
            line = w;
          } else {
            line = (line + ' ' + w).trim();
          }
        });
        out.push(line);
      });
    return out.filter(function (l, i, arr) {
      return l || i < arr.length - 1;
    });
  }
  function colPx(w) {
    return Math.round(w * 7 + 5);
  }

  /* ambil gambar kop (data URL png/jpeg) + ukurannya */
  async function letterheadImage(settings) {
    var src = settings.company.letterhead || NAF.config.DEFAULT_LETTERHEAD;
    var dataUrl = src;
    if (!/^data:/.test(src)) {
      var res = await fetch(src);
      if (!res.ok) throw new Error('Kop surat tidak ditemukan');
      var blob = await res.blob();
      dataUrl = await NAF.util.readFileAs(blob, 'dataurl');
    }
    var img = await new Promise(function (resolve, reject) {
      var im = new Image();
      im.onload = function () {
        resolve(im);
      };
      im.onerror = function () {
        reject(new Error('Kop surat tidak bisa dibaca'));
      };
      im.src = dataUrl;
    });
    var ext = /^data:image\/(png|jpe?g|gif)/i.exec(dataUrl);
    if (!ext) {
      var cv = document.createElement('canvas');
      cv.width = img.naturalWidth;
      cv.height = img.naturalHeight;
      var g = cv.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, cv.width, cv.height);
      g.drawImage(img, 0, 0);
      dataUrl = cv.toDataURL('image/png');
      ext = [null, 'png'];
    }
    return {
      dataUrl: dataUrl,
      extension: ext[1].toLowerCase() === 'jpg' ? 'jpeg' : ext[1].toLowerCase(),
      width: img.naturalWidth,
      height: img.naturalHeight
    };
  }

  /* letakkan gambar di tengah area kolom/baris tertentu */
  function placeImage(wb, ws, img, colWidths, rowHeightsPt, widthRatio) {
    if (!img) return;
    var id = wb.addImage({ base64: img.dataUrl, extension: img.extension });
    var colsPx = colWidths.map(colPx);
    var totalW = colsPx.reduce(function (a, b) {
      return a + b;
    }, 0);
    var rowsPx = rowHeightsPt.map(function (h) {
      return (h * 4) / 3;
    });
    var totalH = rowsPx.reduce(function (a, b) {
      return a + b;
    }, 0);
    var w = totalW * widthRatio;
    var h = (w * img.height) / img.width;
    if (h > totalH * 0.96) {
      h = totalH * 0.96;
      w = (h * img.width) / img.height;
    }
    var offX = (totalW - w) / 2;
    var offY = (totalH - h) / 2;
    var nc = 0;
    while (nc < colsPx.length - 1 && offX >= colsPx[nc]) {
      offX -= colsPx[nc];
      nc++;
    }
    var nr = 0;
    while (nr < rowsPx.length - 1 && offY >= rowsPx[nr]) {
      offY -= rowsPx[nr];
      nr++;
    }
    ws.addImage(id, {
      tl: { nativeCol: nc, nativeColOff: Math.round(offX * EMU_PX), nativeRow: nr, nativeRowOff: Math.round(offY * EMU_PX) },
      ext: { width: Math.round(w), height: Math.round(h) },
      editAs: 'oneCell'
    });
  }

  function printSetup(ws, lastRow, lastCol) {
    ws.pageSetup.paperSize = 9;
    ws.pageSetup.orientation = 'portrait';
    ws.pageSetup.fitToPage = true;
    ws.pageSetup.fitToWidth = 1;
    ws.pageSetup.fitToHeight = 0;
    ws.pageSetup.horizontalCentered = true;
    ws.pageSetup.margins = { left: 0.5, right: 0.5, top: 0.55, bottom: 0.55, header: 0.3, footer: 0.3 };
    ws.pageSetup.printArea = 'A1:' + lastCol + lastRow;
  }

  // ---------- sheet QUOTE / INVOICE / DO / BAST ----------
  var SHEET = { quote: '1 QUOTE', invoice: '2 INVOICE', do: '3 DO', bast: '4 BAST', kuitansi: '5 KUITANSI' };
  var TITLE = { quote: 'QUOTE', invoice: 'INVOICE', do: 'DELIVERY ORDER', bast: 'BERITA ACARA SERAH TERIMA' };

  function infoRows(type, ctx) {
    if (type === 'quote')
      return [
        ['DATE', xlDate(ctx.quote.date), 'CUSTOMER', ctx.customer],
        ['QUOTE NO', ctx.quote.no],
        ['VALID UNTIL', xlDate(ctx.quote.valid), 'CONTACT CUSTOMER', ctx.contact],
        ['PIC', ctx.picName],
        ['PIC CONTACT NO', ctx.picPhone]
      ];
    if (type === 'invoice')
      return [
        ['DATE', xlDate(ctx.invoice.date), 'CUSTOMER', ctx.customer],
        ['INVOICE NO', ctx.invoice.no, 'CONTACT CUSTOMER', ctx.contact],
        ['VALID UNTIL', xlDate(ctx.invoice.valid)],
        ['PIC', ctx.picName],
        ['PIC CONTACT NO', ctx.picPhone]
      ];
    if (type === 'do')
      return [
        ['DATE', xlDate(ctx.do.date), 'CUSTOMER', ctx.customer],
        ['DELIVERY ORDER NO', ctx.do.no, 'CONTACT CUSTOMER', ctx.contact],
        ['PIC', ctx.picName],
        ['PIC CONTACT NO', ctx.picPhone]
      ];
    return [
      ['TANGGAL', xlDate(ctx.bast.date), 'PELANGGAN', ctx.customer],
      ['NO BAST', ctx.bast.no, 'KONTAK PELANGGAN', ctx.contact],
      ['PIC', ctx.bast.picName],
      ['KONTAK PIC', ctx.bast.picPhone]
    ];
  }

  function footRow(ws, r, text, st, h) {
    mput(ws, 'A' + r + ':G' + r, text, Object.assign({ h: 'center' }, st || {}));
    height(ws, r, h || 15);
  }

  function buildGridSheet(wb, type, ctx, img) {
    var u = NAF.util;
    var T = ctx.texts;
    var ws = wb.addWorksheet(SHEET[type], { views: [{ showGridLines: false, zoomScale: 70 }] });
    var cols = type === 'bast' ? NAF.docs.COLS_BAST : NAF.docs.COLS;
    ws.columns = cols.map(function (w) {
      return { width: w };
    });
    var topRows = [30, 18, 18, 18, 82];
    topRows.forEach(function (h, i) {
      height(ws, i + 1, h);
    });
    placeImage(wb, ws, img, cols, topRows, 0.88);

    mput(ws, 'A6:G6', TITLE[type], { size: 20, bold: true, h: 'center', color: type === 'bast' ? C_BLACK : C_TITLE });
    height(ws, 6, 25);

    var r = 7;
    infoRows(type, ctx).forEach(function (row, i) {
      height(ws, r, i === 0 ? 30 : 20.5);
      put(ws, 'A' + r, row[0], { bold: true, h: 'left' });
      put(ws, 'B' + r, ':', { bold: true });
      put(ws, 'C' + r, row[1] == null ? '' : row[1], row[1] instanceof Date ? { bold: true, h: 'left', fmt: FMT_DATE } : { bold: true, h: 'left' });
      if (row[2]) {
        put(ws, 'E' + r, row[2], { bold: true, h: 'right' });
        put(ws, 'F' + r, ':', { bold: true, h: 'center' });
        put(ws, 'G' + r, row[3] || '', { bold: true, h: 'left', wrap: true });
      }
      r++;
    });
    height(ws, r, 12);
    r++;
    var introText = { quote: T.quoteIntro, invoice: T.invoiceIntro, do: T.doIntro, bast: T.bastIntro }[type];
    put(ws, 'A' + r, introText, { bold: true });
    height(ws, r, 20.5);
    r++;

    // header tabel
    var heads = NAF.docs.HEADS[type];
    var hst = { bold: true, h: 'center', color: C_WHITE, fill: C_BRAND, border: allBorders(THIN) };
    height(ws, r, 41.5);
    put(ws, 'A' + r, heads[0], hst);
    mput(ws, 'B' + r + ':C' + r, heads[1], hst);
    put(ws, 'D' + r, heads[2], hst);
    mput(ws, 'E' + r + ':F' + r, heads[3], hst);
    put(ws, 'G' + r, heads[4], hst);
    r++;

    // baris barang
    var priced = type === 'quote' || type === 'invoice';
    var list = priced ? ctx.items : ctx.shipItems;
    var first = r;
    list.forEach(function (it, i) {
      var base = { h: 'center', wrap: true, fill: i % 2 === 0 ? C_ZEBRA : C_WHITE, border: allBorders(THIN) };
      var lines = Math.max(estLines(it.name, 22), estLines(it.desc, 28), 1);
      height(ws, r, Math.max(44.5, lines * 16 + 14));
      put(ws, 'A' + r, it.name || '', base);
      mput(ws, 'B' + r + ':C' + r, it.desc || '', Object.assign({}, base, { bold: type === 'quote' }));
      var q = u.parseNum(it.qty);
      put(ws, 'D' + r, q, Object.assign({}, base, { fmt: qtyFmt(q, it.unit) }));
      if (priced) {
        mput(ws, 'E' + r + ':F' + r, u.parseMoney(it.price), Object.assign({}, base, { h: undefined, wrap: false, fmt: FMT_RP }));
        put(ws, 'G' + r, { formula: 'ROUND(D' + r + '*E' + r + ',0)', result: u.lineTotal(it) }, Object.assign({}, base, { h: undefined, wrap: false, fmt: FMT_RP }));
      } else {
        mput(ws, 'E' + r + ':F' + r, it.delivered || '', base);
        put(ws, 'G' + r, type === 'bast' ? it.condition || '' : '', base);
      }
      r++;
    });
    if (!list.length) {
      var eb = { border: allBorders(THIN) };
      height(ws, r, 44.5);
      put(ws, 'A' + r, '', eb);
      mput(ws, 'B' + r + ':C' + r, '', eb);
      put(ws, 'D' + r, '', eb);
      mput(ws, 'E' + r + ':F' + r, '', eb);
      put(ws, 'G' + r, '', eb);
      r++;
    }
    var last = r - 1;
    var t = ctx.totals;
    var bold12 = { bold: true };
    var pctCell = function (p) {
      return { bold: true, h: 'right', fmt: pctFmt(p) };
    };

    if (type === 'quote' || type === 'invoice') {
      if (type === 'invoice') {
        height(ws, r, 12);
        r++;
      }
      var s = r;
      height(ws, s, 24);
      put(ws, 'A' + s, 'NOTE:', bold12);
      put(ws, 'E' + s, 'SUBTOTAL', bold12);
      put(ws, 'F' + s, ':', bold12);
      put(ws, 'G' + s, { formula: list.length ? 'SUM(G' + first + ':G' + last + ')' : '0', result: t.subtotal }, { bold: true, fmt: FMT_RP });
      put(ws, 'E' + (s + 1), 'DISCOUNT', bold12);
      put(ws, 'F' + (s + 1), ':', bold12);
      put(ws, 'G' + (s + 1), t.discPct / 100, pctCell(t.discPct));
      put(ws, 'E' + (s + 2), 'PPN', bold12);
      put(ws, 'F' + (s + 2), ':', bold12);
      put(ws, 'G' + (s + 2), t.ppnPct / 100, pctCell(t.ppnPct));
      put(ws, 'E' + (s + 3), 'TOTAL', bold12);
      put(ws, 'F' + (s + 3), ':', bold12);
      var G = function (k) {
        return 'G' + (s + k);
      };
      var disc = 'ROUND(' + G(0) + '*' + G(1) + ',0)';
      put(ws, G(3), { formula: G(0) + '-' + disc + '+ROUND((' + G(0) + '-' + disc + ')*' + G(2) + ',0)', result: t.total }, { bold: true, fmt: FMT_RP });

      if (type === 'quote') {
        var notes = ctx.quote.notes.slice();
        var nRows = Math.max(4, notes.length);
        for (var i = 0; i < nRows; i++) {
          var rr = s + 1 + i;
          var note = notes[i] || '';
          if (i > 2) height(ws, rr, Math.max(24, estLines(note, 60) * 15 + 6));
          else height(ws, rr, Math.max(24, estLines(note, 60) * 15 + 6));
          mput(ws, 'A' + rr + ':C' + rr, note, { h: 'left', wrap: true });
        }
        boxBorder(ws, s + 1, 1, s + nRows, 3, MED);
        r = s + nRows + 1;
      } else {
        var c = ctx.company;
        height(ws, s + 1, 33);
        height(ws, s + 2, 35);
        height(ws, s + 3, 21);
        mput(ws, 'A' + (s + 1) + ':C' + (s + 1), 'Payment should be transferred to the account of ' + c.bankHolder + '.', { bold: true, h: 'center', wrap: true });
        mput(ws, 'A' + (s + 2) + ':C' + (s + 2), (String(c.bankName || '') + ' ' + String(c.bankAccount || '')).trim(), { bold: true, size: 14, h: 'center', wrap: true });
        mput(ws, 'A' + (s + 3) + ':C' + (s + 3), '', {});
        boxBorder(ws, s + 1, 1, s + 3, 3, MED);
        put(ws, 'D' + (s + 2), c.directorName, { h: 'center' });
        put(ws, 'D' + (s + 3), c.directorTitle, { bold: true, h: 'center' });
        r = s + 4;
      }
    } else if (type === 'do') {
      var d = ctx.do;
      var s2 = r;
      height(ws, s2, 24);
      put(ws, 'A' + s2, 'INFORMATION:', bold12);
      mput(ws, 'E' + s2 + ':G' + s2, 'Kindly sign and affix the company stamp.', { font: 'Calibri', size: 11, h: 'center' });
      var infoLines = [
        ['PO NUMBER : ', d.poNumber],
        ['DRIVER NAME : ', d.driverName],
        ['POLICE NUMBER : ', d.policeNumber],
        ['DRIVER CONTACT : ', d.driverContact]
      ];
      var hs = [33, 33, 24, 36.5];
      infoLines.forEach(function (l, k) {
        height(ws, s2 + 1 + k, hs[k]);
        mput(ws, 'A' + (s2 + 1 + k) + ':C' + (s2 + 1 + k), l[0] + (l[1] || ''), { bold: true, h: 'left', wrap: true });
      });
      boxBorder(ws, s2 + 1, 1, s2 + 4, 3, MED);
      mput(ws, 'E' + (s2 + 1) + ':F' + (s2 + 1), 'SENDER', { bold: true, h: 'center' });
      put(ws, 'G' + (s2 + 1), 'RECIPIENT', { bold: true, h: 'center' });
      mput(ws, 'E' + (s2 + 4) + ':F' + (s2 + 4), '…....................................', { bold: true, h: 'center' });
      put(ws, 'G' + (s2 + 4), '….........................................................', { bold: true, size: 10, h: 'center' });
      r = s2 + 5;
      if (d.senderName || d.recipientName) {
        height(ws, r, 18);
        if (d.senderName) mput(ws, 'E' + r + ':F' + r, '( ' + d.senderName + ' )', { bold: true, h: 'center' });
        if (d.recipientName) put(ws, 'G' + r, '( ' + d.recipientName + ' )', { bold: true, h: 'center' });
        r++;
      }
    } else {
      var b = ctx.bast;
      var s3 = r;
      height(ws, s3, 24);
      height(ws, s3 + 1, 33);
      mput(ws, 'A' + (s3 + 1) + ':C' + (s3 + 1), 'PIHAK I', { bold: true, h: 'center' });
      mput(ws, 'E' + (s3 + 1) + ':G' + (s3 + 1), 'PIHAK II', { bold: true, h: 'center' });
      height(ws, s3 + 2, 33);
      put(ws, 'E' + (s3 + 2), 'Materai 10.000', { size: 8, h: 'right' });
      height(ws, s3 + 3, 24);
      height(ws, s3 + 4, 36.5);
      mput(ws, 'A' + (s3 + 4) + ':C' + (s3 + 4), '…...........................................................', { bold: true, h: 'center' });
      mput(ws, 'E' + (s3 + 4) + ':G' + (s3 + 4), '…...........................................................', { bold: true, h: 'center' });
      r = s3 + 5;
      if (b.pihak1 || b.pihak2) {
        height(ws, r, 18);
        if (b.pihak1) mput(ws, 'A' + r + ':C' + r, '( ' + b.pihak1 + ' )', { bold: true, h: 'center' });
        if (b.pihak2) mput(ws, 'E' + r + ':G' + r, '( ' + b.pihak2 + ' )', { bold: true, h: 'center' });
        r++;
      }
    }

    // penutup
    var phone = ctx.company.phone;
    var small = { size: 10 };
    if (type === 'quote') {
      height(ws, r, 18);
      r++;
      u.splitLines(T.quoteFooter).forEach(function (l) {
        footRow(ws, r++, l, small, 13);
      });
      height(ws, r, 12);
      r++;
      if (T.quoteAgree) footRow(ws, r++, T.quoteAgree, small, 13);
      height(ws, r, 12);
      r++;
      put(ws, 'G' + r, 'Customer Signature:', { size: 10 });
      height(ws, r, 19.5);
      r++;
      height(ws, r, 34);
      r++;
      footRow(ws, r++, T.thanksEn, { bold: true }, 24);
      height(ws, r, 8);
      r++;
      footRow(ws, r++, 'If you have any questions regarding this quotation, please feel free to contact us at ' + phone + '.', small, 13);
      height(ws, r, 8);
      r++;
    } else {
      height(ws, r, 18);
      r++;
      var thanks = type === 'bast' ? T.thanksId : T.thanksEn;
      var contact =
        type === 'bast'
          ? 'Jika Anda memiliki pertanyaan terkait BAST ini, silakan menghubungi kami di ' + phone + '.'
          : 'If you have any questions regarding this ' + (type === 'do' ? 'delivery order' : 'invoice') + ', please feel free to contact us at ' + phone + '.';
      footRow(ws, r++, thanks, { bold: true }, 24);
      height(ws, r, 8);
      r++;
      footRow(ws, r++, contact, small, 13);
      height(ws, r, 8);
      r++;
    }
    if (ctx.company.email) footRow(ws, r++, 'E-mail: ' + ctx.company.email, { size: 10, bold: true }, 13);
    printSetup(ws, r - 1, 'G');
    return ws;
  }

  // ---------- sheet KUITANSI ----------
  function buildKuitansiSheet(wb, ctx, img) {
    var u = NAF.util;
    var k = ctx.kuitansi;
    var c = ctx.company;
    var ws = wb.addWorksheet(SHEET.kuitansi, { views: [{ showGridLines: false, zoomScale: 70 }] });
    // lebar total ~137 karakter: saat dicetak "fit to width" skalanya ~70%, setara cetakan file asli
    var cols = [2.7, 24, 2.5, 18, 18, 18, 18, 18, 18];
    ws.columns = cols.map(function (w) {
      return { width: w };
    });
    var topRows = [18, 18, 18, 18, 18];
    topRows.forEach(function (h, i) {
      height(ws, i + 1, h);
    });
    placeImage(wb, ws, img, cols, topRows, 0.55);
    height(ws, 6, 10);

    var L = { size: 14 };
    height(ws, 7, 32);
    put(ws, 'B7', 'NO.', { size: 14, h: 'left', v: 'bottom' });
    mput(ws, 'C7:D7', k.no || '', { size: 20, bold: true, underline: true, h: 'left', v: 'bottom' });
    mput(ws, 'E7:I7', 'KUITANSI', { size: 20, bold: true, underline: true, h: 'center', v: 'bottom', color: C_BRAND });
    height(ws, 8, 10);

    height(ws, 9, 26);
    put(ws, 'B9', 'Telah terima dari', L);
    put(ws, 'C9', ':', Object.assign({ h: 'center' }, L));
    mput(ws, 'D9:I9', k.receivedFrom || '', { size: 14, bold: true, h: 'left', wrap: true, border: { bottom: THIN } });
    height(ws, 10, 8);

    height(ws, 11, 22);
    height(ws, 12, 22);
    mput(ws, 'B11:B12', 'Uang sejumlah', Object.assign({ v: 'middle' }, L));
    mput(ws, 'C11:C12', ':', Object.assign({ h: 'center', v: 'middle' }, L));
    mput(ws, 'D11:I12', u.rupiahWords(k.amount), { size: 14, bold: true, h: 'left', v: 'middle', wrap: true, fill: C_GRAY, border: { bottom: THIN } });
    height(ws, 13, 8);

    var text = k.lines.join('\n');
    var firstLines = wrapWords(text, 999);
    var lines = [];
    firstLines.forEach(function (l) {
      lines = lines.concat(wrapWords(l, lines.length === 0 ? 88 : 112));
    });
    while (lines.length < 3) lines.push('');
    var r = 14;
    put(ws, 'B' + r, 'Untuk pembayaran', L);
    put(ws, 'C' + r, ':', Object.assign({ h: 'center' }, L));
    lines.forEach(function (line, i) {
      height(ws, r, 24);
      if (i === 0) mput(ws, 'D' + r + ':I' + r, line, { size: 12, h: 'left', border: { bottom: THIN } });
      else mput(ws, 'B' + r + ':I' + r, line, { size: 12, h: 'left', border: { bottom: THIN } });
      r++;
    });
    height(ws, r, 18);
    r++;
    var G = { font: 'Georgia', size: 14, h: 'center' };
    height(ws, r, 24);
    mput(ws, 'G' + r + ':I' + r, c.city + ', ' + u.fmtDateID(k.date), G);
    r++;
    height(ws, r, 14);
    r++;
    height(ws, r, 30);
    put(ws, 'B' + r, 'Rp', { font: 'Georgia', size: 20, bold: true, h: 'left' });
    mput(ws, 'C' + r + ':E' + r, k.amount, { font: 'Georgia', size: 20, bold: true, h: 'left', fmt: '#,##0' });
    put(ws, 'F' + r, 'materai Rp 10.000', { font: 'Georgia', size: 8, h: 'center' });
    r++;
    height(ws, r, 14);
    r++;
    height(ws, r, 22);
    mput(ws, 'G' + r + ':I' + r, '(   ' + c.directorName + '   )', G);
    r++;
    height(ws, r, 22);
    mput(ws, 'G' + r + ':I' + r, u.titleCase(c.directorTitle), G);
    printSetup(ws, r + 1, 'I');
    return ws;
  }

  // ---------- API ekspor ----------
  async function exportOrder(order, settings, types) {
    var ExcelJS = await load();
    var ctx = NAF.docs.buildCtx(order, settings);
    var img = null;
    try {
      img = await letterheadImage(settings);
    } catch (e) {
      console.warn('[NAF] kop surat tidak dimasukkan ke Excel:', e);
    }
    var wb = new ExcelJS.Workbook();
    wb.creator = settings.company.name || 'NAF Order';
    wb.created = new Date();
    wb.calcProperties.fullCalcOnLoad = true;
    (types || ['quote', 'invoice', 'do', 'bast', 'kuitansi']).forEach(function (t) {
      if (t === 'kuitansi') buildKuitansiSheet(wb, ctx, img);
      else buildGridSheet(wb, t, ctx, img);
    });
    var buf = await wb.xlsx.writeBuffer();
    return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  async function exportRekap(orders, settings) {
    var ExcelJS = await load();
    var u = NAF.util;
    var wb = new ExcelJS.Workbook();
    wb.creator = settings.company.name || 'NAF Order';
    wb.created = new Date();
    var ws = wb.addWorksheet('Rekap Order', { views: [{ state: 'frozen', ySplit: 1, showGridLines: true }] });
    var defs = [
      ['No', 6], ['Tgl Quote', 13], ['No Quote', 22], ['Tgl Invoice', 13], ['No Invoice', 22], ['Jatuh Tempo', 13],
      ['Pelanggan', 34], ['Kontak', 18], ['Subtotal', 16], ['Diskon', 14], ['PPN', 14], ['Total', 17], ['Status', 12],
      ['No DO', 20], ['No BAST', 22], ['No Kuitansi', 12], ['Tgl Kuitansi', 13], ['Diterima', 17], ['Modal', 16], ['Laba', 16]
    ];
    ws.columns = defs.map(function (d) {
      return { header: d[0], width: d[1] };
    });
    var STATUS = NAF.config.STATUS;
    orders.forEach(function (o, i) {
      var t = u.calcTotals(o);
      var st = u.orderStatus(o);
      var paid = o.kuitansi && o.kuitansi.no ? (o.kuitansi.amount !== '' && o.kuitansi.amount != null ? u.parseMoney(o.kuitansi.amount) : t.total) : null;
      ws.addRow([
        i + 1,
        o.quote && o.quote.no ? xlDate(o.quote.date) : null,
        (o.quote && o.quote.no) || '',
        o.invoice && o.invoice.no ? xlDate(o.invoice.date) : null,
        (o.invoice && o.invoice.no) || '',
        o.invoice && o.invoice.no ? xlDate(u.dueDate(o)) : null,
        o.customer.name || '',
        o.customer.contact || '',
        t.subtotal,
        t.discount,
        t.ppn,
        t.total,
        STATUS[st] ? STATUS[st].label : st,
        (o.do && o.do.no) || '',
        (o.bast && o.bast.no) || '',
        (o.kuitansi && o.kuitansi.no) || '',
        o.kuitansi && o.kuitansi.no ? xlDate(o.kuitansi.date) : null,
        paid,
        t.hasCost ? t.cost : null,
        t.hasCost ? t.profit : null
      ]);
    });
    var n = orders.length;
    var head = ws.getRow(1);
    head.height = 22;
    head.eachCell(function (cell) {
      styleCell(cell, { bold: true, color: C_WHITE, fill: C_BRAND, h: 'center', size: 11, border: allBorders(THIN) });
    });
    for (var r = 2; r <= n + 1; r++) {
      ws.getRow(r).eachCell({ includeEmpty: true }, function (cell, col) {
        cell.font = { name: FONT, size: 10 };
        cell.border = allBorders({ style: 'thin', color: { argb: 'FFBFBFBF' } });
        cell.alignment = { vertical: 'middle' };
        if ([2, 4, 6, 17].indexOf(col) >= 0) cell.numFmt = 'dd/mm/yyyy';
        if ([9, 10, 11, 12, 18, 19, 20].indexOf(col) >= 0) cell.numFmt = '#,##0';
      });
    }
    var tr = n + 2;
    ws.getCell('G' + tr).value = 'TOTAL';
    ['I', 'J', 'K', 'L', 'R', 'S', 'T'].forEach(function (col) {
      ws.getCell(col + tr).value = n ? { formula: 'SUM(' + col + '2:' + col + (n + 1) + ')' } : 0;
      ws.getCell(col + tr).numFmt = '#,##0';
    });
    ws.getRow(tr).eachCell({ includeEmpty: false }, function (cell) {
      cell.font = { name: FONT, size: 10, bold: true };
    });
    ws.autoFilter = { from: 'A1', to: 'T1' };
    var buf = await wb.xlsx.writeBuffer();
    return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  // ---------- impor file Excel lama ----------
  function cellVal(ws, r, c) {
    if (!ws) return '';
    var v = ws.getCell(r, c).value;
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      if (v.richText)
        v = v.richText
          .map(function (x) {
            return x.text;
          })
          .join('');
      else if ('result' in v) v = v.result;
      else if ('text' in v) v = v.text;
      else if ('formula' in v || 'sharedFormula' in v) v = '';
      else if (v.error) v = '';
    }
    if (v && typeof v === 'object' && !(v instanceof Date)) v = '';
    return v == null ? '' : v;
  }
  function A(addr) {
    var m = /^([A-Z]+)(\d+)$/.exec(addr);
    var col = 0;
    for (var i = 0; i < m[1].length; i++) col = col * 26 + (m[1].charCodeAt(i) - 64);
    return [parseInt(m[2], 10), col];
  }
  function v(ws, addr) {
    var p = A(addr);
    return cellVal(ws, p[0], p[1]);
  }
  function s(ws, addr) {
    var x = v(ws, addr);
    if (x instanceof Date) return '';
    return String(x).trim();
  }
  function pad2(n) {
    return String(n).padStart(2, '0');
  }
  function toISODateVal(x) {
    if (x instanceof Date) return x.getUTCFullYear() + '-' + pad2(x.getUTCMonth() + 1) + '-' + pad2(x.getUTCDate());
    if (typeof x === 'number' && x > 20000 && x < 90000) return toISODateVal(new Date(Math.round((x - 25569) * 86400000)));
    if (typeof x === 'string') return NAF.util.parseIndoDate(x);
    return '';
  }
  function d(ws, addr) {
    return toISODateVal(v(ws, addr));
  }
  function findCell(ws, re, r1, r2, c1, c2) {
    if (!ws) return null;
    for (var r = r1; r <= r2; r++) {
      for (var c = c1 || 1; c <= (c2 || 80); c++) {
        var x = cellVal(ws, r, c);
        if (typeof x === 'string' && re.test(x.trim())) return { r: r, c: c, text: x.trim() };
      }
    }
    return null;
  }
  function isFiller(x) {
    // garis titik-titik / garis bawah untuk diisi tangan
    return typeof x === 'string' && /^[\s.…_:\-–]*$/.test(x);
  }
  function rightValue(ws, r, c, label, maxC) {
    for (var cc = c + 1; cc <= (maxC || 90); cc++) {
      var x = cellVal(ws, r, cc);
      if (x === '' || x == null) continue;
      if (typeof x === 'string' && (isFiller(x) || x.trim() === label)) continue;
      return x;
    }
    return '';
  }
  function afterColon(text) {
    var i = String(text || '').indexOf(':');
    return i >= 0 ? String(text).slice(i + 1).trim() : '';
  }

  async function importLegacy(file, settings) {
    var ExcelJS = await load();
    var u = NAF.util;
    var buf = await u.readFileAs(file, 'buffer');
    var wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    var find = function (re) {
      return wb.worksheets.find(function (w) {
        return re.test(w.name);
      });
    };
    var wq = find(/quot/i);
    var wi = find(/invoice/i);
    var wd = find(/(^|\s|\d)do\b|delivery/i);
    var wbst = find(/bast/i);
    var wk = find(/kuitansi|kwitansi/i);
    var src = wq || wi;
    if (!src) throw new Error('Format tidak dikenali: sheet QUOTE / INVOICE tidak ditemukan.');

    var o = u.newOrder(settings);
    o.items = [];
    o.customer.name = s(src, 'G7');
    o.customer.contact = s(src, wq ? 'G9' : 'G8') || s(src, 'G8') || s(src, 'G9');
    o.pic.name = s(src, 'C10') || o.pic.name;
    o.pic.phone = s(src, 'C11') || o.pic.phone;

    // barang
    var hdr = findCell(src, /^item$/i, 8, 40, 1, 1);
    var start = hdr ? hdr.r + 1 : 15;
    var blank = 0;
    var endRow = start;
    for (var r = start; r < start + 300; r++) {
      var a = s(src, 'A' + r);
      var eTxt = s(src, 'E' + r).toUpperCase();
      if (/^(note|information)/i.test(a) || /SUBTOTAL/.test(eTxt)) {
        endRow = r;
        break;
      }
      var desc = s(src, 'B' + r) || s(src, 'C' + r);
      var qty = v(src, 'D' + r);
      var price = v(src, 'E' + r);
      if (!a && !desc && (qty === '' || qty == null) && (price === '' || price == null)) {
        blank++;
        if (blank >= 3) {
          endRow = r;
          break;
        }
        continue;
      }
      blank = 0;
      o.items.push(u.newItem({ name: a, desc: desc, qty: u.parseNum(qty) || 0, price: u.parseMoney(price) }));
      endRow = r + 1;
    }
    if (!o.items.length) o.items.push(u.newItem());

    // diskon / ppn / catatan
    for (var r2 = endRow; r2 < endRow + 30; r2++) {
      var lab = s(src, 'E' + r2).toUpperCase();
      var gv = v(src, 'G' + r2);
      var pct = typeof gv === 'number' ? (gv <= 1 ? gv * 100 : gv) : null;
      if (lab === 'DISCOUNT' && pct != null) o.discountPct = Math.round(pct * 100) / 100;
      if (lab === 'PPN' && pct != null) o.ppnPct = Math.round(pct * 100) / 100;
    }
    if (wq) {
      var noteCell = findCell(wq, /^note:?$/i, endRow, endRow + 10, 1, 1);
      if (noteCell) {
        var notes = [];
        for (var r3 = noteCell.r + 1; r3 <= noteCell.r + 6; r3++) {
          var t = s(wq, 'A' + r3);
          if (!t) break;
          notes.push(t);
        }
        if (notes.length) o.quote.notes = notes.join('\n');
      }
      o.quote.no = s(wq, 'C8');
      o.quote.date = d(wq, 'C7') || o.quote.date;
      var qValid = d(wq, 'C9');
      if (qValid && o.quote.date) o.quote.validDays = Math.max(0, u.diffDays(o.quote.date, qValid));
    } else {
      o.quote.no = '';
    }
    if (wi) {
      o.invoice.no = s(wi, 'C8');
      o.invoice.date = d(wi, 'C7');
      var iValid = d(wi, 'C9');
      if (iValid && o.invoice.date) o.invoice.dueDays = Math.max(0, u.diffDays(o.invoice.date, iValid));
    }
    if (wd) {
      o.do.no = s(wd, 'C8');
      o.do.date = d(wd, 'C7');
      [
        ['poNumber', /^PO NUMBER/i],
        ['driverName', /^DRIVER NAME/i],
        ['policeNumber', /^POLICE NUMBER/i],
        ['driverContact', /^DRIVER CONTACT/i]
      ].forEach(function (p) {
        var fc = findCell(wd, p[1], 10, 60, 1, 1);
        // nilai ditulis setelah titik dua di sel label, atau di kolom B–D (kolom E–G = tanda tangan)
        if (!fc) return;
        var val = afterColon(fc.text);
        if (isFiller(val)) val = '';
        o.do[p[0]] = val || String(rightValue(wd, fc.r, fc.c, fc.text, 4) || '').trim();
      });
    }
    if (wbst) {
      o.bast.no = s(wbst, 'C8');
      o.bast.date = d(wbst, 'C7');
      var bp = s(wbst, 'C9');
      if (bp && bp !== o.pic.name) o.bast.picName = bp;
      var bph = s(wbst, 'C10');
      if (bph && bph !== o.pic.phone) o.bast.picPhone = bph;
    }
    if (wk) {
      var noC = findCell(wk, /^no\.?$/i, 1, 15);
      if (noC) o.kuitansi.no = String(rightValue(wk, noC.r, noC.c, noC.text) || '').trim();
      var fromC = findCell(wk, /^telah terima dari/i, 1, 30);
      if (fromC) {
        var from = String(rightValue(wk, fromC.r, fromC.c, fromC.text) || '').trim();
        if (from && from !== o.customer.name) o.kuitansi.receivedFrom = from;
      }
      var payC = findCell(wk, /^untuk pembayaran/i, 1, 40);
      if (payC) {
        var lines = [];
        var first = String(rightValue(wk, payC.r, payC.c, payC.text) || '').trim();
        if (first) lines.push(first);
        for (var r4 = payC.r + 1; r4 <= payC.r + 4; r4++) {
          var lt = String(cellVal(wk, r4, payC.c) || '').trim();
          if (lt) lines.push(lt);
        }
        if (lines.length) o.kuitansi.forPayment = lines.join('\n');
      }
      var dateC = findCell(wk, /\d{1,2}\s+[A-Za-z]+\s+\d{4}/, 10, 40);
      if (dateC) o.kuitansi.date = u.parseIndoDate(dateC.text);
      var rpC = findCell(wk, /^rp\.?$/i, 10, 40);
      if (rpC) {
        var amt = rightValue(wk, rpC.r, rpC.c, rpC.text);
        if (typeof amt === 'number' && Math.round(amt) !== u.calcTotals(o).total) o.kuitansi.amount = Math.round(amt);
      }
      if (!o.kuitansi.no) {
        o.kuitansi.date = '';
      }
    }
    o.memo = 'Diimpor dari file: ' + file.name;
    return o;
  }

  NAF.excel = {
    load: load,
    exportOrder: exportOrder,
    exportRekap: exportRekap,
    importLegacy: importLegacy
  };
})();
