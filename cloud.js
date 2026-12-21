/*
 * NAF Order — login admin & data bersama di Firebase (Authentication + Firestore).
 *
 * - Login memakai email + password (Firebase Authentication).
 * - Data order & pengaturan disimpan di Firestore. Aturan keamanan Firestore
 *   hanya mengizinkan akun yang terdaftar di koleksi "admins" (ID dokumen = UID).
 * - Data juga disalin ke komputer (cache offline) jika "Ingat saya" dicentang,
 *   sehingga aplikasi tetap bisa dipakai saat internet putus; perubahan dikirim
 *   otomatis begitu online lagi.
 */
(function () {
  'use strict';
  var NAF = (window.NAF = window.NAF || {});
  var C = NAF.config;
  var U = NAF.util;

  var REMEMBER_KEY = 'naf-remember';
  var ADMIN_KEY = 'naf-admin-uid';
  var BATCH = 400;

  var fb = null; // modul SDK: { app, auth, fs }
  var app = null;
  var auth = null;
  var db = null;
  var cacheMode = '';
  var unsubs = [];
  var handlers = null;
  var ready = false;
  var ordersMap = new Map();
  var appDocs = {}; // settings, letterhead, meta
  var pending = 0;
  var syncFns = [];

  function enabled() {
    var f = C.FIREBASE || {};
    return !!(f.apiKey && f.projectId && f.appId);
  }

  function loadSdk() {
    if (fb) return Promise.resolve(fb);
    var base = C.FIREBASE_SDK;
    return Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]).then(function (m) {
      fb = { app: m[0], auth: m[1], fs: m[2] };
      return fb;
    });
  }

  function remember() {
    try {
      return localStorage.getItem(REMEMBER_KEY) !== '0';
    } catch (e) {
      return true;
    }
  }
  function setLS(k, v) {
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch (e) {
      /* abaikan */
    }
  }
  function getLS(k) {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  }

  function withTimeout(p, ms, msg) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () {
        var e = new Error(msg || 'Server tidak merespons. Periksa koneksi internet.');
        e.code = 'timeout';
        reject(e);
      }, ms);
      p.then(
        function (v) {
          clearTimeout(t);
          resolve(v);
        },
        function (e) {
          clearTimeout(t);
          reject(e);
        }
      );
    });
  }

  // ---------- pesan galat (Bahasa Indonesia) ----------
  function errorText(e) {
    var code = (e && e.code) || '';
    var map = {
      'auth/invalid-credential': 'Email atau password salah.',
      'auth/wrong-password': 'Email atau password salah.',
      'auth/user-not-found': 'Email atau password salah.',
      'auth/invalid-login-credentials': 'Email atau password salah.',
      'auth/invalid-email': 'Format email tidak valid.',
      'auth/missing-password': 'Password belum diisi.',
      'auth/user-disabled': 'Akun ini dinonaktifkan.',
      'auth/too-many-requests': 'Terlalu banyak percobaan. Tunggu beberapa menit atau gunakan "Lupa password?".',
      'auth/network-request-failed': 'Tidak ada koneksi internet.',
      'auth/email-already-in-use': 'Email ini sudah terdaftar sebagai akun.',
      'auth/weak-password': 'Password terlalu lemah (minimal 8 karakter).',
      'auth/password-does-not-meet-requirements': 'Password belum memenuhi syarat keamanan.',
      'auth/requires-recent-login': 'Demi keamanan, keluar lalu masuk lagi sebelum mengganti password.',
      'auth/operation-not-allowed': 'Metode login ini belum diaktifkan di Firebase.',
      'auth/admin-restricted-operation': 'Pendaftaran akun baru dinonaktifkan di Firebase.',
      'permission-denied': 'Akses ditolak. Akun ini bukan admin, atau aksesnya sudah dicabut.',
      unavailable: 'Server tidak bisa dihubungi (offline).',
      'failed-precondition': 'Operasi tidak bisa dijalankan saat ini. Tutup tab NAF Order lain lalu coba lagi.',
      'resource-exhausted': 'Kuota harian Firebase habis. Coba lagi besok.',
      timeout: 'Server tidak merespons. Periksa koneksi internet.'
    };
    if (map[code]) return map[code];
    if (/api-key/.test(code)) return 'Konfigurasi Firebase (apiKey) tidak valid. Salin ulang konfigurasi dari Firebase Console ke file firebase-config.txt.';
    var m = (e && e.message) || String(e || 'Terjadi kesalahan.');
    return m.replace(/^Firebase:\s*/, '').replace(/\s*\(auth\/[^)]+\)\.?$/, '');
  }

  // ---------- auth ----------
  async function initAuth() {
    await loadSdk();
    if (!app) {
      app = fb.app.initializeApp(C.FIREBASE);
      auth = fb.auth.initializeAuth(app, {
        persistence: [fb.auth.indexedDBLocalPersistence, fb.auth.browserLocalPersistence, fb.auth.browserSessionPersistence]
      });
      try {
        auth.languageCode = 'id';
      } catch (e) {
        /* abaikan */
      }
    }
    return auth;
  }
  async function currentUser() {
    await initAuth();
    if (auth.authStateReady) await auth.authStateReady();
    else
      await new Promise(function (resolve) {
        var un = fb.auth.onAuthStateChanged(auth, function () {
          setTimeout(function () {
            un();
          }, 0);
          resolve();
        });
      });
    return auth.currentUser;
  }
  function onAuthChange(fn) {
    if (!auth) return function () {};
    return fb.auth.onAuthStateChanged(auth, fn);
  }
  async function signIn(email, password, rememberMe) {
    await initAuth();
    await fb.auth.setPersistence(auth, rememberMe ? fb.auth.indexedDBLocalPersistence : fb.auth.browserSessionPersistence);
    setLS(REMEMBER_KEY, rememberMe ? '1' : '0');
    var cred = await fb.auth.signInWithEmailAndPassword(auth, String(email || '').trim(), password);
    return cred.user;
  }
  async function resetPassword(email) {
    await initAuth();
    await fb.auth.sendPasswordResetEmail(auth, String(email || '').trim());
  }
  async function changePassword(current, next) {
    var user = auth && auth.currentUser;
    if (!user) throw new Error('Belum login.');
    var cred = fb.auth.EmailAuthProvider.credential(user.email, current);
    await fb.auth.reauthenticateWithCredential(user, cred);
    await fb.auth.updatePassword(user, next);
  }
  function userInfo() {
    var u = auth && auth.currentUser;
    return u ? { uid: u.uid, email: u.email || '' } : null;
  }

  // ---------- database ----------
  function openDb() {
    if (db) return db;
    var mem = !remember();
    var settings = { ignoreUndefinedProperties: true };
    try {
      settings.localCache = mem ? fb.fs.memoryLocalCache() : fb.fs.persistentLocalCache({ tabManager: fb.fs.persistentMultipleTabManager() });
      db = fb.fs.initializeFirestore(app, settings);
      cacheMode = mem ? 'memory' : 'persistent';
    } catch (e) {
      console.warn('[NAF] cache offline Firestore tidak aktif:', e);
      db = fb.fs.getFirestore(app);
      cacheMode = 'memory';
    }
    return db;
  }

  /* Buka database untuk user yang sudah login lalu cek apakah ia admin. */
  async function openForUser(user) {
    openDb();
    var ref = fb.fs.doc(db, 'admins', user.uid);
    try {
      var snap = await withTimeout(fb.fs.getDoc(ref), 20000);
      if (!snap.exists()) {
        setLS(ADMIN_KEY, null);
        return { ok: false };
      }
      setLS(ADMIN_KEY, user.uid);
      var data = snap.data() || {};
      if (data.email !== user.email) {
        // catat email admin agar tampil di daftar admin (tidak perlu ditunggu)
        track(fb.fs.setDoc(ref, { email: user.email || '', lastLogin: new Date().toISOString() }, { merge: true }));
      }
      return { ok: true, role: data.role || 'admin' };
    } catch (e) {
      var code = e && e.code;
      if (code === 'unavailable' || code === 'timeout' || /offline/i.test((e && e.message) || '')) {
        // offline: izinkan jika komputer ini pernah memverifikasi admin yang sama
        return { ok: getLS(ADMIN_KEY) === user.uid, offline: true };
      }
      if (code === 'permission-denied') return { ok: false };
      throw e;
    }
  }

  function emitSync() {
    syncFns.forEach(function (fn) {
      try {
        fn(pending);
      } catch (e) {
        console.error(e);
      }
    });
  }
  function track(p) {
    pending++;
    emitSync();
    return p.then(
      function () {
        pending--;
        emitSync();
      },
      function (e) {
        pending--;
        emitSync();
        console.error('[NAF] gagal menyimpan ke server:', e);
        if (handlers && handlers.error) handlers.error(e);
      }
    );
  }

  function onOrdersSnap(snap) {
    var changes = [];
    snap.docChanges().forEach(function (ch) {
      var id = ch.doc.id;
      var removed = ch.type === 'removed';
      var data = removed ? null : ch.doc.data();
      if (removed) ordersMap.delete(id);
      else ordersMap.set(id, data);
      changes.push({ type: ch.type, id: id, data: data, local: !!ch.doc.metadata.hasPendingWrites });
    });
    if (ready && handlers && handlers.orders && changes.length) handlers.orders(changes);
  }
  function onAppSnap(snap) {
    var changed = [];
    snap.docChanges().forEach(function (ch) {
      var id = ch.doc.id;
      if (ch.type === 'removed') delete appDocs[id];
      else appDocs[id] = ch.doc.data();
      if (!ch.doc.metadata.hasPendingWrites) changed.push(id);
    });
    if (ready && handlers && handlers.app && changed.length) handlers.app(changed);
  }

  /* Mulai mendengarkan perubahan data. Selesai setelah data awal (cache/server) tersedia. */
  function start(h) {
    handlers = h || {};
    return new Promise(function (resolve, reject) {
      var gotOrders = false;
      var gotApp = false;
      var done = false;
      function check() {
        if (!done && gotOrders && gotApp) {
          done = true;
          ready = true;
          resolve();
        }
      }
      function fail(e) {
        if (!done) {
          done = true;
          reject(e);
        } else if (handlers.error) handlers.error(e);
      }
      unsubs.push(
        fb.fs.onSnapshot(
          fb.fs.collection(db, 'orders'),
          function (snap) {
            onOrdersSnap(snap);
            gotOrders = true;
            check();
          },
          fail
        )
      );
      unsubs.push(
        fb.fs.onSnapshot(
          fb.fs.collection(db, 'app'),
          function (snap) {
            onAppSnap(snap);
            gotApp = true;
            check();
          },
          fail
        )
      );
    });
  }

  function buildSettings() {
    var s = U.mergeDeep(U.clone(C.DEFAULT_SETTINGS), U.clone(appDocs.settings) || {});
    var lh = appDocs.letterhead && appDocs.letterhead.dataUrl;
    s.company.letterhead = lh || '';
    return s;
  }
  function hasSettings() {
    return !!appDocs.settings;
  }

  async function signOut() {
    unsubs.forEach(function (u) {
      try {
        u();
      } catch (e) {
        /* abaikan */
      }
    });
    unsubs = [];
    ready = false;
    handlers = null;
    if (db && pending > 0 && navigator.onLine) {
      // kirim dulu perubahan terakhir (masih dengan login aktif) sebelum keluar & cache dihapus
      try {
        await withTimeout(fb.fs.waitForPendingWrites(db), 8000);
      } catch (e) {
        console.warn('[NAF] sebagian perubahan belum terkirim:', e);
      }
    }
    setLS(ADMIN_KEY, null);
    try {
      if (auth) await fb.auth.signOut(auth);
    } catch (e) {
      console.warn(e);
    }
    if (db) {
      var persistent = cacheMode === 'persistent';
      try {
        await fb.fs.terminate(db);
        if (persistent) await fb.fs.clearIndexedDbPersistence(db);
      } catch (e) {
        console.warn('[NAF] cache offline tidak bisa dibersihkan (mungkin masih terbuka di tab lain):', e);
      }
      db = null;
    }
    ordersMap.clear();
    appDocs = {};
  }

  // ---------- admin ----------
  async function listAdmins() {
    var snap = await withTimeout(fb.fs.getDocs(fb.fs.collection(db, 'admins')), 20000);
    return snap.docs.map(function (d) {
      return Object.assign({ uid: d.id }, d.data());
    });
  }
  async function addAdmin(email, password) {
    email = String(email || '').trim();
    var app2 = fb.app.initializeApp(C.FIREBASE, 'naf-tambah-admin-' + Date.now());
    try {
      var auth2 = fb.auth.initializeAuth(app2, { persistence: fb.auth.inMemoryPersistence });
      var cred = await withTimeout(fb.auth.createUserWithEmailAndPassword(auth2, email, password), 30000);
      var uid = cred.user.uid;
      await withTimeout(
        fb.fs.setDoc(fb.fs.doc(db, 'admins', uid), {
          role: 'admin',
          email: email,
          addedAt: new Date().toISOString(),
          addedBy: (userInfo() || {}).email || ''
        }),
        30000
      );
      try {
        await fb.auth.signOut(auth2);
      } catch (e) {
        /* abaikan */
      }
      return uid;
    } finally {
      fb.app.deleteApp(app2).catch(function () {});
    }
  }
  async function addAdminByUid(uid, email) {
    uid = String(uid || '').trim();
    if (!/^[A-Za-z0-9]{20,40}$/.test(uid)) throw new Error('Kode akses (UID) tidak valid.');
    await withTimeout(
      fb.fs.setDoc(fb.fs.doc(db, 'admins', uid), {
        role: 'admin',
        email: String(email || '').trim(),
        addedAt: new Date().toISOString(),
        addedBy: (userInfo() || {}).email || ''
      }),
      30000
    );
  }
  async function removeAdmin(uid) {
    await withTimeout(fb.fs.deleteDoc(fb.fs.doc(db, 'admins', uid)), 30000);
  }

  // ---------- penyimpanan (antarmuka sama dengan NAF.store lokal) ----------
  function orderRef(id) {
    return fb.fs.doc(db, 'orders', id);
  }
  function appRef(id) {
    return fb.fs.doc(db, 'app', id);
  }
  function commitInBatches(ops) {
    // ops: [{ ref, data }] (data null = hapus). Ditulis lokal seketika, dikirim ke server di latar belakang.
    for (var i = 0; i < ops.length; i += BATCH) {
      var b = fb.fs.writeBatch(db);
      ops.slice(i, i + BATCH).forEach(function (op) {
        if (op.data == null) b.delete(op.ref);
        else b.set(op.ref, op.data);
      });
      track(b.commit());
    }
  }
  function writeSettings(s) {
    var copy = U.clone(s);
    var lh = (copy.company && copy.company.letterhead) || '';
    if (copy.company) copy.company.letterhead = '';
    appDocs.settings = U.clone(copy);
    track(fb.fs.setDoc(appRef('settings'), copy));
    var cur = (appDocs.letterhead && appDocs.letterhead.dataUrl) || '';
    if (lh !== cur) {
      if (lh) {
        appDocs.letterhead = { dataUrl: lh, updatedAt: new Date().toISOString() };
        track(fb.fs.setDoc(appRef('letterhead'), appDocs.letterhead));
      } else {
        delete appDocs.letterhead;
        track(fb.fs.deleteDoc(appRef('letterhead')));
      }
    }
  }
  function validOrder(o) {
    return o && typeof o === 'object' && typeof o.id === 'string' && o.id && !/\//.test(o.id) && Array.isArray(o.items);
  }

  var store = {
    volatile: false,
    cloud: true,
    init: function () {
      return Promise.resolve();
    },
    loadSettings: function () {
      return Promise.resolve(buildSettings());
    },
    saveSettings: function (s) {
      writeSettings(s);
      return Promise.resolve();
    },
    getMeta: function (key) {
      return Promise.resolve(appDocs.meta ? appDocs.meta[key] : undefined);
    },
    setMeta: function (key, val) {
      var o = {};
      o[key] = val;
      appDocs.meta = Object.assign({}, appDocs.meta || {}, o);
      track(fb.fs.setDoc(appRef('meta'), o, { merge: true }));
      return Promise.resolve();
    },
    listOrders: function () {
      return Promise.resolve(
        Array.from(ordersMap.values()).map(function (o) {
          return U.clone(o);
        })
      );
    },
    saveOrder: function (o) {
      return store.saveOrders([o]);
    },
    saveOrders: function (list) {
      list.forEach(function (o) {
        var data = U.clone(o);
        ordersMap.set(o.id, data);
        track(fb.fs.setDoc(orderRef(o.id), data));
      });
      return Promise.resolve();
    },
    deleteOrder: function (id) {
      ordersMap.delete(id);
      track(fb.fs.deleteDoc(orderRef(id)));
      return Promise.resolve();
    },
    clearAll: function () {
      var ops = Array.from(ordersMap.keys()).map(function (id) {
        return { ref: orderRef(id), data: null };
      });
      ['settings', 'letterhead', 'meta'].forEach(function (k) {
        ops.push({ ref: appRef(k), data: null });
      });
      ordersMap.clear();
      appDocs = {};
      commitInBatches(ops);
      return Promise.resolve();
    },
    exportBackup: function () {
      return Promise.resolve({
        app: 'naf-order',
        version: 1,
        appVersion: C.APP_VERSION,
        exportedAt: new Date().toISOString(),
        settings: appDocs.settings ? buildSettings() : null,
        orders: Array.from(ordersMap.values()).map(function (o) {
          return U.clone(o);
        })
      });
    },
    /* mode: 'merge' (gabungkan, ID sama ditimpa) atau 'replace' (hapus semua lalu isi) */
    importBackup: async function (data, mode) {
      if (!data || data.app !== 'naf-order' || !Array.isArray(data.orders)) {
        throw new Error('File ini bukan backup NAF Order.');
      }
      var orders = data.orders.filter(validOrder);
      if (mode === 'replace') await store.clearAll();
      if (data.settings && (mode === 'replace' || data.importSettings)) {
        writeSettings(U.mergeDeep(U.clone(C.DEFAULT_SETTINGS), U.clone(data.settings)));
      }
      var ops = orders.map(function (o) {
        var c = U.clone(o);
        ordersMap.set(c.id, c);
        return { ref: orderRef(c.id), data: c };
      });
      commitInBatches(ops);
      return { orders: orders.length, skipped: data.orders.length - orders.length };
    },
    persist: function () {
      return Promise.resolve(true);
    },
    persisted: function () {
      return Promise.resolve(true);
    }
  };

  NAF.cloud = {
    enabled: enabled,
    initAuth: initAuth,
    currentUser: currentUser,
    onAuthChange: onAuthChange,
    signIn: signIn,
    signOut: signOut,
    resetPassword: resetPassword,
    changePassword: changePassword,
    userInfo: userInfo,
    openForUser: openForUser,
    start: start,
    buildSettings: buildSettings,
    hasSettings: hasSettings,
    listAdmins: listAdmins,
    addAdmin: addAdmin,
    addAdminByUid: addAdminByUid,
    removeAdmin: removeAdmin,
    errorText: errorText,
    pending: function () {
      return pending;
    },
    meta: function (key) {
      return appDocs.meta ? appDocs.meta[key] : undefined;
    },
    onSync: function (fn) {
      syncFns.push(fn);
    },
    cacheMode: function () {
      return cacheMode;
    },
    store: store
  };
})();
