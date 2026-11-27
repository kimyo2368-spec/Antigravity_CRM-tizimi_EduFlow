import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, collection, getDocs, getDoc, setDoc, doc, onSnapshot, writeBatch } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { FIREBASE_CONFIG } from './src/config.js';
import { db } from './src/services/db.js';
import { showToast } from './src/utils/helpers.js';

console.log('[Firebase Sync] Initializing...');

const app = initializeApp(FIREBASE_CONFIG);
const fsDb = getFirestore(app);

const TABLES = ['branches', 'users', 'students', 'groups', 'payments', 'attendance', 'employeeAttendance', 'leads', 'expenses', 'homework', 'contracts'];
const BATCH_LIMIT = 450;

const lastTableMaps = {};
let lastSettingsJson = '{}';
let lastTgLogJson = '[]';
let syncReady = false;
let isPushing = false;
let hasQueuedPush = false;
let hadFailedPush = false;
let pushDebounceTimer = null;
let realtimeStarted = false;

function notify(msg, type = 'info') {
  try {
    if (typeof showToast === 'function') showToast(msg, type);
    else console.log(`[Toast ${type}] ${msg}`);
  } catch (e) {
    console.log(`[Toast ${type}] ${msg}`);
  }
}

function setTableSnapshot(table, rows) {
  const map = new Map();
  (rows || []).forEach((rec) => {
    if (rec && rec.id) {
      map.set(rec.id, { rec: rec, json: JSON.stringify(rec) });
    }
  });
  lastTableMaps[table] = map;
}

function hydrateSnapshotsFromDbState(state) {
  for (const table of TABLES) {
    setTableSnapshot(table, (state && state[table]) || []);
  }
  lastSettingsJson = JSON.stringify((state && state.settings) || {});
  lastTgLogJson = JSON.stringify((state && Array.isArray(state.telegramLog)) ? state.telegramLog.slice(-100) : []);
}

async function commitOpsInBatches(ops) {
  for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
    const chunk = ops.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(fsDb);
    for (const op of chunk) {
      const ref = doc(fsDb, op.table, op.id);
      if (op.type === 'delete') {
        batch.delete(ref);
      } else {
        batch.set(ref, op.data);
      }
    }
    await batch.commit();
    // Mark committed ops immediately so any partial network failure never replays finished chunks
    for (const op of chunk) {
      if (!lastTableMaps[op.table]) lastTableMaps[op.table] = new Map();
      if (op.type === 'delete') {
        lastTableMaps[op.table].delete(op.id);
      } else {
        lastTableMaps[op.table].set(op.id, { rec: op.data, json: op.json });
      }
    }
  }
}

function collectDeltaOps(currentDb, hints) {
  const ops = [];
  const fullSync = !hints || hints.full;
  const colsToCheck = fullSync ? TABLES : Object.keys((hints && hints.cols) || {});

  for (const table of colsToCheck) {
    if (!TABLES.includes(table)) continue;
    const newRecords = (currentDb && currentDb[table]) || [];
    if (!lastTableMaps[table]) lastTableMaps[table] = new Map();
    const lastMap = lastTableMaps[table];

    const colWide = fullSync || (hints.colsMode && hints.colsMode[table] === 'full');
    if (!colWide && hints && (hints.upserts[table] || hints.removes[table])) {
      const upsertIds = hints.upserts[table] || {};
      const removeIds = hints.removes[table] || {};
      const neededIds = Object.keys(upsertIds);
      if (neededIds.length > 0) {
        const wanted = new Set(neededIds);
        for (const rec of newRecords) {
          if (!rec || !rec.id || !wanted.has(rec.id)) continue;
          const nextJson = JSON.stringify(rec);
          const oldEntry = lastMap.get(rec.id);
          if (!oldEntry || oldEntry.json !== nextJson) {
            ops.push({ type: 'set', table: table, id: rec.id, data: rec, json: nextJson });
          }
          wanted.delete(rec.id);
          if (wanted.size === 0) break;
        }
      }
      for (const delId of Object.keys(removeIds)) {
        if (lastMap.has(delId)) {
          ops.push({ type: 'delete', table: table, id: delId });
        }
      }
      continue;
    }

    // O(N) Map-indexed diff for collection-wide updates (e.g., run-monthly-billing or offline reconnect)
    const seenIds = new Set();
    for (const rec of newRecords) {
      if (!rec || !rec.id) continue;
      seenIds.add(rec.id);
      const nextJson = JSON.stringify(rec);
      const oldEntry = lastMap.get(rec.id);
      if (!oldEntry || oldEntry.json !== nextJson) {
        ops.push({ type: 'set', table: table, id: rec.id, data: rec, json: nextJson });
      }
    }
    for (const oldId of lastMap.keys()) {
      if (!seenIds.has(oldId)) {
        ops.push({ type: 'delete', table: table, id: oldId });
      }
    }
  }
  return ops;
}

function startRealtimeListeners() {
  if (realtimeStarted || !syncReady) return;
  realtimeStarted = true;

  for (const table of TABLES) {
    onSnapshot(collection(fsDb, table), (snapshot) => {
      if (isPushing || !syncReady) return;
      if (!lastTableMaps[table]) lastTableMaps[table] = new Map();
      const tableMap = lastTableMaps[table];
      let changed = false;

      for (const change of snapshot.docChanges()) {
        const docSnap = change.doc;
        const data = docSnap.data();
        const id = (data && data.id) || docSnap.id;
        if (!id) continue;
        if (change.type === 'removed') {
          if (tableMap.has(id)) {
            tableMap.delete(id);
            changed = true;
          }
        } else {
          const nextJson = JSON.stringify(data);
          const prev = tableMap.get(id);
          if (!prev || prev.json !== nextJson) {
            tableMap.set(id, { rec: data, json: nextJson });
            changed = true;
          }
        }
      }

      if (!changed) return;
      const nextRows = Array.from(tableMap.values()).map((entry) => entry.rec);
      window.dispatchEvent(new CustomEvent('eduflow_supabase_sync', { detail: { _partialTable: table, _rows: nextRows } }));
    }, (err) => {
      console.warn(`[Firebase Snapshot ${table}]`, err.message);
    });
  }

  onSnapshot(doc(fsDb, 'settings', 'global'), (docSnap) => {
    if (isPushing || !syncReady || !docSnap.exists()) return;
    const incomingSettings = docSnap.data();
    const nextJson = JSON.stringify(incomingSettings);
    if (nextJson === lastSettingsJson) return;
    lastSettingsJson = nextJson;
    window.dispatchEvent(new CustomEvent('eduflow_supabase_sync', { detail: { _partialTable: 'settings', _rows: incomingSettings } }));
  }, (err) => {
    console.warn('[Firebase Snapshot settings]', err.message);
  });

  onSnapshot(doc(fsDb, 'settings', 'telegramLog'), (docSnap) => {
    if (isPushing || !syncReady || !docSnap.exists()) return;
    const items = Array.isArray(docSnap.data().items) ? docSnap.data().items : [];
    const nextJson = JSON.stringify(items);
    if (nextJson === lastTgLogJson) return;
    lastTgLogJson = nextJson;
    window.dispatchEvent(new CustomEvent('eduflow_supabase_sync', { detail: { _partialTable: 'telegramLog', _rows: items } }));
  }, (err) => {
    console.warn('[Firebase Snapshot telegramLog]', err.message);
  });
}

async function fetchAllFromFirebase() {
  await db.ready();
  notify('Ma\'lumotlar serverdan olinmoqda...', 'info');
  const hadPendingRestore = localStorage.getItem('eduflow_pending_restore') === '1';
  const hadPendingSync = localStorage.getItem('eduflow_pending_sync') === '1';
  const localPendingSnapshot = (hadPendingRestore || hadPendingSync) && db.db ? JSON.parse(db.getExportJSON()) : null;
  const freshDb = {};
  let totalRecords = 0;

  try {
    for (const table of TABLES) {
      const querySnapshot = await getDocs(collection(fsDb, table));
      freshDb[table] = [];
      querySnapshot.forEach((docSnap) => {
        freshDb[table].push(docSnap.data());
      });
      totalRecords += freshDb[table].length;
    }

    // Preserve local settings/telegramLog from IndexedDB-backed db if not in Firestore yet
    const existingLocal = db.db || {};
    let serverHasSettings = false;
    let serverHasTgLog = false;

    try {
      const settingsSnap = await getDoc(doc(fsDb, 'settings', 'global'));
      if (settingsSnap.exists()) {
        serverHasSettings = true;
        freshDb.settings = settingsSnap.data();
      } else {
        freshDb.settings = existingLocal.settings || {};
      }
    } catch (e) {
      freshDb.settings = existingLocal.settings || {};
    }

    try {
      const tgSnap = await getDoc(doc(fsDb, 'settings', 'telegramLog'));
      if (tgSnap.exists() && Array.isArray(tgSnap.data().items)) {
        serverHasTgLog = true;
        freshDb.telegramLog = tgSnap.data().items;
      } else {
        freshDb.telegramLog = Array.isArray(existingLocal.telegramLog) ? existingLocal.telegramLog : [];
      }
    } catch (e) {
      freshDb.telegramLog = Array.isArray(existingLocal.telegramLog) ? existingLocal.telegramLog : [];
    }

    // If local restored backup or offline edits exist before reload, reconcile UP to Firestore instead of overwriting local data
    if (localPendingSnapshot) {
      hydrateSnapshotsFromDbState(freshDb);
      if (!serverHasSettings) lastSettingsJson = '';
      if (!serverHasTgLog) lastTgLogJson = '';
      syncReady = true;
      await pushToFirebase(localPendingSnapshot, { full: true });
      if (!hadFailedPush) {
        try { localStorage.removeItem('eduflow_pending_restore'); } catch (e) {}
      }
      notify('Mahalliy o\'zgarishlar server bilan sinxronlandi!', 'success');
      startRealtimeListeners();
      return;
    }

    // If Firebase is completely empty, upload local database (including settings & telegramLog) in writeBatch chunks
    if (totalRecords === 0) {
      notify('Baza bo\'sh, boshlang\'ich ma\'lumotlar yuklanmoqda...', 'warning');
      const localDb = db.db;
      if (localDb) {
        hydrateSnapshotsFromDbState(freshDb);
        if (!serverHasSettings) lastSettingsJson = '';
        if (!serverHasTgLog) lastTgLogJson = '';
        syncReady = true;
        await pushToFirebase(localDb, { full: true });
        notify('Baza muvaffaqiyatli shakllantirildi!', 'success');

        let hasData = false;
        for (const t of TABLES) { if (localDb[t] && localDb[t].length > 0) hasData = true; }
        if (hasData) {
          return fetchAllFromFirebase();
        }
      }
    }

    hydrateSnapshotsFromDbState(freshDb);
    syncReady = true;

    window.dispatchEvent(new CustomEvent('eduflow_supabase_sync', { detail: freshDb }));
    notify('Server bilan sinxronizatsiya muvaffaqiyatli yakunlandi!', 'success');
    startRealtimeListeners();
  } catch (error) {
    console.error("Firebase fetch error:", error);
    notify(`Tarmoq xatosi: ${error.message}`, 'error');
  }
}

async function pushToFirebase(targetDb, explicitHints) {
  const currentDb = targetDb || db.db;
  if (!currentDb) return;
  if (!syncReady || !navigator.onLine) {
    hadFailedPush = true;
    try { localStorage.setItem('eduflow_pending_sync', '1'); } catch (e) {}
    return;
  }
  if (isPushing) {
    hasQueuedPush = true;
    return;
  }
  isPushing = true;

  try {
    const consumedHints = typeof db.consumePendingSyncHints === 'function' ? db.consumePendingSyncHints() : { full: true };
    const hints = explicitHints || (hadFailedPush ? { full: true } : consumedHints);
    const ops = collectDeltaOps(currentDb, hints);
    if (ops.length > 0) {
      await commitOpsInBatches(ops);
    }

    // Sync settings document if changed
    const checkAllMeta = !hints || hints.full || (hints.cols && (hints.cols.settings || hints.cols.telegramLog));
    if (checkAllMeta && currentDb.settings) {
      const nextSettingsJson = JSON.stringify(currentDb.settings);
      if (nextSettingsJson !== lastSettingsJson) {
        await setDoc(doc(fsDb, 'settings', 'global'), currentDb.settings);
        lastSettingsJson = nextSettingsJson;
      }
    }

    // Sync telegramLog array if changed
    if (checkAllMeta && Array.isArray(currentDb.telegramLog)) {
      const slicedLog = currentDb.telegramLog.slice(-100);
      const nextTgJson = JSON.stringify(slicedLog);
      if (nextTgJson !== lastTgLogJson) {
        await setDoc(doc(fsDb, 'settings', 'telegramLog'), { items: slicedLog });
        lastTgLogJson = nextTgJson;
      }
    }

    hadFailedPush = false;
    try { localStorage.removeItem('eduflow_pending_sync'); } catch (e) {}
  } catch (error) {
    console.error("Firebase push error:", error);
    hadFailedPush = true;
    try { localStorage.setItem('eduflow_pending_sync', '1'); } catch (e) {}
    notify(`Xatolik (offline navbatga olindi): ${error.message}`, 'error');
  } finally {
    isPushing = false;
    if (hasQueuedPush) {
      hasQueuedPush = false;
      await pushToFirebase(db.db);
    }
  }
}

function schedulePush() {
  if (pushDebounceTimer) clearTimeout(pushDebounceTimer);
  pushDebounceTimer = setTimeout(() => {
    pushDebounceTimer = null;
    pushToFirebase(db.db);
  }, 120);
}

async function flushOfflineChangesOnReconnect() {
  if (!navigator.onLine) return;
  await db.ready();
  const hasPending = localStorage.getItem('eduflow_pending_sync') === '1';
  if (!syncReady) {
    const pendingSnapshot = hasPending && db.db ? JSON.parse(db.getExportJSON()) : null;
    await fetchAllFromFirebase();
    if (pendingSnapshot && syncReady) {
      await pushToFirebase(pendingSnapshot, { full: true });
      window.dispatchEvent(new CustomEvent('eduflow_supabase_sync', { detail: pendingSnapshot }));
      notify('Offline o\'zgarishlar serverga sinxronizatsiya qilindi!', 'success');
    }
    return;
  }
  if (hasPending && db.db) {
    try {
      await pushToFirebase(db.db, { full: true });
      notify('Offline o\'zgarishlar serverga yuklandi!', 'success');
    } catch (e) {
      console.error('[Offline Reconcile]', e);
    }
  }
}

// Listen to local changes from db.js (coalesced delta sync via writeBatch)
window.addEventListener('eduflow_db_updated', () => {
  try { localStorage.setItem('eduflow_pending_sync', '1'); } catch (e) {}
  schedulePush();
});

window.addEventListener('pagehide', () => {
  if (pushDebounceTimer) {
    clearTimeout(pushDebounceTimer);
    pushDebounceTimer = null;
    pushToFirebase(db.db);
  }
});

window.addEventListener('online', () => {
  flushOfflineChangesOnReconnect();
});

window.supabaseActive = true;

fetchAllFromFirebase();
