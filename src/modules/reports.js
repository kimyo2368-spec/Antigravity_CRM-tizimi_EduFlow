import { db } from '../services/db.js';
import { auth } from '../services/auth.js';
import { closeModal, debounce, delegateClicks, escapeHTML, formatCurrency, getStudentDebt, getStudentNetBalance, getTashkentDateISO, openModal, paginate, renderPaginationControls, showConfirm, showToast } from '../utils/helpers.js';
import { ROLE_LABELS } from '../types/index.js';

  var reportsDebtorsPage = 1;
  var reportsDebtorSearch = '';

  function csvCell(value) {
    var str = value === null || value === undefined ? '' : String(value);
    if (/^[=@\t\r]/.test(str)) str = "'" + str;
    return '"' + str.replace(/"/g, '""') + '"';
  }

  function renderReports() {
    var container = document.getElementById('module-content');
    if (!container) return;
    var ab = auth.getActiveBranch();
    var students = db.get('students', function(s) { return s && (ab === 'all' || s.branchId === ab); });
    var payments = db.get('payments', function(p) { return p && !p.cancelled && p.paymentMethod !== 'adjust' && (ab === 'all' || p.branchId === ab); });
    var totalRevenue = payments.reduce(function(a, p) { return a + Number(p.amount || 0); }, 0);
    var debtByStudent = {};
    var debtors = [];
    var totalDebt = 0;
    students.forEach(function(s) {
      var d = getStudentDebt(s);
      if (d > 0) {
        debtByStudent[s.id] = d;
        debtors.push(s);
        totalDebt += d;
      }
    });

    function getFilteredDebtors() {
      var q = reportsDebtorSearch.trim().toLowerCase();
      if (!q) return debtors;
      return debtors.filter(function(s) {
        return (s.fullName || '').toLowerCase().includes(q) || (s.phone || '').includes(q);
      });
    }

    function buildDebtorsTableHTML() {
      var filtered = getFilteredDebtors();
      var paged = paginate(filtered, reportsDebtorsPage);
      var rowsHTML = '';
      paged.items.forEach(function(s) {
        var sDebt = debtByStudent[s.id] || 0;
        rowsHTML += '<tr><td><strong>' + escapeHTML(s.fullName) + '</strong></td><td>' + escapeHTML(s.phone) + '</td><td class="text-danger"><strong>' + formatCurrency(sDebt) + '</strong></td>' +
          '<td><a href="https://wa.me/' + encodeURIComponent((s.phone || '').replace(/[^0-9+]/g,'')) + '?text=' + encodeURIComponent('Assalomu alaykum! ' + s.fullName + ', ' + formatCurrency(sDebt) + ' miqdorida qarzdorligingiz bor. Iltimos to\'lov qiling.') + '" target="_blank" class="btn btn-success btn-xs"><i class="fa-brands fa-whatsapp"></i> WhatsApp</a></td></tr>';
      });
      if (paged.items.length === 0) {
        rowsHTML = '<tr><td colspan="4" class="text-center text-muted" style="padding:16px;">Mos qarzdor topilmadi.</td></tr>';
      }
      return '<table class="data-table"><thead><tr><th>F.I.SH.</th><th>Telefon</th><th>Qarzdorlik</th><th>Eslatma</th></tr></thead><tbody>' + rowsHTML + '</tbody></table>' + renderPaginationControls(paged);
    }

    container.innerHTML =
      '<div class="module-header mb-4"><h2><i class="fa-solid fa-chart-bar text-info"></i> Hisobotlar Markazi</h2></div>' +
      '<div class="metrics-grid mb-4" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:16px;">' +
        '<div class="metric-card glass-card border-green"><div class="metric-icon icon-green"><i class="fa-solid fa-money-bill-wave"></i></div><div class="metric-info"><span class="metric-title">Jami Tushum</span><h2 class="metric-value text-success" style="font-size:18px;">' + formatCurrency(totalRevenue) + '</h2></div></div>' +
        '<div class="metric-card glass-card border-red"><div class="metric-icon icon-red"><i class="fa-solid fa-hand-holding-dollar"></i></div><div class="metric-info"><span class="metric-title">Umumiy Qarzdorlik</span><h2 class="metric-value text-danger" style="font-size:18px;">' + formatCurrency(totalDebt) + '</h2><span class="metric-sub">' + debtors.length + ' ta o\'quvchi</span></div></div>' +
      '</div>' +
      '<div class="glass-card mb-4">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;"><h3>📊 Export / Yuklab olish</h3></div>' +
        '<div style="display:flex; gap:12px; flex-wrap:wrap;">' +
          '<button class="btn btn-primary" data-action="export-csv" data-type="students"><i class="fa-solid fa-download"></i> O\'quvchilar (CSV)</button>' +
          '<button class="btn btn-success" data-action="export-csv" data-type="payments"><i class="fa-solid fa-download"></i> To\'lovlar (CSV)</button>' +
        '</div>' +
      '</div>' +
      (debtors.length > 0 ? '<div class="glass-card"><div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;"><h3 class="text-danger">⚠️ Qarzdor O\'quvchilar (' + debtors.length + ' nafar)</h3><input type="text" id="reports-debtors-search" class="form-input" style="max-width:260px;" placeholder="🔍 Qarzdorni qidirish..." value="' + escapeHTML(reportsDebtorSearch) + '"></div><div id="reports-debtors-table-wrap" class="table-responsive mt-3">' + buildDebtorsTableHTML() + '</div></div>' : '');

    var debSearchEl = document.getElementById('reports-debtors-search');
    if (debSearchEl) {
      debSearchEl.addEventListener('input', debounce(function() {
        reportsDebtorSearch = debSearchEl.value;
        reportsDebtorsPage = 1;
        var wrap = document.getElementById('reports-debtors-table-wrap');
        if (wrap) wrap.innerHTML = buildDebtorsTableHTML();
      }, 200));
    }

    delegateClicks(container, {
      'paginate': function(btn) {
        reportsDebtorsPage = parseInt(btn.dataset.page, 10) || 1;
        var wrap = document.getElementById('reports-debtors-table-wrap');
        if (wrap) wrap.innerHTML = buildDebtorsTableHTML();
      },
      'export-csv': function(btn) {
        var type = btn.dataset.type;
        var lines = [];
        if (type === 'students') {
          lines.push('ID Kod,F.I.Sh.,Telefon,Balans,Holat,Qo\'shilgan sana');
          students.forEach(function(s) {
            var bal = getStudentDebt(s) > 0 ? -getStudentDebt(s) : getStudentNetBalance(s);
            var stLabel = s.status === 'active' ? 'Faol' : (s.status === 'graduated' ? 'Bitirgan' : 'To\'xtatilgan');
            lines.push([csvCell(s.code), csvCell(s.fullName), csvCell(s.phone), csvCell(bal), csvCell(stLabel), csvCell(s.joinedDate || '')].join(','));
          });
        } else {
          lines.push('Kod,O\'quvchi,Summa,To\'lov usuli,Sana,Oy,Holat');
          payments.forEach(function(p) {
            lines.push([csvCell(p.code), csvCell(p.studentName), csvCell(p.amount), csvCell(p.paymentMethod), csvCell(p.date), csvCell(p.month || ''), csvCell(p.cancelled ? 'Bekor' : 'Tasdiqlangan')].join(','));
          });
        }
        var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', 'EduFlow_' + type + '_' + getTashkentDateISO() + '.csv');
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        showToast('Hisobot CSV fayliga yuklab olindi!', 'success');
      }
    });
  }
  // ---------- 13. CALENDAR — To'liq Haftalik Jadval ----------

export { renderReports };