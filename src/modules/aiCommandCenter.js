import { db } from '../services/db.js';
import { auth } from '../services/auth.js';
import { closeModal, delegateClicks, escapeHTML, formatCurrency, getStudentDebt, getTashkentMonth, openModal, showConfirm, showToast } from '../utils/helpers.js';
import { ROLE_LABELS } from '../types/index.js';

  async function queryAiAssistant(apiKey, summaryPrompt, userQuestion) {
    var promptText = "Siz EduFlow o'quv markazi CRM tizimining bosh moliyaviy va operatsion AI maslahatchisisiz. Quyidagi statistikaga asoslanib, o'zbek tilida qisqa, aniq va amaliy tavsiyalar bering.\n\n" +
      summaryPrompt +
      (userQuestion ? "\n\nFoydalanuvchi savoli: " + userQuestion : "\n\nIltimos: 1) Hozirgi holat bahosi, 2) 3 ta aniq harakat rejasi, 3) Moliyaviy/lidlar bo'yicha ogohlantirish bering.");

    if (apiKey.indexOf('AIza') === 0) {
      var res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptText }] }]
        })
      });
      var data = await res.json();
      if (!res.ok || data.error) {
        throw new Error((data.error && data.error.message) || ('HTTP ' + res.status));
      }
      var text = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts
        ? data.candidates[0].content.parts.map(function(p) { return p.text || ''; }).join('')
        : '';
      return text || "AI javob qaytarmadi.";
    }

    var oRes = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + apiKey
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: promptText }]
      })
    });
    var oData = await oRes.json();
    if (!oRes.ok || oData.error) {
      throw new Error((oData.error && oData.error.message) || ('HTTP ' + oRes.status));
    }
    return (oData.choices && oData.choices[0] && oData.choices[0].message && oData.choices[0].message.content) || "AI javob qaytarmadi.";
  }

  function renderAiCommandCenter() {
    var ab = auth.getActiveBranch();
    var students = db.get('students', function(s) { return s && (ab === 'all' || s.branchId === ab); });
    var payments = db.get('payments', function(p) { return p && !p.cancelled && p.paymentMethod !== 'adjust' && (ab === 'all' || p.branchId === ab); });
    var groups = db.get('groups', function(g) { return g && g.isActive !== false && (ab === 'all' || g.branchId === ab); });
    var leads = db.get('leads', function(l) { return l && (ab === 'all' || l.branchId === ab); });
    var currentMonth = getTashkentMonth();
    var monthlyRevenue = payments.filter(function(p) { return p.month === currentMonth; }).reduce(function(acc, p) { return acc + (Number(p.amount) || 0); }, 0);
    var debtors = students.filter(function(s) { return getStudentDebt(s) > 0; });
    var totalDebt = debtors.reduce(function(acc, s) { return acc + getStudentDebt(s); }, 0);
    var expenses = db.get('expenses', function(e) { return e && e.month === currentMonth && (ab === 'all' || !e.branchId || e.branchId === ab); });
    var totalExpenses = expenses.reduce(function(a, e) { return a + Number(e.amount || 0); }, 0);
    var netProfit = monthlyRevenue - totalExpenses;
    var activeCount = students.filter(function(s) { return s.status === 'active'; }).length;
    var container = document.getElementById('module-content');
    if (!container) return;
    // Top kurslar hisoblash (O(G + S) with groupsMap)
    var groupsMap = {};
    groups.forEach(function(g) { if (g && g.id) groupsMap[g.id] = g; });
    var courseCounts = {};
    students.forEach(function(s) {
      (s.groupIds || []).forEach(function(gid) {
        var grp = groupsMap[gid];
        if (grp && grp.courseName) courseCounts[grp.courseName] = (courseCounts[grp.courseName] || 0) + 1;
      });
    });
    var topCourse = Object.keys(courseCounts).sort(function(a, b) { return courseCounts[b] - courseCounts[a]; })[0];
    var settings = db.getSettings();
    var hasApiKey = !!(settings.aiApiKey && settings.aiApiKey.trim());

    container.innerHTML =
      '<div class="module-header mb-4"><h2><i class="fa-solid fa-robot text-purple"></i> AI Command Center</h2></div>' +
      '<div class="metrics-grid mb-4" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:16px;">' +
        '<div class="metric-card glass-card border-green"><div class="metric-icon icon-green"><i class="fa-solid fa-users"></i></div><div class="metric-info"><span class="metric-title">Faol O\'quvchilar</span><h2 class="metric-value text-success">' + activeCount + '</h2></div></div>' +
        '<div class="metric-card glass-card border-blue"><div class="metric-icon icon-blue"><i class="fa-solid fa-layer-group"></i></div><div class="metric-info"><span class="metric-title">Faol Guruhlar</span><h2 class="metric-value text-primary">' + groups.length + '</h2></div></div>' +
        '<div class="metric-card glass-card border-' + (netProfit >= 0 ? 'green' : 'red') + '"><div class="metric-icon icon-' + (netProfit >= 0 ? 'green' : 'red') + '"><i class="fa-solid fa-chart-line"></i></div><div class="metric-info"><span class="metric-title">Sof Foyda (' + currentMonth + ')</span><h2 class="metric-value ' + (netProfit >= 0 ? 'text-success' : 'text-danger') + '" style="font-size:18px;">' + formatCurrency(netProfit) + '</h2></div></div>' +
        '<div class="metric-card glass-card border-red"><div class="metric-icon icon-red"><i class="fa-solid fa-hand-holding-dollar"></i></div><div class="metric-info"><span class="metric-title">Qarzdorlar</span><h2 class="metric-value text-danger">' + debtors.length + ' nafar</h2><span class="metric-sub text-danger">' + formatCurrency(totalDebt) + '</span></div></div>' +
      '</div>' +
      '<div class="glass-card mb-4"><h3><i class="fa-solid fa-brain text-purple"></i> Tezkor Tizim Tahlili</h3><ul style="margin-left:20px; margin-top:12px; line-height:2;">' +
        '<li>📚 Eng mashhur kurs: <strong>' + escapeHTML(topCourse || '—') + '</strong> (' + (courseCounts[topCourse] || 0) + ' o\'quvchi)</li>' +
        '<li>💰 Oylik tushum: <strong>' + formatCurrency(monthlyRevenue) + '</strong> | Xarajat: <strong>' + formatCurrency(totalExpenses) + '</strong></li>' +
        (netProfit >= 0 ? '<li class="text-success">✅ Foyda: <strong>' + formatCurrency(netProfit) + '</strong> — Tizim daromadli!</li>' : '<li class="text-danger">⚠️ Zarar: <strong>' + formatCurrency(Math.abs(netProfit)) + '</strong> — Xarajatlarni kamaytiring!</li>') +
        (debtors.length > 0 ? '<li class="text-warning">⚠️ ' + debtors.length + ' ta qarzdor (' + formatCurrency(totalDebt) + ') — eslatma yuborish tavsiya etiladi.</li>' : '') +
        '<li>🎯 Tavsiya: ' + (topCourse ? escapeHTML(topCourse) + ' kursiga talab yuqori — yangi guruh oching!' : 'Ma\'lumot yetarli emas.') + '</li>' +
      '</ul></div>' +
      '<div class="glass-card">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">' +
          '<h3><i class="fa-solid fa-wand-magic-sparkles text-purple"></i> Jonli AI Maslahatchi (Gemini / OpenAI)</h3>' +
          (hasApiKey ? '<span class="badge badge-success">API Kalit Ulangan</span>' : '<button class="btn btn-secondary btn-sm" data-action="go-settings"><i class="fa-solid fa-key"></i> API Kalit Kiritish</button>') +
        '</div>' +
        '<div class="mt-3" style="display:flex; gap:10px; flex-wrap:wrap;">' +
          '<input type="text" id="ai-custom-question" class="form-input" style="flex:1; min-width:240px;" placeholder="Masalan: Qarzdorlikni kamaytirish va lidlarni oshirish bo\'yicha reja tuzib ber...">' +
          '<button class="btn btn-purple" data-action="run-ai-analysis"><i class="fa-solid fa-sparkles"></i> AI Tahlil Boshlash</button>' +
        '</div>' +
        '<div id="ai-response-box" class="mt-3" style="display:none; padding:16px; border-radius:12px; background:var(--bg-input); line-height:1.65; font-size:14px;"></div>' +
      '</div>';

    delegateClicks(container, {
      'go-settings': function() {
        if (window.eduFlowApp) window.eduFlowApp.navigate('settings');
      },
      'run-ai-analysis': async function() {
        var currentSettings = db.getSettings();
        var key = (currentSettings.aiApiKey || '').trim();
        if (!key) {
          showToast("Avval Sozlamalar bo'limida Gemini yoki OpenAI API kalitini kiriting!", 'warning');
          return;
        }
        var qEl = document.getElementById('ai-custom-question');
        var box = document.getElementById('ai-response-box');
        var question = qEl ? qEl.value.trim() : '';
        if (box) {
          box.style.display = 'block';
          box.innerHTML = '<span class="text-muted"><i class="fa-solid fa-spinner fa-spin"></i> AI tahlil tayyorlanmoqda...</span>';
        }
        var summary = "Oy: " + currentMonth +
          "\nJami o'quvchilar: " + students.length + " (Faol: " + activeCount + ")" +
          "\nFaol guruhlar: " + groups.length +
          "\nEng mashhur kurs: " + (topCourse || 'Nomalum') + " (" + (courseCounts[topCourse] || 0) + " nafar)" +
          "\nOylik tushum: " + monthlyRevenue + " so'm" +
          "\nOylik xarajat: " + totalExpenses + " so'm" +
          "\nSof foyda: " + netProfit + " so'm" +
          "\nQarzdorlar: " + debtors.length + " nafar (Jami qarz: " + totalDebt + " so'm)" +
          "\nLidlar soni: " + leads.length + " (Yangi: " + leads.filter(function(l) { return l.status === 'new'; }).length + ")";
        try {
          var reply = await queryAiAssistant(key, summary, question);
          if (box) {
            box.innerHTML = escapeHTML(reply).replace(/\n/g, '<br>');
          }
        } catch (err) {
          if (box) {
            box.innerHTML = '<span class="text-danger">AI xatosi: ' + escapeHTML(err.message) + '</span>';
          }
          showToast('AI so\'rovida xato: ' + err.message, 'error');
        }
      }
    });
  }
  // ---------- 11. FINANCE — To'liq Moliyaviy Dashboard ----------

export { renderAiCommandCenter };