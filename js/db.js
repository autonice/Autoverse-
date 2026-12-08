/* AutoVerse – IndexedDB-Schicht
   Stores:
   - saves:     {id, name, created, updated, deleted, data}  (ein kompletter Spielstand)
   - photos:    {id, saveId, blob}
   - snapshots: {id, saveId, ts, reason, data}               (Wiederherstellungspunkte)
   - meta:      {key, value}
*/
(function (AV) {
  'use strict';
  const DB_NAME = 'autoverse';
  const DB_VERSION = 1;
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('saves')) db.createObjectStore('saves', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('photos')) {
          const s = db.createObjectStore('photos', { keyPath: 'id' }); s.createIndex('saveId', 'saveId');
        }
        if (!db.objectStoreNames.contains('snapshots')) {
          const s = db.createObjectStore('snapshots', { keyPath: 'id' }); s.createIndex('saveId', 'saveId');
        }
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Datenbank ist blockiert. Bitte andere AutoVerse-Tabs schließen.'));
    });
    return dbp;
  }

  function tx(stores, mode, fn) {
    return open().then((db) => new Promise((resolve, reject) => {
      const t = db.transaction(stores, mode);
      let result;
      const out = fn(t, (r) => { result = r; });
      t.oncomplete = () => resolve(result !== undefined ? result : out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('Speichern abgebrochen'));
    }));
  }
  const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

  const DB = {
    open,
    get(store, key) { return open().then((db) => reqP(db.transaction(store).objectStore(store).get(key))); },
    getAll(store) { return open().then((db) => reqP(db.transaction(store).objectStore(store).getAll())); },
    getAllBy(store, index, value) { return open().then((db) => reqP(db.transaction(store).objectStore(store).index(index).getAll(value))); },
    put(store, value) { return tx([store], 'readwrite', (t) => { t.objectStore(store).put(value); }); },
    del(store, key) { return tx([store], 'readwrite', (t) => { t.objectStore(store).delete(key); }); },
    async getMeta(key, def) { const r = await DB.get('meta', key); return r ? r.value : def; },
    setMeta(key, value) { return DB.put('meta', { key, value }); },
    async deleteBySave(store, saveId) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = db.transaction(store, 'readwrite');
        const idx = t.objectStore(store).index('saveId');
        const r = idx.openKeyCursor(IDBKeyRange.only(saveId));
        r.onsuccess = () => { const c = r.result; if (c) { t.objectStore(store).delete(c.primaryKey); c.continue(); } };
        t.oncomplete = () => resolve(); t.onerror = () => reject(t.error);
      });
    }
  };
  AV.DB = DB;
})(window.AV);
