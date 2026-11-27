import { db } from '../services/db.js';
import { auth } from '../services/auth.js';
import { closeModal, delegateClicks, escapeHTML, genId, openModal, showConfirm, showToast } from '../utils/helpers.js';
import { ROLE_LABELS } from '../types/index.js';

  function renderHomework() {
    var ab = auth.getActiveBranch();
    var currentUser = auth.getCurrentUser();
    var isTeacher = currentUser && currentUser.role === 'teacher';
    var allBranchGroups = db.get('groups', function(g) {
      return g && (ab === 'all' || g.branchId === ab) && (!isTeacher || g.teacherId === currentUser.id);
    });
    var groups = allBranchGroups.filter(function(g) { return g.isActive !== false; });
    var allGroupMap = {};
    var branchGroupIdSet = {};
    allBranchGroups.forEach(function(g) {
      allGroupMap[g.id] = g;
      branchGroupIdSet[g.id] = true;
    });
    var activeStudentsCountMap = {};
    db.get('students').forEach(function(s) {
      if (!s || s.status !== 'active' || !s.groupIds) return;
      s.groupIds.forEach(function(gid) {
        activeStudentsCountMap[gid] = (activeStudentsCountMap[gid] || 0) + 1;
      });
    });
    var hwList = db.get('homework', function(h) { return h && !!branchGroupIdSet[h.groupId]; });
    var container = document.getElementById('module-content');
    if (!container) return;
    var rowsHTML = '';
    hwList.forEach(function(h) {
      var grp = allGroupMap[h.groupId];
      var grpStudentsCount = activeStudentsCountMap[h.groupId] || 0;
      var totalCount = grpStudentsCount || h.totalCount || 0;
      var isDone = h.status === 'completed';
      rowsHTML += '<tr>' +
        '<td><strong>' + escapeHTML(h.title) + '</strong></td>' +
        '<td>' + (grp ? escapeHTML(grp.name) : '-') + '</td>' +
        '<td>' + escapeHTML(h.dueDate) + '</td>' +
        '<td><span class="badge badge-success">' + Number(h.submittedCount || 0) + ' / ' + totalCount + ' nafar</span></td>' +
        '<td><strong>' + escapeHTML(h.avgGrade) + '</strong></td>' +
        '<td><span class="badge ' + (isDone ? 'badge-success' : 'badge-warning') + '">' + (isDone ? 'Yakunlangan' : 'Jarayonda') + '</span></td>' +
        '<td class="text-right" style="display:flex; gap:6px; justify-content:flex-end;">' +
          '<button class="btn btn-info btn-xs" data-action="edit-hw" data-id="' + h.id + '" title="Tahrirlash / Baholash"><i class="fa-solid fa-pen"></i></button>' +
          '<button class="btn btn-danger btn-xs" data-action="delete-hw" data-id="' + h.id + '" data-title="' + escapeHTML(h.title) + '" title="O\'chirish"><i class="fa-solid fa-trash"></i></button>' +
        '</td>' +
      '</tr>';
    });
    if (hwList.length === 0) {
      rowsHTML = '<tr><td colspan="7" class="text-center text-muted" style="padding:20px;">Uy vazifalari topilmadi.</td></tr>';
    }
    var groupOpts = '';
    groups.forEach(function(g) { groupOpts += '<option value="' + g.id + '">' + escapeHTML(g.name) + '</option>'; });
    container.innerHTML =
      '<div class="module-header mb-4" style="display:flex; justify-content:space-between; align-items:center;"><h2><i class="fa-solid fa-book-open text-info"></i> Uy Vazifalari Tizimi</h2><button class="btn btn-info" data-action="open-add-hw"><i class="fa-solid fa-plus"></i> Yangi Vazifa</button></div>' +
      '<div class="table-responsive glass-card"><table class="data-table"><thead><tr><th>Topshiriq</th><th>Guruh</th><th>Muhlati</th><th>Topshirganlar</th><th>' + "O'rtacha Ball" + '</th><th>Holat</th><th class="text-right">Amal</th></tr></thead><tbody>' + rowsHTML + '</tbody></table></div>' +
      '<div class="modal-overlay" id="modal-hw" style="display:none;"><div class="modal-content glass-card" style="padding:24px;"><h3>Yangi Uy Vazifasi</h3><form id="form-hw" class="mt-3"><div class="form-group"><label>Topshiriq Nomi</label><input type="text" id="hw-title" class="form-input" required></div><div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;"><div class="form-group"><label>Guruh</label><select id="hw-group" class="form-select">' + groupOpts + '</select></div><div class="form-group"><label>Muhlat</label><input type="date" id="hw-due" class="form-input" required></div></div><div class="modal-footer"><button type="button" class="btn btn-secondary" data-action="close-modal" data-modal="modal-hw">Bekor qilish</button><button type="submit" class="btn btn-info">Saqlash</button></div></form></div></div>' +
      '<div class="modal-overlay" id="modal-hw-edit" style="display:none;"><div class="modal-content glass-card" style="padding:24px;"><h3>Vazifani Tahrirlash va Baholash</h3><form id="form-hw-edit" class="mt-3"><input type="hidden" id="hw-edit-id">' +
        '<div class="form-group"><label>Topshiriq Nomi</label><input type="text" id="hw-edit-title" class="form-input" required></div>' +
        '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;"><div class="form-group"><label>Guruh</label><select id="hw-edit-group" class="form-select">' + groupOpts + '</select></div><div class="form-group"><label>Muhlat</label><input type="date" id="hw-edit-due" class="form-input" required></div></div>' +
        '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:16px;">' +
          '<div class="form-group"><label>Topshirganlar soni</label><input type="number" id="hw-edit-submitted" class="form-input" min="0" required></div>' +
          '<div class="form-group"><label>O\'rtacha Ball</label><input type="text" id="hw-edit-grade" class="form-input" placeholder="85 / 100"></div>' +
          '<div class="form-group"><label>Holat</label><select id="hw-edit-status" class="form-select"><option value="pending">Jarayonda</option><option value="completed">Yakunlangan</option></select></div>' +
        '</div>' +
        '<div class="modal-footer"><button type="button" class="btn btn-secondary" data-action="close-modal" data-modal="modal-hw-edit">Bekor qilish</button><button type="submit" class="btn btn-primary">Saqlash</button></div>' +
      '</form></div></div>';
    delegateClicks(container, {
      'open-add-hw': function() { openModal('modal-hw'); },
      'close-modal': function(btn) { closeModal(btn.dataset.modal); },
      'edit-hw': function(btn) {
        var h = db.getById('homework', btn.dataset.id);
        if (!h) return;
        document.getElementById('hw-edit-id').value = h.id;
        document.getElementById('hw-edit-title').value = h.title || '';
        document.getElementById('hw-edit-group').value = h.groupId || '';
        document.getElementById('hw-edit-due').value = h.dueDate || '';
        document.getElementById('hw-edit-submitted').value = Number(h.submittedCount || 0);
        document.getElementById('hw-edit-grade').value = h.avgGrade || '';
        document.getElementById('hw-edit-status').value = h.status || 'pending';
        openModal('modal-hw-edit');
      },
      'delete-hw': function(btn) {
        showConfirm("'" + btn.dataset.title + "' vazifasini o'chirishni tasdiqlaysizmi?", function() {
          db.remove('homework', btn.dataset.id);
          showToast("Uy vazifasi o'chirildi", 'warning');
          renderHomework();
        });
      }
    });
    var form = document.getElementById('form-hw');
    if (form) form.addEventListener('submit', function(e) {
      e.preventDefault();
      var gId = document.getElementById('hw-group').value;
      if (!gId) { showToast('Avval faol guruh yarating!', 'warning'); return; }
      var studCount = db.get('students', function(s) { return s.groupIds && s.groupIds.includes(gId) && s.status === 'active'; }).length;
      db.insert('homework', { id: genId('hw'), groupId: gId, title: document.getElementById('hw-title').value.trim(), dueDate: document.getElementById('hw-due').value, submittedCount: 0, totalCount: studCount || 15, avgGrade: 'Baholanmagan', status: 'pending' });
      showToast('Yangi uy vazifasi yaratildi!', 'success');
      closeModal('modal-hw');
      renderHomework();
    });
    var editForm = document.getElementById('form-hw-edit');
    if (editForm) editForm.addEventListener('submit', function(e) {
      e.preventDefault();
      var id = document.getElementById('hw-edit-id').value;
      var gId = document.getElementById('hw-edit-group').value;
      var studCount = db.get('students', function(s) { return s.groupIds && s.groupIds.includes(gId) && s.status === 'active'; }).length;
      db.update('homework', id, {
        title: document.getElementById('hw-edit-title').value.trim(),
        groupId: gId,
        dueDate: document.getElementById('hw-edit-due').value,
        submittedCount: Number(document.getElementById('hw-edit-submitted').value) || 0,
        totalCount: studCount || 15,
        avgGrade: document.getElementById('hw-edit-grade').value.trim() || 'Baholanmagan',
        status: document.getElementById('hw-edit-status').value
      });
      showToast('Uy vazifasi yangilandi!', 'success');
      closeModal('modal-hw-edit');
      renderHomework();
    });
  }
  // ---------- 9. CERTIFICATES (FIX #13, + graduation gate v1.9.0) ----------

export { renderHomework };