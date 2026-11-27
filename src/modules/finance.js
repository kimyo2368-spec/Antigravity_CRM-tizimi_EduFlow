import { db } from '../services/db.js';
import { auth } from '../services/auth.js';
import { closeModal, delegateClicks, escapeHTML, formatCurrency, genId, getStudentDebt, getTashkentDateISO, getTashkentMonth, openModal, showConfirm, showToast } from '../utils/helpers.js';
import { ROLE_LABELS } from '../types/index.js';

  var financeMonth = '';

  function renderFinance() {
    var container = document.getElementById('module-content');
    if (!container) return;
    var ab = auth.getActiveBranch();
    var currentMonth = financeMonth || getTashkentMonth();
    var allPayments = db.get('payments', function(p) {
      return p && !p.cancelled && p.paymentMethod !== 'adjust' && (ab === 'all' || p.branchId === ab);
    });
    var expenses = db.get('expenses', function(e) {
      return e && (ab === 'all' || !e.branchId || e.branchId === ab);
    });
    var students = db.get('students', function(s) {
      return s && (ab === 'all' || s.branchId === ab);
    });
    // Single-pass aggregations across months, students, payments, groups, and teachers
    var months = {};
    var revByMonth = {};
    var expByMonth = {};
    var monthPayments = [];
    var totalRevenue = 0;
    var methodCounts = { cash: 0, click: 0, card: 0 };
    var revByBranch = {};
    var revByBranchAndGroup = {};
    allPayments.forEach(function(p) {
      var amt = Number(p.amount || 0);
      if (p.month) {
        months[p.month] = true;
        revByMonth[p.month] = (revByMonth[p.month] || 0) + amt;
      }
      if (p.month === currentMonth) {
        monthPayments.push(p);
        totalRevenue += amt;
        if (methodCounts[p.paymentMethod] !== undefined) methodCounts[p.paymentMethod] += amt;
        if (p.branchId) {
          revByBranch[p.branchId] = (revByBranch[p.branchId] || 0) + amt;
          if (p.groupId) {
            if (!revByBranchAndGroup[p.branchId]) revByBranchAndGroup[p.branchId] = {};
            var adjAmt = p.period === 'annual' ? amt / 12 : amt;
            revByBranchAndGroup[p.branchId][p.groupId] = (revByBranchAndGroup[p.branchId][p.groupId] || 0) + adjAmt;
          }
        }
      }
    });
    var monthExpenses = [];
    var totalExpenses = 0;
    var expBreakdown = {};
    expenses.forEach(function(e) {
      var amt = Number(e.amount || 0);
      if (e.month) {
        months[e.month] = true;
        expByMonth[e.month] = (expByMonth[e.month] || 0) + amt;
      }
      if (e.month === currentMonth) {
        monthExpenses.push(e);
        totalExpenses += amt;
        expBreakdown[e.category] = (expBreakdown[e.category] || 0) + amt;
      }
    });
    var sortedMonths = Object.keys(months).sort().slice(-6); // Oxirgi 6 oy
    var netProfit = totalRevenue - totalExpenses;
    var debtors = [];
    var totalDebt = 0;
    var activeCountByBranch = {};
    var debtByBranch = {};
    students.forEach(function(s) {
      if (s.status === 'active' && s.branchId) {
        activeCountByBranch[s.branchId] = (activeCountByBranch[s.branchId] || 0) + 1;
      }
      var d = getStudentDebt(s);
      if (d > 0) {
        debtors.push(s);
        totalDebt += d;
        if (s.branchId) debtByBranch[s.branchId] = (debtByBranch[s.branchId] || 0) + d;
      }
    });
    // Canvas grafik uchun ma'lumot
    var chartBars = sortedMonths.map(function(m) {
      return { month: m, rev: revByMonth[m] || 0, exp: expByMonth[m] || 0 };
    });
    var maxVal = chartBars.reduce(function(a, b) { return Math.max(a, b.rev, b.exp); }, 1);
    var barsHTML = chartBars.map(function(b) {
      var revH = Math.round((b.rev / maxVal) * 120);
      var expH = Math.round((b.exp / maxVal) * 120);
      return '<div style="display:flex; flex-direction:column; align-items:center; gap:4px; flex:1; min-width:60px;">' +
        '<div style="display:flex; align-items:flex-end; gap:3px; height:130px;">' +
          '<div style="width:18px; height:' + revH + 'px; background:var(--color-success); border-radius:4px 4px 0 0;" title="Tushum: ' + formatCurrency(b.rev) + '"></div>' +
          '<div style="width:18px; height:' + expH + 'px; background:var(--color-danger); border-radius:4px 4px 0 0;" title="Xarajat: ' + formatCurrency(b.exp) + '"></div>' +
        '</div>' +
        '<small style="font-size:10px; color:var(--text-muted);">' + b.month.slice(5) + '/' + b.month.slice(2,4) + '</small>' +
      '</div>';
    }).join('');
    var methodHTML = '<div style="display:flex; gap:12px; flex-wrap:wrap; margin-top:12px;">' +
      '<div style="display:flex; align-items:center; gap:8px;"><div style="width:12px; height:12px; background:#10b981; border-radius:50%;"></div> Naqd: <strong>' + formatCurrency(methodCounts.cash) + '</strong></div>' +
      '<div style="display:flex; align-items:center; gap:8px;"><div style="width:12px; height:12px; background:#2563eb; border-radius:50%;"></div> Click/Payme: <strong>' + formatCurrency(methodCounts.click) + '</strong></div>' +
      '<div style="display:flex; align-items:center; gap:8px;"><div style="width:12px; height:12px; background:#8b5cf6; border-radius:50%;"></div> Terminal: <strong>' + formatCurrency(methodCounts.card) + '</strong></div>' +
    '</div>';
    // Xarajat kategoriyalari va alohida ro'yxat
    var catLabels = { ijara: '🏢 Ijara', kommunal: '💡 Kommunal', marketing: '📢 Marketing', maosh: '👩‍💼 Maosh', boshqa: '📦 Boshqa' };
    var expRows = Object.keys(expBreakdown).map(function(cat) {
      return '<tr><td>' + (catLabels[cat] || escapeHTML(cat)) + '</td><td class="text-danger"><strong>' + formatCurrency(expBreakdown[cat]) + '</strong></td></tr>';
    }).join('');
    var expItemRows = monthExpenses.slice().reverse().map(function(e) {
      return '<tr>' +
        '<td>' + (catLabels[e.category] || escapeHTML(e.category)) + '</td>' +
        '<td>' + escapeHTML(e.description) + '<br><small class="text-muted">' + escapeHTML(e.date || '') + '</small></td>' +
        '<td class="text-danger"><strong>' + formatCurrency(e.amount) + '</strong></td>' +
        '<td class="text-right" style="display:flex; gap:6px; justify-content:flex-end;">' +
          '<button class="btn btn-info btn-xs" data-action="edit-expense" data-id="' + e.id + '" title="Tahrirlash"><i class="fa-solid fa-pen"></i></button>' +
          '<button class="btn btn-danger btn-xs" data-action="delete-expense" data-id="' + e.id + '" data-desc="' + escapeHTML(e.description) + '" title="O\'chirish"><i class="fa-solid fa-trash"></i></button>' +
        '</td>' +
      '</tr>';
    }).join('');
    // Multi-branch Comparison Calculations (v3.0.0 Task 3)
    var settings = db.getSettings();
    var rentAndUtilities = Number(settings.rentExpense) || 3500000;
    var marketingExpenses = Number(settings.marketingExpense) || 1500000;
    var allBranches = db.get('branches') || [];
    var branches = ab === 'all' ? allBranches : allBranches.filter(function(b) { return b.id === ab; });
    var allGroups = db.get('groups') || [];
    var allTeachers = db.get('users', function(u) { return u && u.role === 'teacher' && !u.isFired; });
    var groupsByBranch = {};
    allGroups.forEach(function(g) {
      if (!g || !g.branchId) return;
      if (!groupsByBranch[g.branchId]) groupsByBranch[g.branchId] = [];
      groupsByBranch[g.branchId].push(g);
    });
    var teacherMap = {};
    var fixedSalaryByBranch = {};
    allTeachers.forEach(function(t) {
      teacherMap[t.id] = t;
      if (t.salaryType === 'fixed' && t.branchId) {
        fixedSalaryByBranch[t.branchId] = (fixedSalaryByBranch[t.branchId] || 0) + Number(t.salaryValue || 0);
      }
    });
    var branchRowsHTML = '';
    branches.forEach(function(b) {
      var bStudentCount = activeCountByBranch[b.id] || 0;
      var bRevenue = revByBranch[b.id] || 0;
      var bDebt = debtByBranch[b.id] || 0;
      var bGroups = groupsByBranch[b.id] || [];
      var bGroupRevMap = revByBranchAndGroup[b.id] || {};
      var bTeacherSalaries = fixedSalaryByBranch[b.id] || 0;
      bGroups.forEach(function(g) {
        var t = teacherMap[g.teacherId];
        if (!t || t.salaryType === 'fixed') return;
        var pct = Number(t.salaryValue !== undefined ? t.salaryValue : (t.salaryPercentage !== undefined ? t.salaryPercentage : 40));
        var gRev = bGroupRevMap[g.id] || 0;
        bTeacherSalaries += Math.round(gRev * (pct / 100));
      });
      var bShareExpenses = bTeacherSalaries + Math.round((rentAndUtilities + marketingExpenses) / (allBranches.length || 1));
      var bNet = bRevenue - bShareExpenses;
      branchRowsHTML += '<tr>' +
        '<td><strong>' + escapeHTML(b.name) + '</strong></td>' +
        '<td>' + bStudentCount + ' nafar</td>' +
        '<td class="text-success"><strong>' + formatCurrency(bRevenue) + '</strong></td>' +
        '<td class="text-danger">' + formatCurrency(bDebt) + '</td>' +
        '<td class="' + (bNet >= 0 ? 'text-success' : 'text-danger') + '"><strong>' + formatCurrency(bNet) + '</strong></td>' +
      '</tr>';
    });
    var branchComparisonHTML = '<div class="glass-card mt-4">' +
      '<h3><i class="fa-solid fa-code-compare text-primary"></i> Filiallararo CEO Solishtirish Paneli (' + currentMonth + ')</h3>' +
      '<div class="table-responsive mt-3">' +
        '<table class="data-table">' +
          '<thead>' +
            '<tr>' +
              '<th>Filial Nomi</th>' +
              '<th>Faol Talabalar</th>' +
              '<th>Oylik Tushum</th>' +
              '<th>Qarzdorlik</th>' +
              '<th>Sof Foyda (Taqsimlangan)</th>' +
            '</tr>' +
          '</thead>' +
          '<tbody>' + branchRowsHTML + '</tbody>' +
        '</table>' +
      '</div>' +
    '</div>';
    // Xarajat qo'shish formasi
    container.innerHTML =
      '<div class="module-header mb-4" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">' +
        '<h2><i class="fa-solid fa-chart-pie text-success"></i> Moliyaviy Boshqaruv</h2>' +
        '<div style="display:flex; align-items:center; gap:10px;"><label class="text-muted" style="font-size:13px;">Oy:</label><input type="month" id="fin-month-filter" class="form-input" style="padding:8px 12px;" value="' + escapeHTML(currentMonth) + '"></div>' +
      '</div>' +
      // KPI kartalar
      '<div class="metrics-grid mb-4" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:16px;">' +
        '<div class="metric-card glass-card border-green"><div class="metric-icon icon-green"><i class="fa-solid fa-arrow-trend-up"></i></div><div class="metric-info"><span class="metric-title">Bu Oy Tushum</span><h2 class="metric-value text-success" style="font-size:20px;">' + formatCurrency(totalRevenue) + '</h2><span class="metric-sub">' + monthPayments.length + ' ta to\'lov</span></div></div>' +
        '<div class="metric-card glass-card border-red"><div class="metric-icon icon-red"><i class="fa-solid fa-arrow-trend-down"></i></div><div class="metric-info"><span class="metric-title">Bu Oy Xarajat</span><h2 class="metric-value text-danger" style="font-size:20px;">' + formatCurrency(totalExpenses) + '</h2><span class="metric-sub">' + monthExpenses.length + ' ta xarajat</span></div></div>' +
        '<div class="metric-card glass-card border-' + (netProfit >= 0 ? 'green' : 'red') + '"><div class="metric-icon icon-' + (netProfit >= 0 ? 'green' : 'red') + '"><i class="fa-solid fa-scale-balanced"></i></div><div class="metric-info"><span class="metric-title">Sof Foyda</span><h2 class="metric-value ' + (netProfit >= 0 ? 'text-success' : 'text-danger') + '" style="font-size:20px;">' + formatCurrency(netProfit) + '</h2></div></div>' +
        '<div class="metric-card glass-card border-red"><div class="metric-icon icon-red"><i class="fa-solid fa-hand-holding-dollar"></i></div><div class="metric-info"><span class="metric-title">Qarzdorlik</span><h2 class="metric-value text-danger" style="font-size:20px;">' + formatCurrency(totalDebt) + '</h2><span class="metric-sub">' + debtors.length + ' ta qarzdor</span></div></div>' +
      '</div>' +
      // Grafik
      '<div class="glass-card mb-4"><div style="display:flex; justify-content:space-between; align-items:center;"><h3><i class="fa-solid fa-chart-column"></i> Oylik Daromad/Xarajat Grafigi</h3><div style="display:flex; gap:12px; font-size:12px;"><span style="color:var(--color-success);">■ Tushum</span><span style="color:var(--color-danger);">■ Xarajat</span></div></div><div style="display:flex; align-items:flex-end; gap:8px; margin-top:16px; padding:8px; overflow-x:auto;">' + barsHTML + '</div>' + methodHTML + '</div>' +
      // Xarajatlar
      '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:20px;">' +
        '<div class="glass-card"><div style="display:flex; justify-content:space-between; align-items:center;"><h3>📊 Bu Oy Xarajatlar</h3><button class="btn btn-danger btn-sm" data-action="open-add-expense"><i class="fa-solid fa-plus"></i> Qo\'shish</button></div>' +
          (expRows ? '<table class="data-table mt-3"><thead><tr><th>Kategoriya</th><th>Summa</th></tr></thead><tbody>' + expRows + '</tbody></table>' : '<p class="text-muted mt-3">Xarajat kiritilmagan</p>') +
        '</div>' +
        '<div class="glass-card"><h3>💳 Qarzdor O\'quvchilar</h3><div class="mt-3" style="display:flex; flex-direction:column; gap:8px;">' +
          debtors.slice(0, 5).map(function(s) {
            var sDebt = getStudentDebt(s);
            var waLink = 'https://wa.me/' + encodeURIComponent((s.phone || '').replace(/[^0-9+]/g,'')) + '?text=' + encodeURIComponent('Assalomu alaykum! ' + s.fullName + ', ' + formatCurrency(sDebt) + ' miqdorida qarzdorligingiz bor.');
            return '<div style="display:flex; justify-content:space-between; align-items:center; padding:8px; background:var(--bg-input); border-radius:8px;">' +
              '<div><strong>' + escapeHTML(s.fullName) + '</strong><br><small class="text-danger">' + formatCurrency(sDebt) + '</small></div>' +
              '<a href="' + waLink + '" target="_blank" class="btn btn-success btn-xs"><i class="fa-brands fa-whatsapp"></i></a>' +
            '</div>';
          }).join('') +
          (debtors.length > 5 ? '<p class="text-muted" style="font-size:12px;">va yana ' + (debtors.length - 5) + ' nafar...</p>' : '') +
        '</div></div>' +
      '</div>' +
      branchComparisonHTML +
      '<div class="glass-card mt-4">' +
        '<div style="display:flex; justify-content:space-between; align-items:center;"><h3>🧾 Xarajatlar Ro\'yxati (' + escapeHTML(currentMonth) + ')</h3><button class="btn btn-danger btn-sm" data-action="open-add-expense"><i class="fa-solid fa-plus"></i> Yangi Xarajat</button></div>' +
        (expItemRows ? '<div class="table-responsive mt-3"><table class="data-table"><thead><tr><th>Kategoriya</th><th>Tavsif / Sana</th><th>Summa</th><th class="text-right">Amal</th></tr></thead><tbody>' + expItemRows + '</tbody></table></div>' : '<p class="text-muted mt-3">Tanlangan oyda xarajat kiritilmagan.</p>') +
      '</div>' +
      // Xarajat qo'shish / tahrirlash modali
      '<div class="modal-overlay" id="modal-expense" style="display:none;"><div class="modal-content glass-card" style="padding:24px;"><h3 id="ex-modal-title">Xarajat Kiritish</h3><form id="form-expense" class="mt-3">' +
        '<input type="hidden" id="ex-id">' +
        '<div class="form-group"><label>Kategoriya</label><select id="ex-cat" class="form-select"><option value="ijara">Ijara</option><option value="kommunal">Kommunal</option><option value="marketing">Marketing</option><option value="maosh">Maosh</option><option value="boshqa">Boshqa</option></select></div>' +
        '<div class="form-group"><label>Tavsif</label><input type="text" id="ex-desc" class="form-input" required placeholder="Ofis ijarasi"></div>' +
        '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;"><div class="form-group"><label>Summa (so\'m)</label><input type="number" id="ex-amount" class="form-input" required min="1000"></div><div class="form-group"><label>Oy</label><input type="month" id="ex-month" class="form-input" value="' + currentMonth + '"></div></div>' +
        '<div class="modal-footer"><button type="button" class="btn btn-secondary" data-action="close-modal" data-modal="modal-expense">Bekor qilish</button><button type="submit" class="btn btn-danger">Saqlash</button></div>' +
      '</form></div></div>';
    var monthInput = document.getElementById('fin-month-filter');
    if (monthInput) monthInput.addEventListener('change', function() {
      financeMonth = monthInput.value || getTashkentMonth();
      renderFinance();
    });
    delegateClicks(container, {
      'open-add-expense': function() {
        document.getElementById('ex-id').value = '';
        document.getElementById('ex-modal-title').innerText = 'Xarajat Kiritish';
        document.getElementById('ex-cat').value = 'ijara';
        document.getElementById('ex-desc').value = '';
        document.getElementById('ex-amount').value = '';
        document.getElementById('ex-month').value = currentMonth;
        openModal('modal-expense');
      },
      'edit-expense': function(btn) {
        var exp = db.getById('expenses', btn.dataset.id);
        if (!exp) return;
        document.getElementById('ex-id').value = exp.id;
        document.getElementById('ex-modal-title').innerText = 'Xarajatni Tahrirlash';
        document.getElementById('ex-cat').value = exp.category || 'boshqa';
        document.getElementById('ex-desc').value = exp.description || '';
        document.getElementById('ex-amount').value = exp.amount || '';
        document.getElementById('ex-month').value = exp.month || currentMonth;
        openModal('modal-expense');
      },
      'delete-expense': function(btn) {
        showConfirm("'" + btn.dataset.desc + "' xarajatini o'chirishni tasdiqlaysizmi?", function() {
          db.remove('expenses', btn.dataset.id);
          showToast("Xarajat o'chirildi!", 'warning');
          renderFinance();
        });
      },
      'close-modal': function(btn) { closeModal(btn.dataset.modal); }
    });
    var expForm = document.getElementById('form-expense');
    if (expForm) expForm.addEventListener('submit', function(e) {
      e.preventDefault();
      var id = document.getElementById('ex-id').value;
      var cat = document.getElementById('ex-cat').value;
      var desc = document.getElementById('ex-desc').value.trim();
      var amount = Number(document.getElementById('ex-amount').value);
      var month = document.getElementById('ex-month').value;
      if (!desc || !amount) return;
      if (id) {
        db.update('expenses', id, { category: cat, description: desc, amount: amount, month: month });
        showToast('Xarajat yangilandi!', 'success');
      } else {
        db.insert('expenses', { id: genId('ex'), branchId: ab !== 'all' ? ab : 'all', category: cat, description: desc, amount: amount, month: month, date: getTashkentDateISO() });
        showToast('Xarajat kiritildi: ' + formatCurrency(amount), 'success');
      }
      closeModal('modal-expense');
      renderFinance();
    });
  }
  // ---------- 16. SETTINGS (Backup/Restore + WhatsApp qo'shildi) ----------

export { renderFinance };