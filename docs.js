/*
 * NAF Order — tampilan dokumen (HTML siap cetak; ukuran kertas & skala diatur app.js).
 * Tata letak meniru sheet Excel asli: 7 kolom A..G dengan lebar yang sama,
 * kecuali tabel barang (kolom nama barang dilebarkan, harga & total 1 baris).
 */
(function () {
  'use strict';
  var NAF = (window.NAF = window.NAF || {});

  // Lebar kolom A..G pada Excel asli (satuan karakter Excel)
  var COLS = [25.82, 1.63, 30.27, 27.27, 21.73, 2.73, 40.18];
  var COLS_BAST = [28.09, 1.63, 32.27, 27.27, 21.73, 2.73, 40.18];

  // Tabel barang (persen): Item, Description, Qty, Price, Line Total.
  // Kolom nama barang paling lebar (boleh turun baris); harga & total selalu 1 baris.
  var ITEM_COLS = [26, 22, 12, 19, 21];
  // Ringkasan Quote/Invoice: label & angka sejajar kolom Price & Line Total di atasnya;
  // kolom D cukup untuk nama direktur (invoice) dalam 1 baris.
  var SUM_COLS = [24, 1, 13, 22, 17.2, 1.8, 21];

  var HEADS = {
    quote: ['Item', 'Description', 'Qty', 'Price', 'Line Total'],
    invoice: ['Item', 'Description', 'Qty', 'Price', 'Line Total'],
    do: ['Item', 'Description', 'Qty', 'Goods delivered?', 'Please Check'],
    bast: ['Item', 'Deskripsi', 'Qty', 'Barang terkirim?', 'Kondisi barang?']
  };

  function U() {
    return NAF.util;
  }
  function e(s) {
    return NAF.util.esc(s);
  }
  function colgroup(cols) {
    var sum = cols.reduce(function (a, b) {
      return a + b;
    }, 0);
    return (
      '<colgroup>' +
      cols
        .map(function (c) {
          return '<col style="width:' + ((c / sum) * 100).toFixed(3) + '%">';
        })
        .join('') +
      '</colgroup>'
    );
  }

  /* Semua nilai turunan untuk satu order (dipakai juga oleh ekspor Excel). */
  function buildCtx(order, settings) {
    var u = U();
    var today = u.todayISO();
    var q = order.quote || {};
    var inv = order.invoice || {};
    var dlv = order.do || {};
    var b = order.bast || {};
    var k = order.kuitansi || {};
    var totals = u.calcTotals(order);
    var items = u.activeItems(order);
    var quoteDate = q.date || today;
    var invDate = inv.date || today;
    var doDate = dlv.date || inv.date || today;
    var bastDate = b.date || dlv.date || inv.date || today;
    var kwAmount = k.amount !== '' && k.amount != null ? u.parseMoney(k.amount) : totals.total;
    return {
      order: order,
      settings: settings,
      company: settings.company,
      texts: settings.texts,
      totals: totals,
      items: items,
      shipItems: items.filter(function (it) {
        return it.ship !== false;
      }),
      customer: (order.customer && order.customer.name) || '',
      contact: (order.customer && order.customer.contact) || '',
      picName: (order.pic && order.pic.name) || '',
      picPhone: (order.pic && order.pic.phone) || '',
      quote: {
        no: q.no || '',
        date: quoteDate,
        valid: u.addDays(quoteDate, q.validDays),
        notes: u.splitLines(q.notes)
      },
      invoice: { no: inv.no || '', date: invDate, valid: u.addDays(invDate, inv.dueDays) },
      do: {
        no: dlv.no || '',
        date: doDate,
        poNumber: dlv.poNumber || '',
        driverName: dlv.driverName || '',
        policeNumber: dlv.policeNumber || '',
        driverContact: dlv.driverContact || '',
        senderName: dlv.senderName || '',
        recipientName: dlv.recipientName || ''
      },
      bast: {
        no: b.no || '',
        date: bastDate,
        picName: b.picName || (order.pic && order.pic.name) || '',
        picPhone: b.picPhone || (order.pic && order.pic.phone) || '',
        pihak1: b.pihak1 || '',
        pihak2: b.pihak2 || ''
      },
      kuitansi: {
        no: k.no || '',
        date: k.date || today,
        receivedFrom: k.receivedFrom || (order.customer && order.customer.name) || '',
        amount: kwAmount,
        lines: u.splitLines(k.forPayment || u.autoForPayment(order))
      }
    };
  }

  // ---------- potongan tampilan ----------
  function page(cls, inner) {
    return '<div class="doc-page ' + cls + '">' + inner + '</div>';
  }
  function letterhead(ctx, cls) {
    var src = ctx.company.letterhead || NAF.config.DEFAULT_LETTERHEAD;
    return '<div class="d-kop' + (cls ? ' ' + cls : '') + '"><img src="' + e(src) + '" alt=""></div>';
  }
  function title(text, cls) {
    return '<div class="d-title' + (cls ? ' ' + cls : '') + '">' + e(text) + '</div>';
  }
  function info(cols, rows) {
    var body = rows
      .map(function (r) {
        return (
          '<tr>' +
          '<th class="i-l">' + e(r[0] || '') + '</th>' +
          '<td class="i-c">' + (r[0] ? ':' : '') + '</td>' +
          '<td class="i-v" colspan="2">' + e(r[1] || '') + '</td>' +
          '<th class="i-rl"><div>' + e(r[2] || '') + '</div></th>' +
          '<td class="i-c">' + (r[2] ? ':' : '') + '</td>' +
          '<td class="i-rv">' + e(r[3] || '') + '</td>' +
          '</tr>'
        );
      })
      .join('');
    return '<table class="d-info">' + colgroup(cols) + '<tbody>' + body + '</tbody></table>';
  }
  function intro(text) {
    return '<div class="d-intro">' + e(text) + '</div>';
  }
  function money(n) {
    return '<span class="m"><span>Rp</span><span>' + e(U().fmtNum(n)) + '</span></span>';
  }
  function items(type, ctx) {
    var u = U();
    var isMoney = type === 'quote' || type === 'invoice';
    var list = type === 'do' || type === 'bast' ? ctx.shipItems : ctx.items;
    var rows = list.map(function (it, i) {
      var qty = u.fmtQty(u.parseNum(it.qty)) + (it.unit ? ' ' + it.unit : '');
      var c4;
      var c5;
      var c4cls = 'ctr';
      var c5cls = 'ctr';
      if (isMoney) {
        c4 = money(u.parseMoney(it.price));
        c5 = money(u.lineTotal(it));
        c4cls = c5cls = 'mny';
      } else if (type === 'do') {
        c4 = e(it.delivered || '');
        c5 = '';
      } else {
        c4 = e(it.delivered || '');
        c5 = e(it.condition || '');
      }
      return (
        '<tr' + (i % 2 === 0 ? ' class="z"' : '') + '>' +
        '<td class="ctr txt">' + e(it.name) + '</td>' +
        '<td class="ctr txt' + (type === 'quote' ? ' b' : '') + '">' + e(it.desc) + '</td>' +
        '<td class="ctr">' + e(qty) + '</td>' +
        '<td class="' + c4cls + '">' + c4 + '</td>' +
        '<td class="' + c5cls + '">' + c5 + '</td>' +
        '</tr>'
      );
    });
    if (!rows.length) rows.push('<tr><td colspan="5" class="ctr empty">Belum ada barang</td></tr>');
    return (
      '<table class="d-items' + (isMoney ? ' money' : '') + '">' + colgroup(ITEM_COLS) +
      '<thead><tr>' + HEADS[type].map(function (h) { return '<th>' + e(h) + '</th>'; }).join('') + '</tr></thead>' +
      '<tbody>' + rows.join('') + '</tbody></table>'
    );
  }
  function sumRow(label, valueHtml, cls) {
    return '<th class="s-l">' + label + '</th><td class="s-c">:</td><td class="s-v' + (cls ? ' ' + cls : '') + '">' + valueHtml + '</td>';
  }
  function dotline(name) {
    return '<div class="dotline"></div>' + (name ? '<div class="sig-name">( ' + e(name) + ' )</div>' : '');
  }
  function contactEn(kind, ctx) {
    return 'If you have any questions regarding this ' + kind + ', please feel free to contact us at ' + ctx.company.phone + '.';
  }
  function emailLine(ctx) {
    return ctx.company.email ? '<div class="sm b">E-mail: ' + e(ctx.company.email) + '</div>' : '';
  }

  // ---------- QUOTE ----------
  function renderQuote(ctx) {
    var u = U();
    var t = ctx.totals;
    var T = ctx.texts;
    var notes = ctx.quote.notes
      .map(function (n) {
        return '<div>' + e(n) + '</div>';
      })
      .join('');
    var sum =
      '<table class="d-sum">' + colgroup(SUM_COLS) + '<tbody>' +
      '<tr><th class="s-note" colspan="3">NOTE:</th><td></td>' + sumRow('SUBTOTAL', money(t.subtotal)) + '</tr>' +
      '<tr><td class="box notes" colspan="3" rowspan="4">' + notes + '</td><td></td>' + sumRow('DISCOUNT', u.fmtPct(t.discPct), 'pct') + '</tr>' +
      '<tr><td></td>' + sumRow('PPN', u.fmtPct(t.ppnPct), 'pct') + '</tr>' +
      '<tr><td></td>' + sumRow('TOTAL', money(t.total)) + '</tr>' +
      '<tr class="pad"><td></td><td colspan="3"></td></tr>' +
      '</tbody></table>';
    var foot =
      '<div class="d-foot">' +
      u.splitLines(T.quoteFooter).map(function (l) { return '<div class="sm">' + e(l) + '</div>'; }).join('') +
      (T.quoteAgree ? '<div class="sm gap-t">' + e(T.quoteAgree) + '</div>' : '') +
      '<div class="cust-sign"><div class="sm">Customer Signature:</div><div class="cust-sign-space"></div></div>' +
      '<div class="b">' + e(T.thanksEn) + '</div>' +
      '<div class="sm gap-t">' + e(contactEn('quotation', ctx)) + '</div>' +
      emailLine(ctx) +
      '</div>';
    return page(
      'd-quote',
      letterhead(ctx) +
        title('QUOTE') +
        info(COLS, [
          ['DATE', u.fmtDate(ctx.quote.date), 'CUSTOMER', ctx.customer],
          ['QUOTE NO', ctx.quote.no],
          ['VALID UNTIL', u.fmtDate(ctx.quote.valid), 'CONTACT CUSTOMER', ctx.contact],
          ['PIC', ctx.picName],
          ['PIC CONTACT NO', ctx.picPhone]
        ]) +
        intro(T.quoteIntro) +
        items('quote', ctx) +
        sum +
        foot
    );
  }

  // ---------- INVOICE ----------
  function renderInvoice(ctx) {
    var u = U();
    var t = ctx.totals;
    var c = ctx.company;
    var T = ctx.texts;
    var sum =
      '<table class="d-sum">' + colgroup(SUM_COLS) + '<tbody>' +
      '<tr><th class="s-note" colspan="3">NOTE:</th><td></td>' + sumRow('SUBTOTAL', money(t.subtotal)) + '</tr>' +
      '<tr class="tall"><td class="box bank" colspan="3" rowspan="3">' +
      '<div class="bank-t">Payment should be transferred to the account of ' + e(c.bankHolder) + '.</div>' +
      '<div class="bank-n">' + e((String(c.bankName || '') + ' ' + String(c.bankAccount || '')).trim()) + '</div>' +
      '</td><td></td>' + sumRow('DISCOUNT', u.fmtPct(t.discPct), 'pct') + '</tr>' +
      '<tr><td class="ctr">' + e(c.directorName) + '</td>' + sumRow('PPN', u.fmtPct(t.ppnPct), 'pct') + '</tr>' +
      '<tr><td class="ctr b">' + e(c.directorTitle) + '</td>' + sumRow('TOTAL', money(t.total)) + '</tr>' +
      '</tbody></table>';
    var foot =
      '<div class="d-foot gap-t2">' +
      '<div class="b">' + e(T.thanksEn) + '</div>' +
      '<div class="sm gap-t">' + e(contactEn('invoice', ctx)) + '</div>' +
      emailLine(ctx) +
      '</div>';
    return page(
      'd-invoice',
      letterhead(ctx) +
        title('INVOICE') +
        info(COLS, [
          ['DATE', u.fmtDate(ctx.invoice.date), 'CUSTOMER', ctx.customer],
          ['INVOICE NO', ctx.invoice.no, 'CONTACT CUSTOMER', ctx.contact],
          ['VALID UNTIL', u.fmtDate(ctx.invoice.valid)],
          ['PIC', ctx.picName],
          ['PIC CONTACT NO', ctx.picPhone]
        ]) +
        intro(T.invoiceIntro) +
        items('invoice', ctx) +
        sum +
        foot
    );
  }

  // ---------- DELIVERY ORDER ----------
  function renderDo(ctx) {
    var u = U();
    var d = ctx.do;
    var T = ctx.texts;
    var kv = function (l, v) {
      return '<div class="kv"><b>' + l + '</b> ' + e(v || '') + '</div>';
    };
    var sum =
      '<table class="d-sum">' + colgroup(COLS) + '<tbody>' +
      '<tr><th class="s-note" colspan="3">INFORMATION:</th><td></td><td class="stamp-note" colspan="3">Kindly sign and affix the company stamp.</td></tr>' +
      '<tr><td class="box info" colspan="3" rowspan="3">' +
      kv('PO NUMBER :', d.poNumber) + kv('DRIVER NAME :', d.driverName) + kv('POLICE NUMBER :', d.policeNumber) + kv('DRIVER CONTACT :', d.driverContact) +
      '</td><td></td><th class="ctr" colspan="2">SENDER</th><th class="ctr">RECIPIENT</th></tr>' +
      '<tr class="sig-gap"><td></td><td colspan="2"></td><td></td></tr>' +
      '<tr><td></td><td class="ctr" colspan="2">' + dotline(d.senderName) + '</td><td class="ctr">' + dotline(d.recipientName) + '</td></tr>' +
      '</tbody></table>';
    var foot =
      '<div class="d-foot gap-t2">' +
      '<div class="b">' + e(T.thanksEn) + '</div>' +
      '<div class="sm gap-t">' + e(contactEn('delivery order', ctx)) + '</div>' +
      emailLine(ctx) +
      '</div>';
    return page(
      'd-do',
      letterhead(ctx) +
        title('DELIVERY ORDER') +
        info(COLS, [
          ['DATE', u.fmtDate(d.date), 'CUSTOMER', ctx.customer],
          ['DELIVERY ORDER NO', d.no, 'CONTACT CUSTOMER', ctx.contact],
          ['PIC', ctx.picName],
          ['PIC CONTACT NO', ctx.picPhone]
        ]) +
        intro(T.doIntro) +
        items('do', ctx) +
        sum +
        foot
    );
  }

  // ---------- BAST ----------
  function renderBast(ctx) {
    var u = U();
    var b = ctx.bast;
    var T = ctx.texts;
    var sum =
      '<table class="d-sum bast">' + colgroup(COLS_BAST) + '<tbody>' +
      '<tr class="gap"><td colspan="7"></td></tr>' +
      '<tr><th class="ctr" colspan="3">PIHAK I</th><td></td><th class="ctr" colspan="3">PIHAK II</th></tr>' +
      '<tr class="sig-gap"><td colspan="3"></td><td></td><td colspan="3" class="materai-cell"><span class="materai">Materai 10.000</span></td></tr>' +
      '<tr><td class="ctr" colspan="3">' + dotline(b.pihak1) + '</td><td></td><td class="ctr" colspan="3">' + dotline(b.pihak2) + '</td></tr>' +
      '</tbody></table>';
    var foot =
      '<div class="d-foot gap-t2">' +
      '<div class="b">' + e(T.thanksId) + '</div>' +
      '<div class="sm gap-t">Jika Anda memiliki pertanyaan terkait BAST ini, silakan menghubungi kami di ' + e(ctx.company.phone) + '.</div>' +
      emailLine(ctx) +
      '</div>';
    return page(
      'd-bast',
      letterhead(ctx) +
        title('BERITA ACARA SERAH TERIMA', 'black') +
        info(COLS_BAST, [
          ['TANGGAL', u.fmtDate(b.date), 'PELANGGAN', ctx.customer],
          ['NO BAST', b.no, 'KONTAK PELANGGAN', ctx.contact],
          ['PIC', b.picName],
          ['KONTAK PIC', b.picPhone]
        ]) +
        intro(T.bastIntro) +
        items('bast', ctx) +
        sum +
        foot
    );
  }

  // ---------- KUITANSI ----------
  function renderKuitansi(ctx) {
    var u = U();
    var k = ctx.kuitansi;
    var c = ctx.company;
    var lines = k.lines.slice();
    while (lines.length < 3) lines.push('');
    var pay =
      '<div class="kw-pay">' +
      '<div class="kw-row"><div class="kw-l">Untuk pembayaran</div><div class="kw-c">:</div><div class="kw-v kw-line">' + e(lines[0]) + '</div></div>' +
      lines
        .slice(1)
        .map(function (l) {
          return '<div class="kw-line full">' + e(l) + '</div>';
        })
        .join('') +
      '</div>';
    return page(
      'd-kw',
      letterhead(ctx, 'kw') +
        '<div class="kw-head"><div class="kw-no"><span>NO.</span><b>' + e(k.no) + '</b></div><div class="kw-title">KUITANSI</div></div>' +
        '<div class="kw-row"><div class="kw-l">Telah terima dari</div><div class="kw-c">:</div><div class="kw-v strong">' + e(k.receivedFrom) + '</div></div>' +
        '<div class="kw-row"><div class="kw-l">Uang sejumlah</div><div class="kw-c">:</div><div class="kw-v strong words">' + e(u.rupiahWords(k.amount)) + '</div></div>' +
        pay +
        '<div class="kw-bottom">' +
        '<div class="kw-amt"><span>Rp</span><b>' + e(u.fmtNum(k.amount)) + '</b></div>' +
        '<div class="kw-materai">materai Rp 10.000</div>' +
        '<div class="kw-sign"><div class="kw-date">' + e(c.city) + ', ' + e(u.fmtDateID(k.date)) + '</div>' +
        '<div class="kw-sign-space"></div>' +
        '<div class="kw-name"><span>(</span><span>' + e(c.directorName) + '</span><span>)</span></div>' +
        '<div class="kw-pos">' + e(u.titleCase(c.directorTitle)) + '</div></div>' +
        '</div>'
    );
  }

  var RENDER = { quote: renderQuote, invoice: renderInvoice, do: renderDo, bast: renderBast, kuitansi: renderKuitansi };

  function render(type, order, settings) {
    var ctx = buildCtx(order, settings);
    return (RENDER[type] || renderQuote)(ctx);
  }

  // ---------- ukuran kertas & skala cetak ----------
  var PX_PER_MM = 96 / 25.4;
  var MIN_ZOOM = 0.5; // lebih kecil dari ini tidak terbaca; sisanya lanjut ke halaman berikutnya
  var SAFE_MM = 1.5; // sisa ruang agar pembulatan printer tidak menumpahkan 1 baris ke halaman 2

  function paperOf(key) {
    var list = NAF.config.PAPERS;
    return (
      list.find(function (p) {
        return p.key === key;
      }) || list[0]
    );
  }
  function pageCss(paperKey) {
    var p = paperOf(paperKey);
    return '@media print { @page { size: ' + p.w + 'mm ' + p.h + 'mm; margin: 0; } }';
  }
  /*
   * Sesuaikan tiap .doc-page dengan kertas: lebarnya = lebar kertas; pada mode
   * "page" (muat 1 halaman) diperkecil dengan zoom sampai tingginya muat 1 lembar.
   * Zoom (bukan transform) dipakai supaya pemisah halaman saat cetak tetap benar.
   * Elemen harus sedang tampil dan tidak di dalam transform saat diukur.
   * Hasil per halaman: { z: skala, h: tinggi tampil (px), pages: perkiraan jumlah lembar }.
   */
  function fitPages(els, paperKey, fit) {
    var p = paperOf(paperKey);
    var sheet = p.h * PX_PER_MM;
    var maxH = (p.h - SAFE_MM) * PX_PER_MM;
    return els.map(function (el) {
      el.style.zoom = '';
      el.style.width = p.w + 'mm';
      var h0 = el.getBoundingClientRect().height;
      var z = 1;
      var h = h0;
      if (fit === 'page' && h0 > maxH) {
        z = Math.max(MIN_ZOOM, Math.floor((maxH / h0) * 1000) / 1000);
        el.style.zoom = String(z);
        h = el.getBoundingClientRect().height;
        if (Math.abs(h - h0) < 1) h = h0 * z; // browser lama: ukuran belum ikut zoom
        // teks yang diperkecil bisa sedikit beda pembungkusannya: pastikan benar-benar muat
        for (var i = 0; i < 6 && h > maxH && z > MIN_ZOOM; i++) {
          z = Math.max(MIN_ZOOM, Math.floor(z * 0.985 * 1000) / 1000);
          el.style.zoom = String(z);
          h = el.getBoundingClientRect().height;
        }
      }
      return { z: z, h: h, pages: Math.max(1, Math.ceil((h - 1) / sheet)) };
    });
  }

  var DOC_FILE_TITLE = { quote: 'QUOTE', invoice: 'INVOICE', do: 'DELIVERY ORDER', bast: 'BAST', kuitansi: 'KUITANSI' };
  function fileBase(type, order) {
    var u = U();
    var cust = (order.customer && order.customer.name) || 'Tanpa nama';
    if (DOC_FILE_TITLE[type]) {
      var no = (order[type] && order[type].no) || 'draf';
      return u.safeFileName(DOC_FILE_TITLE[type] + ' ' + String(no).replace(/\//g, '-') + ' - ' + cust);
    }
    var main = u.mainNo(order);
    return u.safeFileName('PENAGIHAN - ' + cust + (main ? ' - ' + main.replace(/\//g, '-') : ''));
  }

  NAF.docs = {
    COLS: COLS,
    COLS_BAST: COLS_BAST,
    ITEM_COLS: ITEM_COLS,
    HEADS: HEADS,
    PX_PER_MM: PX_PER_MM,
    buildCtx: buildCtx,
    render: render,
    paperOf: paperOf,
    pageCss: pageCss,
    fitPages: fitPages,
    fileBase: fileBase
  };
})();
