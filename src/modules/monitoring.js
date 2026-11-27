import { db } from '../services/db.js';
import { auth, getBruteState } from '../services/auth.js';
import { closeModal, escapeHTML, getTashkentDateTimeStr, openModal, showConfirm, showToast } from '../utils/helpers.js';
import { ROLE_LABELS } from '../types/index.js';

  function renderMonitoring() {
    var container = document.getElementById('module-content');
    if (!container) return;
    var stats = db.getStorageStats();
    var dbSizeKB = stats.kb;
    var totalRecords = db.get('students').length + db.get('payments').length + db.get('groups').length + db.get('leads').length + db.get('users').length + db.get('attendance').length + db.get('homework').length + db.get('employeeAttendance').length + db.get('branches').length + db.get('contracts').length + db.get('expenses').length + db.get('telegramLog').length;
    var lastSave = localStorage.getItem('eduflow_last_save') || getTashkentDateTimeStr();
    var hasPendingSync = localStorage.getItem('eduflow_pending_sync') === '1';
    var isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    var syncSubClass = isOffline ? 'text-danger' : (hasPendingSync ? 'text-warning' : 'text-success');
    var syncSubText = isOffline
      ? '🔴 Offline (ulanish yo\'q)'
      : (hasPendingSync ? '⏳ Offline sync navbatida' : '✓ Sinxronlangan');
    var sizeDisplay = Number(dbSizeKB) >= 1024 ? (stats.mb + ' MB') : (dbSizeKB + ' KB');
    var MAX_LS_KB = 5120; // Fallback 5MB limit
    var usagePercent = Math.min(100, Math.round((stats.bytes / (MAX_LS_KB * 1024)) * 100));
    var usageColor = stats.isIndexedDB ? 'text-success' : (usagePercent > 80 ? 'text-danger' : usagePercent > 50 ? 'text-warning' : 'text-success');
    var usageIcon = stats.isIndexedDB ? '🟢' : (usagePercent > 80 ? '🔴' : usagePercent > 50 ? '🟡' : '🟢');
    var borderColor = stats.isIndexedDB ? 'green' : (usagePercent > 80 ? 'red' : 'green');
    var storageSub = stats.isIndexedDB
      ? ('IndexedDB (keng hajmli) • ' + totalRecords + ' ta yozuv')
      : (usagePercent + '% (max 5MB localStorage) • ' + totalRecords + ' ta yozuv');
    var bruteState = getBruteState();
    var loginAttempts = bruteState.count || 0;
    container.innerHTML =
      '<div class="module-header mb-4"><h2><i class="fa-solid fa-heart-pulse text-success"></i> Tizim Monitoringi</h2></div>' +
      '<div class="metrics-grid" style="display:grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap:20px;">' +
        '<div class="metric-card glass-card border-green"><div class="metric-icon icon-green"><i class="fa-solid fa-server"></i></div><div class="metric-info"><span class="metric-title">SPA App Server</span><h2 class="metric-value text-success">🟢 ISHLAYAPTI</h2><span class="metric-sub text-muted">v3.0.0 Enterprise</span></div></div>' +
        '<div class="metric-card glass-card border-' + borderColor + '"><div class="metric-icon icon-' + borderColor + '"><i class="fa-solid fa-database"></i></div><div class="metric-info"><span class="metric-title">Database Storage</span><h2 class="metric-value ' + usageColor + '">' + usageIcon + ' ' + sizeDisplay + '</h2><span class="metric-sub text-muted">' + storageSub + '</span></div></div>' +
        '<div class="metric-card glass-card border-blue"><div class="metric-icon icon-blue"><i class="fa-solid fa-clock-rotate-left"></i></div><div class="metric-info"><span class="metric-title">Oxirgi Saqlash</span><h2 class="metric-value" style="font-size:16px;">' + escapeHTML(lastSave) + '</h2><span class="metric-sub ' + syncSubClass + '">' + syncSubText + '</span></div></div>' +
        '<div class="metric-card glass-card border-purple"><div class="metric-icon icon-purple"><i class="fa-solid fa-shield-halved"></i></div><div class="metric-info"><span class="metric-title">Xavfsizlik</span><h2 class="metric-value text-success">🟢 RBAC FAOL</h2><span class="metric-sub text-muted">PBKDF2+Salt • Brute Force (urinish: ' + loginAttempts + '/5)</span></div></div>' +
      '</div>';
  }
  // ---------- 15. AI COMMAND CENTER ----------

export { renderMonitoring };