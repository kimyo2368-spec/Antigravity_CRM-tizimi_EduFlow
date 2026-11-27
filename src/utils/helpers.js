import { db } from '../services/db.js';

function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
  function formatCurrency(amount) {
    var num = Number(amount);
    if (isNaN(num)) return "0 so'm";
    return new Intl.NumberFormat('uz-UZ').format(num) + " so'm";
  }
  // FIX #1: Real hash (DJB2 + salt + multi-round) — NOT base64
  function hashPassword(plainText) {
    if (!plainText) return '';
    var salt = 'EduFlow_2026_SecureSalt_';
    var str = salt + String(plainText) + salt;
    var h1 = 0x811c9dc5;
    var h2 = 0xc6a4a793;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 0x01000193);
      h2 = Math.imul(h2 ^ ch, 0x5bd1e995);
    }
    for (var r = 0; r < 500; r++) {
      h1 = Math.imul(h1 ^ (h1 >>> 16), 0x85ebca6b);
      h2 = Math.imul(h2 ^ (h2 >>> 13), 0xc2b2ae35);
    }
    h1 = (h1 >>> 0);
    h2 = (h2 >>> 0);
    return 'ef$' + h1.toString(36) + '$' + h2.toString(36);
  }
  // FIX #20: generateCode with max ID tracking
  function generateCode(prefixType, collection) {
    var prefixes = { STUDENT: 'ST', TEACHER: 'TE', USER: 'US', GROUP: 'GR', PAYMENT: 'PM', LEAD: 'LE', BRANCH: 'BR', HOMEWORK: 'HW' };
    var prefix = prefixes[prefixType] || 'ID';
    var items = db.get(collection);
    var maxNum = 0;
    items.forEach(function(item) {
      if (item.code) {
        var parts = item.code.split('-');
        if (parts.length === 2) {
          var num = parseInt(parts[1], 10);
          if (num > maxNum) maxNum = num;
        }
      }
    });
    var numStr = String(maxNum + 1).padStart(6, '0');
    return prefix + '-' + numStr;
  }
  function getTashkentNow() {
    var tzDateStr = new Date().toLocaleString('en-US', { timeZone: 'Asia/Tashkent' });
    return new Date(tzDateStr);
  }
  function getTashkentDateISO() {
    var d = getTashkentNow();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function getTashkentMonth() {
    return getTashkentDateISO().slice(0, 7);
  }
  function getMonthIndex(monthStr) {
    if (!monthStr) return -1;
    var parts = String(monthStr).slice(0, 7).split('-');
    if (parts.length < 2) return -1;
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    if (isNaN(y) || isNaN(m)) return -1;
    return y * 12 + (m - 1);
  }
  function isMonthCoveredByContractOrAnnual(studentId, groupId, targetMonth) {
    var targetIdx = getMonthIndex(targetMonth);
    if (targetIdx < 0) return false;
    var contracts = db.get('contracts', function(c) {
      return c && c.studentId === studentId && c.groupId === groupId;
    });
    for (var i = 0; i < contracts.length; i++) {
      var c = contracts[i];
      var startIdx = getMonthIndex(c.startDate);
      var parts = Number(c.parts) || 1;
      if (startIdx >= 0 && targetIdx >= startIdx && targetIdx < startIdx + parts) {
        return true;
      }
    }
    var annualPayments = db.get('payments', function(p) {
      return p && !p.cancelled && p.studentId === studentId && p.groupId === groupId && p.period === 'annual';
    });
    for (var j = 0; j < annualPayments.length; j++) {
      var pStartIdx = getMonthIndex(annualPayments[j].month || annualPayments[j].date);
      if (pStartIdx >= 0 && targetIdx >= pStartIdx && targetIdx < pStartIdx + 12) {
        return true;
      }
    }
    return false;
  }
  function isValidPhone(phone) {
    return /^\+?[0-9\s\-()]{9,18}$/.test(String(phone || '').trim());
  }
  function getActiveBranches() {
    return db.get('branches', function(b) { return b && b.isActive !== false; });
  }
  function getStudentDebt(student) {
    if (!student) return 0;
    if (student.groupBalances && typeof student.groupBalances === 'object') {
      var debt = 0;
      Object.keys(student.groupBalances).forEach(function(k) {
        var val = Number(student.groupBalances[k]) || 0;
        if (val < 0) debt += Math.abs(val);
      });
      return debt;
    }
    var legacy = Number(student.balance) || 0;
    return legacy < 0 ? Math.abs(legacy) : 0;
  }
  function getStudentNetBalance(student) {
    if (!student) return 0;
    if (student.groupBalances && typeof student.groupBalances === 'object') {
      var sum = 0;
      Object.keys(student.groupBalances).forEach(function(k) {
        sum += Number(student.groupBalances[k]) || 0;
      });
      return sum;
    }
    return Number(student.balance) || 0;
  }
  // FIX #38: Loading spinner helper
  function showLoading(container) {
    if (!container) return;
    container.innerHTML = '<div style="display:flex; align-items:center; justify-content:center; padding:80px; flex-direction:column; gap:16px;"><div class="spinner"></div><span class="text-muted">Yuklanmoqda...</span></div>';
  }
  function showToast(message, type) {
    type = type || 'info';
    var toastContainer = document.getElementById('toast-container');
    if (!toastContainer) {
      toastContainer = document.createElement('div');
      toastContainer.id = 'toast-container';
      document.body.appendChild(toastContainer);
    }
    var toast = document.createElement('div');
    toast.className = 'toast toast-' + type;
    var iconMap = { success: 'fa-circle-check', error: 'fa-circle-xmark', warning: 'fa-triangle-exclamation', info: 'fa-circle-info' };
    toast.innerHTML = '<i class="fa-solid ' + (iconMap[type] || 'fa-circle-info') + '"></i><span>' + escapeHTML(message) + '</span>';
    toastContainer.appendChild(toast);
    setTimeout(function() { toast.classList.add('show'); }, 10);
    setTimeout(function() {
      toast.classList.remove('show');
      setTimeout(function() { toast.remove(); }, 300);
    }, 3500);
  }
  // FIX #37: Pagination helper
  var ITEMS_PER_PAGE = 15;
  function paginate(arr, page) {
    var start = (page - 1) * ITEMS_PER_PAGE;
    return {
      items: arr.slice(start, start + ITEMS_PER_PAGE),
      totalPages: Math.max(1, Math.ceil(arr.length / ITEMS_PER_PAGE)),
      currentPage: page,
      total: arr.length
    };
  }
  function renderPaginationControls(paged) {
    if (paged.totalPages <= 1) return '';
    var btns = '';
    // SEV-5-F FIX: Limit pagination buttons to prevent UI overflow
    var maxVisible = 5;
    var startPage = Math.max(1, paged.currentPage - Math.floor(maxVisible / 2));
    var endPage = Math.min(paged.totalPages, startPage + maxVisible - 1);
    if (endPage - startPage + 1 < maxVisible) {
      startPage = Math.max(1, endPage - maxVisible + 1);
    }
    if (startPage > 1) {
      btns += '<button class="btn btn-secondary btn-xs" data-action="paginate" data-page="1">1</button>';
      if (startPage > 2) btns += '<span style="margin:0 4px; color:var(--text-muted);">...</span>';
    }
    for (var i = startPage; i <= endPage; i++) {
      btns += '<button class="btn ' + (i === paged.currentPage ? 'btn-primary' : 'btn-secondary') + ' btn-xs" data-action="paginate" data-page="' + i + '">' + i + '</button>';
    }
    if (endPage < paged.totalPages) {
      if (endPage < paged.totalPages - 1) btns += '<span style="margin:0 4px; color:var(--text-muted);">...</span>';
      btns += '<button class="btn btn-secondary btn-xs" data-action="paginate" data-page="' + paged.totalPages + '">' + paged.totalPages + '</button>';
    }
    return '<div class="pagination-bar mt-3" style="display:flex; gap:6px; justify-content:center; align-items:center;">' +
      '<span class="text-muted" style="font-size:12px;">Jami: ' + paged.total + ' ta</span>' + btns + '</div>';
  }
  // FIX #6 & #21: Get today's day name in Uzbek — Toshkent vaqt zonasi bilan
  function getTodayDayUz() {
    var tzDateStr = new Date().toLocaleString('en-US', { timeZone: 'Asia/Tashkent', weekday: 'long' });
    // 'en-US' weekday → Uzbek mapping
    var map = {
      'Sunday': 'Yakshanba',
      'Monday': 'Dushanba',
      'Tuesday': 'Seshanba',
      'Wednesday': 'Chorshanba',
      'Thursday': 'Payshanba',
      'Friday': 'Juma',
      'Saturday': 'Shanba'
    };
    return map[tzDateStr] || 'Dushanba';
  }
  function getDayScheduleKey(dayUz) {
    var map = {
      'Dushanba': 'Dush', 'Seshanba': 'Sesh', 'Chorshanba': 'Chor',
      'Payshanba': 'Pay', 'Juma': 'Jum', 'Shanba': 'Shan'
    };
    return map[dayUz] || '';
  }
  function parseScheduleDays(daysStr) {
    if (!daysStr) return [];
    var norm = String(daysStr).toLowerCase().trim();
    if (norm.indexOf('har kun') !== -1) {
      return ['dush', 'sesh', 'chor', 'pay', 'jum', 'shan'];
    }
    return norm.split(/[\s,\-/]+/).map(function(d) {
      return d === 'shor' ? 'chor' : d;
    }).filter(Boolean);
  }
  function parseTimeRange(timeStr) {
    if (!timeStr) return null;
    var parts = String(timeStr).split('-');
    if (parts.length < 2) return null;
    var p1 = parts[0].trim().split(':');
    var p2 = parts[1].trim().split(':');
    if (p1.length < 2 || p2.length < 2) return null;
    var sMin = parseInt(p1[0], 10) * 60 + parseInt(p1[1], 10);
    var eMin = parseInt(p2[0], 10) * 60 + parseInt(p2[1], 10);
    if (isNaN(sMin) || isNaN(eMin)) return null;
    return { start: sMin, end: eMin };
  }
  function schedulesOverlap(days1Str, time1Str, days2Str, time2Str) {
    var d1 = parseScheduleDays(days1Str);
    var d2 = parseScheduleDays(days2Str);
    var dayHit = d1.some(function(day) { return d2.indexOf(day) !== -1; });
    if (!dayHit) return false;
    var r1 = parseTimeRange(time1Str);
    var r2 = parseTimeRange(time2Str);
    if (r1 && r2) {
      return r1.start < r2.end && r2.start < r1.end;
    }
    var tClean1 = String(time1Str || '').trim().replace(/\s/g, '');
    var tClean2 = String(time2Str || '').trim().replace(/\s/g, '');
    return !!tClean1 && !!tClean2 && (tClean1 === tClean2 || tClean1.indexOf(tClean2) !== -1 || tClean2.indexOf(tClean1) !== -1);
  }
  // FIX: Live Schedule Conflict Checker (branch-aware, active-only, time-overlap)
  function checkScheduleConflict(days, time, room, teacherId, ignoreGroupId, branchId) {
    if (!days || !time) return null;
    var groups = db.get('groups', function(g) { return g && g.id !== ignoreGroupId && g.isActive !== false; });
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      if (!schedulesOverlap(days, time, g.scheduleDays, g.scheduleTime)) continue;
      var sameBranch = !branchId || !g.branchId || branchId === g.branchId;
      if (sameBranch && room && g.room && room.trim().toLowerCase() === g.room.trim().toLowerCase()) {
        return "Xona band: '" + g.name + "' (" + g.code + ") guruhi ham " + g.scheduleDays + " kuni soat " + g.scheduleTime + " da " + g.room + "-xonada dars o'tadi.";
      }
      if (teacherId && g.teacherId && teacherId === g.teacherId) {
        return "O'qituvchi band: '" + g.name + "' (" + g.code + ") guruhi ham " + g.scheduleDays + " kuni soat " + g.scheduleTime + " da ushbu o'qituvchi bilan o'tadi.";
      }
    }
    return null;
  }
  // Live send helper using proxy for silent background sending (v3.0.0 Task 5)
  function sendTelegramNotification(chatId, text) {
    var settings = db.getSettings();
    var token = settings.telegramBotToken;
    var targetChatId = chatId || settings.telegramDefaultChatId;
    if (!token || !targetChatId) return Promise.resolve(false);
    var targetUrl = 'https://api.telegram.org/bot' + token + '/sendMessage';
    var customProxy = (settings.telegramProxyUrl || '').trim();
    var fetchUrl = customProxy
      ? (customProxy.indexOf('?') !== -1 || customProxy.slice(-1) === '/' ? customProxy + encodeURIComponent(targetUrl) : customProxy)
      : ('https://corsproxy.io/?' + encodeURIComponent(targetUrl));
    return fetch(fetchUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: targetChatId,
        text: text,
        parse_mode: 'HTML'
      })
    }).then(function(res) {
      return res.json();
    }).then(function(data) {
      if (data && data.ok) {
        db.insert('telegramLog', { id: genId('tg'), text: 'AVTO-XABAR (' + targetChatId + '): ' + text, date: getTashkentDateTimeStr() });
        return true;
      }
      return false;
    })['catch'](function(err) {
      console.error('Auto Telegram Send Failed:', err);
      return false;
    });
  }
  // ==========================================
  function hasOpenModal() {
    var overlays = document.querySelectorAll('.modal-overlay');
    for (var i = 0; i < overlays.length; i++) {
      var m = overlays[i];
      if (m.id !== 'login-overlay' && m.style.display === 'flex') return true;
    }
    return false;
  }
  function flushPendingSync() {
    if (window._pendingSyncRefresh && !hasOpenModal() && window.eduFlowApp && typeof window.eduFlowApp.checkAuthStatus === 'function') {
      window._pendingSyncRefresh = false;
      window.eduFlowApp.checkAuthStatus();
    }
  }
  function openModal(id) {
    var el = document.getElementById(id);
    if (el) {
      el.style.display = 'flex';
      var first = el.querySelector('input:not([type=hidden]), select, textarea');
      if (first) setTimeout(function() { first.focus(); }, 100);
    }
  }
  function closeModal(id) {
    var el = document.getElementById(id);
    if (el) el.style.display = 'none';
    flushPendingSync();
  }
  // FIX: Custom confirm modal (v2.4.0)
  function showConfirm(message, onConfirm) {
    var modal = document.getElementById('custom-confirm-modal');
    if (modal) modal.remove();
    modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.id = 'custom-confirm-modal';
    modal.style.display = 'flex';
    modal.style.zIndex = '9999';
    modal.innerHTML = '<div class="modal-content glass-card" style="padding:24px; max-width:380px; text-align:center;">' +
      '<h3><i class="fa-solid fa-triangle-exclamation text-warning" style="font-size:24px;"></i> Tasdiqlash</h3>' +
      '<p class="mt-3 text-muted" style="font-size:14px; line-height:1.5;">' + escapeHTML(message).replace(/\n/g, '<br>') + '</p>' +
      '<div class="modal-footer" style="display:flex; justify-content:center; gap:12px; margin-top:20px;">' +
        '<button type="button" class="btn btn-secondary" id="confirm-no-btn">Bekor qilish</button>' +
        '<button type="button" class="btn btn-danger" id="confirm-yes-btn">Tasdiqlash</button>' +
      '</div>' +
    '</div>';
    document.body.appendChild(modal);
    document.getElementById('confirm-no-btn').addEventListener('click', function() { modal.remove(); });
    document.getElementById('confirm-yes-btn').addEventListener('click', function() {
      modal.remove();
      if (onConfirm) onConfirm();
    });
  }
  // ==========================================

  // FIX #2: hashPasswordAsync — WebCrypto PBKDF2 bilan kuchli kriptografik hash
  // Bu funksiya async, kelajakda auth.login() async qilinganda ishlatilishi kerak.
  async function hashPasswordAsync(plainText) {
    if (!plainText) return '';
    if (typeof crypto === 'undefined' || !crypto.subtle) {
      return hashPassword(plainText); // Fallback: DJB2
    }
    try {
      var encoder = new TextEncoder();
      var saltBytes = encoder.encode('EduFlow_2026_SecureSalt_v2_PBKDF2');
      var keyMaterial = await crypto.subtle.importKey(
        'raw',
        encoder.encode(String(plainText)),
        { name: 'PBKDF2' },
        false,
        ['deriveBits']
      );
      var bits = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
        keyMaterial,
        256
      );
      var hashArray = Array.from(new Uint8Array(bits));
      return 'efp$' + hashArray.map(function(b) { return b.toString(16).padStart(2, '0'); }).join('');
    } catch (e) {
      console.error('[hashPasswordAsync] WebCrypto xatosi, DJB2 fallback:', e);
      return hashPassword(plainText);
    }
  }

// Shared: delegate clicks on module-content
function delegateClicks(container, handlers) {
  if (container._delegateClickHandler) {
    container.removeEventListener('click', container._delegateClickHandler);
  }
  var handler = function(e) {
    var btn = e.target.closest('[data-action]');
    if (!btn) return;
    var action = btn.dataset.action;
    if (handlers[action]) {
      e.preventDefault();
      handlers[action](btn, e);
    }
  };
  container._delegateClickHandler = handler;
  container.addEventListener('click', handler);
}

// SEV-5-E FIX: Safe unique ID generator
function genId(prefix) {
  return prefix + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
}

function showCustomModal(title, bodyHTML) {
  var modal = document.getElementById('custom-dynamic-modal');
  if (modal) modal.remove();
  modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.id = 'custom-dynamic-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.style.display = 'flex';
  modal.style.zIndex = '9998';
  modal.innerHTML = '<div class="modal-content glass-card" style="padding:24px; max-width:520px;">' +
    '<div class="modal-header" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">' +
      '<h3>' + escapeHTML(title) + '</h3>' +
      '<button type="button" class="modal-close" id="custom-modal-close" aria-label="Yopish">&times;</button>' +
    '</div>' +
    '<div>' + bodyHTML + '</div>' +
  '</div>';
  document.body.appendChild(modal);
  var closeBtn = document.getElementById('custom-modal-close');
  if (closeBtn) closeBtn.addEventListener('click', function() { modal.remove(); });
}

  function getTashkentDateTimeStr() {
    var d = getTashkentNow();
    return String(d.getDate()).padStart(2, '0') + '.' +
      String(d.getMonth() + 1).padStart(2, '0') + '.' +
      d.getFullYear() + ', ' +
      String(d.getHours()).padStart(2, '0') + ':' +
      String(d.getMinutes()).padStart(2, '0') + ':' +
      String(d.getSeconds()).padStart(2, '0');
  }
  function addMonthsClamped(dateStr, monthsToAdd) {
    if (!dateStr) return getTashkentDateISO();
    var parts = String(dateStr).slice(0, 10).split('-');
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10) - 1;
    var day = parseInt(parts[2], 10) || 1;
    if (isNaN(y) || isNaN(m)) return getTashkentDateISO();
    var totalMonths = y * 12 + m + Number(monthsToAdd || 0);
    var targetY = Math.floor(totalMonths / 12);
    var targetM = totalMonths % 12;
    var maxDay = new Date(targetY, targetM + 1, 0).getDate();
    var clampedDay = Math.min(day, maxDay);
    return targetY + '-' + String(targetM + 1).padStart(2, '0') + '-' + String(clampedDay).padStart(2, '0');
  }
  function openBackupDB() {
    return new Promise(function(resolve, reject) {
      if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB mavjud emas')); return; }
      var req = indexedDB.open('eduflow_backups', 1);
      req.onupgradeneeded = function(ev) {
        var idb = ev.target.result;
        if (!idb.objectStoreNames.contains('snapshots')) {
          idb.createObjectStore('snapshots', { keyPath: 'date' });
        }
      };
      req.onsuccess = function(ev) { resolve(ev.target.result); };
      req.onerror = function() { reject(req.error || new Error('IndexedDB xatosi')); };
    });
  }
  function saveDailyAutoBackup(dateStr) {
    try {
      if (localStorage.getItem('eduflow_last_auto_backup') === dateStr) return Promise.resolve(false);
      var raw = typeof db.getExportJSON === 'function' ? db.getExportJSON() : localStorage.getItem('eduflow_crm_db');
      if (!raw) return Promise.resolve(false);
      return openBackupDB().then(function(idb) {
        return new Promise(function(resolve) {
          var tx = idb.transaction('snapshots', 'readwrite');
          tx.objectStore('snapshots').put({ date: dateStr, data: raw, savedAt: getTashkentDateTimeStr() });
          tx.oncomplete = function() {
            localStorage.setItem('eduflow_last_auto_backup', dateStr);
            idb.close();
            resolve(true);
          };
          tx.onerror = function() { idb.close(); resolve(false); };
        });
      })['catch'](function() { return false; });
    } catch (e) {
      return Promise.resolve(false);
    }
  }
  function listAutoBackups() {
    return openBackupDB().then(function(idb) {
      return new Promise(function(resolve) {
        var tx = idb.transaction('snapshots', 'readonly');
        var req = tx.objectStore('snapshots').getAll();
        req.onsuccess = function() {
          var list = (req.result || []).sort(function(a, b) { return String(b.date).localeCompare(String(a.date)); });
          idb.close();
          resolve(list);
        };
        req.onerror = function() { idb.close(); resolve([]); };
      });
    })['catch'](function() { return []; });
  }
  function getAutoBackupByDate(dateStr) {
    return openBackupDB().then(function(idb) {
      return new Promise(function(resolve) {
        var tx = idb.transaction('snapshots', 'readonly');
        var req = tx.objectStore('snapshots').get(dateStr);
        req.onsuccess = function() { idb.close(); resolve(req.result || null); };
        req.onerror = function() { idb.close(); resolve(null); };
      });
    })['catch'](function() { return null; });
  }

  /** Delays fn invocation until delay ms elapse without another call. */
  function debounce(fn, delay) {
    var timer = null;
    return function() {
      var args = arguments;
      var ctx = this;
      if (timer) clearTimeout(timer);
      timer = setTimeout(function() {
        timer = null;
        fn.apply(ctx, args);
      }, delay || 200);
    };
  }

  /** Filters items by substring query and caps returned slice to keep DOM lightweight. */
  function filterAndLimitList(items, query, getSearchTextFn, limit) {
    var list = Array.isArray(items) ? items : [];
    var max = limit || 100;
    var q = String(query || '').trim().toLowerCase();
    var matched = q ? list.filter(function(item) {
      return String(getSearchTextFn(item) || '').toLowerCase().indexOf(q) !== -1;
    }) : list;
    return {
      items: matched.slice(0, max),
      total: matched.length,
      truncated: matched.length > max
    };
  }

  /** Binds a debounced text filter input to a <select> capped at limit options. */
  function bindSearchableSelect(filterInputId, selectId, items, options) {
    var opts = options || {};
    var limit = opts.limit || 100;
    var getValue = opts.getValue || function(it) { return it.id; };
    var getLabel = opts.getLabel || function(it) { return it.fullName || ''; };
    var getSearchText = opts.getSearchText || getLabel;
    var placeholder = opts.placeholder !== undefined ? opts.placeholder : '-- Tanlang --';

    function renderOptions(query) {
      var sel = document.getElementById(selectId);
      if (!sel) return;
      var prevVal = sel.value;
      var res = filterAndLimitList(items, query, getSearchText, limit);
      var html = '<option value="">' + escapeHTML(placeholder) + '</option>';
      var hasPrev = false;
      res.items.forEach(function(item) {
        var val = String(getValue(item) || '');
        if (prevVal && val === prevVal) hasPrev = true;
        html += '<option value="' + escapeHTML(val) + '">' + escapeHTML(getLabel(item)) + '</option>';
      });
      if (res.truncated) {
        html += '<option value="" disabled>... yana ' + (res.total - res.items.length) + ' ta (qidiruvdan foydalaning)</option>';
      }
      sel.innerHTML = html;
      if (hasPrev) sel.value = prevVal;
    }

    renderOptions('');
    var filterEl = document.getElementById(filterInputId);
    if (filterEl) {
      filterEl.oninput = debounce(function() {
        renderOptions(filterEl.value);
      }, 150);
    }
  }

/** Detects active groups with overlapping schedules in the same room & branch using room buckets. */
function getRoomConflictGroupIds(groupsList) {
  var conflictIds = {};
  var byRoom = {};
  (groupsList || []).forEach(function(g) {
    if (!g || g.isActive === false || !g.room || !g.scheduleDays || !g.scheduleTime) return;
    var roomKey = g.room.trim().toLowerCase();
    if (!byRoom[roomKey]) byRoom[roomKey] = [];
    byRoom[roomKey].push(g);
  });
  Object.keys(byRoom).forEach(function(roomKey) {
    var list = byRoom[roomKey];
    if (list.length < 2) return;
    for (var i = 0; i < list.length; i++) {
      for (var j = i + 1; j < list.length; j++) {
        var g1 = list[i];
        var g2 = list[j];
        var sameBranch = !g1.branchId || !g2.branchId || g1.branchId === g2.branchId;
        if (sameBranch && schedulesOverlap(g1.scheduleDays, g1.scheduleTime, g2.scheduleDays, g2.scheduleTime)) {
          conflictIds[g1.id] = true;
          conflictIds[g2.id] = true;
        }
      }
    }
  });
  return conflictIds;
}

function refreshBranchSelector(activeBranchId, isRestricted) {
  var sel = document.getElementById('global-branch-selector');
  if (!sel) return;
  var branches = db.get('branches');
  var currentVal = activeBranchId || sel.value || 'all';
  if (isRestricted && activeBranchId && activeBranchId !== 'all') {
    var assigned = branches.find(function(b) { return b.id === activeBranchId; });
    sel.innerHTML = '<option value="' + escapeHTML(activeBranchId) + '">' + escapeHTML(assigned ? assigned.name : activeBranchId) + '</option>';
    sel.value = activeBranchId;
    sel.disabled = true;
    return;
  }
  sel.disabled = false;
  sel.innerHTML = '<option value="all">Barcha Filiallar (Umumiy)</option>';
  branches.filter(function(b) { return b && (b.isActive !== false || b.id === currentVal); }).forEach(function(b) {
    var opt = document.createElement('option');
    opt.value = b.id;
    opt.textContent = b.name + (b.isActive === false ? ' (Nofaol)' : '');
    sel.appendChild(opt);
  });
  sel.value = currentVal;
  if (!sel.value) sel.value = 'all';
}


export {
  addMonthsClamped,
  bindSearchableSelect,
  checkScheduleConflict,
  closeModal,
  debounce,
  delegateClicks,
  escapeHTML,
  filterAndLimitList,
  flushPendingSync,
  formatCurrency,
  genId,
  generateCode,
  getActiveBranches,
  getAutoBackupByDate,
  getDayScheduleKey,
  getMonthIndex,
  getRoomConflictGroupIds,
  getStudentDebt,
  getStudentNetBalance,
  getTashkentDateISO,
  getTashkentDateTimeStr,
  getTashkentMonth,
  getTodayDayUz,
  hasOpenModal,
  hashPassword,
  hashPasswordAsync,
  isMonthCoveredByContractOrAnnual,
  isValidPhone,
  listAutoBackups,
  openModal,
  paginate,
  parseScheduleDays,
  parseTimeRange,
  refreshBranchSelector,
  renderPaginationControls,
  saveDailyAutoBackup,
  schedulesOverlap,
  sendTelegramNotification,
  showConfirm,
  showCustomModal,
  showLoading,
  showToast
};
