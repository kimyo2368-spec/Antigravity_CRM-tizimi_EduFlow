import { db } from '../services/db.js';
import { auth, SESSION_KEY } from '../services/auth.js';
import { closeModal, delegateClicks, escapeHTML, genId, generateCode, hashPasswordAsync, isValidPhone, openModal, showConfirm, showToast } from '../utils/helpers.js';
import { ROLE_LABELS } from '../types/index.js';

  function renderAdmins() {
    var ab = auth.getActiveBranch();
    var currentUser = auth.getCurrentUser();
    var users = db.get('users', function(u) {
      return u && u.role !== 'teacher' && u.role !== 'student' && u.role !== 'parent' && (ab === 'all' || u.branchId === ab || u.branchId === 'all');
    });
    var branches = db.get('branches');
    var container = document.getElementById('module-content');
    if (!container) return;
    var rowsHTML = '';
    users.forEach(function(u) {
      var br = branches.find(function(b) { return b.id === u.branchId; });
      var brName = u.branchId === 'all' ? 'Barcha filiallar' : (br ? br.name : '-');
      var isDeactivated = !!(u.isFired || u.isActive === false);
      var isSelf = currentUser && currentUser.id === u.id;
      rowsHTML += '<tr' + (isDeactivated ? ' style="opacity:0.6;"' : '') + '>' +
        '<td><strong>' + escapeHTML(u.fullName) + '</strong> ' + (isSelf ? '<span class="badge badge-info">Siz</span>' : '') + '</td>' +
        '<td>' + escapeHTML(ROLE_LABELS[u.role] || u.role) + '</td>' +
        '<td>' + escapeHTML(u.email) + '</td>' +
        '<td>' + escapeHTML(brName) + '</td>' +
        '<td>' + escapeHTML(u.phone) + '</td>' +
        '<td><span class="badge ' + (isDeactivated ? 'badge-danger' : 'badge-success') + '">' + (isDeactivated ? 'Bloklangan' : 'Faol') + '</span></td>' +
        '<td class="text-right" style="display:flex; gap:6px; justify-content:flex-end;">' +
          '<button class="btn btn-secondary btn-xs" data-action="edit-admin" data-id="' + u.id + '" title="Tahrirlash"><i class="fa-solid fa-pen"></i></button>' +
          (!isSelf ? '<button class="btn ' + (isDeactivated ? 'btn-success' : 'btn-warning') + ' btn-xs" data-action="toggle-admin" data-id="' + u.id + '" data-fire="' + (!isDeactivated) + '" title="' + (isDeactivated ? 'Tiklash' : 'Bloklash') + '"><i class="fa-solid ' + (isDeactivated ? 'fa-user-check' : 'fa-user-slash') + '"></i></button>' +
          '<button class="btn btn-danger btn-xs" data-action="delete-admin" data-id="' + u.id + '" data-name="' + escapeHTML(u.fullName) + '" title="O\'chirish"><i class="fa-solid fa-trash"></i></button>' : '') +
        '</td>' +
      '</tr>';
    });
    var branchOpts = '<option value="all">Barcha filiallar (Global)</option>';
    branches.forEach(function(b) {
      branchOpts += '<option value="' + b.id + '">' + escapeHTML(b.name) + '</option>';
    });
    var roleOpts = '';
    Object.keys(ROLE_LABELS).forEach(function(r) {
      if (r !== 'teacher' && r !== 'student' && r !== 'parent') {
        roleOpts += '<option value="' + r + '">' + escapeHTML(ROLE_LABELS[r]) + '</option>';
      }
    });
    container.innerHTML =
      '<div class="module-header mb-4" style="display:flex; justify-content:space-between; align-items:center;">' +
        '<h2><i class="fa-solid fa-user-shield text-info"></i> Tizim Xodimlari (Adminlar)</h2>' +
        '<button class="btn btn-info" data-action="open-add-admin"><i class="fa-solid fa-plus"></i> Yangi Xodim</button>' +
      '</div>' +
      '<div class="table-responsive glass-card">' +
        '<table class="data-table">' +
          '<thead><tr><th>F.I.SH</th><th>Rol</th><th>Login (Email)</th><th>Filial</th><th>Telefon</th><th>Holat</th><th class="text-right">Amal</th></tr></thead>' +
          '<tbody>' + rowsHTML + '</tbody>' +
        '</table>' +
      '</div>' +
      // Add Modal
      '<div class="modal-overlay" id="modal-admin-add" style="display:none;"><div class="modal-content glass-card" style="padding:24px;">' +
        '<h3>Yangi Xodim Qo\'shish</h3>' +
        '<form id="form-admin-add" class="mt-3">' +
          '<div class="form-group"><label>F.I.SH</label><input type="text" id="ad-name" class="form-input" required></div>' +
          '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
            '<div class="form-group"><label>Login (Email)</label><input type="email" id="ad-email" class="form-input" required autocomplete="off"></div>' +
            '<div class="form-group"><label>Parol</label><input type="password" id="ad-pass" class="form-input" required minlength="6" autocomplete="off"></div>' +
          '</div>' +
          '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
            '<div class="form-group"><label>Rol</label><select id="ad-role" class="form-select">' + roleOpts + '</select></div>' +
            '<div class="form-group"><label>Filial</label><select id="ad-branch" class="form-select">' + branchOpts + '</select></div>' +
          '</div>' +
          '<div class="form-group mt-3"><label>Telefon</label><input type="text" id="ad-phone" class="form-input" placeholder="+998" required></div>' +
          '<div class="modal-footer mt-4">' +
            '<button type="button" class="btn btn-secondary" data-action="close-modal" data-modal="modal-admin-add">Bekor qilish</button>' +
            '<button type="submit" class="btn btn-info">Saqlash</button>' +
          '</div>' +
        '</form>' +
      '</div></div>' +
      // Edit Modal
      '<div class="modal-overlay" id="modal-admin-edit" style="display:none;"><div class="modal-content glass-card" style="padding:24px;">' +
        '<h3>Xodim Ma\'lumotlarini Tahrirlash</h3>' +
        '<form id="form-admin-edit" class="mt-3">' +
          '<input type="hidden" id="ad-edit-id">' +
          '<div class="form-group"><label>F.I.SH</label><input type="text" id="ad-edit-name" class="form-input" required></div>' +
          '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
            '<div class="form-group"><label>Login (Email)</label><input type="email" id="ad-edit-email" class="form-input" required autocomplete="off"></div>' +
            '<div class="form-group"><label>Yangi Parol (ixtiyoriy)</label><input type="password" id="ad-edit-pass" class="form-input" placeholder="O\'zgartirmaslik uchun bo\'sh qoldiring" minlength="6" autocomplete="off"></div>' +
          '</div>' +
          '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
            '<div class="form-group"><label>Rol</label><select id="ad-edit-role" class="form-select">' + roleOpts + '</select></div>' +
            '<div class="form-group"><label>Filial</label><select id="ad-edit-branch" class="form-select">' + branchOpts + '</select></div>' +
          '</div>' +
          '<div class="form-group mt-3"><label>Telefon</label><input type="text" id="ad-edit-phone" class="form-input" placeholder="+998" required></div>' +
          '<div class="modal-footer mt-4">' +
            '<button type="button" class="btn btn-secondary" data-action="close-modal" data-modal="modal-admin-edit">Bekor qilish</button>' +
            '<button type="submit" class="btn btn-primary">Yangilash</button>' +
          '</div>' +
        '</form>' +
      '</div></div>';
    delegateClicks(container, {
      'open-add-admin': function() {
        document.getElementById('form-admin-add').reset();
        openModal('modal-admin-add');
      },
      'edit-admin': function(btn) {
        var id = btn.dataset.id;
        var u = db.getById('users', id);
        if (!u) return;
        document.getElementById('ad-edit-id').value = u.id;
        document.getElementById('ad-edit-name').value = u.fullName || '';
        document.getElementById('ad-edit-email').value = u.email || '';
        document.getElementById('ad-edit-pass').value = ''; // security
        document.getElementById('ad-edit-role').value = u.role || 'branch_admin';
        document.getElementById('ad-edit-branch').value = u.branchId || 'all';
        document.getElementById('ad-edit-phone').value = u.phone || '';
        openModal('modal-admin-edit');
      },
      'toggle-admin': function(btn) {
        var id = btn.dataset.id;
        var fire = btn.dataset.fire === 'true';
        var target = db.getById('users', id);
        if (!target) return;
        if (fire && target.role === 'super_admin') {
          var activeSupers = db.get('users', function(u) { return u && u.role === 'super_admin' && !u.isFired && u.isActive !== false; });
          if (activeSupers.length <= 1) { showToast("Oxirgi faol Super Adminni bloklab bo'lmaydi!", 'error'); return; }
        }
        db.update('users', id, { isFired: fire, isActive: !fire });
        showToast(fire ? "Xodim hisobi bloklandi!" : "Xodim hisobi tiklandi!", 'info');
        renderAdmins();
      },
      'delete-admin': function(btn) {
        var id = btn.dataset.id;
        var target = db.getById('users', id);
        if (!target) return;
        if (target.role === 'super_admin') {
          var supers = db.get('users', function(u) { return u && u.role === 'super_admin'; });
          if (supers.length <= 1) { showToast("Oxirgi Super Adminni o'chirib bo'lmaydi!", 'error'); return; }
        }
        showConfirm("'" + btn.dataset.name + "' xodimini tizimdan o'chirishni tasdiqlaysizmi?", function() {
          db.remove('users', id);
          showToast("Xodim o'chirildi!", 'warning');
          renderAdmins();
        });
      },
      'close-modal': function(btn) {
        closeModal(btn.dataset.modal);
      }
    });
    var formAdd = document.getElementById('form-admin-add');
    if (formAdd) formAdd.addEventListener('submit', async function(e) {
      e.preventDefault();
      var email = document.getElementById('ad-email').value.trim().toLowerCase();
      var pass = document.getElementById('ad-pass').value.trim();
      var phone = document.getElementById('ad-phone').value.trim();
      if (!isValidPhone(phone)) { showToast("Telefon formati noto'g'ri (Kamida 9 ta raqam)!", 'warning'); return; }
      var existing = db.get('users').find(function(usr) { return usr.email.toLowerCase() === email; });
      if (existing) { showToast('Bu email allaqachon band!', 'error'); return; }
      var passHash = await hashPasswordAsync(pass);
      db.insert('users', {
        id: genId('u'),
        code: generateCode('USER', 'users'),
        fullName: document.getElementById('ad-name').value.trim(),
        email: email,
        passwordHash: passHash,
        role: document.getElementById('ad-role').value,
        branchId: document.getElementById('ad-branch').value,
        phone: phone,
        isFired: false
      });
      showToast("Yangi xodim qo'shildi!", 'success');
      closeModal('modal-admin-add');
      renderAdmins();
    });
    var formEdit = document.getElementById('form-admin-edit');
    if (formEdit) formEdit.addEventListener('submit', async function(e) {
      e.preventDefault();
      var id = document.getElementById('ad-edit-id').value;
      var email = document.getElementById('ad-edit-email').value.trim().toLowerCase();
      var newPass = document.getElementById('ad-edit-pass').value.trim();
      var phone = document.getElementById('ad-edit-phone').value.trim();
      if (!isValidPhone(phone)) { showToast("Telefon formati noto'g'ri (Kamida 9 ta raqam)!", 'warning'); return; }
      var existing = db.get('users').find(function(usr) { return usr.email.toLowerCase() === email && usr.id !== id; });
      if (existing) { showToast('Bu email allaqachon band!', 'error'); return; }
      var updates = {
        fullName: document.getElementById('ad-edit-name').value.trim(),
        email: email,
        role: document.getElementById('ad-edit-role').value,
        branchId: document.getElementById('ad-edit-branch').value,
        phone: phone
      };
      if (newPass) {
        if (newPass.length < 6) { showToast("Parol kamida 6 belgidan iborat bo'lishi kerak!", 'warning'); return; }
        updates.passwordHash = await hashPasswordAsync(newPass);
      }
      db.update('users', id, updates);
      var curr = auth.getCurrentUser();
      if (curr && curr.id === id) {
        curr.fullName = updates.fullName;
        curr.email = updates.email;
        curr.role = updates.role;
        curr.branchId = updates.branchId;
        curr.phone = updates.phone;
        var sessionPayload = JSON.stringify({ id: curr.id, code: curr.code, fullName: curr.fullName, email: curr.email, role: curr.role, branchId: curr.branchId, phone: curr.phone });
        if (localStorage.getItem(SESSION_KEY)) localStorage.setItem(SESSION_KEY, sessionPayload);
        else if (sessionStorage.getItem(SESSION_KEY)) sessionStorage.setItem(SESSION_KEY, sessionPayload);
        if (window.eduFlowApp) {
          window.eduFlowApp.updateUserWidget();
          window.eduFlowApp.populateBranchSelector();
        }
      }
      showToast("Xodim ma'lumotlari yangilandi!", 'success');
      closeModal('modal-admin-edit');
      renderAdmins();
    });
  }
  // ---------- Y. BRANCHES MANAGEMENT ----------

export { renderAdmins };