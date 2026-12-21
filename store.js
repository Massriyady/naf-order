/* NAF Order — penyimpanan lokal (IndexedDB) + backup/restore. */
(function () {
  'use strict';
  var NAF = (window.NAF = window.NAF || {});
  var DB_NAME = 'naf-order';
  var DB_VER = 1;
  var dbPromise = null;
  var memory = null; // cadangan jika IndexedDB tidak tersedia

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!('indexedDB' in window) || !window.indexedDB) {
        reject(new Error('IndexedDB tidak tersedia'));
        return;
      }
      var req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('orders')) db.createObjectStore('orders', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      };
      req.onsuccess = function () {
        resolve(req.result);
      };
      req.onerror = function () {
        reject(req.error || new Error('Gagal membuka database'));
      };
      req.onblocked = function () {
        reject(new Error('Database sedang dipakai versi lain aplikasi. Tutup tab lain lalu muat ulang.'));
      };
    });
    return dbPromise;
  }
  function reqP(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () {
        resolve(req.result);
      };
      req.onerror = function () {
        reject(req.error);
      };
    });
  }
  function txDone(t) {
    return new Promise(function (resolve, reject) {
      t.oncomplete = function () {
        resolve();
      };
      t.onerror = function () {
        reject(t.error);
      };
      t.onabort = function () {
        reject(t.error || new Error('Transaksi dibatalkan'));
      };
    });
  }

  async function getAll(store) {
    if (memory) return Array.from(memory[store].values()).map(NAF.util.clone);
    var db = await open();
    return reqP(db.transaction(store).objectStore(store).getAll());
  }
  async function getKV(key) {
    if (memory) return NAF.util.clone(memory.kv.get(key));
    var db = await open();
    return reqP(db.transaction('kv').objectStore('kv').get(key));
  }
  async function setKV(key, val) {
    if (memory) {
      memory.kv.set(key, NAF.util.clone(val));
      return;
    }
    var db = await open();
    var t = db.transaction('kv', 'readwrite');
    t.objectStore('kv').put(val, key);
    return txDone(t);
  }
  async function putOrders(list) {
    if (memory) {
      list.forEach(function (o) {
        memory.orders.set(o.id, NAF.util.clone(o));
      });
      return;
    }
    var db = await open();
    var t = db.transaction('orders', 'readwrite');
    var s = t.objectStore('orders');
    list.forEach(function (o) {
      s.put(o);
    });
    return txDone(t);
  }
  async function deleteOrder(id) {
    if (memory) {
      memory.orders.delete(id);
      return;
    }
    var db = await open();
    var t = db.transaction('orders', 'readwrite');
    t.objectStore('orders').delete(id);
    return txDone(t);
  }
  async function clearAll() {
    if (memory) {
      memory.orders.clear();
      memory.kv.clear();
      return;
    }
    var db = await open();
    var t = db.transaction(['orders', 'kv'], 'readwrite');
    t.objectStore('orders').clear();
    t.objectStore('kv').clear();
    return txDone(t);
  }

  function validOrder(o) {
    return o && typeof o === 'object' && typeof o.id === 'string' && o.id && Array.isArray(o.items);
  }

  NAF.store = {
    volatile: false,

    init: async function () {
      try {
        await open();
      } catch (e) {
        console.warn('[NAF] IndexedDB gagal, memakai memori sementara:', e);
        memory = { orders: new Map(), kv: new Map() };
        this.volatile = true;
      }
    },

    loadSettings: async function () {
      var saved = null;
      try {
        saved = await getKV('settings');
      } catch (e) {
        console.warn(e);
      }
      return NAF.util.mergeDeep(NAF.util.clone(NAF.config.DEFAULT_SETTINGS), saved || {});
    },
    saveSettings: function (s) {
      return setKV('settings', NAF.util.clone(s));
    },
    getMeta: function (key) {
      return getKV('meta:' + key);
    },
    setMeta: function (key, val) {
      return setKV('meta:' + key, val);
    },

    listOrders: function () {
      return getAll('orders');
    },
    saveOrder: function (o) {
      return putOrders([NAF.util.clone(o)]);
    },
    saveOrders: function (list) {
      return putOrders(list.map(NAF.util.clone));
    },
    deleteOrder: deleteOrder,
    clearAll: clearAll,

    exportBackup: async function () {
      return {
        app: 'naf-order',
        version: 1,
        appVersion: NAF.config.APP_VERSION,
        exportedAt: new Date().toISOString(),
        settings: (await getKV('settings')) || null,
        orders: await getAll('orders')
      };
    },

    /* mode: 'merge' (gabungkan, ID sama ditimpa) atau 'replace' (hapus semua lalu isi) */
    importBackup: async function (data, mode) {
      if (!data || data.app !== 'naf-order' || !Array.isArray(data.orders)) {
        throw new Error('File ini bukan backup NAF Order.');
      }
      var orders = data.orders.filter(validOrder);
      if (mode === 'replace') await clearAll();
      if (data.settings && (mode === 'replace' || data.importSettings)) await setKV('settings', data.settings);
      await putOrders(orders);
      return { orders: orders.length, skipped: data.orders.length - orders.length };
    },

    persist: async function () {
      try {
        if (navigator.storage && navigator.storage.persist) {
          if (await navigator.storage.persisted()) return true;
          return await navigator.storage.persist();
        }
      } catch (e) {
        /* abaikan */
      }
      return false;
    },
    persisted: async function () {
      try {
        if (navigator.storage && navigator.storage.persisted) return await navigator.storage.persisted();
      } catch (e) {
        /* abaikan */
      }
      return false;
    }
  };
})();
