import { genId, getTashkentDateTimeStr, hasOpenModal, hashPassword, showToast } from '../utils/helpers.js';
import { FIREBASE_CONFIG } from '../config.js';
import { DEFAULT_SETTINGS } from '../types/index.js';

  var STORAGE_KEY = 'eduflow_crm_db';
  var IDB_NAME = 'eduflow_crm_idb';
  var IDB_VERSION = 1;
  var IDB_STORE = 'collections';
  var DB_COLLECTIONS = ['branches', 'users', 'students', 'groups', 'payments', 'attendance', 'employeeAttendance', 'leads', 'expenses', 'homework', 'contracts', 'telegramLog', 'settings'];
  // FIX #2: No plain password field — only passwordHash
  var DEFAULT_PASS_HASH = hashPassword('admin123');
  var INITIAL_DATABASE = {
    branches: [
      { id: 'br-1', code: 'BR-000001', name: 'Chilonzor Filiali', address: 'Toshkent, Chilonzor 9', phone: '+998 71 200-11-22', isActive: true },
      { id: 'br-2', code: 'BR-000002', name: 'Yunusobod Filiali', address: 'Toshkent, Yunusobod 4', phone: '+998 71 200-33-44', isActive: true },
      { id: 'br-3', code: 'BR-000003', name: 'Samarqand Filiali', address: 'Samarqand, Dagbit k.', phone: '+998 66 200-55-66', isActive: true },
      { id: 'br-4', code: 'BR-000004', name: 'Buxoro Filiali', address: 'Buxoro, Naqshbandiy k.', phone: '+998 65 200-77-88', isActive: true }
    ],
    users: [
      { id: 'u-1', code: 'US-000001', fullName: 'Alisher Qodirov', email: 'admin@eduflow.uz', passwordHash: DEFAULT_PASS_HASH, role: 'super_admin', branchId: 'all', phone: '+998 90 123-45-67' },
      { id: 'u-2', code: 'US-000002', fullName: 'Javohir Toshmatov', email: 'chilonzor@eduflow.uz', passwordHash: DEFAULT_PASS_HASH, role: 'branch_admin', branchId: 'br-1', phone: '+998 90 234-56-78' },
      { id: 'u-3', code: 'US-000003', fullName: 'Malika Sobirova', email: 'teacher1@eduflow.uz', passwordHash: DEFAULT_PASS_HASH, role: 'teacher', branchId: 'br-1', phone: '+998 91 345-67-89', subject: 'Ingliz tili (IELTS)' },
      { id: 'u-4', code: 'US-000004', fullName: 'Bobur Karimov', email: 'teacher2@eduflow.uz', passwordHash: DEFAULT_PASS_HASH, role: 'teacher', branchId: 'br-2', phone: '+998 93 456-78-90', subject: 'Python Backend' }
    ],
    students: [
      { id: 'st-1', code: 'ST-000001', fullName: 'Sardorbek Rahimov', phone: '+998 97 111-22-33', parentName: 'Otabek Rahimov', parentPhone: '+998 90 999-88-77', branchId: 'br-1', groupIds: ['gr-1'], status: 'active', groupBalances: { 'gr-1': 500000 }, joinedDate: '2026-05-10' },
      { id: 'st-2', code: 'ST-000002', fullName: 'Zuhra Aliyeva', phone: '+998 93 222-33-44', parentName: 'Dilfuza Aliyeva', parentPhone: '+998 91 888-77-66', branchId: 'br-1', groupIds: ['gr-1'], status: 'active', groupBalances: { 'gr-1': 0 }, joinedDate: '2026-06-01' },
      { id: 'st-3', code: 'ST-000003', fullName: 'Nodirxon Jalolov', phone: '+998 90 333-44-55', parentName: 'Jaloliddinov N.', parentPhone: '+998 93 777-66-55', branchId: 'br-2', groupIds: ['gr-2'], status: 'active', groupBalances: { 'gr-2': -250000 }, joinedDate: '2026-06-15' },
      { id: 'st-4', code: 'ST-000004', fullName: 'Jasur Umarov', phone: '+998 94 444-55-66', parentName: 'Umarov S.', parentPhone: '+998 90 666-55-44', branchId: 'br-3', groupIds: ['gr-3'], status: 'frozen', groupBalances: { 'gr-3': -450000 }, joinedDate: '2026-04-12' }
    ],
    groups: [
      { id: 'gr-1', code: 'GR-000001', name: 'IELTS Intensive 7.5', courseName: 'Ingliz tili (IELTS)', teacherId: 'u-3', teacherName: 'Malika Sobirova', branchId: 'br-1', scheduleDays: 'Dush-Chor-Jum', scheduleTime: '14:00 - 16:00', room: 'Xona 102', monthlyFee: 600000, capacity: 15, isActive: true },
      { id: 'gr-2', code: 'GR-000002', name: 'Python Django PRO', courseName: 'Python Backend', teacherId: 'u-4', teacherName: 'Bobur Karimov', branchId: 'br-2', scheduleDays: 'Sesh-Pay-Shan', scheduleTime: '16:30 - 18:30', room: 'Xona 204', monthlyFee: 750000, capacity: 12, isActive: true },
      { id: 'gr-3', code: 'GR-000003', name: 'Frontend React + Vue', courseName: 'Frontend React', teacherId: 'u-4', teacherName: 'Bobur Karimov', branchId: 'br-3', scheduleDays: 'Dush-Chor-Jum', scheduleTime: '18:30 - 20:30', room: 'Xona 301', monthlyFee: 700000, capacity: 16, isActive: true }
    ],
    payments: [
      { id: 'pm-1', code: 'PM-000001', studentId: 'st-1', studentName: 'Sardorbek Rahimov', branchId: 'br-1', groupId: 'gr-1', amount: 600000, paymentMethod: 'click', month: '2026-08', date: '2026-08-01', receivedBy: 'Alisher Qodirov', cancelled: false },
      { id: 'pm-2', code: 'PM-000002', studentId: 'st-2', studentName: 'Zuhra Aliyeva', branchId: 'br-1', groupId: 'gr-1', amount: 600000, paymentMethod: 'cash', month: '2026-08', date: '2026-08-01', receivedBy: 'Alisher Qodirov', cancelled: false }
    ],
    attendance: [
      { id: 'at-1', groupId: 'gr-1', studentId: 'st-1', date: '2026-08-01', status: 'present', notified: false },
      { id: 'at-2', groupId: 'gr-1', studentId: 'st-2', date: '2026-08-01', status: 'absent', notified: false }
    ],
    leads: [
      { id: 'le-1', code: 'LE-000001', fullName: 'Shaxzod Tursunov', phone: '+998 90 555-66-77', subject: 'Python Backend', source: 'telegram', status: 'new', branchId: 'br-1', createdAt: '2026-08-01' },
      { id: 'le-2', code: 'LE-000002', fullName: 'Madina Rahimova', phone: '+998 91 666-77-88', subject: 'Ingliz tili (IELTS)', source: 'instagram', status: 'contacted', branchId: 'br-1', createdAt: '2026-07-30' },
      { id: 'le-3', code: 'LE-000003', fullName: 'Javlon Murodov', phone: '+998 93 777-88-99', subject: 'Frontend React', source: 'friend', status: 'trial_lesson', branchId: 'br-2', createdAt: '2026-07-28' },
      { id: 'le-4', code: 'LE-000004', fullName: 'Dilshod Ruziyev', phone: '+998 94 888-99-00', subject: 'Matematika', source: 'banner', status: 'enrolled', branchId: 'br-1', createdAt: '2026-07-25' }
    ],
    homework: [
      { id: 'hw-1', groupId: 'gr-1', title: 'Essay Writing Task 2', dueDate: '2026-08-05', submittedCount: 12, totalCount: 15, avgGrade: '8.0 / 9.0', status: 'pending' },
      { id: 'hw-2', groupId: 'gr-2', title: 'Django REST API Setup', dueDate: '2026-08-04', submittedCount: 10, totalCount: 12, avgGrade: '92 / 100', status: 'completed' }
    ],
    telegramLog: [],
    expenses: [
      { id: 'ex-1', category: 'ijara', description: 'Ofis ijarasi', amount: 3500000, month: '2026-08', date: '2026-08-01' },
      { id: 'ex-2', category: 'kommunal', description: 'Elektr va internet', amount: 450000, month: '2026-08', date: '2026-08-02' },
      { id: 'ex-3', category: 'marketing', description: 'Instagram reklama', amount: 800000, month: '2026-08', date: '2026-08-03' },
      { id: 'ex-4', category: 'maosh', description: "O'qituvchilar maoshi", amount: 5000000, month: '2026-08', date: '2026-08-05' }
    ],
    contracts: [],
    employeeAttendance: [],
    settings: {}
  };

  function openPrimaryIDB() {
    return new Promise(function(resolve, reject) {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB mavjud emas'));
        return;
      }
      var req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = function(ev) {
        var idb = ev.target.result;
        if (!idb.objectStoreNames.contains(IDB_STORE)) {
          idb.createObjectStore(IDB_STORE, { keyPath: 'name' });
        }
      };
      req.onsuccess = function(ev) { resolve(ev.target.result); };
      req.onerror = function() { reject(req.error || new Error('IndexedDB ochilmadi')); };
    });
  }

  function DatabaseService() {
    this._storageMode = (typeof indexedDB !== 'undefined') ? 'indexeddb' : 'localstorage';
    this._collectionBytes = {};
    this._dirtyCollections = {};
    this._flushScheduled = false;
    this._writeQueue = Promise.resolve();
    this._syncPending = { full: false, cols: {}, upserts: {}, removes: {} };
    this.db = this.loadDatabase();
    this._updateCollectionBytes(DB_COLLECTIONS);
    this._readyPromise = this.initIndexedDB();
  }
  DatabaseService.prototype._recordSyncCollection = function(cols, isFull) {
    var self = this;
    if (isFull) {
      self._syncPending.full = true;
      return;
    }
    (cols || DB_COLLECTIONS).forEach(function(col) {
      self._syncPending.cols[col] = true;
      self._syncPending.colsMode = self._syncPending.colsMode || {};
      self._syncPending.colsMode[col] = 'full';
    });
  };
  DatabaseService.prototype._recordSyncItem = function(col, opType, id) {
    if (!col || !id) {
      this._recordSyncCollection([col], !col);
      return;
    }
    this._syncPending.cols[col] = true;
    if (!this._syncPending.upserts[col]) this._syncPending.upserts[col] = {};
    if (!this._syncPending.removes[col]) this._syncPending.removes[col] = {};
    if (opType === 'remove') {
      delete this._syncPending.upserts[col][id];
      this._syncPending.removes[col][id] = true;
    } else {
      delete this._syncPending.removes[col][id];
      this._syncPending.upserts[col][id] = true;
    }
  };
  DatabaseService.prototype.consumePendingSyncHints = function() {
    var snapshot = this._syncPending;
    this._syncPending = { full: false, cols: {}, colsMode: {}, upserts: {}, removes: {} };
    return snapshot;
  };
  DatabaseService.prototype.normalizeData = function(parsed) {
    if (!parsed || typeof parsed !== 'object') {
      var freshFallback = JSON.parse(JSON.stringify(INITIAL_DATABASE));
      freshFallback.settings = Object.assign({}, DEFAULT_SETTINGS);
      return freshFallback;
    }
    if (!parsed.users) parsed.users = JSON.parse(JSON.stringify(INITIAL_DATABASE.users));
    if (!parsed.homework) parsed.homework = JSON.parse(JSON.stringify(INITIAL_DATABASE.homework));
    if (!parsed.telegramLog) parsed.telegramLog = [];
    if (!parsed.expenses) parsed.expenses = JSON.parse(JSON.stringify(INITIAL_DATABASE.expenses));
    if (!parsed.settings || Object.keys(parsed.settings).length === 0) {
      parsed.settings = Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {});
    } else {
      parsed.settings = Object.assign({}, DEFAULT_SETTINGS, parsed.settings);
    }
    if (!parsed.branches) parsed.branches = JSON.parse(JSON.stringify(INITIAL_DATABASE.branches));
    if (!parsed.leads) parsed.leads = JSON.parse(JSON.stringify(INITIAL_DATABASE.leads));
    if (!parsed.groups) parsed.groups = [];
    if (!parsed.students) parsed.students = [];
    if (!parsed.payments) parsed.payments = [];
    if (!parsed.attendance) parsed.attendance = [];
    if (!parsed.contracts) parsed.contracts = [];
    if (!parsed.employeeAttendance) parsed.employeeAttendance = [];
    // FIX #2: Migrate password → passwordHash, remove plain password
    parsed.users.forEach(function(u) {
      if (u.password && !u.passwordHash) {
        u.passwordHash = hashPassword(u.password);
      }
      delete u.password;
    });
    // Migrate student balances to group balances
    parsed.students.forEach(function(s) {
      if (!s.groupBalances) s.groupBalances = {};
      if (s.balance !== undefined) {
        if (s.groupIds && s.groupIds.length > 0) {
          s.groupBalances[s.groupIds[0]] = Number(s.balance) || 0;
        } else {
          s.groupBalances['general'] = Number(s.balance) || 0;
        }
        delete s.balance;
      }
    });
    // Migrate attendance records: notified maydoni yo'q bo'lsa qo'shish
    parsed.attendance.forEach(function(a) {
      if (a.notified === undefined) a.notified = true; // Eski yozuvlar allaqachon xabar yuborilgan hisoblanadi
    });
    // Migrate groups: isActive maydoni yo'q bo'lsa qo'shish
    parsed.groups.forEach(function(g) {
      if (g.isActive === undefined) g.isActive = true;
    });
    return parsed;
  };
  DatabaseService.prototype.loadDatabase = function() {
    var raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) {}
    if (!raw) {
      var fresh = JSON.parse(JSON.stringify(INITIAL_DATABASE));
      fresh.settings = Object.assign({}, DEFAULT_SETTINGS);
      return fresh;
    }
    try {
      return this.normalizeData(JSON.parse(raw));
    } catch (e) {
      var fallback = JSON.parse(JSON.stringify(INITIAL_DATABASE));
      fallback.settings = Object.assign({}, DEFAULT_SETTINGS);
      return fallback;
    }
  };
  DatabaseService.prototype._updateCollectionBytes = function(cols) {
    var self = this;
    var encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
    (cols || DB_COLLECTIONS).forEach(function(col) {
      try {
        var json = JSON.stringify(self.db && self.db[col] !== undefined ? self.db[col] : null);
        self._collectionBytes[col] = encoder ? encoder.encode(json).length : json.length;
      } catch (e) {
        self._collectionBytes[col] = 0;
      }
    });
  };
  DatabaseService.prototype._writeCollectionsNow = function(cols) {
    var self = this;
    if (self._storageMode !== 'indexeddb') return Promise.resolve(false);
    var targetCols = (cols && cols.length > 0) ? cols : DB_COLLECTIONS;
    return openPrimaryIDB().then(function(idb) {
      return new Promise(function(resolve, reject) {
        var tx = idb.transaction(IDB_STORE, 'readwrite');
        var store = tx.objectStore(IDB_STORE);
        targetCols.forEach(function(col) {
          store.put({ name: col, data: self.db[col] !== undefined ? self.db[col] : (col === 'settings' ? {} : []) });
        });
        tx.oncomplete = function() {
          idb.close();
          resolve(true);
        };
        tx.onerror = function() {
          idb.close();
          reject(tx.error || new Error('IndexedDB yozishda xato'));
        };
      });
    })['catch'](function(err) {
      console.error('[IndexedDB Write Error]', err);
      return false;
    });
  };
  DatabaseService.prototype._enqueueIDBWrites = function(cols) {
    var self = this;
    (cols || DB_COLLECTIONS).forEach(function(c) { self._dirtyCollections[c] = true; });
    if (self._flushScheduled) return;
    self._flushScheduled = true;
    Promise.resolve().then(function() {
      self._flushScheduled = false;
      var toWrite = Object.keys(self._dirtyCollections);
      self._dirtyCollections = {};
      if (toWrite.length === 0) return;
      self._writeQueue = self._writeQueue.then(function() {
        return self._writeCollectionsNow(toWrite);
      });
    });
  };
  /** Migrates legacy localStorage data or loads per-collection records from IndexedDB. */
  DatabaseService.prototype.initIndexedDB = function() {
    var self = this;
    if (typeof indexedDB === 'undefined') {
      self._storageMode = 'localstorage';
      return Promise.resolve(self.db);
    }
    return openPrimaryIDB().then(function(idb) {
      return new Promise(function(resolve, reject) {
        var tx = idb.transaction(IDB_STORE, 'readonly');
        var req = tx.objectStore(IDB_STORE).getAll();
        req.onsuccess = function() {
          var rows = req.result || [];
          idb.close();
          resolve(rows);
        };
        req.onerror = function() {
          idb.close();
          reject(req.error || new Error('IndexedDB o\'qishda xato'));
        };
      });
    }).then(function(rows) {
      var legacyRaw = null;
      try { legacyRaw = localStorage.getItem(STORAGE_KEY); } catch (e) {}
      if (legacyRaw) {
        try {
          var parsedLegacy = self.normalizeData(JSON.parse(legacyRaw));
          self.db = parsedLegacy;
          self._updateCollectionBytes(DB_COLLECTIONS);
          try {
            localStorage.removeItem(STORAGE_KEY);
            localStorage.setItem('eduflow_last_save', getTashkentDateTimeStr());
          } catch (e) {}
          return self._writeCollectionsNow(DB_COLLECTIONS).then(function() { return self.db; });
        } catch (err) {
          console.error('[Legacy Migration Error]', err);
        }
      }
      if (rows && rows.length > 0) {
        var assembled = {};
        rows.forEach(function(r) {
          if (r && r.name) assembled[r.name] = r.data;
        });
        self.db = self.normalizeData(assembled);
        self._updateCollectionBytes(DB_COLLECTIONS);
        return self.db;
      }
      self._updateCollectionBytes(DB_COLLECTIONS);
      return self._writeCollectionsNow(DB_COLLECTIONS).then(function() { return self.db; });
    })['catch'](function(err) {
      console.warn('[IndexedDB unavailable, falling back to localStorage]', err);
      self._storageMode = 'localstorage';
      return self.db;
    });
  };
  DatabaseService.prototype.ready = function() {
    return this._readyPromise || Promise.resolve(this.db);
  };
  DatabaseService.prototype.flushWrites = function() {
    var self = this;
    return Promise.resolve().then(function() {
      var pending = Object.keys(self._dirtyCollections);
      if (pending.length > 0) {
        self._dirtyCollections = {};
        self._flushScheduled = false;
        self._writeQueue = self._writeQueue.then(function() {
          return self._writeCollectionsNow(pending);
        });
      }
      return self._writeQueue;
    });
  };
  DatabaseService.prototype.getExportJSON = function() {
    return JSON.stringify(this.db);
  };
  DatabaseService.prototype.getStorageStats = function() {
    var self = this;
    var totalBytes = 0;
    DB_COLLECTIONS.forEach(function(col) {
      if (self._collectionBytes[col] === undefined) self._updateCollectionBytes([col]);
      totalBytes += (self._collectionBytes[col] || 0);
    });
    return {
      bytes: totalBytes,
      kb: (totalBytes / 1024).toFixed(1),
      mb: (totalBytes / (1024 * 1024)).toFixed(2),
      mode: this._storageMode,
      isIndexedDB: this._storageMode === 'indexeddb'
    };
  };
  DatabaseService.prototype.replaceAllData = function(parsed) {
    var self = this;
    var normalized = self.normalizeData(parsed);
    self.db = normalized;
    self._updateCollectionBytes(DB_COLLECTIONS);
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.setItem('eduflow_last_save', getTashkentDateTimeStr());
      localStorage.setItem('eduflow_pending_sync', '1');
      localStorage.setItem('eduflow_pending_restore', '1');
    } catch (e) {}
    if (self._storageMode === 'indexeddb') {
      return self._writeCollectionsNow(DB_COLLECTIONS).then(function() { return normalized; });
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch (e) {}
    return Promise.resolve(normalized);
  };
  DatabaseService.prototype.clearAllStorage = function() {
    var self = this;
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch (e) {}
    if (typeof indexedDB === 'undefined') return Promise.resolve();
    return openPrimaryIDB().then(function(idb) {
      return new Promise(function(resolve) {
        var tx = idb.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).clear();
        tx.oncomplete = function() { idb.close(); resolve(); };
        tx.onerror = function() { idb.close(); resolve(); };
      });
    })['catch'](function() {});
  };
  // Per-collection IndexedDB save (removes 5MB localStorage bottleneck)
  DatabaseService.prototype.saveDatabase = function(data, changedCollections, hasExactHints) {
    if (data === undefined) data = this.db;
    if (!data || typeof data !== 'object') return;
    this.db = data;
    var cols = (Array.isArray(changedCollections) && changedCollections.length > 0) ? changedCollections : DB_COLLECTIONS;
    if (!hasExactHints) {
      this._recordSyncCollection(changedCollections, !Array.isArray(changedCollections) || changedCollections.length === 0);
    }
    this._updateCollectionBytes(cols);
    try {
      localStorage.setItem('eduflow_last_save', getTashkentDateTimeStr());
    } catch (e) {}
    // TRIGGER FOR SUPABASE / FIREBASE SYNC
    if (window.supabaseActive) {
      window.dispatchEvent(new CustomEvent('eduflow_db_updated', { detail: data }));
    }
    if (this._storageMode === 'indexeddb') {
      this._enqueueIDBWrites(cols);
      return;
    }
    try {
      var serialized = JSON.stringify(data);
      localStorage.setItem(STORAGE_KEY, serialized);
      var sizeKB = Math.round(serialized.length / 1024);
      if (sizeKB > 4500) {
        showToast('🚨 XAVFLI: Xotira deyarli to\'ldi! ' + sizeKB + 'KB / ~5120KB. Zudlik bilan arxivlang!', 'error');
      } else if (sizeKB > 3500) {
        showToast('⚠️ Xotira chegarasiga yaqin: ' + sizeKB + 'KB. Eski ma\'lumotlarni arxivlang!', 'warning');
      }
    } catch(e) {
      showToast('❌ XATO: Xotira to\'ldi! Eski ma\'lumotlarni tozalang. (' + e.name + ')', 'error');
    }
  };
  DatabaseService.prototype.get = function(collection, filterFn) {
    var list = this.db[collection] || [];
    if (filterFn) return list.filter(filterFn);
    return list;
  };
  DatabaseService.prototype.getById = function(collection, id) {
    var list = this.db[collection] || [];
    return list.find(function(i) { return i.id === id; }) || null;
  };
  DatabaseService.prototype.insert = function(collection, item) {
    if (!this.db[collection]) this.db[collection] = [];
    this.db[collection].push(item);
    // SEV-4-C FIX: Limit telegramLog size to prevent memory explosion
    if (collection === 'telegramLog' && this.db[collection].length > 100) {
      this.db[collection] = this.db[collection].slice(-100);
    }
    this._recordSyncItem(collection, 'upsert', item && item.id);
    this.saveDatabase(this.db, [collection], true);
    return item;
  };
  DatabaseService.prototype.update = function(collection, id, updates) {
    var list = this.db[collection] || [];
    var index = list.findIndex(function(i) { return i.id === id; });
    if (index !== -1) {
      list[index] = Object.assign({}, list[index], updates);
      this._recordSyncItem(collection, 'upsert', id);
      this.saveDatabase(this.db, [collection], true);
      return list[index];
    }
    return null;
  };
  // FIX #25: Delete method
  DatabaseService.prototype.remove = function(collection, id) {
    var list = this.db[collection] || [];
    var index = list.findIndex(function(i) { return i.id === id; });
    if (index !== -1) {
      var removed = list.splice(index, 1)[0];
      this._recordSyncItem(collection, 'remove', id);
      this.saveDatabase(this.db, [collection], true);
      return removed;
    }
    return null;
  };
  DatabaseService.prototype.getSettings = function() {
    return Object.assign({}, DEFAULT_SETTINGS, this.db.settings);
  };
  DatabaseService.prototype.updateSettings = function(newSettings) {
    this.db.settings = Object.assign({}, this.db.settings, newSettings);
    this._recordSyncCollection(['settings']);
    this.saveDatabase(this.db, ['settings'], true);
    return this.db.settings;
  };
  // FIX #35: Renamed from 'supabase' to 'db'
  var db = new DatabaseService();
  // SUPABASE / FIREBASE INBOUND SYNC HOOK
  window.addEventListener('eduflow_supabase_sync', function(e) {
    if (e.detail) {
      if (e.detail._partialTable) {
        var pTable = e.detail._partialTable;
        db.db[pTable] = e.detail._rows;
        db.normalizeData(db.db);
        db._updateCollectionBytes([pTable]);
        try {
          localStorage.removeItem(STORAGE_KEY);
          localStorage.setItem('eduflow_last_save', getTashkentDateTimeStr());
        } catch (err) {}
        if (db._storageMode === 'indexeddb') {
          db._enqueueIDBWrites([pTable]);
        } else {
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db.db)); } catch (err) {}
        }
      } else {
        var incoming = Object.assign({}, e.detail);
        if ((!incoming.settings || Object.keys(incoming.settings).length === 0) && db.db && db.db.settings) {
          incoming.settings = db.db.settings;
        }
        if ((!incoming.telegramLog || incoming.telegramLog.length === 0) && db.db && db.db.telegramLog && db.db.telegramLog.length > 0) {
          incoming.telegramLog = db.db.telegramLog;
        }
        var normalized = db.normalizeData(incoming);
        db.db = normalized;
        db._updateCollectionBytes(DB_COLLECTIONS);
        try {
          localStorage.removeItem(STORAGE_KEY);
          localStorage.setItem('eduflow_last_save', getTashkentDateTimeStr());
        } catch (err) {}
        if (db._storageMode === 'indexeddb') {
          db._enqueueIDBWrites(DB_COLLECTIONS);
        } else {
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized)); } catch (err) {}
        }
      }
      if (hasOpenModal()) {
        window._pendingSyncRefresh = true;
        showToast("Serverdan yangilanish keldi — oyna yopilgach ko'rsatiladi", 'info');
      } else if (window.eduFlowApp && typeof window.eduFlowApp.checkAuthStatus === 'function') {
         window.eduFlowApp.checkAuthStatus();
      }
    }
  });
  // ==========================================

export { DatabaseService, db, STORAGE_KEY };