/* NAF Order — aplikasi utama (daftar order, editor, pengaturan, cetak). */
(function () {
  'use strict';
  var NAF = window.NAF;
  var U = NAF.util;
  var C = NAF.config;
  var esc = U.esc;
  var DOC_KEYS = ['quote', 'invoice', 'do', 'bast', 'kuitansi'];
  var DOC_SHORT = { quote: 'Quote', invoice: 'Invoice', do: 'DO', bast: 'BAST', kuitansi: 'Kuitansi' };
  var FILTERS = [
    { k: 'all', l: 'Semua' },
    { k: 'active', l: 'Penawaran' },
    { k: 'receivable', l: 'Belum lunas' },
    { k: 'overdue', l: 'Lewat jatuh tempo' },
    { k: 'paid', l: 'Lunas' },
    { k: 'cancelled', l: 'Batal' }
  ];

  var state = {
    settings: null,
    orders: [],
    route: { name: 'boot' },
    editor: { id: null, doc: 'quote' },
    filter: { q: '', status: 'all', year: 'all' },
    installPrompt: null,
    printing: false,
    prevTitle: null,
    print: { paper: 'a4', fit: 'page' }, // pilihan cetak di laptop ini (lihat loadPrintPref)
    pvFit: null, // hasil penyesuaian kertas untuk pratinjau
    lastBackup: null,
    lastDeleted: null,
    cloud: false, // true = login Firebase + data di server
    user: null, // { uid, email } admin yang sedang login
    ready: false, // data sudah dimuat & boleh dirender
    unsaved: new Set() // order baru yang belum pernah disimpan
  };

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }
  function $$(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  // ---------- ikon ----------
  var ICONS = {
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6z"/>',
    sheet: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8M10 9H8"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    wand: '<path d="M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8 19 13M17.8 6.2 19 5M3 21l9-9M12.2 6.2 11 5"/>',
    back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
    chev: '<path d="m6 9 6 6 6-6"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8M21 3v5h-5"/>'
  };
  function icon(n) {
    return '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';
  }

  // ---------- toast & modal ----------
  function toast(msg, tone, ms, action) {
    var root = $('#toasts');
    var el = document.createElement('div');
    el.className = 'toast ' + (tone || 'info');
    el.setAttribute('role', tone === 'danger' ? 'alert' : 'status');
    el.innerHTML =
      '<span class="toast-m">' + esc(msg) + '</span>' +
      (action ? '<button type="button" class="btn xs" data-act="' + action.act + '">' + esc(action.label) + '</button>' : '') +
      '<button type="button" class="toast-x" aria-label="Tutup">' + icon('x') + '</button>';
    el.querySelector('.toast-x').addEventListener('click', function () {
      el.remove();
    });
    if (action) {
      el.querySelector('[data-act]').addEventListener('click', function () {
        setTimeout(function () {
          el.remove();
        }, 0);
      });
    }
    root.appendChild(el);
    if (ms !== 0) {
      setTimeout(function () {
        el.classList.add('out');
        setTimeout(function () {
          el.remove();
        }, 260);
      }, ms || 3200);
    }
    return el;
  }
  function modal(opts) {
    return new Promise(function (resolve) {
      var dlg = $('#modal');
      dlg.innerHTML =
        '<form method="dialog" class="modal-box">' +
        '<h3>' + esc(opts.title) + '</h3>' +
        '<div class="modal-body">' + (opts.body || '') + '</div>' +
        '<div class="modal-actions">' +
        opts.actions
          .map(function (a) {
            return '<button class="btn ' + (a.cls || '') + '" value="' + a.value + '">' + esc(a.label) + '</button>';
          })
          .join('') +
        '</div></form>';
      dlg.returnValue = '';
      dlg.onclose = function () {
        resolve(dlg.returnValue || 'cancel');
      };
      if (dlg.showModal) dlg.showModal();
      else resolve(window.confirm(opts.title) ? opts.actions[opts.actions.length - 1].value : 'cancel');
    });
  }
  function confirmBox(title, body, okLabel, danger) {
    return modal({
      title: title,
      body: body,
      actions: [
        { label: 'Batal', value: 'cancel' },
        { label: okLabel || 'Ya', value: 'ok', cls: danger ? 'danger solid' : 'primary' }
      ]
    }).then(function (v) {
      return v === 'ok';
    });
  }
  function pickFile(accept, multiple) {
    return new Promise(function (resolve) {
      var inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = accept || '';
      inp.multiple = !!multiple;
      inp.style.display = 'none';
      inp.addEventListener('change', function () {
        resolve(Array.prototype.slice.call(inp.files || []));
        inp.remove();
      });
      document.body.appendChild(inp);
      inp.click();
    });
  }

  // ---------- simpan ----------
  var dirty = new Set();
  var saveTimer = null;
  function currentOrder() {
    if (state.route.name !== 'editor') return null;
    var id = state.editor.id;
    return (
      state.orders.find(function (o) {
        return o.id === id;
      }) || null
    );
  }
  function findOrder(id) {
    return (
      state.orders.find(function (o) {
        return o.id === id;
      }) || null
    );
  }
  function markDirty(o) {
    o.updatedAt = new Date().toISOString();
    dirty.add(o.id);
    setSaveInd('saving');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSave, 450);
  }
  async function flushSave() {
    clearTimeout(saveTimer);
    if (!dirty.size) return;
    var ids = Array.from(dirty);
    dirty.clear();
    var list = ids.map(findOrder).filter(Boolean);
    try {
      await NAF.store.saveOrders(list);
      ids.forEach(function (id) {
        state.unsaved.delete(id);
      });
      setSaveInd('saved');
    } catch (e) {
      ids.forEach(function (id) {
        dirty.add(id);
      });
      setSaveInd('error');
      toast('Gagal menyimpan: ' + (e.message || e), 'danger', 6000);
    }
  }
  function setSaveInd(s) {
    var el = $('#save-ind');
    if (!el) return;
    el.dataset.s = s;
    el.innerHTML = s === 'saving' ? 'Menyimpan…' : s === 'error' ? 'Gagal menyimpan' : icon('check') + 'Tersimpan';
  }
  var settingsDirty = false; // ada perubahan pengaturan yang belum disimpan
  var saveSettingsNow = U.debounce(function () {
    settingsDirty = false;
    NAF.store.saveSettings(state.settings).catch(function (e) {
      toast('Gagal menyimpan pengaturan: ' + (e.message || e), 'danger');
    });
  }, 400);
  function saveSettingsSoon() {
    settingsDirty = true;
    saveSettingsNow();
  }
  function isPristine(o) {
    var noDocs = DOC_KEYS.every(function (k) {
      return !(o[k] && o[k].no);
    });
    return !o.customer.name && !o.customer.contact && !o.memo && noDocs && U.activeItems(o).length === 0;
  }

  // ---------- router ----------
  function parseHash() {
    var h = location.hash.replace(/^#\/?/, '');
    var p = h.split('/').filter(Boolean);
    if (!p.length) return { name: 'home' };
    if (p[0] === 'order' && p[1] === 'new') return { name: 'new' };
    if (p[0] === 'order' && p[1]) return { name: 'editor', id: decodeURIComponent(p[1]), doc: p[2] };
    if (p[0] === 'settings') return { name: 'settings' };
    return { name: 'home' };
  }
  var routing = false;
  async function route() {
    if (routing || !state.ready) return;
    routing = true;
    try {
      await flushSave();
      var r = parseHash();
      var prev = state.route;
      if (prev && prev.name === 'editor' && !(r.name === 'editor' && r.id === prev.id)) {
        var po = findOrder(prev.id);
        if (po && isPristine(po)) {
          state.orders = state.orders.filter(function (o) {
            return o !== po;
          });
          dirty.delete(po.id);
          // order kosong yang belum pernah disimpan cukup dibuang
          if (state.unsaved.has(po.id)) state.unsaved.delete(po.id);
          else NAF.store.deleteOrder(po.id).catch(function () {});
        }
      }
      if (r.name === 'new') {
        // order baru baru disimpan setelah ada isinya
        var o = U.newOrder(state.settings);
        state.orders.push(o);
        state.unsaved.add(o.id);
        history.replaceState(null, '', '#/order/' + o.id);
        r = { name: 'editor', id: o.id };
      }
      state.route = r;
      $$('.nav a').forEach(function (a) {
        a.classList.toggle('active', a.dataset.nav === r.name || (a.dataset.nav === 'home' && r.name === 'editor'));
      });
      if (r.name === 'editor') renderEditor(r.id, r.doc);
      else if (r.name === 'settings') renderSettings();
      else renderHome();
      window.scrollTo(0, 0);
      updateSideMeta();
    } finally {
      routing = false;
    }
  }

  // ======================================================
  //  DAFTAR ORDER
  // ======================================================
  function computeStats() {
    var today = U.todayISO();
    var y = new Date().getFullYear();
    var s = { activeN: 0, activeSum: 0, recvN: 0, recvSum: 0, overdueN: 0, paidN: 0, paidSum: 0, yearN: 0 };
    state.orders.forEach(function (o) {
      if (o.cancelled) return;
      var st = U.orderStatus(o);
      var t = U.calcTotals(o);
      if (st === 'quote') {
        s.activeN++;
        s.activeSum += t.total;
      }
      if (U.isReceivable(o)) {
        s.recvN++;
        s.recvSum += t.total;
        if (U.overdueDays(o, today) > 0) s.overdueN++;
      }
      if (st === 'paid' && U.yearOf(o.kuitansi.date) === y) {
        s.paidN++;
        s.paidSum += o.kuitansi.amount !== '' && o.kuitansi.amount != null ? U.parseMoney(o.kuitansi.amount) : t.total;
      }
      if (U.yearOf(U.mainDate(o)) === y) s.yearN++;
    });
    return s;
  }
  function stat(label, value, sub, tone) {
    return '<div class="stat ' + tone + '"><div class="stat-l">' + label + '</div><div class="stat-v">' + value + '</div><div class="stat-s">' + sub + '</div></div>';
  }
  function backupBanner() {
    if (!state.orders.length) return '';
    var last = state.lastBackup ? new Date(state.lastBackup) : null;
    var days = last ? Math.floor((Date.now() - last.getTime()) / 86400000) : null;
    if (days !== null && days < 7) return '';
    return (
      '<div class="banner" id="backup-banner">' + icon('info') +
      '<div><b>' + (last ? 'Backup terakhir ' + days + ' hari lalu.' : 'Belum pernah backup.') + '</b> ' +
      (state.cloud
        ? 'Data tersimpan di server Firebase, tetapi paket gratis tidak membuat backup otomatis. Unduh backup secara berkala agar aman.'
        : 'Data order hanya tersimpan di browser ini. Unduh backup secara berkala agar aman.') +
      '</div>' +
      '<button type="button" class="btn sm" data-act="backup">' + icon('download') + 'Unduh backup</button></div>'
    );
  }
  function profileBanner() {
    var c = state.settings.company;
    if (c.bankAccount && c.directorName) return '';
    return (
      '<div class="banner" id="profile-banner">' + icon('info') +
      '<div><b>Profil perusahaan belum lengkap.</b> Nomor rekening dan nama direktur dipakai di Invoice dan Kuitansi. ' +
      (state.cloud
        ? 'Pulihkan file <i>pengaturan-awal-naf.json</i> lewat Pengaturan → Pulihkan dari backup, atau isi manual.'
        : 'Lengkapi di Pengaturan.') +
      '</div>' +
      '<a class="btn sm" href="#/settings">' + icon('sliders') + 'Buka Pengaturan</a></div>'
    );
  }
  function modeBanner() {
    // situs web tanpa apiKey Firebase = berjalan tanpa login; beri tahu dengan jelas
    var f = C.FIREBASE || {};
    if (state.cloud || !f.projectId || f.apiKey) return '';
    if (!/^https?:$/.test(location.protocol) || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return '';
    var t = NAF.firebaseTxt || {};
    var why =
      t.found && !t.valid
        ? 'apiKey di file <code>firebase-config.txt</code> tidak dikenali. Salin ulang konfigurasi dari Firebase Console, lalu tempel lagi.'
        : 'Konfigurasi Firebase belum ditempel di file <code>firebase-config.txt</code> di GitHub.';
    return (
      '<div class="banner warn-strong">' + icon('lock') +
      '<div><b>Login admin belum aktif.</b> ' + why + ' Sampai saat itu, data di halaman ini hanya tersimpan di browser ini dan tidak tersinkron.</div></div>'
    );
  }
  function yearsList() {
    var set = {};
    state.orders.forEach(function (o) {
      var y = U.yearOf(U.mainDate(o));
      if (y) set[y] = true;
    });
    return Object.keys(set).sort().reverse();
  }
  function statsHtml() {
    var s = computeStats();
    var y = new Date().getFullYear();
    return (
      '<section class="stats" id="stats">' +
      stat('Penawaran aktif', esc(U.fmtRp(s.activeSum)), s.activeN + ' penawaran belum jadi invoice', 'info') +
      stat('Belum lunas', esc(U.fmtRp(s.recvSum)), s.recvN + ' invoice' + (s.overdueN ? ' · <b class="bad">' + s.overdueN + ' lewat jatuh tempo</b>' : ''), 'warn') +
      stat('Diterima ' + y, esc(U.fmtRp(s.paidSum)), s.paidN + ' kuitansi', 'ok') +
      stat('Order ' + y, String(s.yearN), state.orders.length + ' order tersimpan', 'neutral') +
      '</section>'
    );
  }
  function bannersHtml() {
    return modeBanner() + profileBanner() + backupBanner();
  }
  /* Perbarui daftar tanpa merender ulang kolom cari (dipakai saat data berubah dari komputer lain). */
  function refreshHome() {
    var st = $('#stats');
    var bn = $('#home-banners');
    if (!st || !bn) {
      renderHome();
      return;
    }
    st.outerHTML = statsHtml();
    bn.innerHTML = bannersHtml();
    renderOrderRows();
  }
  function renderHome() {
    var years = yearsList();
    if (state.filter.year !== 'all' && years.indexOf(state.filter.year) < 0) state.filter.year = 'all';
    $('#view').innerHTML =
      '<div class="page">' +
      '<header class="page-head"><div><h1>Daftar Order</h1><p class="sub">Quotation → Invoice → Delivery Order → BAST → Kuitansi</p></div>' +
      '<div class="head-actions">' +
      '<button type="button" class="btn" data-act="import-xlsx">' + icon('upload') + 'Impor Excel lama</button>' +
      '<button type="button" class="btn" data-act="export-rekap">' + icon('sheet') + 'Rekap Excel</button>' +
      '<a class="btn primary" href="#/order/new">' + icon('plus') + 'Order baru</a>' +
      '</div></header>' +
      '<div id="home-banners">' + bannersHtml() + '</div>' +
      statsHtml() +
      '<section class="card list-card">' +
      '<div class="toolbar">' +
      '<label class="search">' + icon('search') + '<input type="search" data-filter="q" placeholder="Cari pelanggan, nomor dokumen, atau barang…" value="' + esc(state.filter.q) + '" aria-label="Cari order"></label>' +
      '<div class="chips" role="group" aria-label="Saring status">' +
      FILTERS.map(function (f) {
        return '<button type="button" class="chip-btn' + (state.filter.status === f.k ? ' on' : '') + '" data-act="filter" data-k="' + f.k + '">' + f.l + ' <span class="cnt" data-cnt="' + f.k + '"></span></button>';
      }).join('') +
      '</div>' +
      '<select class="inp sel" data-filter="year" aria-label="Tahun"><option value="all">Semua tahun</option>' +
      years.map(function (yy) {
        return '<option value="' + yy + '"' + (state.filter.year === yy ? ' selected' : '') + '>' + yy + '</option>';
      }).join('') +
      '</select>' +
      '</div>' +
      '<div class="table-wrap"><table class="list"><thead><tr>' +
      '<th>Tanggal</th><th>Pelanggan</th><th>No. dokumen</th><th>Barang</th><th class="r">Total</th><th>Status</th><th>Keterangan</th><th><span class="sr">Aksi</span></th>' +
      '</tr></thead><tbody id="order-rows"></tbody></table></div>' +
      '</section></div>';
    renderOrderRows();
  }
  function matchFilter(o, f, today) {
    var s = U.orderStatus(o);
    if (f === 'active') return s === 'quote' || s === 'draft';
    if (f === 'receivable') return !!U.isReceivable(o);
    if (f === 'overdue') return U.overdueDays(o, today) > 0;
    if (f === 'paid') return s === 'paid';
    if (f === 'cancelled') return s === 'cancelled';
    return true;
  }
  function filteredOrders(ignoreStatus) {
    var q = state.filter.q.trim().toLowerCase();
    var today = U.todayISO();
    return state.orders
      .filter(function (o) {
        if (!ignoreStatus && !matchFilter(o, state.filter.status, today)) return false;
        if (state.filter.year !== 'all' && String(U.yearOf(U.mainDate(o))) !== state.filter.year) return false;
        if (q) {
          var hay = [o.customer.name, o.customer.contact, o.quote.no, o.invoice.no, o.do.no, o.bast.no, o.kuitansi.no, o.memo, o.do.poNumber, o.kuitansi.receivedFrom, o.kuitansi.forPayment]
            .concat(
              o.items.map(function (i) {
                return i.name + ' ' + i.desc;
              })
            )
            .join(' ')
            .toLowerCase();
          if (hay.indexOf(q) < 0) return false;
        }
        return true;
      })
      .sort(function (a, b) {
        return (U.mainDate(b) || '').localeCompare(U.mainDate(a) || '') || String(b.updatedAt).localeCompare(String(a.updatedAt));
      });
  }
  function orderRow(o, today) {
    var s = U.orderStatus(o);
    var t = U.calcTotals(o);
    var meta = C.STATUS[s];
    var items = U.activeItems(o);
    var itemTxt = items.length ? (items[0].name || items[0].desc) + (items.length > 1 ? ' +' + (items.length - 1) + ' lainnya' : '') : '—';
    var info = '';
    if (U.isReceivable(o)) {
      var od = U.overdueDays(o, today);
      info = od > 0 ? '<span class="due bad">Lewat ' + od + ' hari</span>' : '<span class="due">Jatuh tempo ' + esc(U.fmtDateShort(U.dueDate(o))) + '</span>';
    } else if (s === 'paid') {
      info = '<span class="due ok">Lunas ' + esc(U.fmtDateShort(o.kuitansi.date)) + '</span>';
    } else if (s === 'quote') {
      var vu = U.addDays(o.quote.date, o.quote.validDays);
      info = U.diffDays(vu, today) > 0 ? '<span class="due muted">Penawaran kedaluwarsa</span>' : '<span class="due muted">Berlaku s.d. ' + esc(U.fmtDateShort(vu)) + '</span>';
    }
    var no = U.mainNo(o);
    return (
      '<tr data-open="' + o.id + '" tabindex="0">' +
      '<td class="nowrap">' + esc(U.fmtDateShort(U.mainDate(o))) + '</td>' +
      '<td><div class="cust">' + esc(o.customer.name || '(tanpa nama)') + '</div><div class="sub">' + esc(o.customer.contact || '') + '</div></td>' +
      '<td class="mono">' + (no ? esc(no) : '<span class="muted">—</span>') + '</td>' +
      '<td class="items-cell">' + esc(itemTxt) + '</td>' +
      '<td class="r nowrap num-cell">' + esc(U.fmtRp(t.total)) + '</td>' +
      '<td><span class="badge ' + meta.tone + '">' + meta.label + '</span></td>' +
      '<td>' + info + '</td>' +
      '<td class="row-act">' +
      '<button type="button" class="icon-btn" data-act="dup-order" data-id="' + o.id + '" title="Duplikat order" aria-label="Duplikat order">' + icon('copy') + '</button>' +
      '<button type="button" class="icon-btn danger" data-act="del-order" data-id="' + o.id + '" title="Hapus order" aria-label="Hapus order">' + icon('trash') + '</button>' +
      '</td></tr>'
    );
  }
  function renderOrderRows() {
    var body = $('#order-rows');
    if (!body) return;
    var today = U.todayISO();
    var list = filteredOrders();
    var base = filteredOrders(true);
    FILTERS.forEach(function (f) {
      var el = $('[data-cnt="' + f.k + '"]');
      if (!el) return;
      var n = base.filter(function (o) {
        return matchFilter(o, f.k, today);
      }).length;
      el.textContent = n ? String(n) : '';
    });
    if (!state.orders.length) {
      body.innerHTML =
        '<tr class="empty-row"><td colspan="8"><div class="empty">' +
        '<img src="logo-mark.png" alt="">' +
        '<h3>Belum ada order</h3>' +
        '<p>Buat order baru, atau impor file Excel PENAGIHAN yang sudah ada.</p>' +
        '<div class="row-btns center"><a class="btn primary" href="#/order/new">' + icon('plus') + 'Order baru</a>' +
        '<button type="button" class="btn" data-act="import-xlsx">' + icon('upload') + 'Impor Excel lama</button></div>' +
        '</div></td></tr>';
      return;
    }
    if (!list.length) {
      body.innerHTML = '<tr class="empty-row"><td colspan="8" class="muted center pad">Tidak ada order yang cocok dengan pencarian / filter.</td></tr>';
      return;
    }
    body.innerHTML = list
      .map(function (o) {
        return orderRow(o, today);
      })
      .join('');
  }

  // ======================================================
  //  EDITOR ORDER
  // ======================================================
  function field(label, inner, opts) {
    opts = opts || {};
    return (
      '<label class="field' + (opts.cls ? ' ' + opts.cls : '') + '">' +
      '<span class="lbl">' + esc(label) + (opts.hint ? ' <em>' + esc(opts.hint) + '</em>' : '') + '</span>' +
      inner +
      (opts.help ? '<small class="help">' + opts.help + '</small>' : '') +
      '</label>'
    );
  }
  function input(bind, value, a) {
    a = a || {};
    var kind = a.kind || 'text';
    var val = value == null ? '' : value;
    if (kind === 'money') val = val === '' ? '' : U.fmtNum(U.parseMoney(val));
    var attr = a.attr || 'data-bind';
    return (
      '<input class="inp' + (a.cls ? ' ' + a.cls : '') + (kind === 'money' ? ' money' : '') + '"' +
      ' type="' + (a.type || 'text') + '" ' + attr + '="' + bind + '" data-kind="' + kind + '"' +
      ' value="' + esc(val) + '"' +
      (a.placeholder ? ' placeholder="' + esc(a.placeholder) + '"' : '') +
      (a.list ? ' list="' + a.list + '"' : '') +
      (kind === 'money' ? ' inputmode="numeric"' : kind === 'num' ? ' inputmode="decimal"' : '') +
      (a.extra || '') +
      '>'
    );
  }
  function textarea(bind, value, a) {
    a = a || {};
    var attr = a.attr || 'data-bind';
    return (
      '<textarea class="inp auto" ' + attr + '="' + bind + '" rows="' + (a.rows || 2) + '"' +
      (a.placeholder ? ' placeholder="' + esc(a.placeholder) + '"' : '') + '>' +
      esc(value || '') +
      '</textarea>'
    );
  }
  function card(title, key, body, extraHead, cls) {
    return (
      '<section class="card ed-card' + (cls ? ' ' + cls : '') + '" data-card="' + key + '">' +
      '<header class="card-h"><h2>' + title + '</h2>' + (extraHead || '') + '</header>' +
      '<div class="card-b">' + body + '</div></section>'
    );
  }
  function docCard(type, title, body) {
    return (
      '<section class="card ed-card doc-card" data-card="' + type + '" data-doc="' + type + '">' +
      '<header class="card-h"><h2><span class="dd dd-' + type + '"></span>' + title + '</h2>' +
      '<div class="card-h-r"><span class="chip" data-c="chip-' + type + '"></span>' +
      '<button type="button" class="btn sm ghost" data-act="show-doc" data-doc="' + type + '">Lihat</button></div></header>' +
      '<div class="card-b">' + body + '</div></section>'
    );
  }
  function numberFields(type, o) {
    var d = o[type];
    return (
      '<div class="grid g-num">' +
      field(
        'Nomor ' + DOC_SHORT[type],
        '<div class="inp-group">' + input(type + '.no', d.no, { placeholder: 'Belum bernomor', cls: 'mono' }) +
          '<button type="button" class="btn sm" data-act="auto-no" data-doc="' + type + '" title="Isi dengan nomor urut berikutnya">' + icon('wand') + 'Nomor otomatis</button></div>',
        { help: '<span class="dup" data-c="dup-' + type + '"></span>' }
      ) +
      field('Tanggal', input(type + '.date', d.date, { type: 'date' })) +
      '</div>'
    );
  }
  function fmtInputMoney(v) {
    var n = U.parseMoney(v);
    return n ? U.fmtNum(n) : '';
  }
  function fmtInputQty(v) {
    if (v === '' || v == null) return '';
    return String(U.parseNum(v));
  }
  function itemRows(o) {
    var mk = state.settings.defaults.markupPct;
    return o.items
      .map(function (it, i) {
        var id = it.id;
        var n = i + 1;
        var a = ' data-item="' + id + '"';
        return (
          '<div class="it-row" data-row="' + id + '">' +
          '<div class="it-no">' + n + '</div>' +
          '<input class="inp it-name"' + a + ' data-f="name" list="dl-items" value="' + esc(it.name) + '" placeholder="Nama barang / jasa" aria-label="Item baris ' + n + '">' +
          '<input class="inp num it-qty"' + a + ' data-f="qty" data-kind="num" inputmode="decimal" value="' + esc(fmtInputQty(it.qty)) + '" aria-label="Qty baris ' + n + '">' +
          '<input class="inp it-unit"' + a + ' data-f="unit" list="dl-units" value="' + esc(it.unit) + '" placeholder="Satuan" aria-label="Satuan baris ' + n + '">' +
          '<input class="inp money it-price"' + a + ' data-f="price" data-kind="money" inputmode="numeric" value="' + esc(fmtInputMoney(it.price)) + '" placeholder="0" aria-label="Harga satuan baris ' + n + '">' +
          '<div class="it-total" data-line="' + id + '"></div>' +
          '<div class="it-act">' +
          '<button type="button" class="icon-btn" data-act="item-up" data-id="' + id + '" title="Naikkan" aria-label="Naikkan baris ' + n + '">' + icon('up') + '</button>' +
          '<button type="button" class="icon-btn" data-act="item-down" data-id="' + id + '" title="Turunkan" aria-label="Turunkan baris ' + n + '">' + icon('down') + '</button>' +
          '<button type="button" class="icon-btn danger" data-act="item-del" data-id="' + id + '" title="Hapus baris" aria-label="Hapus baris ' + n + '">' + icon('x') + '</button>' +
          '</div>' +
          '<textarea class="inp auto it-desc" rows="1"' + a + ' data-f="desc" placeholder="Deskripsi / spesifikasi (opsional)" aria-label="Deskripsi baris ' + n + '">' + esc(it.desc) + '</textarea>' +
          '<div class="it-cost inp-group"><input class="inp money"' + a + ' data-f="cost" data-kind="money" inputmode="numeric" value="' + esc(fmtInputMoney(it.cost)) + '" placeholder="Harga modal" aria-label="Harga modal baris ' + n + '">' +
          '<button type="button" class="btn xs" data-act="price-from-cost" data-id="' + id + '" title="Isi harga satuan = modal + ' + esc(mk) + '% (dibulatkan ke ribuan)">+' + esc(mk) + '%</button></div>' +
          '</div>'
        );
      })
      .join('');
  }
  function shipRows(o) {
    var list = U.activeItems(o);
    if (!list.length) return '<tr><td colspan="4" class="muted pad">Isi daftar barang terlebih dahulu.</td></tr>';
    return list
      .map(function (it) {
        var sub = [U.fmtQty(U.parseNum(it.qty)) + (it.unit ? ' ' + it.unit : ''), it.desc].filter(Boolean).join(' · ');
        return (
          '<tr>' +
          '<td class="c-chk"><input type="checkbox" data-item="' + it.id + '" data-f="ship"' + (it.ship !== false ? ' checked' : '') + ' aria-label="Ikut dikirim"></td>' +
          '<td><div class="ship-name">' + esc(it.name || '(tanpa nama)') + '</div><div class="sub">' + esc(sub) + '</div></td>' +
          '<td class="c-del"><input class="inp" data-item="' + it.id + '" data-f="delivered" list="dl-delivered" value="' + esc(it.delivered) + '" aria-label="Terkirim"></td>' +
          '<td><input class="inp" data-item="' + it.id + '" data-f="condition" value="' + esc(it.condition) + '" placeholder="kosong = diisi tangan" aria-label="Kondisi barang"></td>' +
          '</tr>'
        );
      })
      .join('');
  }
  function datalists() {
    var cust = {};
    var items = {};
    state.orders
      .slice()
      .sort(function (a, b) {
        return String(b.updatedAt).localeCompare(String(a.updatedAt));
      })
      .forEach(function (o) {
        var n = String(o.customer.name || '').trim();
        if (n && !cust[n.toLowerCase()]) cust[n.toLowerCase()] = n;
        o.items.forEach(function (it) {
          var m = String(it.name || '').trim();
          if (m && !items[m.toLowerCase()]) items[m.toLowerCase()] = m;
        });
      });
    var opt = function (v) {
      return '<option value="' + esc(v) + '"></option>';
    };
    return (
      '<datalist id="dl-customers">' + Object.keys(cust).map(function (k) { return opt(cust[k]); }).join('') + '</datalist>' +
      '<datalist id="dl-items">' + Object.keys(items).map(function (k) { return opt(items[k]); }).join('') + '</datalist>' +
      '<datalist id="dl-units">' + ['Unit', 'Set', 'Pcs', 'Buah', 'Meter', 'Roll', 'Lembar', 'Box', 'Paket', 'Lot', 'Ls', 'Liter', 'Kg'].map(opt).join('') + '</datalist>' +
      '<datalist id="dl-delivered">' + ['Yes', 'No', 'Partial'].map(opt).join('') + '</datalist>'
    );
  }
  function suggestDoc(o) {
    if (o.kuitansi.no) return 'kuitansi';
    if (o.bast.no) return 'bast';
    if (o.do.no) return 'do';
    if (o.invoice.no) return 'invoice';
    return 'quote';
  }

  function renderEditor(id, doc) {
    var o = findOrder(id);
    var v = $('#view');
    if (!o) {
      v.innerHTML =
        '<div class="page"><div class="card empty-card"><h2>Order tidak ditemukan</h2><p class="muted">Mungkin sudah dihapus.</p>' +
        '<a class="btn primary" href="#/">Kembali ke daftar</a></div></div>';
      return;
    }
    if (state.editor.id !== id) {
      state.editor.id = id;
      state.editor.doc = suggestDoc(o);
    }
    if (doc && DOC_KEYS.indexOf(doc) >= 0) state.editor.doc = doc;
    var showCost = !!state.settings.ui.showCost;
    var k = o.kuitansi;
    var d = o.do;
    var b = o.bast;

    var customer = card(
      'Pelanggan & PIC',
      'customer',
      '<div class="grid g2">' +
        field('Nama pelanggan', input('customer.name', o.customer.name, { list: 'dl-customers', placeholder: 'mis. PT Raja Reman Solusi' }), { hint: 'CUSTOMER' }) +
        field('Kontak pelanggan', input('customer.contact', o.customer.contact, { placeholder: 'mis. Pak Agung' }), { hint: 'CONTACT CUSTOMER' }) +
        field('PIC', input('pic.name', o.pic.name)) +
        field('No. kontak PIC', input('pic.phone', o.pic.phone, { type: 'tel' })) +
        '</div>'
    );
    var items = card(
      'Barang / Jasa',
      'items',
      '<div class="items-wrap"><div class="items-ed">' +
        '<div class="it-head" aria-hidden="true"><span>#</span><span>Item</span><span>Qty</span><span>Satuan</span><span class="r">Harga satuan</span><span class="r">Jumlah</span><span></span></div>' +
        '<div id="items-body">' + itemRows(o) + '</div></div></div>' +
        '<div class="items-foot"><button type="button" class="btn sm" data-act="item-add">' + icon('plus') + 'Tambah baris</button></div>' +
        '<div class="totals">' +
        '<div class="tot-inputs">' +
        field('Diskon (%)', input('discountPct', o.discountPct, { kind: 'num', cls: 'num' })) +
        field('PPN (%)', input('ppnPct', o.ppnPct, { kind: 'num', cls: 'num' })) +
        '</div>' +
        '<dl class="tot-list">' +
        '<div><dt>Subtotal</dt><dd data-c="subtotal"></dd></div>' +
        '<div><dt>Diskon</dt><dd data-c="discount"></dd></div>' +
        '<div><dt>PPN</dt><dd data-c="ppn"></dd></div>' +
        '<div class="grand"><dt>Total</dt><dd data-c="total"></dd></div>' +
        '<div class="cost-row"><dt>Total modal</dt><dd data-c="cost"></dd></div>' +
        '<div class="cost-row"><dt>Laba kotor</dt><dd data-c="profit"></dd></div>' +
        '</dl></div>' +
        '<p class="hint">PPN dihitung dari subtotal setelah diskon. Harga modal hanya untuk catatan internal dan tidak ikut dicetak.</p>',
      '<label class="switch"><input type="checkbox" data-change="toggle-cost"' + (showCost ? ' checked' : '') + '><span>Harga modal & laba</span></label>',
      showCost ? 'show-cost' : ''
    );
    var quote = docCard(
      'quote',
      'Quotation',
      numberFields('quote', o) +
        '<div class="grid g2">' +
        field('Berlaku (hari)', input('quote.validDays', o.quote.validDays, { kind: 'int', type: 'number', extra: ' min="0"' }), { help: '<span data-c="quote-valid"></span>' }) +
        '</div>' +
        field('Catatan (NOTE)', textarea('quote.notes', o.quote.notes, { rows: 3, placeholder: 'Satu baris = satu poin catatan' }), { hint: 'satu baris per poin' })
    );
    var invoice = docCard(
      'invoice',
      'Invoice',
      numberFields('invoice', o) +
        '<div class="grid g2">' +
        field('Jatuh tempo (hari)', input('invoice.dueDays', o.invoice.dueDays, { kind: 'int', type: 'number', extra: ' min="0"' }), { help: '<span data-c="inv-due"></span>' }) +
        '</div>' +
        '<p class="hint">Rekening bank dan nama direktur diambil dari <a href="#/settings">Pengaturan</a>.</p>'
    );
    var deliv = docCard(
      'do',
      'Delivery Order',
      numberFields('do', o) +
        '<div class="grid g2">' +
        field('PO number', input('do.poNumber', d.poNumber)) +
        field('Nama driver', input('do.driverName', d.driverName)) +
        field('No. polisi kendaraan', input('do.policeNumber', d.policeNumber)) +
        field('Kontak driver', input('do.driverContact', d.driverContact, { type: 'tel' })) +
        field('Nama pengirim', input('do.senderName', d.senderName, { placeholder: 'opsional' }), { help: 'Dicetak di bawah tanda tangan SENDER' }) +
        field('Nama penerima', input('do.recipientName', d.recipientName, { placeholder: 'opsional' }), { help: 'Dicetak di bawah tanda tangan RECIPIENT' }) +
        '</div>' +
        '<h3 class="sub-h">Barang yang dikirim (DO & BAST)</h3>' +
        '<div class="ship-wrap"><table class="ship-ed"><thead><tr><th class="c-chk">Kirim</th><th>Barang</th><th class="c-del">Terkirim?</th><th>Kondisi barang (BAST)</th></tr></thead>' +
        '<tbody id="ship-body">' + shipRows(o) + '</tbody></table></div>'
    );
    var bast = docCard(
      'bast',
      'Berita Acara Serah Terima',
      numberFields('bast', o) +
        '<div class="grid g2">' +
        field('PIC BAST', input('bast.picName', b.picName), { help: 'Kosong = sama dengan PIC order' }) +
        field('Kontak PIC BAST', input('bast.picPhone', b.picPhone, { type: 'tel' })) +
        field('Nama Pihak I', input('bast.pihak1', b.pihak1, { placeholder: 'opsional' })) +
        field('Nama Pihak II', input('bast.pihak2', b.pihak2, { placeholder: 'opsional' })) +
        '</div>' +
        '<p class="hint">Status kirim dan kondisi barang diisi di bagian Delivery Order.</p>'
    );
    var kw = docCard(
      'kuitansi',
      'Kuitansi',
      numberFields('kuitansi', o) +
        '<div class="grid g2">' +
        field('Telah terima dari', input('kuitansi.receivedFrom', k.receivedFrom), { help: 'Kosong = nama pelanggan' }) +
        field('Uang sejumlah (Rp)', input('kuitansi.amount', k.amount, { kind: 'money' }), { help: 'Kosong = total invoice' }) +
        '</div>' +
        field('Untuk pembayaran', textarea('kuitansi.forPayment', k.forPayment, { rows: 3 }), { help: 'Kosong = otomatis dari daftar barang. Satu baris = satu baris di kuitansi.' }) +
        '<div class="terbilang"><span>Terbilang</span><b data-c="kw-words"></b></div>'
    );
    var memo = card('Catatan internal', 'memo', textarea('memo', o.memo, { rows: 2, placeholder: 'Tidak dicetak. mis. info pembayaran, nomor resi, dll.' }));

    var preview =
      '<aside class="ed-preview" aria-label="Pratinjau dokumen">' +
      '<div class="pv-head"><div class="pv-tabs" role="tablist">' +
      C.DOC_TYPES.map(function (dt) {
        return '<button type="button" role="tab" class="pv-tab" data-act="show-doc" data-doc="' + dt.key + '">' + dt.tab + '<i data-c="tabdot-' + dt.key + '"></i></button>';
      }).join('') +
      '</div><div class="pv-actions">' +
      '<div class="split">' +
      '<button type="button" class="btn primary sm" data-act="print">' + icon('printer') + 'Cetak / PDF</button>' +
      '<button type="button" class="btn primary sm caret" data-act="print-menu" aria-label="Pilihan cetak" aria-haspopup="true">' + icon('chev') + '</button>' +
      '<div class="menu" id="print-menu" hidden>' +
      '<button type="button" data-act="print">Dokumen ini saja</button>' +
      '<button type="button" data-act="print-numbered">Semua dokumen yang bernomor</button>' +
      '<button type="button" data-act="print-all">Kelima dokumen</button>' +
      '</div></div>' +
      '<button type="button" class="btn sm" data-act="export-xlsx" title="Unduh 5 sheet seperti file Excel asli">' + icon('sheet') + 'Excel</button>' +
      '</div></div>' +
      printOpts() +
      '<div class="pv-note" data-c="pv-note" hidden></div>' +
      '<div class="pv-viewport" id="pv-viewport"><div class="pv-stage" id="pv-stage"><div class="pv-page" id="pv-page"></div></div></div>' +
      '</aside>';

    v.innerHTML =
      '<div class="page editor-page">' +
      '<header class="ed-head">' +
      '<div class="ed-head-l"><a class="back" href="#/">' + icon('back') + 'Daftar order</a>' +
      '<div class="ed-title"><h1 data-c="title"></h1><span class="badge" data-c="status"></span><span class="save-ind" id="save-ind" data-s="saved"></span></div></div>' +
      '<div class="head-actions">' +
      '<button type="button" class="btn" data-act="dup-current">' + icon('copy') + 'Duplikat</button>' +
      '<button type="button" class="btn" data-act="toggle-cancel" data-c="cancel-btn"></button>' +
      '<button type="button" class="btn danger" data-act="del-current">' + icon('trash') + 'Hapus</button>' +
      '</div></header>' +
      '<div class="editor">' +
      '<form class="ed-form" autocomplete="off" onsubmit="return false">' + customer + items + quote + invoice + deliv + bast + kw + memo + '</form>' +
      preview +
      '</div>' +
      datalists() +
      '</div>';
    setSaveInd('saved');
    $$('textarea.auto', v).forEach(autoGrow);
    refreshComputed();
    renderPreview();
    setupPreviewObserver();
  }

  function setC(key, text, html) {
    $$('[data-c="' + key + '"]').forEach(function (el) {
      if (html != null) el.innerHTML = html;
      else el.textContent = text;
    });
  }
  function placeholder(bind, val) {
    var el = $('[data-bind="' + bind + '"]');
    if (el) el.placeholder = val;
  }
  function setInput(bind, val) {
    var el = $('[data-bind="' + bind + '"]');
    if (el && document.activeElement !== el) el.value = val == null ? '' : val;
  }
  function dupInfo(type, o) {
    var no = String((o[type] && o[type].no) || '').trim().toLowerCase();
    if (!no) return '';
    var other = state.orders.find(function (x) {
      return x.id !== o.id && x[type] && String(x[type].no || '').trim().toLowerCase() === no;
    });
    return other ? 'Nomor ini juga dipakai di order ' + (other.customer.name || '(tanpa nama)') : '';
  }
  function refreshComputed() {
    var o = currentOrder();
    if (!o) return;
    var t = U.calcTotals(o);
    setC('title', o.customer.name || 'Order baru');
    var st = U.orderStatus(o);
    var meta = C.STATUS[st];
    var badge = $('[data-c="status"]');
    if (badge) {
      badge.className = 'badge ' + meta.tone;
      badge.textContent = meta.label;
    }
    setC('cancel-btn', null, o.cancelled ? icon('check') + 'Aktifkan lagi' : icon('ban') + 'Tandai batal');
    setC('subtotal', U.fmtRp(t.subtotal));
    setC('discount', (t.discount ? '− ' : '') + U.fmtRp(t.discount) + ' (' + U.fmtPct(t.discPct) + ')');
    setC('ppn', U.fmtRp(t.ppn) + ' (' + U.fmtPct(t.ppnPct) + ')');
    setC('total', U.fmtRp(t.total));
    setC('cost', t.hasCost ? U.fmtRp(t.cost) : '—');
    setC('profit', t.hasCost ? U.fmtRp(t.profit) + (t.dpp ? ' (' + U.fmtPct(Math.round((t.profit / t.dpp) * 1000) / 10) + ')' : '') : '—');
    o.items.forEach(function (it) {
      var el = $('[data-line="' + it.id + '"]');
      if (el) el.textContent = U.fmtRp(U.lineTotal(it));
    });
    setC('quote-valid', 'Berlaku sampai ' + U.fmtDate(U.addDays(o.quote.date || U.todayISO(), o.quote.validDays)));
    setC('inv-due', o.invoice.date ? 'Jatuh tempo ' + U.fmtDate(U.addDays(o.invoice.date, o.invoice.dueDays)) : 'Dihitung dari tanggal invoice');
    var ctx = NAF.docs.buildCtx(o, state.settings);
    setC('kw-words', U.rupiahWords(ctx.kuitansi.amount));
    placeholder('kuitansi.receivedFrom', o.customer.name || 'Nama pelanggan');
    placeholder('kuitansi.amount', U.fmtNum(t.total));
    placeholder('kuitansi.forPayment', U.autoForPayment(o) || 'Otomatis dari daftar barang');
    placeholder('bast.picName', o.pic.name || '');
    placeholder('bast.picPhone', o.pic.phone || '');
    DOC_KEYS.forEach(function (key) {
      var dd = o[key] || {};
      var chip = $('[data-c="chip-' + key + '"]');
      if (chip) {
        chip.className = 'chip ' + (dd.no ? 'on' : 'off');
        chip.textContent = dd.no ? dd.no : 'Belum bernomor';
      }
      var dot = $('[data-c="tabdot-' + key + '"]');
      if (dot) dot.className = dd.no ? 'on' : '';
      setC('dup-' + key, dupInfo(key, o));
    });
    $$('.pv-tab').forEach(function (bt) {
      var on = bt.dataset.doc === state.editor.doc;
      bt.classList.toggle('active', on);
      bt.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('.doc-card').forEach(function (c) {
      c.classList.toggle('current', c.dataset.doc === state.editor.doc);
    });
    var cur = o[state.editor.doc] || {};
    var pn = $('[data-c="pv-note"]');
    if (pn) {
      var label = C.DOC_TYPES.find(function (x) {
        return x.key === state.editor.doc;
      }).label;
      var note = '';
      if (!cur.no) {
        note = '<span>' + icon('info') + esc(label) + ' belum bernomor.</span><button type="button" class="btn xs" data-act="auto-no" data-doc="' + state.editor.doc + '">' + icon('wand') + 'Buat nomor</button>';
      }
      pn.innerHTML = note;
      pn.hidden = !note;
    }
  }

  // ---------- pratinjau ----------
  var renderPreviewSoon = U.debounce(renderPreview, 140);
  function renderPreview() {
    var o = currentOrder();
    var pg = $('#pv-page');
    if (!o || !pg) return;
    pg.innerHTML = NAF.docs.render(state.editor.doc, o, state.settings);
    layoutPreview();
    var img = pg.querySelector('img');
    if (img && !img.complete) img.addEventListener('load', layoutPreview, { once: true });
  }
  /* Pratinjau mengikuti pilihan cetak: lembar seukuran kertas, dokumen diperkecil bila perlu. */
  function layoutPreview() {
    var pg = $('#pv-page');
    if (!pg || !pg.firstElementChild) return;
    pg.style.transform = 'none'; // ukur tanpa skala layar; fitPreview memasangnya lagi
    state.pvFit = NAF.docs.fitPages([pg.firstElementChild], state.print.paper, state.print.fit)[0];
    fitPreview();
  }
  var resizeObs = null;
  function setupPreviewObserver() {
    if (resizeObs) resizeObs.disconnect();
    var vp = $('#pv-viewport');
    if (!vp) return;
    if (window.ResizeObserver) {
      resizeObs = new ResizeObserver(function () {
        fitPreview();
      });
      resizeObs.observe(vp);
    }
  }
  function fitPreview() {
    var vp = $('#pv-viewport');
    var stage = $('#pv-stage');
    var pg = $('#pv-page');
    if (!vp || !stage || !pg || !pg.firstElementChild) return;
    var paper = NAF.docs.paperOf(state.print.paper);
    var w = paper.w * NAF.docs.PX_PER_MM;
    var sheet = paper.h * NAF.docs.PX_PER_MM;
    var fit = state.pvFit || { z: 1, h: sheet, pages: 1 };
    var avail = Math.max(220, vp.clientWidth - 28);
    var s = Math.min(1.15, avail / w);
    pg.style.width = w + 'px';
    pg.style.transform = 'scale(' + s + ')';
    stage.style.width = Math.round(w * s) + 'px';
    stage.style.height = Math.round(sheet * fit.pages * s) + 'px';
    // garis perkiraan batas halaman bila dokumen lebih dari 1 lembar
    $$('.pv-break', stage).forEach(function (b) {
      b.remove();
    });
    for (var i = 1; i < fit.pages; i++) {
      var b = document.createElement('div');
      b.className = 'pv-break';
      b.style.top = Math.round(sheet * i * s) + 'px';
      b.innerHTML = '<span>± batas halaman ' + (i + 1) + '</span>';
      stage.appendChild(b);
    }
    var lbl = $('[data-c="pv-scale"]');
    if (lbl) {
      var pct = Math.round(fit.z * 100);
      lbl.textContent = 'Skala ' + pct + '% · ' + (fit.pages > 1 ? '± ' + fit.pages + ' halaman' : '1 halaman');
      lbl.classList.toggle('shrink', pct < 100);
      lbl.title = pct < 100 ? 'Diperkecil otomatis supaya muat di 1 lembar ' + paper.label + '.' : '';
    }
  }
  function showDoc(type) {
    if (DOC_KEYS.indexOf(type) < 0) return;
    var changed = state.editor.doc !== type;
    state.editor.doc = type;
    if (state.editor.id) history.replaceState(null, '', '#/order/' + state.editor.id + '/' + type);
    refreshComputed();
    if (changed) renderPreview();
  }

  // ---------- operasi barang ----------
  function rerenderItems() {
    var o = currentOrder();
    if (!o) return;
    var body = $('#items-body');
    if (body) body.innerHTML = itemRows(o);
    $$('#items-body textarea.auto').forEach(autoGrow);
    var sb = $('#ship-body');
    if (sb) sb.innerHTML = shipRows(o);
    refreshComputed();
    renderPreviewSoon();
  }
  function addItem() {
    var o = currentOrder();
    if (!o) return;
    var it = U.newItem();
    o.items.push(it);
    markDirty(o);
    rerenderItems();
    var el = $('[data-item="' + it.id + '"][data-f="name"]');
    if (el) el.focus();
  }
  function delItem(id) {
    var o = currentOrder();
    if (!o) return;
    var idx = o.items.findIndex(function (x) {
      return x.id === id;
    });
    if (idx < 0) return;
    var it = o.items[idx];
    o.items.splice(idx, 1);
    if (!o.items.length) o.items.push(U.newItem());
    markDirty(o);
    rerenderItems();
    if (!U.isItemEmpty(it)) {
      state.lastDeleted = { orderId: o.id, item: it, idx: idx };
      toast('Baris "' + (it.name || it.desc || 'tanpa nama') + '" dihapus.', 'info', 6000, { label: 'Urungkan', act: 'undo-item' });
    }
  }
  function undoItem() {
    var ld = state.lastDeleted;
    var o = currentOrder();
    if (!ld || !o || o.id !== ld.orderId) return;
    if (o.items.length === 1 && U.isItemEmpty(o.items[0])) o.items = [];
    o.items.splice(Math.min(ld.idx, o.items.length), 0, ld.item);
    state.lastDeleted = null;
    markDirty(o);
    rerenderItems();
  }
  function moveItem(id, dir) {
    var o = currentOrder();
    if (!o) return;
    var i = o.items.findIndex(function (x) {
      return x.id === id;
    });
    var j = i + dir;
    if (i < 0 || j < 0 || j >= o.items.length) return;
    var tmp = o.items[i];
    o.items[i] = o.items[j];
    o.items[j] = tmp;
    markDirty(o);
    rerenderItems();
    var btn = $('[data-act="' + (dir < 0 ? 'item-up' : 'item-down') + '"][data-id="' + id + '"]');
    if (btn) btn.focus();
  }
  function priceFromCost(id) {
    var o = currentOrder();
    if (!o) return;
    var it = o.items.find(function (x) {
      return x.id === id;
    });
    if (!it) return;
    var cost = U.parseMoney(it.cost);
    if (!cost) {
      toast('Isi harga modal terlebih dahulu.', 'warn');
      return;
    }
    var mk = U.parseNum(state.settings.defaults.markupPct);
    it.price = Math.ceil((cost * (1 + mk / 100)) / 1000) * 1000;
    var inp = $('[data-item="' + id + '"][data-f="price"]');
    if (inp) inp.value = U.fmtNum(it.price);
    markDirty(o);
    refreshComputed();
    renderPreviewSoon();
  }
  function fillCustomer(name) {
    var o = currentOrder();
    var n = String(name || '').trim().toLowerCase();
    if (!o || !n || o.customer.contact) return;
    var src = state.orders
      .filter(function (x) {
        return x.id !== o.id && String(x.customer.name || '').trim().toLowerCase() === n && x.customer.contact;
      })
      .sort(function (a, b) {
        return String(b.updatedAt).localeCompare(String(a.updatedAt));
      })[0];
    if (!src) return;
    o.customer.contact = src.customer.contact;
    setInput('customer.contact', o.customer.contact);
    markDirty(o);
    refreshComputed();
    renderPreviewSoon();
  }
  function fillItem(itemId, name) {
    var o = currentOrder();
    var n = String(name || '').trim().toLowerCase();
    if (!o || !n) return;
    var it = o.items.find(function (x) {
      return x.id === itemId;
    });
    if (!it) return;
    var found = null;
    var ts = '';
    state.orders.forEach(function (x) {
      x.items.forEach(function (y) {
        if (y.id !== itemId && String(y.name || '').trim().toLowerCase() === n && String(x.updatedAt) >= ts) {
          found = y;
          ts = String(x.updatedAt);
        }
      });
    });
    if (!found) return;
    var changed = false;
    if (!it.desc && found.desc) {
      it.desc = found.desc;
      changed = true;
    }
    if (!it.unit && found.unit) {
      it.unit = found.unit;
      changed = true;
    }
    if (!U.parseMoney(it.price) && U.parseMoney(found.price)) {
      it.price = U.parseMoney(found.price);
      changed = true;
    }
    if (!U.parseMoney(it.cost) && U.parseMoney(found.cost)) {
      it.cost = U.parseMoney(found.cost);
      changed = true;
    }
    if (!changed) return;
    markDirty(o);
    // perbarui kolom di tempat (tanpa render ulang) agar fokus keyboard tidak hilang
    var row = $('[data-row="' + itemId + '"]');
    var setF = function (f, v) {
      var el = row && row.querySelector('[data-f="' + f + '"]');
      if (!el || document.activeElement === el) return;
      el.value = v;
      if (el.tagName === 'TEXTAREA') autoGrow(el);
    };
    setF('desc', it.desc);
    setF('unit', it.unit);
    setF('price', fmtInputMoney(it.price));
    setF('cost', fmtInputMoney(it.cost));
    var sb = $('#ship-body');
    if (sb) sb.innerHTML = shipRows(o);
    refreshComputed();
    renderPreviewSoon();
    toast('Data "' + found.name + '" diisi dari order sebelumnya.', 'info');
  }

  // ---------- nomor otomatis ----------
  async function autoNumber(type) {
    var o = currentOrder();
    if (!o || DOC_KEYS.indexOf(type) < 0) return;
    var d = o[type];
    if (d.no) {
      var ok = await confirmBox('Ganti nomor?', '<p>' + esc(DOC_SHORT[type]) + ' ini sudah bernomor <b>' + esc(d.no) + '</b>. Ganti dengan nomor urut berikutnya?</p>', 'Ganti nomor');
      if (!ok) return;
    }
    if (!d.date) d.date = U.todayISO();
    var seq = U.nextSeq(type, d.date, state.orders, state.settings, o.id);
    d.no = U.formatDocNo(state.settings.numbering[type].format, seq, d.date);
    var noEl = $('[data-bind="' + type + '.no"]');
    if (noEl) noEl.value = d.no;
    var dEl = $('[data-bind="' + type + '.date"]');
    if (dEl) dEl.value = d.date;
    markDirty(o);
    if (state.editor.doc !== type) showDoc(type);
    else {
      refreshComputed();
      renderPreviewSoon();
    }
    toast('Nomor ' + DOC_SHORT[type] + ': ' + d.no, 'ok');
  }

  // ---------- cetak ----------
  // Pilihan kertas & tampilan disimpan per laptop (printer tiap laptop bisa beda).
  var PRINT_KEY = 'naf-print';
  function normPrintPref(p) {
    p = p || {};
    var fit = C.PRINT_FITS.some(function (f) {
      return f.key === p.fit;
    })
      ? p.fit
      : C.PRINT_FITS[0].key;
    return { paper: NAF.docs.paperOf(p.paper).key, fit: fit };
  }
  function loadPrintPref() {
    try {
      return normPrintPref(JSON.parse(localStorage.getItem(PRINT_KEY) || '{}'));
    } catch (e) {
      return normPrintPref({});
    }
  }
  function applyPageCss() {
    var el = document.getElementById('page-css');
    if (!el) {
      el = document.createElement('style');
      el.id = 'page-css';
      document.head.appendChild(el);
    }
    el.textContent = NAF.docs.pageCss(state.print.paper);
  }
  function setPrintPref(key, value) {
    var p = Object.assign({}, state.print);
    p[key] = value;
    state.print = normPrintPref(p);
    try {
      localStorage.setItem(PRINT_KEY, JSON.stringify(state.print));
    } catch (e) {
      /* penyimpanan browser tidak tersedia: tetap berlaku sampai halaman ditutup */
    }
    applyPageCss();
    layoutPreview();
  }
  function printOpts() {
    var opts = function (list, cur) {
      return list
        .map(function (x) {
          return '<option value="' + x.key + '"' + (x.key === cur ? ' selected' : '') + '>' + esc(x.label) + '</option>';
        })
        .join('');
    };
    return (
      '<div class="pv-opts" role="group" aria-label="Pilihan cetak / PDF">' +
      '<label class="pv-opt">Kertas <select class="inp" data-print="paper">' + opts(C.PAPERS, state.print.paper) + '</select></label>' +
      '<label class="pv-opt">Tampilan <select class="inp" data-print="fit">' + opts(C.PRINT_FITS, state.print.fit) + '</select></label>' +
      '<span class="pv-scale" data-c="pv-scale"></span>' +
      '</div>'
    );
  }
  /* Ukur & sesuaikan dokumen di #print-root dengan kertas (tidak terlihat di layar). */
  function layoutForPrint(root) {
    root.classList.add('measure');
    NAF.docs.fitPages($$('.doc-page', root), state.print.paper, state.print.fit);
    root.classList.remove('measure');
  }
  function waitImages(root) {
    var imgs = $$('img', root);
    return Promise.all(
      imgs.map(function (img) {
        if (img.complete) return Promise.resolve();
        return new Promise(function (res) {
          img.addEventListener('load', res, { once: true });
          img.addEventListener('error', res, { once: true });
        });
      })
    );
  }
  async function printDocs(types) {
    var o = currentOrder();
    if (!o || !types.length) return;
    closeMenus();
    await flushSave();
    var root = $('#print-root');
    root.innerHTML = types
      .map(function (t) {
        return NAF.docs.render(t, o, state.settings);
      })
      .join('');
    await waitImages(root);
    layoutForPrint(root);
    state.prevTitle = document.title;
    document.title = NAF.docs.fileBase(types.length === 1 ? types[0] : 'all', o);
    document.body.classList.add('printing');
    state.printing = true;
    window.print();
    setTimeout(endPrint, 400);
  }
  function endPrint() {
    document.body.classList.remove('printing');
    var root = $('#print-root');
    if (root) root.innerHTML = '';
    if (state.prevTitle) {
      document.title = state.prevTitle;
      state.prevTitle = null;
    }
    state.printing = false;
  }

  // ---------- Excel ----------
  async function exportXlsx() {
    var o = currentOrder();
    if (!o) return;
    await flushSave();
    var t = toast('Menyiapkan file Excel…', 'info', 0);
    try {
      var blob = await NAF.excel.exportOrder(o, state.settings);
      U.downloadBlob(blob, NAF.docs.fileBase('all', o) + '.xlsx');
      t.remove();
      toast('File Excel (5 sheet) diunduh.', 'ok');
    } catch (e) {
      console.error(e);
      t.remove();
      toast(e.message || String(e), 'danger', 7000);
    }
  }
  async function exportRekap() {
    var list = state.route.name === 'home' ? filteredOrders() : state.orders;
    if (!list.length) {
      toast('Tidak ada order untuk direkap.', 'warn');
      return;
    }
    var t = toast('Menyiapkan rekap…', 'info', 0);
    try {
      var blob = await NAF.excel.exportRekap(list, state.settings);
      U.downloadBlob(blob, 'Rekap Order NAF ' + U.todayISO() + '.xlsx');
      t.remove();
      toast('Rekap ' + list.length + ' order diunduh.', 'ok');
    } catch (e) {
      console.error(e);
      t.remove();
      toast(e.message || String(e), 'danger', 7000);
    }
  }
  async function importXlsx() {
    var files = await pickFile('.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', true);
    if (!files.length) return;
    var t = toast('Membaca ' + files.length + ' file Excel…', 'info', 0);
    var ok = [];
    var fail = [];
    for (var i = 0; i < files.length; i++) {
      try {
        var o = await NAF.excel.importLegacy(files[i], state.settings);
        state.orders.push(o);
        await NAF.store.saveOrder(o);
        ok.push(o);
      } catch (e) {
        console.error(e);
        fail.push(files[i].name + ': ' + (e.message || e));
      }
    }
    t.remove();
    if (ok.length) toast(ok.length + ' order diimpor. Periksa lagi tanggal dokumen: di Excel lama tanggal memakai rumus TODAY().', 'ok', 9000);
    if (fail.length) toast('Gagal mengimpor ' + fail.join('; '), 'danger', 10000);
    if (ok.length === 1) location.hash = '#/order/' + ok[0].id;
    else if (state.route.name === 'home') renderHome();
  }

  // ---------- duplikat / hapus ----------
  async function duplicate(id) {
    var src = findOrder(id);
    if (!src) return;
    await flushSave();
    var n = U.duplicateOrder(src, state.settings);
    state.orders.push(n);
    await NAF.store.saveOrder(n);
    toast('Order diduplikasi. Nomor dokumen dikosongkan.', 'ok');
    location.hash = '#/order/' + n.id;
  }
  async function removeOrder(id) {
    var o = findOrder(id);
    if (!o) return;
    var no = U.mainNo(o);
    var ok = await confirmBox(
      'Hapus order ini?',
      '<p>Order <b>' + esc(o.customer.name || '(tanpa nama)') + '</b>' + (no ? ' (' + esc(no) + ')' : '') +
        (state.cloud ? ' akan dihapus permanen dari server, untuk semua admin.</p>' : ' akan dihapus permanen dari browser ini.</p>'),
      'Hapus',
      true
    );
    if (!ok) return;
    dirty.delete(id);
    await NAF.store.deleteOrder(id);
    state.orders = state.orders.filter(function (x) {
      return x.id !== id;
    });
    toast('Order dihapus.', 'ok');
    if (state.route.name === 'editor') {
      state.route = { name: 'deleted' };
      location.hash = '#/';
    } else renderHome();
    updateSideMeta();
  }

  // ======================================================
  //  PENGATURAN
  // ======================================================
  function sfield(label, path, a) {
    a = a || {};
    var val = U.getPath(state.settings, path);
    return field(label, input(path, val, { attr: 'data-set', kind: a.kind, type: a.type, placeholder: a.placeholder }), { help: a.help });
  }
  function sarea(label, path, rows, help) {
    return field(label, textarea(path, U.getPath(state.settings, path), { attr: 'data-set', rows: rows }), { help: help });
  }
  function setCard(title, body, cls) {
    return '<section class="card set-card' + (cls ? ' ' + cls : '') + '"><header class="card-h"><h2>' + title + '</h2></header><div class="card-b">' + body + '</div></section>';
  }
  function renderSettings() {
    var s = state.settings;
    var numRows = C.DOC_TYPES.map(function (d) {
      var n = s.numbering[d.key];
      return (
        '<tr><td>' + d.label + '</td>' +
        '<td><input class="inp mono" data-set="numbering.' + d.key + '.format" value="' + esc(n.format) + '" aria-label="Format nomor ' + d.label + '"></td>' +
        '<td><input class="inp num" type="number" min="1" data-set="numbering.' + d.key + '.start" data-kind="int" value="' + esc(n.start) + '" aria-label="Nomor awal ' + d.label + '"></td>' +
        '<td class="mono next" data-c="next-' + d.key + '"></td></tr>'
      );
    }).join('');
    $('#view').innerHTML =
      '<div class="page settings-page">' +
      '<header class="page-head"><div><h1>Pengaturan</h1><p class="sub">' +
      (state.cloud ? 'Tersimpan otomatis di server dan berlaku untuk semua admin.' : 'Tersimpan otomatis di browser ini dan dipakai di semua dokumen.') +
      '</p></div></header>' +
      '<div class="set-grid"><div class="set-col">' +
      setCard(
        'Profil perusahaan',
        '<div class="grid g2">' +
          sfield('Nama perusahaan', 'company.name') +
          sfield('E-mail', 'company.email', { type: 'email' }) +
          sfield('No. telepon', 'company.phone', { type: 'tel', help: 'Ditulis di kalimat penutup setiap dokumen' }) +
          sfield('Kota', 'company.city', { help: 'Untuk tanggal di kuitansi' }) +
          sfield('Nama bank', 'company.bankName') +
          sfield('No. rekening', 'company.bankAccount') +
          sfield('Atas nama rekening', 'company.bankHolder') +
          '<div></div>' +
          sfield('Nama direktur', 'company.directorName', { help: 'Penanda tangan invoice & kuitansi' }) +
          sfield('Jabatan', 'company.directorTitle') +
          '</div>'
      ) +
      setCard(
        'Nilai bawaan order baru',
        '<div class="grid g2">' +
          sfield('Nama PIC', 'defaults.picName') +
          sfield('No. kontak PIC', 'defaults.picPhone', { type: 'tel' }) +
          sfield('PPN (%)', 'defaults.ppnPct', { kind: 'num' }) +
          sfield('Diskon (%)', 'defaults.discountPct', { kind: 'num' }) +
          sfield('Quote berlaku (hari)', 'defaults.quoteValidDays', { kind: 'int', type: 'number' }) +
          sfield('Jatuh tempo invoice (hari)', 'defaults.invoiceDueDays', { kind: 'int', type: 'number' }) +
          sfield('Markup harga dari modal (%)', 'defaults.markupPct', { kind: 'num', help: 'Untuk tombol "+%" di kolom harga modal' }) +
          field(
            'Format angka',
            '<select class="inp" data-set="defaults.numberStyle">' +
              '<option value="en"' + (s.defaults.numberStyle !== 'id' ? ' selected' : '') + '>1,900,000 (seperti cetakan Excel)</option>' +
              '<option value="id"' + (s.defaults.numberStyle === 'id' ? ' selected' : '') + '>1.900.000 (format Indonesia)</option>' +
              '</select>'
          ) +
          '</div>' +
          sarea('Catatan bawaan Quote (NOTE)', 'defaults.quoteNotes', 3, 'Satu baris = satu poin')
      ) +
      '</div><div class="set-col">' +
      (state.cloud ? accountCard() : '') +
      setCard(
        'Kop surat',
        '<div class="kop-prev"><img id="kop-img" alt="Pratinjau kop surat"></div>' +
          '<div class="row-btns"><button type="button" class="btn" data-act="kop-upload">' + icon('upload') + 'Ganti gambar kop</button>' +
          '<button type="button" class="btn ghost" data-act="kop-reset">Pakai kop bawaan</button></div>' +
          '<p class="hint">Gunakan gambar memanjang (PNG/JPG), mis. 3508 × 788 piksel. Dipakai di semua dokumen dan file Excel.</p>'
      ) +
      setCard(
        'Data & backup',
        (state.cloud
          ? '<p>Data order tersimpan di server Firebase (Jakarta) dan bisa dibuka semua admin dari laptop mana pun. Paket gratis tidak punya backup otomatis, jadi <b>unduh backup secara berkala</b> dan simpan di tempat aman (mis. Google Drive).</p>'
          : '<p>Semua order tersimpan di browser komputer ini. <b>Unduh backup secara berkala</b> dan simpan di tempat aman (mis. Google Drive). File backup juga dipakai untuk memindahkan data ke komputer lain.</p>') +
          '<div class="row-btns"><button type="button" class="btn primary" data-act="backup">' + icon('download') + 'Unduh backup (.json)</button>' +
          '<button type="button" class="btn" data-act="restore">' + icon('upload') + 'Pulihkan dari backup</button></div>' +
          '<div class="storage-info" id="storage-info"></div>' +
          '<div class="danger-zone"><div><b>Hapus semua data</b><p>' +
          (state.cloud ? 'Menghapus semua order dan pengaturan di server, untuk semua admin.' : 'Menghapus semua order dan pengaturan dari browser ini.') +
          '</p></div>' +
          '<button type="button" class="btn danger" data-act="clear-all">' + icon('trash') + 'Hapus semua</button></div>'
      ) +
      setCard(
        'Aplikasi',
        '<p>NAF Order versi ' + esc(C.APP_VERSION) + '. Bisa dipasang seperti program desktop (Chrome / Edge). ' +
          (state.cloud
            ? 'Jika saat login "Ingat saya" dicentang, data terakhir tetap bisa dibuka saat internet putus; perubahan dikirim otomatis begitu online lagi.'
            : 'Tetap berjalan tanpa internet.') +
          '</p>' +
          '<div class="row-btns"><button type="button" class="btn primary" data-act="install" data-install-btn hidden>' + icon('monitor') + 'Instal di komputer ini</button></div>' +
          '<p class="hint" id="install-hint"></p>'
      ) +
      '</div>' +
      setCard(
        'Penomoran dokumen',
        '<label class="switch"><input type="checkbox" data-set="numbering.resetYearly"' + (s.numbering.resetYearly ? ' checked' : '') + '><span>Nomor urut kembali ke 1 setiap tahun baru</span></label>' +
          '<div class="grid g2 mt">' + sfield('Nomor awal berlaku untuk tahun', 'numbering.startYear', { kind: 'int', type: 'number' }) + '</div>' +
          '<div class="table-wrap"><table class="num-table"><thead><tr><th>Dokumen</th><th>Format</th><th>Nomor awal</th><th>Nomor berikutnya</th></tr></thead><tbody>' + numRows + '</tbody></table></div>' +
          '<p class="hint">Kode: <code>{NO:4}</code> nomor urut 4 digit · <code>{NO}</code> tanpa nol di depan · <code>{BLN}</code> bulan romawi · <code>{BLN2}</code> bulan 2 digit · <code>{THN}</code> tahun · <code>{THN2}</code> tahun 2 digit. ' +
          'Nomor berikutnya = nomor terbesar yang sudah dipakai + 1, minimal sama dengan nomor awal.</p>',
        'wide'
      ) +
      setCard(
        'Teks pada dokumen',
        '<div class="grid g2">' +
          sfield('Pembuka Quote', 'texts.quoteIntro') +
          sfield('Pembuka Invoice', 'texts.invoiceIntro') +
          sfield('Pembuka Delivery Order', 'texts.doIntro') +
          sfield('Pembuka BAST', 'texts.bastIntro') +
          '</div>' +
          sarea('Penutup Quote', 'texts.quoteFooter', 2) +
          sfield('Kalimat persetujuan Quote', 'texts.quoteAgree') +
          sfield('Terima kasih (Inggris: Quote, Invoice, DO)', 'texts.thanksEn') +
          sfield('Terima kasih (Indonesia: BAST)', 'texts.thanksId'),
        'wide'
      ) +
      '</div></div>';
    $$('textarea.auto').forEach(autoGrow);
    updateKopPreview();
    updateNextNumbers();
    updateStorageInfo();
    updateInstallUI();
    if (state.cloud) loadAdmins();
  }

  // ---------- akun & admin (mode server) ----------
  function accountCard() {
    var u = state.user || {};
    return setCard(
      'Akun & admin',
      '<div class="acct-line"><div class="acct-who"><span class="lbl">Masuk sebagai</span><b>' + esc(u.email || '-') + '</b></div>' +
        '<div class="row-btns"><button type="button" class="btn sm" data-act="change-pw">' + icon('key') + 'Ganti password</button>' +
        '<button type="button" class="btn sm" data-act="logout">' + icon('logout') + 'Keluar</button></div></div>' +
        '<h3 class="sub-h">Daftar admin</h3>' +
        '<div class="admin-list" id="admin-list"><div class="admin-row muted">Memuat…</div></div>' +
        '<div class="row-btns mt"><button type="button" class="btn" data-act="add-admin">' + icon('plus') + 'Tambah admin</button></div>' +
        '<p class="hint">Hanya akun di daftar ini yang bisa membuka dan mengubah data. Semua admin punya hak yang sama, termasuk menambah dan mencabut admin lain.</p>'
    );
  }
  async function loadAdmins() {
    var el = $('#admin-list');
    if (!el) return;
    try {
      var list = await NAF.cloud.listAdmins();
      list.sort(function (a, b) {
        return String(a.email || '~' + a.uid).localeCompare(String(b.email || '~' + b.uid));
      });
      el = $('#admin-list');
      if (!el) return;
      el.innerHTML =
        list
          .map(function (a) {
            var me = state.user && a.uid === state.user.uid;
            return (
              '<div class="admin-row"><div class="who"><b>' + esc(a.email || '(email tercatat setelah login pertama)') +
              (me ? ' <span class="badge info">Anda</span>' : '') + '</b>' +
              '<small>UID ' + esc(a.uid) + (a.lastLogin ? ' · login terakhir ' + esc(U.fmtDateShort(String(a.lastLogin).slice(0, 10))) : '') + '</small></div>' +
              (me ? '' : '<button type="button" class="btn xs danger" data-act="remove-admin" data-uid="' + esc(a.uid) + '" data-email="' + esc(a.email || '') + '">Cabut akses</button>') +
              '</div>'
            );
          })
          .join('') || '<div class="admin-row muted">Belum ada admin.</div>';
    } catch (e) {
      el = $('#admin-list');
      if (el) el.innerHTML = '<div class="admin-row bad">' + esc(NAF.cloud.errorText(e)) + '</div>';
    }
  }
  function pwInput(name, ac) {
    return (
      '<span class="pw-wrap"><input class="inp" type="password" name="' + name + '" autocomplete="' + ac + '" spellcheck="false">' +
      '<button type="button" class="pw-eye" data-act="pw-toggle" aria-label="Tampilkan password" title="Tampilkan password">' + icon('eye') + '</button></span>'
    );
  }
  function errText(e) {
    return state.cloud || (NAF.cloud && NAF.cloud.enabled()) ? NAF.cloud.errorText(e) : (e && e.message) || String(e);
  }
  /* Dialog berisi formulir; tetap terbuka sampai isian valid atau dibatalkan. */
  function formModal(opts) {
    return new Promise(function (resolve) {
      var dlg = $('#modal');
      dlg.innerHTML =
        '<form class="modal-box" novalidate autocomplete="off">' +
        '<h3>' + esc(opts.title) + '</h3>' +
        '<div class="modal-body">' + opts.body + '<p class="form-msg err" hidden></p></div>' +
        '<div class="modal-actions"><button type="button" class="btn" data-x>Batal</button>' +
        '<button type="submit" class="btn primary">' + esc(opts.okLabel || 'Simpan') + '</button></div></form>';
      var form = dlg.querySelector('form');
      var msg = form.querySelector('.form-msg');
      var done = false;
      form.querySelector('[data-x]').addEventListener('click', function () {
        dlg.close();
      });
      form.addEventListener('submit', async function (ev) {
        ev.preventDefault();
        var btn = form.querySelector('[type="submit"]');
        btn.disabled = true;
        msg.hidden = true;
        try {
          var res = await opts.submit(form);
          done = true;
          dlg.close();
          resolve(res);
        } catch (e) {
          msg.textContent = errText(e);
          msg.hidden = false;
          btn.disabled = false;
        }
      });
      dlg.onclose = function () {
        if (!done) resolve(null);
      };
      dlg.returnValue = '';
      dlg.showModal();
      var first = form.querySelector('input');
      if (first) first.focus();
    });
  }
  async function addAdminDialog() {
    var res = await formModal({
      title: 'Tambah admin',
      okLabel: 'Tambah admin',
      body:
        '<p>Buat akun login baru yang langsung menjadi admin. Berikan email dan password awal kepada orangnya, lalu minta ia menggantinya lewat <i>Pengaturan → Ganti password</i>.</p>' +
        field('Email', '<input class="inp" type="email" name="email" spellcheck="false">') +
        field('Password awal', pwInput('password', 'new-password'), { help: 'Minimal 8 karakter.' }) +
        '<details class="more"><summary>Orangnya sudah punya akun login?</summary>' +
        '<p class="hint">Jika ia sudah bisa login tetapi melihat pesan "belum punya akses", minta ia mengirim <b>kode akses (UID)</b> yang tampil di layarnya, lalu tempel di sini. Kolom password dikosongkan saja.</p>' +
        field('Kode akses (UID)', '<input class="inp mono" name="uid" spellcheck="false">') +
        '</details>',
      submit: async function (f) {
        var email = f.email.value.trim();
        var pw = f.password.value;
        var uid = f.uid.value.trim();
        if (uid) {
          await NAF.cloud.addAdminByUid(uid, email);
          return email || uid;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Isi email yang valid.');
        if (pw.length < 8) throw new Error('Password awal minimal 8 karakter.');
        try {
          await NAF.cloud.addAdmin(email, pw);
        } catch (e) {
          if (e && e.code === 'auth/email-already-in-use') {
            f.querySelector('details').open = true;
            throw new Error('Email ini sudah punya akun login. Minta orangnya login di NAF Order, lalu tempel kode akses (UID) yang tampil di layarnya pada kolom di bawah.');
          }
          throw e;
        }
        return email;
      }
    });
    if (res) {
      toast(res + ' sekarang admin.', 'ok', 5000);
      loadAdmins();
    }
  }
  async function changePasswordDialog() {
    var ok = await formModal({
      title: 'Ganti password',
      okLabel: 'Simpan password',
      body:
        field('Password sekarang', pwInput('current', 'current-password')) +
        field('Password baru', pwInput('next', 'new-password'), { help: 'Minimal 8 karakter.' }) +
        field('Ulangi password baru', pwInput('again', 'new-password')),
      submit: async function (f) {
        if (!f.current.value) throw new Error('Isi password sekarang.');
        if (f.next.value.length < 8) throw new Error('Password baru minimal 8 karakter.');
        if (f.next.value !== f.again.value) throw new Error('Ulangan password baru tidak sama.');
        try {
          await NAF.cloud.changePassword(f.current.value, f.next.value);
        } catch (e) {
          if (/invalid-credential|wrong-password|invalid-login-credentials/.test((e && e.code) || '')) throw new Error('Password sekarang salah.');
          throw e;
        }
        return true;
      }
    });
    if (ok) toast('Password diganti.', 'ok');
  }
  async function removeAdmin(el) {
    var uid = el.dataset.uid;
    var who = el.dataset.email || uid;
    var ok = await confirmBox(
      'Cabut akses admin?',
      '<p><b>' + esc(who) + '</b> tidak akan bisa membuka data lagi. Akun loginnya tetap ada (bisa dihapus di Firebase Console → Authentication) dan bisa dijadikan admin lagi kapan saja.</p>',
      'Cabut akses',
      true
    );
    if (!ok) return;
    try {
      await NAF.cloud.removeAdmin(uid);
      toast('Akses ' + who + ' dicabut.', 'ok');
      loadAdmins();
    } catch (e) {
      toast(NAF.cloud.errorText(e), 'danger', 7000);
    }
  }
  async function logout() {
    var n = NAF.cloud.pending();
    if (n > 0) {
      var ok = await confirmBox(
        'Keluar sekarang?',
        '<p>Masih ada <b>' + n + ' perubahan</b> yang belum terkirim ke server' + (navigator.onLine ? '' : ' (sedang offline)') + '. Jika keluar sekarang, perubahan itu bisa hilang.</p>',
        'Tetap keluar',
        true
      );
      if (!ok) return;
    }
    await flushSave();
    state.ready = false;
    toast('Keluar…', 'info', 0);
    await NAF.cloud.signOut();
    location.replace(location.pathname + location.search);
  }
  function updateKopPreview() {
    var img = $('#kop-img');
    if (img) img.src = state.settings.company.letterhead || C.DEFAULT_LETTERHEAD;
  }
  function updateNextNumbers() {
    DOC_KEYS.forEach(function (k) {
      setC('next-' + k, U.previewNextNo(k, state.settings, state.orders));
    });
  }
  async function updateStorageInfo() {
    var el = $('#storage-info');
    if (!el) return;
    if (state.cloud) {
      var cp = [state.orders.length + ' order di server'];
      cp.push(NAF.cloud.cacheMode() === 'persistent' ? 'salinan offline aktif di komputer ini' : 'tanpa salinan offline di komputer ini');
      if (state.lastBackup) cp.push('backup terakhir ' + esc(U.fmtDateShort(state.lastBackup.slice(0, 10))));
      el.innerHTML = cp.join(' · ');
      return;
    }
    var persisted = await NAF.store.persisted();
    var parts = [state.orders.length + ' order tersimpan'];
    if (NAF.store.volatile) parts.push('<b class="bad">penyimpanan sementara (data hilang saat tab ditutup)</b>');
    else parts.push(persisted ? 'penyimpanan permanen aktif' : 'penyimpanan biasa (aktifkan dengan memasang aplikasi)');
    if (state.lastBackup) parts.push('backup terakhir ' + esc(U.fmtDateShort(state.lastBackup.slice(0, 10))));
    el.innerHTML = parts.join(' · ');
  }
  function downscaleImage(dataUrl, maxW) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        if (img.naturalWidth <= maxW && /^data:image\/(png|jpeg)/.test(dataUrl)) {
          resolve(dataUrl);
          return;
        }
        var w = Math.min(maxW, img.naturalWidth);
        var h = Math.round((img.naturalHeight * w) / img.naturalWidth);
        var cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        var g = cv.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, w, h);
        g.drawImage(img, 0, 0, w, h);
        resolve(cv.toDataURL('image/png'));
      };
      img.onerror = function () {
        reject(new Error('format gambar tidak didukung'));
      };
      img.src = dataUrl;
    });
  }
  function reencodeJpeg(dataUrl, maxW, quality) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var w = Math.min(maxW, img.naturalWidth);
        var h = Math.round((img.naturalHeight * w) / img.naturalWidth);
        var cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        var g = cv.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, w, h);
        g.drawImage(img, 0, 0, w, h);
        resolve(cv.toDataURL('image/jpeg', quality));
      };
      img.onerror = function () {
        reject(new Error('format gambar tidak didukung'));
      };
      img.src = dataUrl;
    });
  }
  /* Dokumen Firestore maksimal 1 MB: kecilkan kop surat bila perlu. */
  async function fitForCloud(url) {
    var LIMIT = 900000;
    if (url.length <= LIMIT) return url;
    var widths = [2600, 2000, 1600];
    for (var i = 0; i < widths.length; i++) {
      var j = await reencodeJpeg(url, widths[i], 0.88);
      if (j.length <= LIMIT) return j;
    }
    throw new Error('ukuran gambar terlalu besar untuk disimpan di server. Kecilkan dulu gambarnya.');
  }
  async function uploadLetterhead() {
    var files = await pickFile('image/png,image/jpeg,image/webp');
    if (!files.length) return;
    try {
      var url = await U.readFileAs(files[0], 'dataurl');
      url = await downscaleImage(url, 2600);
      if (state.cloud) url = await fitForCloud(url);
      state.settings.company.letterhead = url;
      await NAF.store.saveSettings(state.settings);
      updateKopPreview();
      toast('Kop surat diganti.', 'ok');
    } catch (e) {
      toast('Gambar tidak bisa dipakai: ' + (e.message || e), 'danger');
    }
  }
  async function downloadBackup() {
    await flushSave();
    var data = await NAF.store.exportBackup();
    var blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    U.downloadBlob(blob, 'backup-naf-order-' + U.todayISO() + '.json');
    state.lastBackup = new Date().toISOString();
    await NAF.store.setMeta('lastBackup', state.lastBackup);
    toast('Backup diunduh (' + data.orders.length + ' order).', 'ok');
    var bn = $('#backup-banner');
    if (bn) bn.remove();
    updateStorageInfo();
  }
  async function reloadState() {
    state.settings = await NAF.store.loadSettings();
    U.setNumberStyle(state.settings.defaults.numberStyle);
    state.orders = (await NAF.store.listOrders()).map(function (o) {
      return U.normalizeOrder(o, state.settings);
    });
  }
  async function restoreBackup() {
    var files = await pickFile('.json,application/json');
    if (!files.length) return;
    var data;
    try {
      data = JSON.parse(await U.readFileAs(files[0], 'text'));
    } catch (e) {
      toast('File tidak bisa dibaca sebagai backup.', 'danger');
      return;
    }
    if (!data || data.app !== 'naf-order' || !Array.isArray(data.orders)) {
      toast('File ini bukan backup NAF Order.', 'danger');
      return;
    }
    var where = state.cloud ? 'di server (untuk semua admin)' : 'di browser ini';
    // file berisi pengaturan saja (mis. pengaturan-awal-naf.json): nilainya ditimpakan ke pengaturan sekarang
    if (!data.orders.length && data.settings && typeof data.settings === 'object' && data.importSettings) {
      var PARTS = { company: 'profil perusahaan', defaults: 'nilai bawaan order', numbering: 'penomoran', texts: 'teks dokumen', ui: 'tampilan' };
      var parts = Object.keys(data.settings)
        .filter(function (k) {
          return PARTS[k];
        })
        .map(function (k) {
          return PARTS[k];
        });
      var okSet = await confirmBox(
        'Terapkan pengaturan?',
        '<p>File ini berisi <b>pengaturan saja</b> (' + esc(parts.join(', ') || 'pengaturan') + ').</p>' +
          '<p>Nilai di file ini menggantikan pengaturan yang sama ' + where + '. Bagian lain dan data order tidak berubah.</p>',
        'Terapkan'
      );
      if (!okSet) return;
      try {
        state.settings = U.mergeDeep(U.clone(state.settings), U.clone(data.settings));
        await NAF.store.saveSettings(state.settings);
        U.setNumberStyle(state.settings.defaults.numberStyle);
        toast('Pengaturan diterapkan.', 'ok');
        state.route = { name: 'restored' };
        route();
      } catch (e) {
        toast(e.message || String(e), 'danger', 7000);
      }
      return;
    }
    var choice = await modal({
      title: 'Pulihkan backup',
      body:
        '<p>Backup berisi <b>' + data.orders.length + ' order</b>' + (data.exportedAt ? ' (dibuat ' + esc(U.fmtDateShort(String(data.exportedAt).slice(0, 10))) + ')' : '') + '.</p>' +
        '<ul class="opts"><li><b>Gabungkan</b>: order di backup ditambahkan, order yang sama diganti versi backup. Pengaturan tidak berubah.</li>' +
        '<li><b>Ganti semua</b>: semua data dan pengaturan ' + where + ' dihapus, lalu diganti isi backup.</li></ul>',
      actions: [
        { label: 'Batal', value: 'cancel' },
        { label: 'Ganti semua', value: 'replace', cls: 'danger' },
        { label: 'Gabungkan', value: 'merge', cls: 'primary' }
      ]
    });
    if (choice !== 'merge' && choice !== 'replace') return;
    try {
      await flushSave();
      var res = await NAF.store.importBackup(data, choice);
      await reloadState();
      toast(res.orders + ' order dipulihkan.', 'ok');
      state.route = { name: 'restored' };
      route();
    } catch (e) {
      toast(e.message || String(e), 'danger', 7000);
    }
  }
  async function clearAll() {
    if (state.cloud) {
      var v = await modal({
        title: 'Hapus semua data di server?',
        body:
          '<p>Semua <b>' + state.orders.length + ' order</b> dan pengaturan akan dihapus permanen dari server, untuk semua admin. ' +
          'Paket gratis Firebase tidak punya backup otomatis, jadi data tidak bisa dikembalikan tanpa file backup Anda sendiri.</p>' +
          '<p>Unduh backup terlebih dahulu. Ketik <b>HAPUS</b> untuk melanjutkan:</p>' +
          '<input class="inp" name="confirm-text" autocomplete="off" spellcheck="false" aria-label="Ketik HAPUS">',
        actions: [
          { label: 'Batal', value: 'cancel' },
          { label: 'Hapus semua', value: 'ok', cls: 'danger solid' }
        ]
      });
      var typed = ($('#modal [name="confirm-text"]') || {}).value || '';
      if (v !== 'ok') return;
      if (typed.trim().toUpperCase() !== 'HAPUS') {
        toast('Tidak jadi menghapus: ketik HAPUS untuk mengonfirmasi.', 'warn', 5000);
        return;
      }
    } else {
      var ok = await confirmBox(
        'Hapus semua data?',
        '<p>Semua <b>' + state.orders.length + ' order</b> dan pengaturan di browser ini akan dihapus permanen dan tidak bisa dikembalikan.</p><p>Sebaiknya unduh backup terlebih dahulu.</p>',
        'Hapus semua',
        true
      );
      if (!ok) return;
    }
    dirty.clear();
    await NAF.store.clearAll();
    state.lastBackup = null;
    await reloadState();
    toast('Semua data dihapus.', 'ok');
    state.route = { name: 'cleared' };
    if (location.hash !== '#/settings') location.hash = '#/settings';
    else route();
  }

  // ---------- PWA ----------
  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }
  function updateInstallUI() {
    $$('[data-install-btn]').forEach(function (b) {
      b.hidden = !state.installPrompt;
    });
    var hint = $('#install-hint');
    if (hint) {
      if (isStandalone()) hint.textContent = 'Aplikasi sudah berjalan sebagai aplikasi desktop.';
      else if (state.installPrompt) hint.textContent = 'Klik tombol di atas untuk memasang NAF Order seperti program biasa (muncul di Start Menu / desktop).';
      else if (!/^https?:$/.test(location.protocol)) hint.textContent = 'Pemasangan aplikasi hanya tersedia jika dibuka lewat alamat web (GitHub Pages), bukan dari file lokal.';
      else hint.textContent = 'Jika tombol tidak muncul: di Chrome/Edge buka menu ⋮ → "Cast, save, and share / Apps" → "Install NAF Order", atau klik ikon pasang di kolom alamat.';
    }
  }
  async function installApp() {
    if (!state.installPrompt) {
      updateInstallUI();
      toast('Gunakan menu browser: ⋮ → Install / Pasang aplikasi.', 'info', 6000);
      return;
    }
    state.installPrompt.prompt();
    try {
      await state.installPrompt.userChoice;
    } catch (e) {
      /* abaikan */
    }
    state.installPrompt = null;
    updateInstallUI();
  }
  function setupPWA() {
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      var reg = function () {
        navigator.serviceWorker.register('sw.js').catch(function (e) {
          console.warn('[NAF] service worker gagal:', e);
        });
      };
      if (document.readyState === 'complete') reg();
      else window.addEventListener('load', reg);
    }
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      state.installPrompt = e;
      updateInstallUI();
    });
    window.addEventListener('appinstalled', function () {
      state.installPrompt = null;
      updateInstallUI();
      toast('NAF Order terpasang. Buka dari Start Menu atau ikon desktop.', 'ok', 6000);
    });
  }
  function syncInfo() {
    var n = NAF.cloud.pending();
    if (!navigator.onLine) return { cls: 'off', text: n ? 'Offline · ' + n + ' perubahan menunggu' : 'Offline · data dari salinan terakhir' };
    if (n) return { cls: 'busy', text: 'Menyinkronkan ' + n + ' perubahan…' };
    return { cls: 'ok', text: 'Tersinkron dengan server' };
  }
  function updateSideMeta() {
    var el = $('#side-meta');
    if (!el) return;
    if (state.cloud) {
      var s = syncInfo();
      el.innerHTML =
        '<span class="sync" title="' + esc(s.text) + '"><i class="sync-dot ' + s.cls + '"></i>' + esc(s.text) + '</span><br>' +
        state.orders.length + ' order · Versi ' + esc(C.APP_VERSION);
      return;
    }
    el.innerHTML =
      (NAF.store.volatile ? '<b class="bad">Penyimpanan sementara</b><br>' : '') +
      state.orders.length + ' order · tersimpan di browser ini<br>Versi ' + esc(C.APP_VERSION);
  }
  function renderSideUser() {
    var el = $('#side-user');
    if (!el) return;
    if (!state.cloud || !state.user) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.innerHTML =
      '<div class="su-email" title="' + esc(state.user.email) + '"><small>Masuk sebagai</small>' + esc(state.user.email) + '</div>' +
      '<button type="button" class="btn sm" data-act="logout" title="Keluar">' + icon('logout') + '<span>Keluar</span></button>';
  }

  // ======================================================
  //  LOGIN (mode server)
  // ======================================================
  function authShell(inner) {
    return (
      '<div class="auth-wrap"><div class="auth-card">' +
      '<div class="auth-brand"><img src="logo-mark.png" alt=""><div><b>NAF Order</b><span>CV NAF TRINERGI GROUP</span></div></div>' +
      inner +
      '</div></div>'
    );
  }
  function lockScreen() {
    state.ready = false;
    document.body.classList.add('locked');
    var su = $('#side-user');
    if (su) su.hidden = true;
  }
  function setBootMsg(text) {
    $('#view').innerHTML = '<div class="boot">' + esc(text) + '</div>';
  }
  function renderLogin() {
    lockScreen();
    var rem = true;
    try {
      rem = localStorage.getItem('naf-remember') !== '0';
    } catch (e) {
      /* abaikan */
    }
    document.title = 'Masuk · NAF Order';
    $('#view').innerHTML = authShell(
      '<h1>Masuk</h1><p class="sub">Khusus admin CV NAF TRINERGI GROUP.</p>' +
        '<form id="login-form" class="auth-form" novalidate>' +
        field('Email', '<input class="inp" type="email" name="email" autocomplete="username" spellcheck="false">') +
        field('Password', pwInput('password', 'current-password')) +
        '<div class="auth-row"><label class="check"><input type="checkbox" name="remember"' + (rem ? ' checked' : '') + '><span>Ingat saya di komputer ini</span></label>' +
        '<button type="button" class="linkish" data-act="pw-forgot">Lupa password?</button></div>' +
        '<p class="form-msg" id="login-msg" hidden></p>' +
        '<button type="submit" class="btn primary block">Masuk</button>' +
        '</form>' +
        '<p class="auth-note">' + icon('lock') + '<span>Data order hanya bisa dibuka admin yang terdaftar. Jangan centang "Ingat saya" di komputer umum atau milik orang lain.</span></p>'
    );
    var em = $('#login-form [name="email"]');
    if (em) em.focus();
  }
  function loginMsg(text, tone) {
    var el = $('#login-msg');
    if (!el) return;
    el.className = 'form-msg ' + (tone || 'err');
    el.textContent = text;
    el.hidden = !text;
  }
  async function submitLogin(form) {
    var email = form.email.value.trim();
    var pw = form.password.value;
    if (!email || !pw) {
      loginMsg('Isi email dan password.');
      (email ? form.password : form.email).focus();
      return;
    }
    var btn = form.querySelector('[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Memeriksa…';
    loginMsg('');
    try {
      var user = await NAF.cloud.signIn(email, pw, form.remember.checked);
      await enterApp(user);
    } catch (e) {
      console.warn(e);
      btn.disabled = false;
      btn.textContent = 'Masuk';
      loginMsg(NAF.cloud.errorText(e));
      form.password.select();
    }
  }
  async function forgotPassword() {
    var form = $('#login-form');
    if (!form) return;
    var email = form.email.value.trim();
    if (!email) {
      loginMsg('Isi email Anda dulu, lalu klik "Lupa password?" lagi.');
      form.email.focus();
      return;
    }
    try {
      await NAF.cloud.resetPassword(email);
      loginMsg('Jika email itu terdaftar, link untuk membuat password baru sudah dikirim ke ' + email + '. Periksa juga folder Spam.', 'ok');
    } catch (e) {
      loginMsg(NAF.cloud.errorText(e));
    }
  }
  function renderNoAccess(user, revoked) {
    lockScreen();
    var u = user || {};
    document.title = 'NAF Order';
    $('#view').innerHTML = authShell(
      '<h1>' + (revoked ? 'Akses dicabut' : 'Belum punya akses') + '</h1>' +
        '<p class="sub">Akun <b>' + esc(u.email || '') + '</b> ' + (revoked ? 'tidak lagi terdaftar sebagai admin NAF Order.' : 'belum terdaftar sebagai admin NAF Order.') + '</p>' +
        '<p class="auth-p">Kirim kode akses di bawah ini ke salah satu admin. Admin menambahkannya di <b>Pengaturan → Akun &amp; admin → Tambah admin</b>, lalu klik <b>Coba lagi</b>.</p>' +
        '<div class="uid-box"><code id="uid-code">' + esc(u.uid || '') + '</code>' +
        '<button type="button" class="btn sm" data-act="copy-uid" data-uid="' + esc(u.uid || '') + '">' + icon('copy') + 'Salin</button></div>' +
        '<div class="row-btns mt"><button type="button" class="btn primary" data-act="reload">' + icon('refresh') + 'Coba lagi</button>' +
        '<button type="button" class="btn" data-act="logout">' + icon('logout') + 'Keluar</button></div>'
    );
  }
  function renderFatal(title, msg, canLogout) {
    lockScreen();
    $('#view').innerHTML = authShell(
      '<h1>' + esc(title) + '</h1><p class="sub">' + esc(msg) + '</p>' +
        '<div class="row-btns mt"><button type="button" class="btn primary" data-act="reload">' + icon('refresh') + 'Coba lagi</button>' +
        (canLogout ? '<button type="button" class="btn" data-act="logout">' + icon('logout') + 'Keluar</button>' : '') +
        '</div>'
    );
  }

  // ---------- perubahan dari komputer lain ----------
  function typingInView() {
    var a = document.activeElement;
    var v = $('#view');
    return !!(a && v && v.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }
  function rerenderView() {
    var y = window.scrollY;
    var r = state.route.name;
    if (r === 'editor') renderEditor(state.editor.id, state.editor.doc);
    else if (r === 'settings') renderSettings();
    else if (r === 'home') renderHome();
    window.scrollTo(0, y);
  }
  var remoteToast = null;
  function remoteNotice(text) {
    if (remoteToast && remoteToast.isConnected) remoteToast.remove();
    remoteToast = toast(text, 'info', 0, { act: 'show-remote', label: 'Tampilkan' });
  }
  function onRemoteOrders(changes) {
    var cur = currentOrder();
    var curId = cur && cur.id;
    var touchedCur = false;
    var removedCur = false;
    var n = 0;
    changes.forEach(function (ch) {
      // perubahan sendiri, atau order yang sedang diedit & belum tersimpan: versi lokal yang dipakai
      if (ch.local || dirty.has(ch.id)) return;
      var idx = -1;
      for (var i = 0; i < state.orders.length; i++) {
        if (state.orders[i].id === ch.id) {
          idx = i;
          break;
        }
      }
      if (ch.type === 'removed') {
        if (idx < 0) return;
        state.orders.splice(idx, 1);
        n++;
        if (ch.id === curId) removedCur = true;
        return;
      }
      var o = U.normalizeOrder(ch.data, state.settings);
      if (idx >= 0) state.orders[idx] = o;
      else state.orders.push(o);
      n++;
      if (ch.id === curId) touchedCur = true;
    });
    if (!n || !state.ready) return;
    if (removedCur) {
      toast('Order yang sedang dibuka dihapus oleh admin lain.', 'warn', 7000);
      state.route = { name: 'deleted' };
      location.hash = '#/';
      return;
    }
    var r = state.route.name;
    if (r === 'home') refreshHome();
    else if (r === 'settings') {
      updateNextNumbers();
      updateStorageInfo();
    } else if (r === 'editor' && touchedCur) {
      if (typingInView()) remoteNotice('Order ini baru diubah di komputer lain.');
      else rerenderView();
    }
    updateSideMeta();
  }
  function onRemoteApp(ids) {
    if (!state.ready) return;
    var r = state.route.name;
    if (ids.indexOf('meta') >= 0) {
      state.lastBackup = NAF.cloud.meta('lastBackup') || state.lastBackup;
      if (r === 'settings') updateStorageInfo();
    }
    var setChanged = ids.indexOf('settings') >= 0 || ids.indexOf('letterhead') >= 0;
    if (setChanged && !settingsDirty) {
      state.settings = NAF.cloud.buildSettings();
      U.setNumberStyle(state.settings.defaults.numberStyle);
      if (r === 'settings') {
        if (typingInView()) remoteNotice('Pengaturan baru diubah di komputer lain.');
        else rerenderView();
        return;
      }
      if (r === 'editor') {
        refreshComputed();
        renderPreviewSoon();
        return;
      }
    }
    if (r === 'home') refreshHome();
  }
  function onCloudError(e) {
    if (e && e.code === 'permission-denied') {
      renderNoAccess(NAF.cloud.userInfo(), true);
      return;
    }
    toast('Gagal sinkron dengan server: ' + NAF.cloud.errorText(e), 'danger', 9000);
  }

  // ======================================================
  //  EVENT
  // ======================================================
  function autoGrow(el) {
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight + 2, 420) + 'px';
  }
  function readInput(el) {
    var kind = el.dataset.kind;
    if (el.type === 'checkbox') return el.checked;
    var v = el.value;
    if (kind === 'money') return v.trim() === '' ? '' : U.parseMoney(v);
    if (kind === 'num') return v.trim() === '' ? '' : U.parseNum(v);
    if (kind === 'int') return v.trim() === '' ? '' : parseInt(v, 10) || 0;
    return v;
  }
  function closeMenus(except) {
    $$('.menu').forEach(function (m) {
      if (m !== except) m.hidden = true;
    });
  }
  var ACTIONS = {
    filter: function (el) {
      state.filter.status = el.dataset.k;
      $$('.chip-btn').forEach(function (b) {
        b.classList.toggle('on', b === el);
      });
      renderOrderRows();
    },
    'dup-order': function (el) {
      duplicate(el.dataset.id);
    },
    'del-order': function (el) {
      removeOrder(el.dataset.id);
    },
    'dup-current': function () {
      duplicate(state.editor.id);
    },
    'del-current': function () {
      removeOrder(state.editor.id);
    },
    'toggle-cancel': function () {
      var o = currentOrder();
      if (!o) return;
      o.cancelled = !o.cancelled;
      markDirty(o);
      refreshComputed();
      toast(o.cancelled ? 'Order ditandai batal.' : 'Order diaktifkan lagi.', 'info');
    },
    'item-add': addItem,
    'item-del': function (el) {
      delItem(el.dataset.id);
    },
    'item-up': function (el) {
      moveItem(el.dataset.id, -1);
    },
    'item-down': function (el) {
      moveItem(el.dataset.id, 1);
    },
    'undo-item': undoItem,
    'price-from-cost': function (el) {
      priceFromCost(el.dataset.id);
    },
    'auto-no': function (el) {
      autoNumber(el.dataset.doc);
    },
    'show-doc': function (el) {
      showDoc(el.dataset.doc);
    },
    print: function () {
      printDocs([state.editor.doc]);
    },
    'print-numbered': function () {
      var o = currentOrder();
      if (!o) return;
      var list = DOC_KEYS.filter(function (k) {
        return o[k] && o[k].no;
      });
      printDocs(list.length ? list : DOC_KEYS.slice());
    },
    'print-all': function () {
      printDocs(DOC_KEYS.slice());
    },
    'print-menu': function () {
      var m = $('#print-menu');
      if (m) {
        m.hidden = !m.hidden;
        closeMenus(m);
      }
    },
    'export-xlsx': exportXlsx,
    'export-rekap': exportRekap,
    'import-xlsx': importXlsx,
    backup: downloadBackup,
    restore: restoreBackup,
    'clear-all': clearAll,
    'kop-upload': uploadLetterhead,
    'kop-reset': function () {
      state.settings.company.letterhead = '';
      NAF.store.saveSettings(state.settings);
      updateKopPreview();
      toast('Kop surat dikembalikan ke bawaan.', 'ok');
    },
    install: installApp,
    reload: function () {
      location.reload();
    },
    logout: logout,
    'change-pw': changePasswordDialog,
    'add-admin': addAdminDialog,
    'remove-admin': removeAdmin,
    'pw-forgot': forgotPassword,
    'pw-toggle': function (el) {
      var inp = el.parentNode && el.parentNode.querySelector('input');
      if (!inp) return;
      var show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      el.setAttribute('aria-label', show ? 'Sembunyikan password' : 'Tampilkan password');
      el.classList.toggle('on', show);
      inp.focus();
    },
    'copy-uid': function (el) {
      var v = el.dataset.uid || '';
      var done = function () {
        toast('Kode akses disalin.', 'ok');
      };
      var manual = function () {
        var code = $('#uid-code');
        if (code) window.getSelection().selectAllChildren(code);
        toast('Tekan Ctrl+C untuk menyalin kode yang sudah dipilih.', 'info', 5000);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(done, manual);
      else manual();
    },
    'show-remote': function () {
      rerenderView();
    }
  };
  function onClick(ev) {
    var a = ev.target.closest('[data-act]');
    if (a && !a.disabled) {
      var fn = ACTIONS[a.dataset.act];
      if (fn) {
        ev.preventDefault();
        if (a.dataset.act !== 'print-menu') closeMenus();
        fn(a, ev);
      }
      return;
    }
    if (!ev.target.closest('.split')) closeMenus();
    var row = ev.target.closest('tr[data-open]');
    if (row) location.hash = '#/order/' + row.dataset.open;
  }
  function onInput(ev) {
    var el = ev.target;
    if (el.tagName === 'TEXTAREA' && el.classList.contains('auto')) autoGrow(el);
    var o;
    if (el.dataset.bind) {
      o = currentOrder();
      if (!o) return;
      U.setPath(o, el.dataset.bind, readInput(el));
      markDirty(o);
      refreshComputed();
      renderPreviewSoon();
      return;
    }
    if (el.dataset.item) {
      o = currentOrder();
      if (!o) return;
      var it = o.items.find(function (x) {
        return x.id === el.dataset.item;
      });
      if (!it) return;
      var f = el.dataset.f;
      if (el.type === 'checkbox') it[f] = el.checked;
      else if (f === 'price' || f === 'cost') it[f] = U.parseMoney(el.value);
      else if (f === 'qty') it[f] = el.value.trim() === '' ? 0 : U.parseNum(el.value);
      else it[f] = el.value;
      markDirty(o);
      if (['name', 'desc', 'qty', 'unit', 'price'].indexOf(f) >= 0 && el.closest('#items-body')) {
        var sb = $('#ship-body');
        if (sb) sb.innerHTML = shipRows(o);
      }
      refreshComputed();
      renderPreviewSoon();
      return;
    }
    if (el.dataset.set) {
      var path = el.dataset.set;
      var val = readInput(el);
      U.setPath(state.settings, path, val);
      saveSettingsSoon();
      if (path === 'defaults.numberStyle') U.setNumberStyle(val);
      updateNextNumbers();
      return;
    }
    if (el.dataset.filter) {
      state.filter[el.dataset.filter] = el.value;
      renderOrderRows();
    }
  }
  function onChange(ev) {
    var el = ev.target;
    if (el.dataset.print) {
      setPrintPref(el.dataset.print, el.value);
      return;
    }
    if (el.dataset.change === 'toggle-cost') {
      state.settings.ui.showCost = el.checked;
      saveSettingsSoon();
      var c = $('[data-card="items"]');
      if (c) c.classList.toggle('show-cost', el.checked);
      return;
    }
    if (el.dataset.bind === 'customer.name') fillCustomer(el.value);
    if (el.dataset.item && el.dataset.f === 'name') fillItem(el.dataset.item, el.value);
  }
  function onFocusIn(ev) {
    var el = ev.target;
    if (!el || !el.classList) return;
    if (el.classList.contains('money') && el.value.trim() !== '') el.value = String(U.parseMoney(el.value));
    var cardEl = el.closest && el.closest('.doc-card');
    if (cardEl && state.route.name === 'editor' && cardEl.dataset.doc !== state.editor.doc) showDoc(cardEl.dataset.doc);
  }
  function onFocusOut(ev) {
    var el = ev.target;
    if (el && el.classList && el.classList.contains('money') && el.value.trim() !== '') el.value = U.fmtNum(U.parseMoney(el.value));
  }
  function onSubmit(ev) {
    if (ev.target && ev.target.id === 'login-form') {
      ev.preventDefault();
      submitLogin(ev.target);
    }
  }
  function onKey(ev) {
    if ((ev.ctrlKey || ev.metaKey) && (ev.key === 's' || ev.key === 'S')) {
      ev.preventDefault();
      flushSave().then(function () {
        toast('Tersimpan.', 'ok', 1500);
      });
    }
    if (ev.key === 'Escape') closeMenus();
    if (ev.key === 'Enter' && ev.target.matches && ev.target.matches('tr[data-open]')) location.hash = '#/order/' + ev.target.dataset.open;
  }

  // ======================================================
  //  MULAI
  // ======================================================
  async function loadState() {
    await reloadState();
    state.lastBackup = (await NAF.store.getMeta('lastBackup')) || null;
    // order kosong yang tertinggal (mis. tab ditutup saat order baru) dibersihkan
    var cur = parseHash();
    var now = Date.now();
    var stale = state.orders.filter(function (o) {
      if (!isPristine(o) || (cur.name === 'editor' && cur.id === o.id)) return false;
      if (!state.cloud) return true;
      // mode server: jangan ganggu order baru milik admin lain yang mungkin sedang dibuka
      var t = Date.parse(o.updatedAt || o.createdAt || '');
      return !t || now - t > 12 * 3600 * 1000;
    });
    if (stale.length) {
      state.orders = state.orders.filter(function (o) {
        return stale.indexOf(o) < 0;
      });
      stale.forEach(function (o) {
        NAF.store.deleteOrder(o.id).catch(function () {});
      });
    }
  }
  async function bootLocal() {
    try {
      await NAF.store.init();
      await loadState();
    } catch (e) {
      console.error(e);
      $('#view').innerHTML = '<div class="page"><div class="card empty-card"><h2>Gagal memuat data</h2><p>' + esc(e.message || e) + '</p></div></div>';
      return;
    }
    state.ready = true;
    await route();
    if (NAF.store.volatile) toast('Penyimpanan browser tidak tersedia. Data hanya tersimpan sementara.', 'danger', 9000);
    NAF.store.persist();
  }
  async function bootCloud() {
    state.cloud = true;
    lockScreen();
    setBootMsg('Memeriksa login…');
    var user;
    try {
      user = await NAF.cloud.currentUser();
    } catch (e) {
      console.error(e);
      renderFatal('Modul login tidak bisa dimuat', 'Periksa koneksi internet, lalu klik Coba lagi. (' + ((e && e.message) || e) + ')');
      return;
    }
    if (!user) renderLogin();
    else await enterApp(user);
  }
  var cloudHooked = false;
  async function enterApp(user) {
    setBootMsg('Memuat data…');
    var access;
    try {
      access = await NAF.cloud.openForUser(user);
    } catch (e) {
      console.error(e);
      renderFatal('Gagal memeriksa akses', NAF.cloud.errorText(e), true);
      return;
    }
    if (!access.ok) {
      renderNoAccess(user);
      return;
    }
    state.user = { uid: user.uid, email: user.email || '' };
    NAF.store = NAF.cloud.store;
    try {
      await NAF.cloud.start({ orders: onRemoteOrders, app: onRemoteApp, error: onCloudError });
      await loadState();
    } catch (e) {
      console.error(e);
      if (e && e.code === 'permission-denied') renderNoAccess(user);
      else renderFatal('Gagal memuat data', NAF.cloud.errorText(e), true);
      return;
    }
    if (!cloudHooked) {
      cloudHooked = true;
      NAF.cloud.onSync(updateSideMeta);
      window.addEventListener('online', updateSideMeta);
      window.addEventListener('offline', updateSideMeta);
      // keluar / ganti akun di tab lain → muat ulang halaman ini juga
      NAF.cloud.onAuthChange(function (u) {
        if (state.user && (!u || u.uid !== state.user.uid)) location.reload();
      });
    }
    state.ready = true;
    state.route = { name: 'login' };
    document.body.classList.remove('locked');
    document.title = 'NAF Order — CV NAF TRINERGI GROUP';
    renderSideUser();
    await route();
    if (access.offline) toast('Sedang offline: menampilkan data terakhir di komputer ini. Perubahan dikirim otomatis saat online.', 'warn', 8000);
  }
  async function boot() {
    state.print = loadPrintPref();
    applyPageCss();
    document.addEventListener('submit', onSubmit);
    document.addEventListener('click', onClick);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    document.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', route);
    window.addEventListener('beforeprint', function () {
      if (state.printing) return;
      var o = currentOrder();
      if (!o) return;
      var root = $('#print-root');
      root.innerHTML = NAF.docs.render(state.editor.doc, o, state.settings);
      layoutForPrint(root);
      state.prevTitle = document.title;
      document.title = NAF.docs.fileBase(state.editor.doc, o);
      document.body.classList.add('printing');
      state.printing = true;
    });
    window.addEventListener('afterprint', endPrint);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') flushSave();
    });
    window.addEventListener('pagehide', function () {
      flushSave();
    });
    setupPWA();
    try {
      await NAF.configReady; // konfigurasi Firebase dari firebase-config.txt
    } catch (e) {
      /* tetap lanjut dengan nilai di config.js */
    }
    if (NAF.cloud && NAF.cloud.enabled()) await bootCloud();
    else await bootLocal();
  }

  NAF.app = { state: state, route: route };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
