import { db } from '../services/db.js';
import { auth } from '../services/auth.js';
import { bindSearchableSelect, closeModal, debounce, delegateClicks, escapeHTML, formatCurrency, genId, generateCode, getMonthIndex, getTashkentDateISO, getTashkentMonth, openModal, paginate, renderPaginationControls, sendTelegramNotification, showConfirm, showToast } from '../utils/helpers.js';
import { ROLE_LABELS } from '../types/index.js';

  var paymentsPage = 1;
  var paymentsSearch = '';
  var paymentsFilterMethod = 'all';

  function renderPayments(options) {
    options = options || {};
    var ab = auth.getActiveBranch();
    var allPayments = db.get('payments', function(p) { return p && (ab === 'all' || p.branchId === ab); });
    var students = db.get('students', function(s) { return s && (ab === 'all' || s.branchId === ab); });
    var groups = db.get('groups');
    var currentUser = auth.getCurrentUser();
    var canBill = currentUser && (currentUser.role === 'super_admin' || currentUser.role === 'finance' || currentUser.role === 'branch_admin');
    var canCancelPayment = canBill;
    var groupsMap = {};
    groups.forEach(function(g) { if (g && g.id) groupsMap[g.id] = g; });
    var studentsMap = {};
    students.forEach(function(s) { if (s && s.id) studentsMap[s.id] = s; });

    function getFilteredPayments() {
      var q = paymentsSearch.trim().toLowerCase();
      return allPayments.filter(function(p) {
        var methodOk = paymentsFilterMethod === 'all' || p.paymentMethod === paymentsFilterMethod;
        var searchOk = !q || (p.studentName || '').toLowerCase().includes(q) || (p.code || '').toLowerCase().includes(q);
        return methodOk && searchOk;
      });
    }

    function buildRowsHTML(items) {
      var html = '';
      items.forEach(function(p) {
        var cancelled = p.cancelled ? ' style="opacity:0.5; text-decoration:line-through;"' : '';
        var groupObj = p.groupId ? groupsMap[p.groupId] : null;
        var groupLabel = groupObj ? escapeHTML(groupObj.name) : 'Guruhsiz';
        var cancelBtn = canCancelPayment
          ? ' <button class="btn btn-danger btn-xs" data-action="cancel-payment" data-id="' + p.id + '" data-amount="' + p.amount + '" data-student="' + p.studentId + '">Bekor</button>'
          : '';
        html += '<tr' + cancelled + '>' +
          '<td><strong class="text-primary">' + escapeHTML(p.code) + '</strong></td>' +
          '<td><strong>' + escapeHTML(p.studentName) + '</strong><br><small class="text-muted">' + groupLabel + '</small></td>' +
          '<td><strong class="text-success">' + formatCurrency(p.amount) + '</strong></td>' +
          '<td><span class="badge badge-info">' + escapeHTML((p.paymentMethod || '').toUpperCase()) + '</span><br><small class="text-muted">' + (p.period === 'annual' ? 'Yillik' : 'Oylik') + '</small></td>' +
          '<td>' + escapeHTML(p.date) + ' <small class="text-muted">' + escapeHTML(p.month || '') + '</small></td>' +
          '<td>' + (p.cancelled ? '<span class="badge badge-danger">BEKOR</span>' :
            '<button class="btn btn-secondary btn-sm" data-action="print-receipt" data-id="' + p.id + '">🧾 Chek</button>' + cancelBtn) +
          '</td></tr>';
      });
      return html;
    }

    function refreshPaymentsTable() {
      var filtered = getFilteredPayments();
      var pagedNext = paginate(filtered, paymentsPage);
      var tbody = document.getElementById('payments-tbody');
      var pagWrap = document.getElementById('payments-pagination');
      var countEl = document.getElementById('payments-count-info');
      if (tbody) tbody.innerHTML = buildRowsHTML(pagedNext.items);
      if (pagWrap) pagWrap.innerHTML = renderPaginationControls(pagedNext);
      if (countEl) countEl.textContent = 'Natija: ' + filtered.length + ' ta / Jami: ' + allPayments.length + ' ta';
    }

    var payments = getFilteredPayments();
    var paged = paginate(payments, paymentsPage);
    var container = document.getElementById('module-content');
    if (!container) return;
    var rowsHTML = buildRowsHTML(paged.items);
    // FIX: Filter bar
    var filterBar = '<div class="glass-card mb-3" style="display:flex; gap:12px; flex-wrap:wrap; align-items:center; padding:12px 16px;">' +
      '<input type="text" id="pm-search" class="form-input" style="flex:1; min-width:180px;" placeholder="🔍 O\'quvchi yoki kod..." value="' + escapeHTML(paymentsSearch) + '">' +
      '<select id="pm-filter-method" class="form-select" style="min-width:150px;">' +
        '<option value="all"' + (paymentsFilterMethod==='all'?' selected':'') + '>Barcha usullar</option>' +
        '<option value="cash"' + (paymentsFilterMethod==='cash'?' selected':'') + '>Naqd Pul</option>' +
        '<option value="click"' + (paymentsFilterMethod==='click'?' selected':'') + '>Click / Payme</option>' +
        '<option value="card"' + (paymentsFilterMethod==='card'?' selected':'') + '>Terminal / Karta</option>' +
        '<option value="adjust"' + (paymentsFilterMethod==='adjust'?' selected':'') + '>Balans tuzatish</option>' +
      '</select>' +
      '<span id="payments-count-info" class="text-muted" style="font-size:13px;">Natija: ' + payments.length + ' ta / Jami: ' + allPayments.length + ' ta</span>' +
    '</div>';
    var targetMonth = getTashkentMonth();
    container.innerHTML =
      '<div class="module-header mb-4" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">' +
        '<div><h2><i class="fa-solid fa-wallet text-success"></i> ' + "To'lovlar va Moliya" + '</h2></div>' +
        '<div style="display:flex; gap:10px; flex-wrap:wrap;">' +
          (canBill ? '<button class="btn btn-warning" data-action="run-monthly-billing"><i class="fa-solid fa-calculator"></i> Oylik hisoblash (' + targetMonth + ')</button>' : '') +
          '<button class="btn btn-success" data-action="open-add-payment"><i class="fa-solid fa-cash-register"></i> ' + "To'lov Qabul Qilish" + '</button>' +
        '</div>' +
      '</div>' +
      filterBar +
      '<div class="table-responsive glass-card"><table class="data-table"><thead><tr><th>KOD</th><th>' + "O'QUVCHI" + '</th><th>SUMMA</th><th>USULI</th><th>SANA / OY</th><th>AMALLAR</th></tr></thead><tbody id="payments-tbody">' + rowsHTML + '</tbody></table><div id="payments-pagination">' + renderPaginationControls(paged) + '</div></div>' +
      '<div class="modal-overlay" id="modal-payment" style="display:none;"><div class="modal-content glass-card" style="padding:24px;"><h3>' + "To'lov Qabul Qilish" + '</h3><form id="form-payment" class="mt-3"><div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;"><div class="form-group"><label>' + "O'quvchini Tanlang" + '</label><input type="text" id="pm-student-filter" class="form-input mb-1" placeholder="🔍 Ism, kod yoki telefon..."><select id="pm-student" class="form-select"></select></div><div class="form-group"><label>Guruh</label><select id="pm-group" class="form-select" required><option value="">O\'quvchini tanlang</option></select></div></div><div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;"><div class="form-group"><label>To\'lov Davri</label><select id="pm-period" class="form-select"><option value="monthly">Oylik (1 oy)</option><option value="annual">Yillik (12 oy)</option></select></div><div class="form-group"><label>Boshlanish Oyi</label><input type="month" id="pm-month" class="form-input" required value="' + getTashkentMonth() + '"></div></div><div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;"><div class="form-group"><label>' + "To'lov Summasi (so'm)" + '</label><input type="number" id="pm-amount" class="form-input" required min="1000" placeholder="Summa"></div><div class="form-group"><label>' + "To'lov Usuli" + '</label><select id="pm-method" class="form-select"><option value="click">Click / Payme</option><option value="cash">Naqd Pul</option><option value="card">Terminal / Karta</option></select></div></div><div class="modal-footer"><button type="button" class="btn btn-secondary" data-action="close-modal" data-modal="modal-payment">Bekor qilish</button><button type="submit" class="btn btn-success">Tasdiqlash</button></div></form></div></div>' +
      '<div class="modal-overlay" id="modal-receipt" style="display:none;"><div class="modal-content glass-card" style="padding:32px; text-align:center;" id="receipt-content"></div></div>';
    // Searchable student picker capped at 100 options per render
    bindSearchableSelect('pm-student-filter', 'pm-student', students, {
      placeholder: 'Tanlang...',
      getLabel: function(s) { return s.fullName + ' (' + s.code + ')'; },
      getSearchText: function(s) { return (s.fullName || '') + ' ' + (s.code || '') + ' ' + (s.phone || ''); },
      limit: 100
    });
    // Debounced search listener (updates tbody only)
    var pmSearchEl = document.getElementById('pm-search');
    var pmMethodEl = document.getElementById('pm-filter-method');
    var pmStudentEl = document.getElementById('pm-student');
    if (pmSearchEl) pmSearchEl.addEventListener('input', debounce(function() {
      paymentsSearch = pmSearchEl.value.trim();
      paymentsPage = 1;
      refreshPaymentsTable();
    }, 200));
    if (pmMethodEl) pmMethodEl.addEventListener('change', function() {
      paymentsFilterMethod = pmMethodEl.value;
      paymentsPage = 1;
      refreshPaymentsTable();
    });
    function updateAmount() {
      var stId = pmStudentEl ? pmStudentEl.value : '';
      var groupId = document.getElementById('pm-group') ? document.getElementById('pm-group').value : '';
      var period = document.getElementById('pm-period') ? document.getElementById('pm-period').value : 'monthly';
      var st = studentsMap[stId];
      if (st) {
        var stGroups = (st.groupIds || []).map(function(gid) { return groupsMap[gid]; }).filter(Boolean);
        var targetGroup = groupsMap[groupId];
        var baseFee = targetGroup ? Number(targetGroup.monthlyFee || 0) : stGroups.reduce(function(sum, g) { return sum + Number(g.monthlyFee || 0); }, 0);
        baseFee = baseFee || 600000;
        
        var finalFee = period === 'annual' ? baseFee * 12 : baseFee;
        var amountEl = document.getElementById('pm-amount');
        if (amountEl) amountEl.value = finalFee;
      }
    }

    if (pmStudentEl) pmStudentEl.addEventListener('change', function() {
      var st = studentsMap[pmStudentEl.value];
      var groupSelect = document.getElementById('pm-group');
      if (st) {
        groupSelect.innerHTML = '';
        var hasGroups = false;
        (st.groupIds || []).forEach(function(gid) {
          var g = groupsMap[gid];
          if (g) {
            groupSelect.innerHTML += '<option value="' + g.id + '">' + escapeHTML(g.name) + '</option>';
            hasGroups = true;
          }
        });
        if (!hasGroups) {
          groupSelect.innerHTML = '<option value="general">Umumiy (Guruhsiz)</option>';
        } else if (st.groupBalances && Number(st.groupBalances.general)) {
          groupSelect.innerHTML += '<option value="general">Umumiy (Qoldiq)</option>';
        }
        
        updateAmount();
      } else {
        groupSelect.innerHTML = '<option value="">O\'quvchini tanlang</option>';
        document.getElementById('pm-amount').value = '';
      }
    });

    var pmGroupEl = document.getElementById('pm-group');
    if (pmGroupEl) pmGroupEl.addEventListener('change', updateAmount);
    var pmPeriodEl = document.getElementById('pm-period');
    if (pmPeriodEl) pmPeriodEl.addEventListener('change', updateAmount);
    delegateClicks(container, {
      'open-add-payment': function() { openModal('modal-payment'); },
      'run-monthly-billing': function() {
        var billMonth = getTashkentMonth();
        showConfirm(billMonth + " oyi uchun barcha faol o'quvchilarning faol guruhlari bo'yicha oylik to'lovlarini hisoblaysizmi? (Shartnomali o'quvchilar qayta yechilmaydi; yillik to'lovdan oylik ulush yechiladi.)", function() {
          var branchStudents = db.get('students', function(s) {
            return s && s.status === 'active' && (ab === 'all' || s.branchId === ab);
          });
          // Pre-index active groups, contracts (skip monthly charge), and annual payments (deduct monthly share of prepayment)
          var activeGroupsMap = {};
          db.get('groups').forEach(function(g) {
            if (g && g.isActive !== false) activeGroupsMap[g.id] = g;
          });
          var targetIdx = getMonthIndex(billMonth);
          var contractPairMap = {};
          var annualRateMap = {};
          if (targetIdx >= 0) {
            db.get('contracts').forEach(function(c) {
              if (!c) return;
              var startIdx = getMonthIndex(c.startDate);
              var parts = Number(c.parts) || 1;
              if (startIdx >= 0 && targetIdx >= startIdx && targetIdx < startIdx + parts) {
                contractPairMap[c.studentId + '_' + c.groupId] = true;
              }
            });
            db.get('payments').forEach(function(p) {
              if (!p || p.cancelled || p.period !== 'annual') return;
              var pStartIdx = getMonthIndex(p.month || p.date);
              if (pStartIdx >= 0 && targetIdx >= pStartIdx && targetIdx < pStartIdx + 12) {
                annualRateMap[p.studentId + '_' + p.groupId] = Math.round(Number(p.amount || 0) / 12);
              }
            });
          }
          var chargedCount = 0;
          var totalCharged = 0;
          var anyChanged = false;
          branchStudents.forEach(function(st) {
            if (!st.groupIds || st.groupIds.length === 0) return;
            var balances = Object.assign({}, st.groupBalances || {});
            var billed = Object.assign({}, st.billedMonths || {});
            var changed = false;
            st.groupIds.forEach(function(gid) {
              var grp = activeGroupsMap[gid];
              if (!grp) return;
              var billKey = gid + '_' + billMonth;
              if (billed[billKey]) return;
              var pairKey = st.id + '_' + gid;
              if (contractPairMap[pairKey]) {
                billed[billKey] = true;
                changed = true;
                return;
              }
              var fee = annualRateMap[pairKey] !== undefined ? annualRateMap[pairKey] : Number(grp.monthlyFee || 0);
              if (fee <= 0) return;
              balances[gid] = (Number(balances[gid]) || 0) - fee;
              billed[billKey] = true;
              changed = true;
              chargedCount++;
              totalCharged += fee;
            });
            if (changed) {
              st.groupBalances = balances;
              st.billedMonths = billed;
              anyChanged = true;
            }
          });
          if (anyChanged) db.saveDatabase(db.db, ['students']);
          if (chargedCount === 0) {
            showToast(billMonth + " oyi uchun hisoblanadigan yangi qarzdorlik topilmadi.", 'info');
          } else {
            showToast(chargedCount + " ta guruh-o'quvchi uchun jami " + formatCurrency(totalCharged) + " hisoblandi!", 'success');
          }
          renderPayments();
        });
      },
      'close-modal': function(btn) { closeModal(btn.dataset.modal); },
      'paginate': function(btn) { paymentsPage = parseInt(btn.dataset.page); refreshPaymentsTable(); },
      // SEV-2-B FIX: Read amount from DB and enforce role check before cancelling payment
      'cancel-payment': function(btn) {
        if (!canCancelPayment) {
          showToast("To'lovni bekor qilish huquqingiz yo'q!", 'error');
          return;
        }
        showConfirm("Bu to'lovni bekor qilishni tasdiqlaysizmi?", function() {
          var payment = db.getById('payments', btn.dataset.id);
          if (!payment || payment.cancelled) { showToast("Bu to'lov allaqachon bekor qilingan!", 'warning'); return; }
          db.update('payments', btn.dataset.id, { cancelled: true });
          var st = db.getById('students', payment.studentId);
          if (st) {
            var groupId = payment.groupId || 'general';
            if (!st.groupBalances) st.groupBalances = {};
            st.groupBalances[groupId] = Number(st.groupBalances[groupId] || 0) - Number(payment.amount);
            db.update('students', payment.studentId, { groupBalances: st.groupBalances });
          }
          showToast("To'lov bekor qilindi va balans qaytarildi", 'warning');
          renderPayments();
        });
      },
      // FIX #17: Print receipt in modal
      'print-receipt': function(btn) {
        var payment = db.getById('payments', btn.dataset.id);
        if (!payment) return;
        var rc = document.getElementById('receipt-content');
        if (rc) {
          rc.innerHTML = '<div style="border:2px dashed var(--border-color); padding:24px; border-radius:12px;"><i class="fa-solid fa-graduation-cap text-primary" style="font-size:36px;"></i><h2 class="mt-2">EduFlow CRM</h2><hr style="border-color:var(--border-color); margin:16px 0;"><p style="text-align:left;"><strong>Kvitansiya:</strong> ' + escapeHTML(payment.code) + '</p><p style="text-align:left;"><strong>' + "O'quvchi:" + '</strong> ' + escapeHTML(payment.studentName) + '</p><p style="text-align:left;"><strong>Davri:</strong> ' + (payment.period === 'annual' ? 'Yillik' : 'Oylik') + '</p><p style="text-align:left;"><strong>Summa:</strong> <span class="text-success">' + formatCurrency(payment.amount) + '</span></p><p style="text-align:left;"><strong>Usuli:</strong> ' + escapeHTML(payment.paymentMethod.toUpperCase()) + '</p><p style="text-align:left;"><strong>Sana:</strong> ' + escapeHTML(payment.date) + '</p><p style="text-align:left;"><strong>Qabul qildi:</strong> ' + escapeHTML(payment.receivedBy) + '</p><hr style="border-color:var(--border-color); margin:16px 0;"><button class="btn btn-primary" data-action="do-print">🖨️ Chop Etish</button> <button class="btn btn-secondary" data-action="close-modal" data-modal="modal-receipt">Yopish</button></div>';
        }
        openModal('modal-receipt');
      },
      'do-print': function() { window.print(); }
    });
    var form = document.getElementById('form-payment');
    if (form) form.addEventListener('submit', function(e) {
      e.preventDefault();
      var stId = document.getElementById('pm-student').value;
      var groupId = document.getElementById('pm-group').value;
      var amount = Number(document.getElementById('pm-amount').value);
      var method = document.getElementById('pm-method').value;
      var period = document.getElementById('pm-period').value;
      var month = document.getElementById('pm-month').value || getTashkentMonth();
      // FIX #23: O'quvchi tanlanmasa xato
      if (!stId) { showToast("Iltimos, o'quvchini tanlang!", 'warning'); return; }
      if (!groupId) { showToast("Iltimos, guruhni tanlang!", 'warning'); return; }
      if (isNaN(amount) || amount <= 0) { showToast("To'lov summasi noto'g'ri!", 'warning'); return; }
      var st = studentsMap[stId];
      if (!st) return;
      var code = generateCode('PAYMENT', 'payments');
      db.insert('payments', { id: genId('pm'), code: code, studentId: st.id, studentName: st.fullName, groupId: groupId, branchId: st.branchId, amount: amount, paymentMethod: method, period: period, month: month, date: getTashkentDateISO(), receivedBy: auth.getCurrentUser() ? auth.getCurrentUser().fullName : 'Admin', cancelled: false });
      
      if (!st.groupBalances) st.groupBalances = {};
      var newBalance = Number(st.groupBalances[groupId] || 0) + amount;
      st.groupBalances[groupId] = newBalance;
      db.update('students', st.id, { groupBalances: st.groupBalances });
      
      var groupName = groupId === 'general' ? 'Guruhsiz' : ((groupsMap[groupId] && groupsMap[groupId].name) || 'Noma\'lum');

      // Auto Telegram Notification on Payment (v3.0.0 Task 5)
      var tgText = "🔔 <b>TO'LOV QABUL QILINDI</b>\n\n" +
        "👤 <b>Talaba:</b> " + escapeHTML(st.fullName) + " (" + escapeHTML(st.code) + ")\n" +
        "🏫 <b>Guruh:</b> " + escapeHTML(groupName) + "\n" +
        "⏳ <b>To'lov turi:</b> " + (period === 'annual' ? 'Yillik (12 oy)' : 'Oylik') + "\n" +
        "💰 <b>Summa:</b> " + formatCurrency(amount) + "\n" +
        "💳 <b>Uslub:</b> " + method.toUpperCase() + "\n" +
        "📈 <b>Joriy Balans (shu guruh):</b> " + formatCurrency(newBalance) + "\n\n" +
        "Tashrifingiz uchun rahmat! 🎓";
      sendTelegramNotification(st.telegramChatId, tgText);
      showToast("To'lov " + formatCurrency(amount) + ' qabul qilindi!', 'success');
      closeModal('modal-payment');
      renderPayments();
    });
    if (options.openModal) openModal('modal-payment');
  }
  // ---------- 7. LEADS KANBAN (FIX #10, #11) ----------

export { renderPayments };