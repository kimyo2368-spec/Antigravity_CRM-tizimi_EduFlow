var LANG_KEY = 'eduflow_lang';

var TRANSLATIONS = {
  uz: {
    nav_dashboard: 'Boshqaruv Paneli',
    nav_students: "O'quvchilar",
    nav_groups: 'Guruhlar',
    nav_teachers: "O'qituvchilar",
    nav_admins: 'Adminlar & Xodimlar',
    nav_branches: 'Filiallar',
    nav_attendance: "O'quvchilar Davomati",
    nav_employeeAttendance: 'Xodimlar Davomati',
    nav_payments: "To'lovlar",
    nav_leads: 'Lidlar (Kanban)',
    nav_homework: 'Uy Vazifalari',
    nav_certificates: 'Sertifikatlar',
    nav_telegramBot: 'Telegram Bot & SMS',
    nav_finance: 'Moliyaviy P&L',
    nav_calendar: 'Dars Jadvallari',
    nav_reports: 'Hisobotlar & Eksport',
    nav_monitoring: 'Tizim Monitoringi',
    nav_aiCommand: 'AI Command Center',
    nav_settings: 'Sozlamalar',
    login_subtitle: 'Xavfsiz Boshqaruv Tizimiga Kirish',
    login_email_label: 'Email Manzili',
    login_pass_label: 'Parol',
    login_remember: 'Eslab qolish',
    login_submit: 'Tizimga Kirish',
    lang_changed: "Til O'zbekchaga o'zgartirildi",
    online: 'Online',
    offline: 'Offline'
  },
  ru: {
    nav_dashboard: 'Панель Управления',
    nav_students: 'Ученики',
    nav_groups: 'Группы',
    nav_teachers: 'Преподаватели',
    nav_admins: 'Админы и Персонал',
    nav_branches: 'Филиалы',
    nav_attendance: 'Посещаемость Учеников',
    nav_employeeAttendance: 'Посещаемость Персонала',
    nav_payments: 'Платежи',
    nav_leads: 'Лиды (Канбан)',
    nav_homework: 'Домашние Задания',
    nav_certificates: 'Сертификаты',
    nav_telegramBot: 'Telegram Бот и SMS',
    nav_finance: 'Финансы P&L',
    nav_calendar: 'Расписание Занятий',
    nav_reports: 'Отчёты и Экспорт',
    nav_monitoring: 'Мониторинг Системы',
    nav_aiCommand: 'AI Командный Центр',
    nav_settings: 'Настройки',
    login_subtitle: 'Вход в Систему Управления',
    login_email_label: 'Email Адрес',
    login_pass_label: 'Пароль',
    login_remember: 'Запомнить меня',
    login_submit: 'Войти в Систему',
    lang_changed: 'Язык интерфейса переключён на Русский',
    online: 'Онлайн',
    offline: 'Офлайн'
  },
  en: {
    nav_dashboard: 'Dashboard',
    nav_students: 'Students',
    nav_groups: 'Groups',
    nav_teachers: 'Teachers',
    nav_admins: 'Admins & Staff',
    nav_branches: 'Branches',
    nav_attendance: 'Student Attendance',
    nav_employeeAttendance: 'Staff Attendance',
    nav_payments: 'Payments',
    nav_leads: 'Leads (Kanban)',
    nav_homework: 'Homework',
    nav_certificates: 'Certificates',
    nav_telegramBot: 'Telegram Bot & SMS',
    nav_finance: 'Financial P&L',
    nav_calendar: 'Class Schedule',
    nav_reports: 'Reports & Export',
    nav_monitoring: 'System Monitoring',
    nav_aiCommand: 'AI Command Center',
    nav_settings: 'Settings',
    login_subtitle: 'Sign In to Management System',
    login_email_label: 'Email Address',
    login_pass_label: 'Password',
    login_remember: 'Remember me',
    login_submit: 'Sign In',
    lang_changed: 'Interface language switched to English',
    online: 'Online',
    offline: 'Offline'
  }
};

function getSavedLang() {
  var saved = localStorage.getItem(LANG_KEY);
  return (saved && TRANSLATIONS[saved]) ? saved : 'uz';
}

function setSavedLang(lang) {
  var valid = TRANSLATIONS[lang] ? lang : 'uz';
  localStorage.setItem(LANG_KEY, valid);
  return valid;
}

function t(key, lang) {
  var active = lang || getSavedLang();
  var dict = TRANSLATIONS[active] || TRANSLATIONS.uz;
  return dict[key] || TRANSLATIONS.uz[key] || key;
}

function applyShellTranslations(lang) {
  var active = setSavedLang(lang || getSavedLang());
  var dict = TRANSLATIONS[active] || TRANSLATIONS.uz;
  Object.keys(dict).forEach(function(k) {
    if (k.indexOf('nav_') === 0) {
      var route = k.slice(4);
      var btn = document.getElementById('nav-' + route);
      if (btn) {
        var span = btn.querySelector('span');
        if (span) span.textContent = dict[k];
      }
    }
  });
  var subEl = document.querySelector('#login-overlay p.text-muted');
  if (subEl) subEl.textContent = dict.login_subtitle;
  var emailLabel = document.querySelector('label[for="login-email"]');
  if (emailLabel) emailLabel.textContent = dict.login_email_label;
  var passLabel = document.querySelector('label[for="login-password"]');
  if (passLabel) passLabel.textContent = dict.login_pass_label;
  var remSpan = document.querySelector('#form-login .checkbox-label span');
  if (remSpan) remSpan.textContent = dict.login_remember;
  var loginBtn = document.querySelector('#form-login button[type="submit"]');
  if (loginBtn) loginBtn.innerHTML = '<i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> ' + dict.login_submit;
  var langSel = document.getElementById('lang-select');
  if (langSel) langSel.value = active;
  return active;
}

export { TRANSLATIONS, applyShellTranslations, getSavedLang, setSavedLang, t };

