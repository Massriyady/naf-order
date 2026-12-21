/*
 * NAF Order — konfigurasi bawaan.
 *
 * File ini bisa dibaca publik di GitHub. Karena itu data pribadi/keuangan
 * (nomor rekening, nomor HP, nama direktur & PIC) TIDAK ditulis di sini:
 * isi lewat menu Pengaturan di aplikasi. Pengaturan tersimpan di database
 * Firebase dan hanya bisa dibaca admin yang sudah login.
 */
(function () {
  'use strict';
  var NAF = (window.NAF = window.NAF || {});

  NAF.config = {
    APP_VERSION: '1.1.2',
    EXCELJS_URL: 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js',
    DEFAULT_LETTERHEAD: 'kop.png',

    /*
     * Proyek Firebase untuk login admin dan penyimpanan data bersama.
     * Konfigurasi web Firebase memang dirancang untuk dipasang di aplikasi
     * (bukan rahasia). Keamanan data dijaga oleh login dan Aturan Firestore:
     * hanya akun yang terdaftar di koleksi "admins" yang bisa membaca/mengubah data.
     * apiKey TIDAK diisi di sini, melainkan ditempel di file firebase-config.txt
     * (lihat bawah). Selama apiKey belum ada, aplikasi berjalan tanpa login dan
     * data hanya tersimpan di browser (mode lokal).
     */
    FIREBASE: {
      apiKey: '',
      authDomain: 'naf-order.firebaseapp.com',
      projectId: 'naf-order',
      storageBucket: 'naf-order.firebasestorage.app',
      messagingSenderId: '142011000873',
      appId: '1:142011000873:web:edc7c667b433fc9c3b9438'
    },
    FIREBASE_SDK: 'https://www.gstatic.com/firebasejs/13.5.1/',

    DEFAULT_SETTINGS: {
      company: {
        name: 'CV NAF TRINERGI GROUP',
        email: '',
        phone: '',
        city: 'Makassar',
        bankName: 'BANK MANDIRI',
        bankAccount: '',
        bankHolder: 'CV NAF TRINERGI GROUP',
        directorName: '',
        directorTitle: 'DIREKTUR',
        letterhead: '' // data URL kop surat kustom; kosong = kop.png
      },
      defaults: {
        picName: '',
        picPhone: '',
        ppnPct: 11,
        discountPct: 0,
        quoteValidDays: 15,
        invoiceDueDays: 30,
        markupPct: 35,
        quoteNotes:
          'Full payment (100%) is required prior to delivery.\n' +
          'Delivery will be completed within 30 working days.\n' +
          'Price is inclusive of delivery to Makassar (franco Makassar).',
        numberStyle: 'en' // 'en' = 1,900,000 (seperti cetakan Excel) ; 'id' = 1.900.000
      },
      texts: {
        quoteIntro: 'Here we offer these items:',
        quoteFooter:
          'This document is not a formal invoice but rather a preliminary estimate of the services and/or goods outlined above.\n' +
          'Payment must be made in advance before the delivery of the services and/or goods specified in this quotation.',
        quoteAgree: 'Kindly indicate your agreement to this quotation by signing the document.',
        invoiceIntro: 'Kindly proceed with payment for the following items:',
        doIntro: 'Please find below the list of items included in this delivery order:',
        bastIntro: 'Telah diserah terimakan barang berikut ini:',
        thanksEn: 'We appreciate your business and thank you for your trust.',
        thanksId: 'Kami menghargai kerja sama Anda dan mengucapkan terima kasih atas kepercayaan yang telah diberikan.'
      },
      numbering: {
        resetYearly: true,
        startYear: 2026,
        quote: { format: '{NO:4}/NTG-QUO/{BLN}/{THN}', start: 20 },
        invoice: { format: '{NO:3}/NTG-INV/{BLN}/{THN}', start: 7 },
        do: { format: '{NO:3}/NTG-DO/{BLN}/{THN}', start: 6 },
        bast: { format: '{NO:3}/NTG-BAST/{BLN}/{THN}', start: 6 },
        kuitansi: { format: '{NO}', start: 19 }
      },
      ui: {
        showCost: false
      }
    },

    DOC_TYPES: [
      { key: 'quote', label: 'Quotation', tab: 'Quote', sheet: '1 QUOTE' },
      { key: 'invoice', label: 'Invoice', tab: 'Invoice', sheet: '2 INVOICE' },
      { key: 'do', label: 'Delivery Order', tab: 'DO', sheet: '3 DO' },
      { key: 'bast', label: 'Berita Acara Serah Terima', tab: 'BAST', sheet: '4 BAST' },
      { key: 'kuitansi', label: 'Kuitansi', tab: 'Kuitansi', sheet: '5 KUITANSI' }
    ],

    // Pilihan cetak / PDF (disimpan per laptop). Yang pertama = bawaan.
    PAPERS: [
      { key: 'a4', label: 'A4 (210 × 297 mm)', w: 210, h: 297 },
      { key: 'f4', label: 'F4 / Folio (215 × 330 mm)', w: 215, h: 330 },
      { key: 'letter', label: 'Letter (216 × 279 mm)', w: 215.9, h: 279.4 },
      { key: 'legal', label: 'Legal (216 × 356 mm)', w: 215.9, h: 355.6 }
    ],
    PRINT_FITS: [
      { key: 'page', label: 'Muat 1 halaman' },
      { key: 'none', label: 'Ukuran asli (100%)' }
    ],

    STATUS: {
      draft: { label: 'Draf', tone: 'muted' },
      quote: { label: 'Penawaran', tone: 'info' },
      invoice: { label: 'Ditagih', tone: 'warn' },
      do: { label: 'Dikirim', tone: 'violet' },
      bast: { label: 'Diserahkan', tone: 'teal' },
      paid: { label: 'Lunas', tone: 'ok' },
      cancelled: { label: 'Batal', tone: 'danger' }
    }
  };

  /*
   * Konfigurasi Firebase dari file firebase-config.txt.
   * Cukup salin kode konfigurasi dari Firebase Console lalu tempel ke file itu,
   * tanpa mengedit kode. File dibaca sebagai teks biasa: hanya nilai konfigurasi
   * yang diambil, teks lain diabaikan, dan salah tempel tidak membuat aplikasi
   * gagal dibuka (paling-paling login belum aktif).
   */
  var FB_KEYS = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'];
  var API_KEY_RE = /^AIza[0-9A-Za-z_\-]{35}$/;

  NAF.parseFirebaseConfig = function (text) {
    var out = {};
    var found = false;
    text = String(text || '');
    FB_KEYS.forEach(function (k) {
      var m = new RegExp('["\']?\\b' + k + '["\']?\\s*[:=]\\s*["\'`]([^"\'`\\s]+)["\'`]').exec(text);
      if (m) out[k] = m[1];
    });
    if (out.apiKey) found = true;
    else {
      var bare = /AIza[0-9A-Za-z_\-]{30,}/.exec(text);
      if (bare) {
        out.apiKey = bare[0];
        found = true;
      }
    }
    var valid = !!out.apiKey && API_KEY_RE.test(out.apiKey);
    if (!valid) out = {};
    return { config: out, found: found, valid: valid };
  };

  // Status file (dipakai untuk pesan di halaman utama).
  NAF.firebaseTxt = { loaded: false, found: false, valid: false };

  // Aplikasi menunggu janji ini sebelum memilih mode login atau mode lokal.
  NAF.configReady = new Promise(function (resolve) {
    var done = false;
    function finish() {
      if (done) return;
      done = true;
      resolve();
    }
    setTimeout(finish, 6000); // jangan menahan aplikasi terlalu lama
    if (!window.fetch) {
      finish();
      return;
    }
    fetch('firebase-config.txt', { cache: 'no-cache' })
      .then(function (res) {
        return res.ok ? res.text() : '';
      })
      .then(function (text) {
        if (done) return;
        var r = NAF.parseFirebaseConfig(text);
        NAF.firebaseTxt = { loaded: true, found: r.found, valid: r.valid };
        if (r.valid) {
          var f = NAF.config.FIREBASE;
          FB_KEYS.forEach(function (k) {
            if (r.config[k]) f[k] = r.config[k];
          });
        }
      })
      .catch(function () {
        /* offline dan belum tersimpan: tetap memakai nilai di atas */
      })
      .then(finish);
  });
})();
