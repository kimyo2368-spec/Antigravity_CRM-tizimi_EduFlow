import { db } from '../services/db.js';
import { auth } from '../services/auth.js';
import { closeModal, debounce, delegateClicks, escapeHTML, filterAndLimitList, getAutoBackupByDate, getTashkentDateISO, listAutoBackups, openModal, sendTelegramNotification, showConfirm, showCustomModal, showToast } from '../utils/helpers.js';
import { ROLE_LABELS } from '../types/index.js';

  function renderSettings() {
    var container = document.getElementById('module-content');
    if (!container) return;
    var settings = db.getSettings();
    var students = db.get('students');
    function buildWaStudentListHTML(query) {
      var res = filterAndLimitList(students, query, function(s) {
        return (s.fullName || '') + ' ' + (s.phone || '') + ' ' + (s.code || '');
      }, 100);
      if (res.items.length === 0) {
        return '<p class="text-muted" style="font-size:13px; padding:6px;">Mos o\'quvchi topilmadi.</p>';
      }
      var listHtml = res.items.map(function(s) {
        var botBadge = s.telegramChatId ? '<i class="fa-brands fa-telegram text-primary" title="Botga ulangan"></i>' : '';
        return '<label style="display:flex; align-items:center; gap:8px; padding:6px 0; cursor:pointer;"><input type="checkbox" class="wa-student-check" data-phone="' + escapeHTML(s.phone) + '" data-name="' + escapeHTML(s.fullName) + '" data-chatid="' + escapeHTML(s.telegramChatId || '') + '"> <strong>' + escapeHTML(s.fullName) + '</strong> <small class="text-muted">' + escapeHTML(s.phone) + '</small> ' + botBadge + '</label>';
      }).join('');
      if (res.truncated) {
        listHtml += '<p class="text-muted mt-2" style="font-size:12px;">Ko\'rsatilmoqda: 100 / ' + res.total + ' nafar — qidiruv orqali toraytiring.</p>';
      }
      return listHtml;
    }
    var studentCheckboxes = buildWaStudentListHTML('');
    var currentUser = auth.getCurrentUser();
    var isSuperAdmin = currentUser && currentUser.role === 'super_admin';
    var waSelectAllLabel = students.length > 100 ? 'Ko\'rsatilganlarni Tanlash (max 100)' : 'Hammasini Tanlash';
    container.innerHTML =
      '<div class="module-header mb-4"><h2><i class="fa-solid fa-gears text-primary"></i> Sozlamalar va Tizim</h2></div>' +
      // Asosiy sozlamalar
      '<div class="glass-card mb-4"><h3><i class="fa-solid fa-sliders"></i> Umumiy Sozlamalar</h3><form id="form-settings" class="mt-3">' +
        "<div class=\"form-group\"><label>O'quv Markazi Nomi</label><input type=\"text\" id=\"set-name\" class=\"form-input\" value=\"" + escapeHTML(settings.centerName) + '"></div>' +
        '<div class="form-group"><label>Logo Sarlavhasi</label><input type="text" id="set-logo" class="form-input" value="' + escapeHTML(settings.logoText) + '"></div>' +
        '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
          "<div class=\"form-group\"><label>Oylik Ijara va Kommunal Xarajat (so'm)</label><input type=\"number\" id=\"set-rent\" class=\"form-input\" value=\"" + (settings.rentExpense || 3500000) + '"></div>' +
          "<div class=\"form-group\"><label>Oylik Marketing Xarajati (so'm)</label><input type=\"number\" id=\"set-marketing\" class=\"form-input\" value=\"" + (settings.marketingExpense || 1500000) + '"></div>' +
        '</div>' +
        '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
          '<div class="form-group"><label>Telegram Bot Token (Xavfsiz/Maxfiy)</label><input type="password" id="set-tg-token" class="form-input" value="' + escapeHTML(settings.telegramBotToken || '') + '" placeholder="BotToken (BotFather dan)"></div>' +
          '<div class="form-group"><label>Telegram Default Chat ID (Kanal/Guruh)</label><input type="text" id="set-tg-chat" class="form-input" value="' + escapeHTML(settings.telegramDefaultChatId || '') + '" placeholder="Masalan: -10012345678"></div>' +
        '</div>' +
        '<div class="form-group"><label>Telegram Proxy URL (Ixtiyoriy — Cloudflare Worker / Server proxy)</label><input type="url" id="set-tg-proxy" class="form-input" value="' + escapeHTML(settings.telegramProxyUrl || '') + '" placeholder="https://your-worker.workers.dev"></div>' +
        '<div class="form-group"><label><i class="fa-solid fa-brain text-purple"></i> Sun\'iy Intellekt API Key (Gemini AIza... / OpenAI sk-...)</label><input type="password" id="set-ai-apikey" class="form-input" value="' + escapeHTML(settings.aiApiKey || '') + '" placeholder="AIza... yoki sk-..."><small class="text-muted" style="display:block; margin-top:4px;">Eslatma: API kalitlar brauzer xotirasida saqlanadi; xavfsizlik uchun Telegram xabarlarida server Proxy URL ishlatish tavsiya etiladi.</small></div>' +
        '<div class="form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-bottom:16px;">' +
          '<label class="checkbox-label"><input type="checkbox" id="set-att-sms"' + (settings.attendanceSmsEnabled !== false ? ' checked' : '') + '> <span>Darsdan keyin avtomatik davomat Telegram xabari</span></label>' +
          '<label class="checkbox-label"><input type="checkbox" id="set-auto-backup"' + (settings.autoBackupDaily !== false ? ' checked' : '') + '> <span>Kunlik avtomatik lokal zaxiralash (IndexedDB)</span></label>' +
        '</div>' +
        '<button type="submit" class="btn btn-primary">Sozlamalarni Saqlash</button>' +
      '</form></div>' +
      // Backup / Restore
      '<div class="glass-card mb-4"><h3><i class="fa-solid fa-shield-halved text-success"></i> Ma\'lumot Zaxirasi (Backup)</h3><p class="text-muted mt-2">Barcha ma\'lumotlarni JSON faylga saqlang yoki tiklang.</p><div style="display:flex; gap:12px; flex-wrap:wrap; margin-top:16px;">' +
        '<button class="btn btn-success" data-action="do-backup"><i class="fa-solid fa-download"></i> Zaxiralash (JSON)</button>' +
        '<label class="btn btn-warning" style="cursor:pointer;"><i class="fa-solid fa-upload"></i> Tiklash (JSON) <input type="file" id="restore-file" accept=".json" style="display:none;"></label>' +
        (isSuperAdmin ? '<button class="btn btn-danger" id="btn-reset-db" data-action="reset-db"><i class="fa-solid fa-rotate-left"></i> Bazani Tozalash (Reset)</button>' : '') +
      '</div><p class="text-muted mt-2" style="font-size:12px;">⚠️ Tiklash amali mavjud ma\'lumotlarni almashtiradi!</p>' +
      '<div style="margin-top:16px; border-top:1px solid var(--border-color); padding-top:12px;"><h4 style="margin-bottom:8px;"><i class="fa-solid fa-clock-rotate-left text-primary"></i> Kunlik Avtomatik Zaxiralar (IndexedDB)</h4><div id="idb-backups-list"><span class="text-muted" style="font-size:12px;">Yuklanmoqda...</span></div></div></div>' +
      // WhatsApp va Telegram ommaviy xabar
      '<div class="glass-card"><h3><i class="fa-solid fa-paper-plane text-primary"></i> WhatsApp & Telegram Xabar</h3><p class="text-muted mt-2">O\'quvchilarni tanlang va xabar yuboring:</p>' +
        '<div style="display:flex; gap:8px; margin:12px 0; flex-wrap:wrap; align-items:center;"><input type="text" id="wa-student-filter" class="form-input" style="flex:1; min-width:200px;" placeholder="🔍 O\'quvchini qidirish (ism, telefon, ID)..."><button class="btn btn-secondary btn-sm" data-action="wa-select-all">' + waSelectAllLabel + '</button><button class="btn btn-secondary btn-sm" data-action="wa-select-none">Tanlovni Olib Tashlash</button></div>' +
        '<div id="wa-student-list" style="max-height:200px; overflow-y:auto; padding:8px; background:var(--bg-input); border-radius:8px; margin-bottom:12px;">' + studentCheckboxes + '</div>' +
        '<div class="form-group"><label>Xabar matni</label><textarea id="wa-message" class="form-input" rows="3" placeholder="Assalomu alaykum! EduFlow markazidan eslatma..." style="resize:vertical;"></textarea></div>' +
        '<div style="display:flex; gap:12px; margin-top:16px; flex-wrap:wrap;">' +
          '<button class="btn btn-success" data-action="send-wa"><i class="fa-brands fa-whatsapp"></i> WhatsApp</button>' +
          '<button class="btn btn-primary" data-action="send-tg-phone"><i class="fa-brands fa-telegram"></i> Telegram (Tel)</button>' +
          '<button class="btn btn-info" data-action="send-tg-bot" style="color:white;"><i class="fa-solid fa-robot"></i> Telegram (Bot)</button>' +
        '</div>' +
      '</div>';
    var waFilterEl = document.getElementById('wa-student-filter');
    if (waFilterEl) {
      waFilterEl.addEventListener('input', debounce(function() {
        var listEl = document.getElementById('wa-student-list');
        if (listEl) listEl.innerHTML = buildWaStudentListHTML(waFilterEl.value);
      }, 200));
    }
    function triggerJsonDownload(jsonStr, filename) {
      var blob = new Blob([jsonStr], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }
    listAutoBackups().then(function(snapshots) {
      var listEl = document.getElementById('idb-backups-list');
      if (!listEl) return;
      if (!snapshots || snapshots.length === 0) {
        listEl.innerHTML = '<p class="text-muted" style="font-size:13px;">Hozircha avtomatik zaxira nusxalari yo\'q.</p>';
        return;
      }
      listEl.innerHTML = snapshots.slice(0, 14).map(function(snap) {
        var kb = snap.data ? Math.round(snap.data.length / 1024) : 0;
        return '<div style="display:flex; justify-content:space-between; align-items:center; padding:8px 10px; background:var(--bg-input); border-radius:8px; margin-bottom:6px; gap:8px; flex-wrap:wrap;">' +
          '<div style="font-size:13px;"><strong>' + escapeHTML(snap.date) + '</strong> <span class="text-muted">(' + escapeHTML(snap.savedAt || '') + ' • ' + kb + ' KB)</span></div>' +
          '<div style="display:flex; gap:6px;">' +
            '<button type="button" class="btn btn-secondary btn-xs" data-action="download-idb-backup" data-date="' + escapeHTML(snap.date) + '"><i class="fa-solid fa-download"></i> JSON</button>' +
            '<button type="button" class="btn btn-warning btn-xs" data-action="restore-idb-backup" data-date="' + escapeHTML(snap.date) + '"><i class="fa-solid fa-rotate-left"></i> Tiklash</button>' +
          '</div>' +
        '</div>';
      }).join('');
    });
    // Sozlamalar saqlansin
    var form = document.getElementById('form-settings');
    if (form) form.addEventListener('submit', function(e) {
      e.preventDefault();
      var proxyEl = document.getElementById('set-tg-proxy');
      db.updateSettings({
        centerName: document.getElementById('set-name').value,
        logoText: document.getElementById('set-logo').value,
        rentExpense: Number(document.getElementById('set-rent').value),
        marketingExpense: Number(document.getElementById('set-marketing').value),
        telegramBotToken: document.getElementById('set-tg-token').value.trim(),
        telegramDefaultChatId: document.getElementById('set-tg-chat').value.trim(),
        telegramProxyUrl: proxyEl ? proxyEl.value.trim() : '',
        aiApiKey: document.getElementById('set-ai-apikey').value.trim(),
        attendanceSmsEnabled: !!document.getElementById('set-att-sms').checked,
        autoBackupDaily: !!document.getElementById('set-auto-backup').checked
      });
      var logoEl = document.getElementById('header-logo-title');
      if (logoEl) logoEl.innerText = document.getElementById('set-logo').value;
      showToast('Sozlamalar saqlandi!', 'success');
    });
    // Restore fayl tanlash
    var restoreFile = document.getElementById('restore-file');
    if (restoreFile) restoreFile.addEventListener('change', function(ev) {
      var file = ev.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function(re) {
        try {
          var parsed = JSON.parse(re.result);
          if (!parsed.students || !parsed.users) { showToast('Noto\'g\'ri fayl formati!', 'error'); return; }
          showConfirm('Barcha mavjud ma\'lumotlar yuklanayotgan zaxira nusxasi bilan almashtiriladi. Davom etasizmi?', function() {
            db.replaceAllData(parsed).then(function() {
              showToast('Ma\'lumotlar tiklandi! Sahifa yangilanmoqda...', 'success');
              setTimeout(function() { window.location.reload(); }, 1200);
            });
          });
        } catch(e) { showToast('JSON fayl o\'qishda xato: ' + e.message, 'error'); }
      };
      reader.readAsText(file);
    });
    delegateClicks(container, {
      'reset-db': function() {
        showConfirm("Haqiqatdan ham mahalliy ma'lumotlar bazasini tozalab, boshlang'ich holatga qaytarmoqchimisiz?", function() {
          db.clearAllStorage().then(function() {
            showToast('Kesh tozalandi! Sahifa yangilanmoqda...', 'warning');
            setTimeout(function() { window.location.reload(); }, 1000);
          });
        });
      },
      // Backup
      'do-backup': function() {
        var data = db.getExportJSON();
        triggerJsonDownload(data, 'EduFlow_backup_' + getTashkentDateISO() + '.json');
        showToast('Zaxira fayli yuklab olindi!', 'success');
      },
      'download-idb-backup': function(btn) {
        var dateStr = btn.dataset.date;
        if (!dateStr) return;
        getAutoBackupByDate(dateStr).then(function(snap) {
          if (!snap || !snap.data) { showToast('Zaxira nusxasi topilmadi!', 'error'); return; }
          triggerJsonDownload(snap.data, 'EduFlow_auto_backup_' + dateStr + '.json');
          showToast('Avtomatik zaxira yuklab olindi!', 'success');
        });
      },
      'restore-idb-backup': function(btn) {
        var dateStr = btn.dataset.date;
        if (!dateStr) return;
        getAutoBackupByDate(dateStr).then(function(snap) {
          if (!snap || !snap.data) { showToast('Zaxira nusxasi topilmadi!', 'error'); return; }
          var parsedSnap;
          try {
            parsedSnap = JSON.parse(snap.data);
            if (!parsedSnap.students || !parsedSnap.users) { showToast('Noto\'g\'ri zaxira formati!', 'error'); return; }
          } catch (e) {
            showToast('Zaxira JSON buzilgan: ' + e.message, 'error');
            return;
          }
          showConfirm(dateStr + " sanasidagi avtomatik zaxira tiklanadi va joriy mahalliy ma'lumotlar almashtiriladi. Davom etasizmi?", function() {
            db.replaceAllData(parsedSnap).then(function() {
              showToast('Zaxira tiklandi! Sahifa yangilanmoqda...', 'success');
              setTimeout(function() { window.location.reload(); }, 1000);
            });
          });
        });
      },
      // WhatsApp
      'wa-select-all': function() {
        document.querySelectorAll('.wa-student-check').forEach(function(c) { c.checked = true; });
      },
      'wa-select-none': function() {
        document.querySelectorAll('.wa-student-check').forEach(function(c) { c.checked = false; });
      },
      'send-wa': function() {
        var message = (document.getElementById('wa-message') || {}).value || '';
        if (!message.trim()) { showToast('Xabar matni kiriting!', 'warning'); return; }
        var selected = [];
        document.querySelectorAll('.wa-student-check:checked').forEach(function(c) { selected.push({ phone: c.dataset.phone, name: c.dataset.name }); });
        if (selected.length === 0) { showToast('Kamida 1 ta o\'quvchi tanlang!', 'warning'); return; }
        if (selected.length === 1) {
          var cleanPhone = (selected[0].phone || '').replace(/[^0-9+]/g, '');
          window.open('https://wa.me/' + cleanPhone + '?text=' + encodeURIComponent(message), '_blank');
          showToast('WhatsApp ochildi!', 'success');
        } else {
          var linksHtml = selected.map(function(s) {
            var cp = (s.phone || '').replace(/[^0-9+]/g, '');
            return '<a href="https://wa.me/' + cp + '?text=' + encodeURIComponent(message) + '" target="_blank" class="btn btn-success btn-sm" style="margin:4px;">' +
              '<i class="fa-brands fa-whatsapp"></i> ' + escapeHTML(s.name) + '</a>';
          }).join('');
          showCustomModal('WhatsApp Xabarlar', '<p class="text-muted mb-3">Quyidagi o\'quvchilarga WhatsApp yuborish uchun ustiga bosing:</p><div style="display:flex; flex-wrap:wrap;">' + linksHtml + '</div>');
        }
      },
      'send-tg-phone': function() {
        var message = (document.getElementById('wa-message') || {}).value || '';
        if (!message.trim()) { showToast('Xabar matni kiriting!', 'warning'); return; }
        var selected = [];
        document.querySelectorAll('.wa-student-check:checked').forEach(function(c) { selected.push({ phone: c.dataset.phone, name: c.dataset.name }); });
        if (selected.length === 0) { showToast('Kamida 1 ta o\'quvchi tanlang!', 'warning'); return; }
        if (selected.length === 1) {
          var cleanPhone = (selected[0].phone || '').replace(/[^0-9]/g, '');
          window.open('https://t.me/+' + cleanPhone + '?text=' + encodeURIComponent(message), '_blank');
          showToast('Telegram ochildi!', 'success');
        } else {
          var linksHtml = selected.map(function(s) {
            var cp = (s.phone || '').replace(/[^0-9]/g, '');
            return '<a href="https://t.me/+' + cp + '?text=' + encodeURIComponent(message) + '" target="_blank" class="btn btn-primary btn-sm" style="margin:4px;">' +
              '<i class="fa-brands fa-telegram"></i> ' + escapeHTML(s.name) + '</a>';
          }).join('');
          showCustomModal('Telegram Xabarlar', '<p class="text-muted mb-3">Quyidagi o\'quvchilarga Telegram yuborish uchun ustiga bosing:</p><div style="display:flex; flex-wrap:wrap;">' + linksHtml + '</div>');
        }
      },
      'send-tg-bot': function() {
        var message = (document.getElementById('wa-message') || {}).value || '';
        if (!message.trim()) { showToast('Xabar matni kiriting!', 'warning'); return; }
        var settings = db.getSettings();
        if (!settings.telegramBotToken) { showToast('Bot token kiritilmagan!', 'error'); return; }
        var selected = [];
        var noChatIdCount = 0;
        document.querySelectorAll('.wa-student-check:checked').forEach(function(c) {
          if (c.dataset.chatid) {
            selected.push({ chatId: c.dataset.chatid, name: c.dataset.name });
          } else {
            noChatIdCount++;
          }
        });
        if (selected.length === 0) {
          showToast('Tanlangan o\'quvchilarda Telegram bot ulanmagan!', 'warning');
          return;
        }
        selected.forEach(function(s, index) {
          setTimeout(function() {
            sendTelegramNotification(s.chatId, message);
          }, index * 300);
        });
        var toastMsg = selected.length + ' ta o\'quvchiga xabar yuborilmoqda!';
        if (noChatIdCount > 0) {
          toastMsg += ' (' + noChatIdCount + ' tasida bot ulanmagan)';
        }
        showToast(toastMsg, 'success');
        document.getElementById('wa-message').value = '';
      }
    });
  }
  // ==========================================

export { renderSettings };