import { db } from '../services/db.js';
import { auth } from '../services/auth.js';
import { closeModal, escapeHTML, getRoomConflictGroupIds, getTodayDayUz, openModal, parseScheduleDays, showConfirm, showToast } from '../utils/helpers.js';
import { ROLE_LABELS } from '../types/index.js';

  function renderCalendar() {
    var ab = auth.getActiveBranch();
    var currentUser = auth.getCurrentUser();
    var isStudent = currentUser && currentUser.role === 'student';
    var studentGroupSet = null;
    if (isStudent) {
      var cleanPhone = (currentUser.phone || '').replace(/[^0-9]/g, '');
      var matchedSt = db.get('students').find(function(s) {
        if (!s) return false;
        if (currentUser.studentId && s.id === currentUser.studentId) return true;
        if (cleanPhone && s.phone && s.phone.replace(/[^0-9]/g, '') === cleanPhone) return true;
        return currentUser.fullName && s.fullName && s.fullName.toLowerCase() === currentUser.fullName.toLowerCase();
      });
      studentGroupSet = {};
      if (matchedSt && matchedSt.groupIds) {
        matchedSt.groupIds.forEach(function(gid) { studentGroupSet[gid] = true; });
      }
    }
    var groups = db.get('groups', function(g) {
      if (!g || g.isActive === false || (ab !== 'all' && g.branchId !== ab)) return false;
      if (isStudent) return !!studentGroupSet[g.id];
      return true;
    });
    var days = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
    var dayKeys = { 'Dushanba': 'Dush', 'Seshanba': 'Sesh', 'Chorshanba': 'Chor', 'Payshanba': 'Pay', 'Juma': 'Jum', 'Shanba': 'Shan' };
    // Barcha unique vaqt slotlarini aniqlash + katak va o'qituvchi indekslari (O(G))
    var slotSet = {};
    var cellMap = {};
    var groupsByTeacher = {};
    groups.forEach(function(g) {
      if (g.scheduleTime) {
        slotSet[g.scheduleTime] = true;
        parseScheduleDays(g.scheduleDays).forEach(function(dk) {
          var key = dk + '|' + g.scheduleTime;
          if (!cellMap[key]) cellMap[key] = [];
          cellMap[key].push(g);
        });
      }
      if (g.teacherId) {
        if (!groupsByTeacher[g.teacherId]) groupsByTeacher[g.teacherId] = [];
        groupsByTeacher[g.teacherId].push(g);
      }
    });
    var slots = Object.keys(slotSet).sort();
    if (slots.length === 0) slots = ['08:00 - 10:00', '10:00 - 12:00', '14:00 - 16:00', '16:30 - 18:30', '18:30 - 20:30'];
    // Xona to'qnashuvini branch-aware va room-bucket bilan aniqlash
    var conflictGroupIds = getRoomConflictGroupIds(groups);
    var container = document.getElementById('module-content');
    if (!container) return;
    var todayDayUz = getTodayDayUz();
    var thHTML = '<th style="min-width:120px;">KUN</th>';
    slots.forEach(function(s) { thHTML += '<th style="min-width:140px;">' + escapeHTML(s) + '</th>'; });
    var rowsHTML = '';
    days.forEach(function(day) {
      var key = dayKeys[day].toLowerCase();
      var isToday = day === todayDayUz;
      rowsHTML += '<tr' + (isToday ? ' style="background:rgba(37,99,235,0.1);"' : '') + '>';
      rowsHTML += '<td><strong class="text-primary">' + day + (isToday ? ' <span class="badge badge-success">Bugun</span>' : '') + '</strong></td>';
      slots.forEach(function(slot) {
        var matchingGroups = cellMap[key + '|' + slot] || [];
        var cellHTML = '';
        matchingGroups.forEach(function(mg) {
          var hasConflict = !!conflictGroupIds[mg.id];
          var colors = ['rgba(37,99,235,0.15)', 'rgba(16,185,129,0.15)', 'rgba(139,92,246,0.15)', 'rgba(245,158,11,0.15)', 'rgba(239,68,68,0.15)'];
          var colorIdx = Math.abs(mg.id.charCodeAt(mg.id.length-1)) % colors.length;
          cellHTML += '<div style="background:' + (hasConflict ? 'rgba(239,68,68,0.2)' : colors[colorIdx]) + '; padding:6px 8px; border-radius:8px; margin-bottom:4px; border-left:3px solid ' + (hasConflict ? '#ef4444' : '#2563eb') + ';">' +
            '<strong style="font-size:11px;">' + escapeHTML(mg.name) + '</strong><br>' +
            '<small class="text-muted"><i class="fa-solid fa-door-open"></i> ' + escapeHTML(mg.room) + '</small>' +
            (hasConflict ? '<br><small class="text-danger"><i class="fa-solid fa-triangle-exclamation"></i> Xona to\'qnashuvi!</small>' : '') +
          '</div>';
        });
        rowsHTML += '<td>' + (cellHTML || '<span class="text-muted" style="font-size:12px;">—</span>') + '</td>';
      });
      rowsHTML += '</tr>';
    });
    // O'qituvchi bo'sh vaqtlari (talaba rolidan yashirin)
    var teacherScheduleHTML = '';
    if (!isStudent) {
      var teachers = db.get('users', function(u) { return u && u.role === 'teacher' && !u.isFired && (ab === 'all' || u.branchId === ab); });
      var teacherRows = '';
      teachers.forEach(function(t) {
        var myGroups = groupsByTeacher[t.id] || [];
        teacherRows += '<tr><td><strong>' + escapeHTML(t.fullName) + '</strong><br><small class="text-muted">' + escapeHTML(t.subject || '') + '</small></td><td>' + myGroups.length + ' ta guruh</td><td>' + myGroups.map(function(g) { return '<span class="badge badge-info">' + escapeHTML(g.name) + '</span>'; }).join(' ') + '</td></tr>';
      });
      teacherScheduleHTML = '<div class="glass-card"><h3><i class="fa-solid fa-chalkboard-user text-purple"></i> O\'qituvchilar Band Jadvali</h3><div class="table-responsive mt-3"><table class="data-table"><thead><tr><th>O\'qituvchi</th><th>Guruhlar soni</th><th>Guruhlar</th></tr></thead><tbody>' + teacherRows + '</tbody></table></div></div>';
    }
    container.innerHTML =
      '<div class="module-header mb-4"><h2><i class="fa-solid fa-calendar-days text-primary"></i> Haftalik Dars Jadvali va Xonalar</h2></div>' +
      '<div class="table-responsive glass-card mb-4" style="overflow-x:auto;"><table class="data-table"><thead><tr>' + thHTML + '</tr></thead><tbody>' + rowsHTML + '</tbody></table></div>' +
      teacherScheduleHTML;
  }
  // ---------- 14. MONITORING (FIX #39) ----------

export { renderCalendar };