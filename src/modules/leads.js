import { db } from '../services/db.js';
import { auth } from '../services/auth.js';
import { closeModal, debounce, delegateClicks, escapeHTML, genId, generateCode, getActiveBranches, getTashkentDateISO, isValidPhone, openModal, showConfirm, showToast } from '../utils/helpers.js';
import { ROLE_LABELS } from '../types/index.js';

  var leadsSearch = '';
  var LEADS_COL_PAGE = 30;
  var leadsColumnLimits = {};

  function renderLeads(options) {
    options = options || {};
    var ab = auth.getActiveBranch();
    var allLeads = db.get('leads', function(l) { return l && (ab === 'all' || l.branchId === ab); });
    var branches = getActiveBranches();
    var container = document.getElementById('module-content');
    if (!container) return;
    var stages = [
      { id: 'new', title: '🆕 Yangi Murojaatlar' },
      { id: 'contacted', title: '📞 Aloqada' },
      { id: 'trial_lesson', title: '🎯 Sinov Darsi' },
      { id: 'enrolled', title: "✅ A'zo Bo'ldi" },
      { id: 'rejected', title: "❌ Rad Etildi" }
    ];
    var stageIds = stages.map(function(s) { return s.id; });
    var stageOpts = stages.map(function(s) { return '<option value="' + s.id + '">' + escapeHTML(s.title) + '</option>'; }).join('');

    function buildLeadsBoardHTML() {
      var q = leadsSearch.trim().toLowerCase();
      var leads = q ? allLeads.filter(function(l) {
        return (l.fullName || '').toLowerCase().includes(q) || (l.phone || '').includes(q) || (l.subject || '').toLowerCase().includes(q);
      }) : allLeads;
      var byStage = {};
      leads.forEach(function(l) {
        if (!byStage[l.status]) byStage[l.status] = [];
        byStage[l.status].push(l);
      });
      var columnsHTML = '';
      stages.forEach(function(st) {
        var list = byStage[st.id] || [];
        var colLimit = leadsColumnLimits[st.id] || LEADS_COL_PAGE;
        var visibleList = list.slice(0, colLimit);
        var cardsHTML = '';
        visibleList.forEach(function(l) {
          var currIdx = stageIds.indexOf(l.status);
          var prevBtn = '';
          if (currIdx > 0) {
            prevBtn = '<button class="btn btn-secondary btn-xs" data-action="move-lead" data-id="' + l.id + '" data-next="' + stageIds[currIdx - 1] + '" title="Orqaga"><i class="fa-solid fa-arrow-left"></i></button>';
          }
          var nextBtn = '';
          if (currIdx < stageIds.length - 1) {
            nextBtn = '<button class="btn btn-primary btn-xs" data-action="move-lead" data-id="' + l.id + '" data-next="' + stageIds[currIdx + 1] + '" title="Keyingi"><i class="fa-solid fa-arrow-right"></i></button>';
          }
          var convertBtn = !l.convertedStudentId && l.status !== 'rejected'
            ? '<button class="btn btn-success btn-xs" data-action="convert-lead" data-id="' + l.id + '" title="O\'quvchiga aylantirish"><i class="fa-solid fa-user-check"></i></button>'
            : (l.convertedStudentId ? '<span class="badge badge-success" style="font-size:10px;">O\'quvchi</span>' : '');
          var editBtn = '<button class="btn btn-info btn-xs" data-action="edit-lead" data-id="' + l.id + '" title="Tahrirlash"><i class="fa-solid fa-pen"></i></button>';
          var deleteBtn = '<button class="btn btn-danger btn-xs" data-action="delete-lead" data-id="' + l.id + '" data-name="' + escapeHTML(l.fullName) + '" title="O\'chirish"><i class="fa-solid fa-trash"></i></button>';
          cardsHTML += '<div style="background:var(--bg-input); padding:12px; border-radius:10px; display:flex; flex-direction:column; gap:8px;">' +
            '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:6px;">' +
              '<div><strong>' + escapeHTML(l.fullName) + '</strong><br><small class="text-muted">' + escapeHTML(l.phone) + ' • ' + escapeHTML(l.subject) + '</small>' +
                (l.notes ? '<br><small class="text-muted">' + escapeHTML(l.notes) + '</small>' : '') +
              '</div>' +
              '<div style="display:flex; gap:4px; flex-shrink:0;">' + editBtn + deleteBtn + '</div>' +
            '</div>' +
            '<div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px; gap:4px;">' +
              (prevBtn || '<span></span>') +
              convertBtn +
              (nextBtn || '<span class="badge badge-success">Yakunlandi</span>') +
            '</div>' +
          '</div>';
        });
        if (list.length > visibleList.length) {
          cardsHTML += '<button type="button" class="btn btn-secondary btn-xs" data-action="load-more-leads" data-stage="' + st.id + '">Ko\'proq ko\'rsatish (' + visibleList.length + ' / ' + list.length + ')</button>';
        }
        columnsHTML += '<div class="kanban-column glass-card" style="flex:1; min-width:240px;"><h4>' + escapeHTML(st.title) + ' (' + list.length + ')</h4><div class="kanban-cards mt-3" style="display:flex; flex-direction:column; gap:10px;">' + cardsHTML + '</div></div>';
      });
      return columnsHTML;
    }

    function refreshLeadsBoard() {
      var boardEl = document.getElementById('leads-board');
      if (boardEl) boardEl.innerHTML = buildLeadsBoardHTML();
    }

    var branchOpts = '';
    branches.forEach(function(b) { branchOpts += '<option value="' + b.id + '">' + escapeHTML(b.name) + '</option>'; });
    var sourceOpts = '<option value="telegram">Telegram</option><option value="instagram">Instagram</option><option value="friend">Do\'st tavsiyasi</option><option value="banner">Banner/Reklama</option><option value="other">Boshqa</option>';
    container.innerHTML =
      '<div class="module-header mb-4" style="display:flex; justify-content:space-between; align-items:center;"><h2><i class="fa-solid fa-filter-circle-dollar text-purple"></i> Lidlar Kanban Pipeline</h2><button class="btn btn-purple" data-action="open-add-lead"><i class="fa-solid fa-plus"></i> Yangi Lid</button></div>' +
      '<div class="glass-card mb-3" style="padding:12px 16px;"><input type="text" id="lead-search" class="form-input" placeholder="🔍 Ism, telefon yoki fan bo\'yicha qidiring..." value="' + escapeHTML(leadsSearch) + '"></div>' +
      '<div class="kanban-board" id="leads-board" style="display:flex; gap:16px; overflow-x:auto;">' + buildLeadsBoardHTML() + '</div>' +
      '<div class="modal-overlay" id="modal-lead" style="display:none;"><div class="modal-content glass-card" style="padding:24px;"><h3>Yangi Lid Kiritish</h3><form id="form-lead" class="mt-3">' +
        '<div class="form-group"><label>F.I.SH.</label><input type="text" id="le-name" class="form-input" required></div>' +
        '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;"><div class="form-group"><label>Telefon</label><input type="text" id="le-phone" class="form-input" required placeholder="+998 90 123-45-67"></div><div class="form-group"><label>Fan</label><input type="text" id="le-subject" class="form-input" required></div></div>' +
        '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;"><div class="form-group"><label>Manba</label><select id="le-source" class="form-select">' + sourceOpts + '</select></div><div class="form-group"><label>Filial</label><select id="le-branch" class="form-select">' + branchOpts + '</select></div></div>' +
        '<div class="form-group"><label>Izoh</label><input type="text" id="le-notes" class="form-input" placeholder="Qo\'shimcha eslatma (ixtiyoriy)"></div>' +
        '<div class="modal-footer"><button type="button" class="btn btn-secondary" data-action="close-modal" data-modal="modal-lead">Bekor qilish</button><button type="submit" class="btn btn-purple">Saqlash</button></div></form></div></div>' +
      '<div class="modal-overlay" id="modal-lead-edit" style="display:none;"><div class="modal-content glass-card" style="padding:24px;"><h3>Lidni Tahrirlash</h3><form id="form-lead-edit" class="mt-3"><input type="hidden" id="le-edit-id">' +
        '<div class="form-group"><label>F.I.SH.</label><input type="text" id="le-edit-name" class="form-input" required></div>' +
        '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;"><div class="form-group"><label>Telefon</label><input type="text" id="le-edit-phone" class="form-input" required></div><div class="form-group"><label>Fan</label><input type="text" id="le-edit-subject" class="form-input" required></div></div>' +
        '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:16px;"><div class="form-group"><label>Manba</label><select id="le-edit-source" class="form-select">' + sourceOpts + '</select></div><div class="form-group"><label>Filial</label><select id="le-edit-branch" class="form-select">' + branchOpts + '</select></div><div class="form-group"><label>Bosqich</label><select id="le-edit-status" class="form-select">' + stageOpts + '</select></div></div>' +
        '<div class="form-group"><label>Izoh</label><input type="text" id="le-edit-notes" class="form-input"></div>' +
        '<div class="modal-footer"><button type="button" class="btn btn-secondary" data-action="close-modal" data-modal="modal-lead-edit">Bekor qilish</button><button type="submit" class="btn btn-primary">Yangilash</button></div></form></div></div>';

    var searchEl = document.getElementById('lead-search');
    if (searchEl) searchEl.addEventListener('input', debounce(function() {
      leadsSearch = searchEl.value;
      refreshLeadsBoard();
    }, 200));

    delegateClicks(container, {
      'open-add-lead': function() { openModal('modal-lead'); },
      'close-modal': function(btn) { closeModal(btn.dataset.modal); },
      'load-more-leads': function(btn) {
        var st = btn.dataset.stage;
        leadsColumnLimits[st] = (leadsColumnLimits[st] || LEADS_COL_PAGE) + LEADS_COL_PAGE;
        refreshLeadsBoard();
      },
      'move-lead': function(btn) {
        db.update('leads', btn.dataset.id, { status: btn.dataset.next });
        showToast('Lid yangi bosqichga ko\'chirildi!', 'success');
        renderLeads();
      },
      'edit-lead': function(btn) {
        var l = db.getById('leads', btn.dataset.id);
        if (!l) return;
        document.getElementById('le-edit-id').value = l.id;
        document.getElementById('le-edit-name').value = l.fullName || '';
        document.getElementById('le-edit-phone').value = l.phone || '';
        document.getElementById('le-edit-subject').value = l.subject || '';
        document.getElementById('le-edit-source').value = l.source || 'other';
        document.getElementById('le-edit-branch').value = l.branchId || '';
        document.getElementById('le-edit-status').value = l.status || 'new';
        document.getElementById('le-edit-notes').value = l.notes || '';
        openModal('modal-lead-edit');
      },
      'convert-lead': function(btn) {
        var l = db.getById('leads', btn.dataset.id);
        if (!l) return;
        showConfirm("'" + l.fullName + "' lidini tizimga rasmiy o'quvchi sifatida qo'shasizmi?", function() {
          var cleanPhone = (l.phone || '').replace(/[^0-9]/g, '');
          var existingStudent = db.get('students').find(function(s) {
            return s.phone && s.phone.replace(/[^0-9]/g, '') === cleanPhone;
          });
          var stId;
          if (existingStudent) {
            stId = existingStudent.id;
            showToast("Bu raqamli o'quvchi bazada mavjud edi, lid bog'landi!", 'info');
          } else {
            stId = genId('st');
            var stCode = generateCode('STUDENT', 'students');
            db.insert('students', {
              id: stId,
              code: stCode,
              fullName: l.fullName,
              phone: l.phone,
              parentName: '',
              parentPhone: '',
              branchId: l.branchId || (branches[0] ? branches[0].id : 'br-1'),
              groupIds: [],
              status: 'active',
              groupBalances: {},
              telegramChatId: '',
              joinedDate: getTashkentDateISO()
            });
            showToast(l.fullName + " o'quvchilar ro'yxatiga qo'shildi!", 'success');
          }
          db.update('leads', l.id, { status: 'enrolled', convertedStudentId: stId });
          renderLeads();
        });
      },
      // FIX #10: Lid o'chirish
      'delete-lead': function(btn) {
        showConfirm("'" + btn.dataset.name + "' lidini o'chirishni tasdiqlaysizmi?", function() {
          db.remove('leads', btn.dataset.id);
          showToast('Lid o\'chirildi', 'warning');
          renderLeads();
        });
      }
    });
    var form = document.getElementById('form-lead');
    if (form) form.addEventListener('submit', function(e) {
      e.preventDefault();
      var newPhone = document.getElementById('le-phone').value.trim();
      if (!isValidPhone(newPhone)) { showToast("Telefon formati noto'g'ri (Kamida 9 ta raqam)!", 'warning'); return; }
      // FIX #6: Duplicate phone check for leads
      var existingLead = db.get('leads').find(function(l) {
        return l.phone && l.phone.replace(/[^0-9]/g, '') === newPhone.replace(/[^0-9]/g, '');
      });
      if (existingLead) {
        showToast('Bu telefon raqam allaqachon tizimda: ' + existingLead.fullName + ' (' + existingLead.status + ')', 'warning');
        return;
      }
      var code = generateCode('LEAD', 'leads');
      db.insert('leads', {
        id: genId('le'),
        code: code,
        fullName: document.getElementById('le-name').value.trim(),
        phone: newPhone,
        subject: document.getElementById('le-subject').value.trim(),
        source: document.getElementById('le-source').value,
        branchId: document.getElementById('le-branch').value,
        notes: document.getElementById('le-notes').value.trim(),
        status: 'new',
        createdAt: getTashkentDateISO()
      });
      showToast('Yangi lid kiritildi!', 'success');
      closeModal('modal-lead');
      renderLeads();
    });
    var editForm = document.getElementById('form-lead-edit');
    if (editForm) editForm.addEventListener('submit', function(e) {
      e.preventDefault();
      var id = document.getElementById('le-edit-id').value;
      var phone = document.getElementById('le-edit-phone').value.trim();
      if (!isValidPhone(phone)) { showToast("Telefon formati noto'g'ri (Kamida 9 ta raqam)!", 'warning'); return; }
      var dupLead = db.get('leads').find(function(l) {
        return l.id !== id && l.phone && l.phone.replace(/[^0-9]/g, '') === phone.replace(/[^0-9]/g, '');
      });
      if (dupLead) { showToast('Bu telefon raqam boshqa lidda band!', 'warning'); return; }
      db.update('leads', id, {
        fullName: document.getElementById('le-edit-name').value.trim(),
        phone: phone,
        subject: document.getElementById('le-edit-subject').value.trim(),
        source: document.getElementById('le-edit-source').value,
        branchId: document.getElementById('le-edit-branch').value,
        status: document.getElementById('le-edit-status').value,
        notes: document.getElementById('le-edit-notes').value.trim()
      });
      showToast('Lid ma\'lumotlari yangilandi!', 'success');
      closeModal('modal-lead-edit');
      renderLeads();
    });
    if (options.openModal) openModal('modal-lead');
  }
  // ---------- 8. HOMEWORK (FIX #12) ----------

export { renderLeads };