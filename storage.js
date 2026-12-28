(function (root) {
  const Dates =
    root.GratitudeDates ||
    (typeof require === "function" ? require("./dates.js") : null);
  const PREFIX = "gratitude.v1.";
  const SNAPSHOT_KEY = "gratitude.v1.snapshot";
  const DB_NAME = "gratitude";
  const DB_VERSION = 1;
  const STORE = "entries";

  const memory = {
    ready: false,
    healthy: false,
    entries: {},
  };

  let dbPromise = null;

  function emptyItems() {
    return ["", "", ""];
  }

  function cloneItems(items) {
    return [0, 1, 2].map((i) => String(items?.[i] ?? ""));
  }

  function hasContent(items) {
    return cloneItems(items).some((item) => item.trim());
  }

  function isDateKey(key) {
    return Boolean(Dates && Dates.parseLocalDateKey(key));
  }

  function normalizeEntry(value) {
    if (value == null) return null;
    let items = null;
    let updatedAt = 0;
    if (Array.isArray(value)) {
      items = value;
    } else if (typeof value === "object") {
      if (Array.isArray(value.items)) items = value.items;
      else if (Array.isArray(value.entries)) items = value.entries;
      if (typeof value.updatedAt === "number" && Number.isFinite(value.updatedAt)) {
        updatedAt = value.updatedAt;
      } else if (typeof value.updatedAt === "string" && value.updatedAt.trim()) {
        const parsed = Date.parse(value.updatedAt);
        if (Number.isFinite(parsed)) updatedAt = parsed;
      }
    }
    if (!items) return null;
    const cleaned = cloneItems(items).map((item) => item.slice(0, 400));
    if (!hasContent(cleaned) && updatedAt === 0) {
      return { items: cleaned, updatedAt: 0, empty: true };
    }
    return { items: cleaned, updatedAt: updatedAt || 0 };
  }

  function parseStoredValue(raw) {
    if (raw == null || raw === "") return { ok: true, entry: null };
    if (typeof raw !== "string") {
      const entry = normalizeEntry(raw);
      return entry ? { ok: true, entry } : { ok: false, entry: null };
    }
    try {
      const parsed = JSON.parse(raw);
      const entry = normalizeEntry(parsed);
      if (!entry) return { ok: false, entry: null };
      return { ok: true, entry };
    } catch (err) {
      return { ok: false, entry: null };
    }
  }

  function cloneMap(map) {
    const next = {};
    Object.keys(map || {}).forEach((key) => {
      const entry = map[key];
      if (!entry) return;
      next[key] = { items: cloneItems(entry.items), updatedAt: entry.updatedAt || 0 };
    });
    return next;
  }

  function contentCount(map) {
    return Object.keys(map || {}).filter((key) => hasContent(map[key] && map[key].items)).length;
  }

  function mergeEntry(current, incoming) {
    if (!incoming) return current || null;
    if (!current) return incoming;
    const currentTime = current.updatedAt || 0;
    const incomingTime = incoming.updatedAt || 0;
    if (incomingTime > currentTime) return incoming;
    if (currentTime > incomingTime) return current;
    if (!hasContent(current.items) && hasContent(incoming.items)) return incoming;
    return current;
  }

  function mergeMaps() {
    const result = {};
    for (let i = 0; i < arguments.length; i += 1) {
      const map = arguments[i] || {};
      Object.keys(map).forEach((key) => {
        if (!isDateKey(key)) return;
        const incoming = normalizeEntry(map[key]);
        if (!incoming || incoming.empty) return;
        if (!hasContent(incoming.items)) return;
        const merged = mergeEntry(result[key], incoming);
        if (merged && hasContent(merged.items)) {
          result[key] = { items: cloneItems(merged.items), updatedAt: merged.updatedAt || 0 };
        }
      });
    }
    return result;
  }

  function recoverMissing(target, source) {
    const next = cloneMap(target);
    Object.keys(source || {}).forEach((key) => {
      if (!isDateKey(key) || next[key]) return;
      const entry = normalizeEntry(source[key]);
      if (entry && hasContent(entry.items)) {
        next[key] = { items: cloneItems(entry.items), updatedAt: entry.updatedAt || 0 };
      }
    });
    return next;
  }

  function readLocalStorageMap() {
    const result = { ok: true, map: {}, corrupt: [], empty: true };
    try {
      if (typeof localStorage === "undefined") {
        result.ok = false;
        return result;
      }
      const keys = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key) keys.push(key);
      }
      keys.forEach((key) => {
        if (!key.startsWith(PREFIX) || key === SNAPSHOT_KEY) return;
        const dateKey = key.slice(PREFIX.length);
        if (!isDateKey(dateKey)) return;
        result.empty = false;
        let raw;
        try {
          raw = localStorage.getItem(key);
        } catch (err) {
          result.ok = false;
          result.corrupt.push(dateKey);
          return;
        }
        const parsed = parseStoredValue(raw);
        if (!parsed.ok) {
          result.corrupt.push(dateKey);
          return;
        }
        if (parsed.entry && hasContent(parsed.entry.items)) {
          result.map[dateKey] = {
            items: cloneItems(parsed.entry.items),
            updatedAt: parsed.entry.updatedAt || 0,
          };
        }
      });
    } catch (err) {
      result.ok = false;
    }
    return result;
  }

  function readSnapshotMap() {
    const result = { ok: true, map: {}, empty: true };
    try {
      if (typeof localStorage === "undefined") {
        result.ok = false;
        return result;
      }
      const raw = localStorage.getItem(SNAPSHOT_KEY);
      if (!raw) return result;
      result.empty = false;
      const parsed = JSON.parse(raw);
      const entries = parsed && typeof parsed === "object" ? parsed.entries || parsed : null;
      if (!entries || typeof entries !== "object" || Array.isArray(entries)) {
        result.ok = false;
        return result;
      }
      Object.keys(entries).forEach((key) => {
        if (!isDateKey(key)) return;
        const entry = normalizeEntry(entries[key]);
        if (entry && hasContent(entry.items)) {
          result.map[key] = {
            items: cloneItems(entry.items),
            updatedAt: entry.updatedAt || 0,
          };
        }
      });
    } catch (err) {
      result.ok = false;
    }
    return result;
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      try {
        if (typeof indexedDB === "undefined") {
          resolve(null);
          return;
        }
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE)) {
            db.createObjectStore(STORE, { keyPath: "dateKey" });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
      } catch (err) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  function readIndexedDbMap() {
    return openDb().then(
      (db) =>
        new Promise((resolve) => {
          const result = { ok: true, map: {}, empty: true };
          if (!db) {
            result.ok = false;
            resolve(result);
            return;
          }
          try {
            const tx = db.transaction(STORE, "readonly");
            const store = tx.objectStore(STORE);
            const request = store.getAll();
            request.onsuccess = () => {
              const rows = Array.isArray(request.result) ? request.result : [];
              rows.forEach((row) => {
                if (!row || !isDateKey(row.dateKey)) return;
                result.empty = false;
                const entry = normalizeEntry(row);
                if (entry && hasContent(entry.items)) {
                  result.map[row.dateKey] = {
                    items: cloneItems(entry.items),
                    updatedAt: entry.updatedAt || 0,
                  };
                }
              });
              resolve(result);
            };
            request.onerror = () => {
              result.ok = false;
              resolve(result);
            };
          } catch (err) {
            result.ok = false;
            resolve(result);
          }
        })
    );
  }

  function writeLocalStorageMap(map, removedKeys) {
    try {
      if (typeof localStorage === "undefined") return false;
      const nextKeys = Object.keys(map).filter((key) => isDateKey(key) && hasContent(map[key].items));
      nextKeys.forEach((dateKey) => {
        const payload = JSON.stringify({
          items: cloneItems(map[dateKey].items),
          updatedAt: map[dateKey].updatedAt || Date.now(),
        });
        localStorage.setItem(PREFIX + dateKey, payload);
      });
      (removedKeys || []).forEach((dateKey) => {
        if (isDateKey(dateKey)) localStorage.removeItem(PREFIX + dateKey);
      });
      return true;
    } catch (err) {
      return false;
    }
  }

  function writeSnapshot(map, removedKeys) {
    try {
      if (typeof localStorage === "undefined") return false;
      const existing = readSnapshotMap();
      const merged = mergeMaps(existing.ok ? existing.map : {}, map);
      (removedKeys || []).forEach((dateKey) => {
        delete merged[dateKey];
      });
      const payload = JSON.stringify({
        savedAt: Date.now(),
        entries: cloneMap(merged),
      });
      if (!payload || payload === "{}") return false;
      localStorage.setItem(SNAPSHOT_KEY, payload);
      return true;
    } catch (err) {
      return false;
    }
  }

  function writeIndexedDbMap(map, removedKeys) {
    return openDb().then(
      (db) =>
        new Promise((resolve) => {
          if (!db) {
            resolve(false);
            return;
          }
          try {
            const tx = db.transaction(STORE, "readwrite");
            const store = tx.objectStore(STORE);
            Object.keys(map).forEach((dateKey) => {
              if (!isDateKey(dateKey) || !hasContent(map[dateKey].items)) return;
              store.put({
                dateKey,
                items: cloneItems(map[dateKey].items),
                updatedAt: map[dateKey].updatedAt || Date.now(),
              });
            });
            (removedKeys || []).forEach((dateKey) => {
              if (isDateKey(dateKey)) store.delete(dateKey);
            });
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
            tx.onabort = () => resolve(false);
          } catch (err) {
            resolve(false);
          }
        })
    );
  }

  function persistMirrors(map, removedKeys) {
    const removed = Array.isArray(removedKeys) ? removedKeys.filter(isDateKey) : [];
    const local = readLocalStorageMap();
    return readIndexedDbMap().then((idb) => {
      const merged = mergeMaps(map, local.ok ? local.map : {}, idb.ok ? idb.map : {});
      removed.forEach((dateKey) => {
        delete merged[dateKey];
      });
      if (memory.ready) {
        memory.entries = mergeMaps(memory.entries, merged);
        removed.forEach((dateKey) => {
          delete memory.entries[dateKey];
        });
      }
      const localOk = writeLocalStorageMap(merged, removed);
      writeSnapshot(merged, removed);
      return writeIndexedDbMap(merged, removed).then((idbOk) => localOk || idbOk);
    });
  }

  function ready() {
    if (memory.ready) return Promise.resolve(cloneMap(memory.entries));
    const local = readLocalStorageMap();
    const snapshot = readSnapshotMap();
    return readIndexedDbMap().then((idb) => {
      const anyReadable = local.ok || idb.ok || snapshot.ok;
      if (!anyReadable) {
        memory.entries = {};
        memory.healthy = false;
        memory.ready = true;
        return cloneMap(memory.entries);
      }

      let merged = mergeMaps(local.map, idb.map);
      const storesEmpty = contentCount(local.map) === 0 && contentCount(idb.map) === 0;
      const storeDamaged = !local.ok || !idb.ok || local.corrupt.length > 0;
      const bothStoresCleared = local.ok && local.empty && idb.ok && idb.empty;

      if (snapshot.ok && contentCount(snapshot.map) > 0) {
        if (storesEmpty && (bothStoresCleared || storeDamaged || local.empty || idb.empty)) {
          merged = mergeMaps(merged, snapshot.map);
        } else if (storeDamaged) {
          merged = recoverMissing(merged, snapshot.map);
        }
      }

      if (local.corrupt.length) {
        local.corrupt.forEach((dateKey) => {
          if (merged[dateKey]) return;
          const fallback = (idb.map && idb.map[dateKey]) || (snapshot.map && snapshot.map[dateKey]);
          if (fallback && hasContent(fallback.items)) {
            merged[dateKey] = {
              items: cloneItems(fallback.items),
              updatedAt: fallback.updatedAt || 0,
            };
          }
        });
      }

      memory.entries = merged;
      memory.healthy = true;
      memory.ready = true;
      return persistMirrors(memory.entries).then(() => cloneMap(memory.entries));
    });
  }

  function getItems(dateKey) {
    const entry = memory.entries[dateKey];
    return entry ? cloneItems(entry.items) : emptyItems();
  }

  function hasEntry(dateKey) {
    return hasContent(getItems(dateKey));
  }

  function getAll() {
    return cloneMap(memory.entries);
  }

  function saveDay(dateKey, items) {
    if (!memory.ready || !memory.healthy) return Promise.resolve(false);
    if (!isDateKey(dateKey)) return Promise.resolve(false);
    const cleaned = cloneItems(items).map((item) => item.slice(0, 400));
    const previous = cloneMap(memory.entries);
    const removed = [];
    if (hasContent(cleaned)) {
      memory.entries[dateKey] = { items: cleaned, updatedAt: Date.now() };
    } else {
      delete memory.entries[dateKey];
      removed.push(dateKey);
    }
    return persistMirrors(memory.entries, removed).then((ok) => {
      if (!ok) {
        memory.entries = previous;
        return false;
      }
      return true;
    });
  }

  function exportPayload() {
    return {
      app: "GRATITUDE",
      version: 1,
      exportedAt: new Date().toISOString(),
      entries: cloneMap(memory.entries),
    };
  }

  function parseBackup(raw) {
    let parsed = raw;
    if (typeof raw === "string") {
      try {
        parsed = JSON.parse(raw);
      } catch (err) {
        return { ok: false, error: "That file is not valid JSON.", entries: {} };
      }
    }
    if (!parsed || typeof parsed !== "object") {
      return { ok: false, error: "That backup is missing gratitude entries.", entries: {} };
    }

    let source = null;
    if (parsed.entries && typeof parsed.entries === "object" && !Array.isArray(parsed.entries)) {
      source = parsed.entries;
    } else if (Array.isArray(parsed.entries)) {
      source = {};
      parsed.entries.forEach((row) => {
        if (row && isDateKey(row.date || row.dateKey)) {
          source[row.date || row.dateKey] = row;
        }
      });
    } else if (Array.isArray(parsed)) {
      source = {};
      parsed.forEach((row) => {
        if (row && isDateKey(row.date || row.dateKey)) {
          source[row.date || row.dateKey] = row;
        }
      });
    } else {
      source = parsed;
    }

    const entries = {};
    let validDays = 0;
    Object.keys(source).forEach((key) => {
      const dateKey = key.startsWith(PREFIX) ? key.slice(PREFIX.length) : key;
      if (!isDateKey(dateKey)) return;
      const entry = normalizeEntry(source[key]);
      if (!entry || !hasContent(entry.items)) return;
      entries[dateKey] = { items: cloneItems(entry.items), updatedAt: entry.updatedAt || 0 };
      validDays += 1;
    });

    if (!validDays) {
      return { ok: false, error: "No gratitude days were found in that file.", entries: {} };
    }
    return { ok: true, entries, validDays };
  }

  function mergeBackup(incoming) {
    if (!memory.ready || !memory.healthy) return Promise.resolve({ ok: false, added: 0, updated: 0 });
    const before = cloneMap(memory.entries);
    const merged = mergeMaps(memory.entries, incoming);
    let added = 0;
    let updated = 0;
    Object.keys(merged).forEach((key) => {
      if (!before[key]) added += 1;
      else if (
        before[key].updatedAt !== merged[key].updatedAt ||
        before[key].items.join("\n") !== merged[key].items.join("\n")
      ) {
        updated += 1;
      }
    });
    memory.entries = merged;
    return persistMirrors(memory.entries).then((ok) => {
      if (!ok) {
        memory.entries = before;
        return { ok: false, added: 0, updated: 0 };
      }
      return { ok: true, added, updated, kept: Object.keys(before).length };
    });
  }

  function requestPersistence() {
    try {
      if (typeof navigator !== "undefined" && navigator.storage && typeof navigator.storage.persist === "function") {
        return navigator.storage.persist().catch(() => false);
      }
    } catch (err) {
      return Promise.resolve(false);
    }
    return Promise.resolve(false);
  }

  const api = {
    PREFIX,
    SNAPSHOT_KEY,
    emptyItems,
    cloneItems,
    hasContent,
    normalizeEntry,
    parseStoredValue,
    mergeMaps,
    recoverMissing,
    parseBackup,
    ready,
    getItems,
    hasEntry,
    getAll,
    saveDay,
    exportPayload,
    mergeBackup,
    requestPersistence,
    _memory: memory,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.GratitudeStorage = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
