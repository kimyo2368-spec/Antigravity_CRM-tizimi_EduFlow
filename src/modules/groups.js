import { db } from '../services/db.js';
import { auth } from '../services/auth.js';
import { bindSearchableSelect, checkScheduleConflict, closeModal, delegateClicks, escapeHTML, formatCurrency, genId, generateCode, getActiveBranches, openModal, showConfirm, showToast } from '../utils/helpers.js';
import { ROLE_LABELS } from '../types/index.js';

  function renderGroups() {
    var ab = auth.getActiveBranch();
    var currentUser = auth.getCurrentUser();
    var canManageGroups = currentUser && currentUser.role !== 'teacher';
    var groups = db.get('groups', function(g) { return g && (ab === 'all' || g.branchId === ab); });
    // SEV-4-D FIX: Pre-calculate student counts for groups in O(n) instead of O(n²)
    var studentsCountMap = {};
    db.get('students').forEach(function(s) {
      if (s.groupIds) s.groupIds.forEach(function(gid) { studentsCountMap[gid] = (studentsCountMap[gid] || 0) + 1; });
    });
    var teachers = db.get('users', function(u) { return u && u.role === 'teacher' && !u.isFired; });
    var branches = getActiveBranches();
    var container = document.getElementById('module-content');
    if (!container) return;
    var cardsHTML = '';
    groups.forEach(function(g) {
      var studCount = studentsCountMap[g.id] || 0;
      cardsHTML +=
        '<div class="group-card glass-card">' +
          '<div style="display:flex; justify-content:space-between; align-items:center;"><span style="color:var(--color-primary); font-weight:800;">' + escapeHTML(g.code) + '</span><span class="badge badge-' + (g.isActive !== false ? 'success' : 'secondary') + '">' + (g.isActive !== false ? 'FAOL' : 'NOFAOL') + '</span></div>' +
          '<h3 class="mt-2">' + escapeHTML(g.name) + '</h3><p class="text-muted"><i class="fa-solid fa-book"></i> ' + escapeHTML(g.courseName) + '</p>' +
          '<div class="mt-3" style="display:flex; flex-direction:column; gap:6px; font-size:13px;">' +
            "<div><i class=\"fa-solid fa-chalkboard-user\"></i> O'qituvchi: <strong>" + escapeHTML(g.teacherName) + '</strong></div>' +
            '<div><i class="fa-solid fa-calendar-days"></i> Kunlar: <strong>' + escapeHTML(g.scheduleDays) + '</strong></div>' +
            '<div><i class="fa-solid fa-clock"></i> Vaqt: <strong>' + escapeHTML(g.scheduleTime) + '</strong></div>' +
            '<div><i class="fa-solid fa-door-open"></i> Xona: <strong>' + escapeHTML(g.room) + '</strong></div>' +
            "<div><i class=\"fa-solid fa-users\"></i> O'quvchilar: <strong>" + studCount + ' / ' + g.capacity + '</strong></div>' +
          '</div>' +
          '<div class="mt-4 pt-3" style="border-top:1px solid var(--border-color); display:flex; justify-content:space-between; align-items:center;">' +
            '<strong>' + formatCurrency(g.monthlyFee) + ' / oy</strong>' +
            '<div style="display:flex; gap:6px;">' +
              '<button class="btn btn-secondary btn-xs" data-action="navigate" data-route="attendance">Davomat</button>' +
              (canManageGroups ? '<button class="btn btn-success btn-xs" data-action="assign-student" data-id="' + g.id + '" title="O\'quvchi biriktirish"><i class="fa-solid fa-user-plus"></i></button>' +
              '<button class="btn btn-info btn-xs" data-action="edit-group" data-id="' + g.id + '"><i class="fa-solid fa-pen"></i></button>' +
              '<button class="btn btn-danger btn-xs" data-action="delete-group" data-id="' + g.id + '" data-name="' + escapeHTML(g.name) + '" data-count="' + studCount + '"><i class="fa-solid fa-trash"></i></button>' : '') +
            '</div>' +
          '</div>' +
        '</div>';
    });
    var teacherOpts = '';
    teachers.forEach(function(t) { teacherOpts += '<option value="' + t.id + '" data-name="' + escapeHTML(t.fullName) + '">' + escapeHTML(t.fullName) + '</option>'; });
    var allBranches = db.get('branches');
    var branchOpts = '';
    branches.forEach(function(b) { branchOpts += '<option value="' + b.id + '">' + escapeHTML(b.name) + '</option>'; });
    var editBranchOpts = '';
    allBranches.forEach(function(b) { editBranchOpts += '<option value="' + b.id + '">' + escapeHTML(b.name) + (b.isActive === false ? ' (Nofaol)' : '') + '</option>'; });
    // FIX #20: 'Shor'→'Chor' typo fixed
    var daysOpts = '<option value="Dush-Chor-Jum">Dush-Chor-Jum (Dushanba, Chorshanba, Juma)</option><option value="Sesh-Pay-Shan">Sesh-Pay-Shan (Seshanba, Payshanba, Shanba)</option><option value="Har kun">Har kun</option><option value="Dush-Sesh-Chor-Pay-Jum">Hafta kunlari (5 kun)</option>';
    container.innerHTML =
      '<div class="module-header mb-4" style="display:flex; justify-content:space-between; align-items:center;"><h2><i class="fa-solid fa-layer-group text-primary"></i> Guruhlar va Dars Jadvallari</h2>' + (canManageGroups ? '<button class="btn btn-primary" data-action="open-add-group"><i class="fa-solid fa-plus"></i> Yangi Guruh</button>' : '') + '</div>' +
      '<div class="groups-cards-grid" style="display:grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap:20px;">' + cardsHTML + '</div>' +
      // Add group modal
      '<div class="modal-overlay" id="modal-group" style="display:none;"><div class="modal-content glass-card" style="padding:24px;"><h3>Yangi Guruh Yaratish</h3><form id="form-group" class="mt-3">' +
        '<div class="form-group"><label>Guruh Nomi</label><input type="text" id="gr-name" class="form-input" required placeholder="IELTS Intensive"></div>' +
        '<div class="form-group"><label>Kurs Nomi</label><input type="text" id="gr-course" class="form-input" required placeholder="Ingliz tili (IELTS)"></div>' +
        '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;"><div class="form-group"><label>' + "O'qituvchi" + '</label><select id="gr-teacher" class="form-select">' + teacherOpts + '</select></div><div class="form-group"><label>Filial</label><select id="gr-branch" class="form-select">' + branchOpts + '</select></div></div>' +
        '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;"><div class="form-group"><label>Kunlar</label><select id="gr-days" class="form-select">' + daysOpts + '</select></div><div class="form-group"><label>Vaqt</label><input type="text" id="gr-time" class="form-input" placeholder="14:00 - 16:00"></div></div>' +
        '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:16px;"><div class="form-group"><label>Xona</label><input type="text" id="gr-room" class="form-input" placeholder="Xona 102"></div><div class="form-group"><label>Oylik narx</label><input type="number" id="gr-fee" class="form-input" value="600000"></div><div class="form-group"><label>Sig\'imi</label><input type="number" id="gr-cap" class="form-input" value="15"></div></div>' +
        '<div class="modal-footer"><button type="button" class="btn btn-secondary" data-action="close-modal" data-modal="modal-group">Bekor qilish</button><button type="submit" class="btn btn-primary">Saqlash</button></div></form></div></div>' +
      // Edit group modal
      '<div class="modal-overlay" id="modal-group-edit" style="display:none;"><div class="modal-content glass-card" style="padding:24px;"><h3>Guruhni Tahrirlash</h3><form id="form-group-edit" class="mt-3"><input type="hidden" id="gr-edit-id">' +
        '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;"><div class="form-group"><label>Guruh Nomi</label><input type="text" id="gr-edit-name" class="form-input" required></div><div class="form-group"><label>Kurs Nomi</label><input type="text" id="gr-edit-course" class="form-input" required></div></div>' +
        '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;"><div class="form-group"><label>O\'qituvchi</label><select id="gr-edit-teacher" class="form-select">' + teacherOpts + '</select></div><div class="form-group"><label>Filial</label><select id="gr-edit-branch" class="form-select">' + editBranchOpts + '</select></div></div>' +
        '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;"><div class="form-group"><label>Kunlar</label><select id="gr-edit-days" class="form-select">' + daysOpts + '</select></div><div class="form-group"><label>Vaqt</label><input type="text" id="gr-edit-time" class="form-input"></div></div>' +
        '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:16px;"><div class="form-group"><label>Xona</label><input type="text" id="gr-edit-room" class="form-input"></div><div class="form-group"><label>Oylik narx</label><input type="number" id="gr-edit-fee" class="form-input"></div><div class="form-group"><label>Sig\'imi</label><input type="number" id="gr-edit-cap" class="form-input" min="1"></div></div>' +
        '<div class="form-group"><label style="display:flex; align-items:center; gap:8px; cursor:pointer;"><input type="checkbox" id="gr-edit-active" style="width:16px; height:16px;"> Guruh Faol (belgi olib tashlansa — NOFAOL bo\'ladi)</label></div>' +
        '<div class="modal-footer"><button type="button" class="btn btn-secondary" data-action="close-modal" data-modal="modal-group-edit">Bekor qilish</button><button type="submit" class="btn btn-primary">Saqlash</button></div></form></div></div>' +
      // Assign student modal
      '<div class="modal-overlay" id="modal-assign-student" style="display:none;"><div class="modal-content glass-card" style="padding:24px;"><h3>Guruhga O\'quvchi Biriktirish</h3><form id="form-assign-student" class="mt-3"><input type="hidden" id="as-group-id">' +
        '<div class="form-group"><label>O\'quvchi</label><input type="text" id="as-student-filter" class="form-input mb-2" placeholder="🔍 Ism, kod yoki telefon bilan qidirish..."><select id="as-student-id" class="form-select" required></select></div>' +
        '<div class="modal-footer mt-4"><button type="button" class="btn btn-secondary" data-action="close-modal" data-modal="modal-assign-student">Bekor qilish</button><button type="submit" class="btn btn-primary">Biriktirish</button></div></form></div></div>';
    delegateClicks(container, {
      'open-add-group': function() { openModal('modal-group'); },
      'close-modal': function(btn) { closeModal(btn.dataset.modal); },
      'navigate': function(btn) { window.eduFlowApp.navigate(btn.dataset.route); },
      'assign-student': function(btn) {
        var gid = btn.dataset.id;
        var g = db.getById('groups', gid);
        if (!g) return;
        document.getElementById('as-group-id').value = gid;
        var filterInput = document.getElementById('as-student-filter');
        if (filterInput) filterInput.value = '';
        var targetBranch = g.branchId || ab;
        var allStudents = db.get('students', function(s) {
          return s && (ab === 'all' || s.branchId === targetBranch) && (!s.groupIds || !s.groupIds.includes(gid));
        });
        bindSearchableSelect('as-student-filter', 'as-student-id', allStudents, {
          placeholder: "-- O'quvchini tanlang --",
          getLabel: function(s) { return s.fullName + ' (' + s.code + ')'; },
          getSearchText: function(s) { return (s.fullName || '') + ' ' + (s.code || '') + ' ' + (s.phone || ''); },
          limit: 100
        });
        openModal('modal-assign-student');
      },
      // FIX: Edit group
      'edit-group': function(btn) {
        var g = db.getById('groups', btn.dataset.id);
        if (!g) return;
        document.getElementById('gr-edit-id').value = g.id;
        document.getElementById('gr-edit-name').value = g.name || '';
        document.getElementById('gr-edit-course').value = g.courseName || '';
        document.getElementById('gr-edit-days').value = g.scheduleDays || '';
        document.getElementById('gr-edit-time').value = g.scheduleTime || '';
        document.getElementById('gr-edit-room').value = g.room || '';
        document.getElementById('gr-edit-fee').value = g.monthlyFee || 600000;
        var capEl = document.getElementById('gr-edit-cap');
        if (capEl) capEl.value = g.capacity || 15;
        var editBranchEl = document.getElementById('gr-edit-branch');
        if (editBranchEl) {
          editBranchEl.value = g.branchId || '';
          if (!editBranchEl.value && editBranchEl.options.length > 0) editBranchEl.selectedIndex = 0;
        }
        var editActiveEl = document.getElementById('gr-edit-active');
        if (editActiveEl) editActiveEl.checked = (g.isActive !== false);
        var editTeacherEl = document.getElementById('gr-edit-teacher');
        if (editTeacherEl) editTeacherEl.value = g.teacherId || '';
        openModal('modal-group-edit');
      },
      // FIX: Delete group with full orphan cleanup (students, groupBalances -> general, attendance, homework, contracts)
      'delete-group': function(btn) {
        var count = parseInt(btn.dataset.count || '0');
        var msg = count > 0 ? "'" + btn.dataset.name + "' guruhida " + count + " nafar o'quvchi bor. O'chirishni tasdiqlaysizmi?" : "'" + btn.dataset.name + "' guruhini o'chirishni tasdiqlaysizmi?";
        showConfirm(msg, function() {
          var gid = btn.dataset.id;
          db.db.groups = (db.db.groups || []).filter(function(grp) { return grp && grp.id !== gid; });
          (db.db.students || []).forEach(function(s) {
            if (!s) return;
            if (s.groupIds && s.groupIds.includes(gid)) {
              s.groupIds = s.groupIds.filter(function(id) { return id !== gid; });
            }
            if (s.groupBalances && s.groupBalances[gid] !== undefined) {
              var rem = Number(s.groupBalances[gid]) || 0;
              if (rem !== 0) {
                s.groupBalances.general = (Number(s.groupBalances.general) || 0) + rem;
              }
              delete s.groupBalances[gid];
            }
            if (s.billedMonths) {
              Object.keys(s.billedMonths).forEach(function(k) {
                if (k.indexOf(gid + '_') === 0) delete s.billedMonths[k];
              });
            }
          });
          db.db.attendance = (db.db.attendance || []).filter(function(a) { return a && a.groupId !== gid; });
          db.db.homework = (db.db.homework || []).filter(function(h) { return h && h.groupId !== gid; });
          db.db.contracts = (db.db.contracts || []).filter(function(c) { return c && c.groupId !== gid; });
          db.saveDatabase(db.db, ['groups', 'students', 'attendance', 'homework', 'contracts']);
          showToast('Guruh va bog\'liq yozuvlar tozalandi', 'warning');
          renderGroups();
        });
      }
    });
    var form = document.getElementById('form-group');
    if (form) form.addEventListener('submit', function(e) {
      e.preventDefault();
      var teacherEl = document.getElementById('gr-teacher');
      var selOpt = teacherEl.options[teacherEl.selectedIndex];
      var name = document.getElementById('gr-name').value.trim();
      var course = document.getElementById('gr-course').value.trim();
      var teacherId = teacherEl.value;
      var branchId = document.getElementById('gr-branch').value;
      var days = document.getElementById('gr-days').value;
      var time = document.getElementById('gr-time').value.trim();
      var room = document.getElementById('gr-room').value.trim();
      var fee = Number(document.getElementById('gr-fee').value) || 600000;
      var cap = Number(document.getElementById('gr-cap').value) || 15;
      var conflictMsg = checkScheduleConflict(days, time, room, teacherId, null, branchId);
      function saveGroup() {
        var code = generateCode('GROUP', 'groups');
        db.insert('groups', { id: genId('gr'), code: code, name: name, courseName: course, teacherId: teacherId, teacherName: selOpt ? selOpt.dataset.name || selOpt.text : '', branchId: branchId, scheduleDays: days, scheduleTime: time, room: room, monthlyFee: fee, capacity: cap, isActive: true });
        showToast('Yangi guruh yaratildi!', 'success');
        closeModal('modal-group');
        renderGroups();
      }
      if (conflictMsg) {
        showConfirm(conflictMsg + "\n\nBaribir ushbu jadvalni saqlamoqchimisiz?", function() {
          saveGroup();
        });
      } else {
        saveGroup();
      }
    });
    var editForm = document.getElementById('form-group-edit');
    if (editForm) editForm.addEventListener('submit', function(e) {
      e.preventDefault();
      var id = document.getElementById('gr-edit-id').value;
      var name = document.getElementById('gr-edit-name').value.trim();
      var course = document.getElementById('gr-edit-course').value.trim();
      var days = document.getElementById('gr-edit-days').value;
      var time = document.getElementById('gr-edit-time').value.trim();
      var room = document.getElementById('gr-edit-room').value.trim();
      var fee = Number(document.getElementById('gr-edit-fee').value) || 600000;
      var capEl = document.getElementById('gr-edit-cap');
      var cap = capEl ? (Number(capEl.value) || 15) : 15;
      // FIX #10: Read teacher and branch from updated selects
      var existingGroup = db.getById('groups', id) || {};
      var branchEl = document.getElementById('gr-edit-branch');
      var branchId = (branchEl && branchEl.value) ? branchEl.value : (existingGroup.branchId || '');
      var editTeacherEl = document.getElementById('gr-edit-teacher');
      var teacherId = editTeacherEl ? editTeacherEl.value : existingGroup.teacherId || '';
      var selTeacherOpt = editTeacherEl ? editTeacherEl.options[editTeacherEl.selectedIndex] : null;
      var teacherName = selTeacherOpt ? (selTeacherOpt.dataset.name || selTeacherOpt.text) : '';
      var conflictMsg = checkScheduleConflict(days, time, room, teacherId, id, branchId);
      function updateGroup() {
        var isActiveEl = document.getElementById('gr-edit-active');
        db.update('groups', id, {
          name: name,
          courseName: course,
          teacherId: teacherId,
          teacherName: teacherName,
          branchId: branchId,
          scheduleDays: days,
          scheduleTime: time,
          room: room,
          monthlyFee: fee,
          capacity: cap,
          isActive: isActiveEl ? isActiveEl.checked : true
        });
        showToast('Guruh ma\'lumotlari yangilandi!', 'success');
        closeModal('modal-group-edit');
        renderGroups();
      }
      if (conflictMsg) {
        showConfirm(conflictMsg + "\n\nBaribir ushbu jadvalni saqlamoqchimisiz?", function() {
          updateGroup();
        });
      } else {
        updateGroup();
      }
    });
    var formAssign = document.getElementById('form-assign-student');
    if (formAssign) formAssign.addEventListener('submit', function(e) {
      e.preventDefault();
      var gid = document.getElementById('as-group-id').value;
      var sid = document.getElementById('as-student-id').value;
      if (!sid) { showToast("O'quvchini tanlang!", 'warning'); return; }
      var g = db.getById('groups', gid);
      var currentCount = db.get('students', function(s) { return s && s.groupIds && s.groupIds.includes(gid); }).length;
      function doAssign() {
        var st = db.getById('students', sid);
        if (st) {
          var gids = st.groupIds || [];
          if (!gids.includes(gid)) {
            gids.push(gid);
            db.update('students', sid, { groupIds: gids });
          }
        }
        showToast("O'quvchi guruhga biriktirildi!", 'success');
        closeModal('modal-assign-student');
        renderGroups();
      }
      var cap = g ? Number(g.capacity || 0) : 0;
      if (cap > 0 && currentCount >= cap) {
        showConfirm("Diqqat! '" + (g.name || 'Guruh') + "' guruhi sig'imi to'lgan (" + currentCount + '/' + cap + "). Baribir o'quvchini biriktirasizmi?", function() {
          doAssign();
        });
      } else {
        doAssign();
      }
    });
  }
  // ---------- 4. TEACHERS (Edit + Custom Password added) ----------

export { renderGroups };