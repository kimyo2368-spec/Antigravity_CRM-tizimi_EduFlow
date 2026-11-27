import { db } from './db.js';
import { hashPassword, hashPasswordAsync, openModal, showToast } from '../utils/helpers.js';
import { ROLE_LABELS, ROLE_PERMISSIONS } from '../types/index.js';

  var SESSION_KEY = 'eduflow_session';
  var BRUTE_KEY = 'eduflow_login_attempts';
  // SEV-1-D FIX: In-memory lock — localStorage.removeItem() bilan o'chirib bo'lmaydi
  var _bruteLockInMemory = 0;
  function getBruteState() {
    try { return JSON.parse(localStorage.getItem(BRUTE_KEY) || '{}'); } catch(e) { return {}; }
  }
  function setBruteState(state) {
    localStorage.setItem(BRUTE_KEY, JSON.stringify(state));
  }
  function isLockedOut() {
    // In-memory lock takes priority — can NOT be bypassed via localStorage.removeItem()
    if (_bruteLockInMemory > Date.now()) return Math.ceil((_bruteLockInMemory - Date.now()) / 60000);
    var s = getBruteState();
    if (s.lockUntil && Date.now() < s.lockUntil) return Math.ceil((s.lockUntil - Date.now()) / 60000);
    return 0;
  }
  function recordFailedAttempt() {
    var s = getBruteState();
    s.count = (s.count || 0) + 1;
    if (s.count >= 5) {
      var lockUntil = Date.now() + 5 * 60 * 1000;
      s.lockUntil = lockUntil;
      s.count = 0;
      _bruteLockInMemory = lockUntil; // also persisted in memory, immune to localStorage clear
    }
    setBruteState(s);
  }
  function clearBruteState() {
    localStorage.removeItem(BRUTE_KEY);
    _bruteLockInMemory = 0; // clear memory lock too on successful login
  }
  function AuthModule() {
    this.currentUser = this.loadSession();
    this.activeBranchId = (this.currentUser && this.currentUser.branchId && this.currentUser.branchId !== 'all')
      ? this.currentUser.branchId
      : 'all';
  }
  AuthModule.prototype.loadSession = function() {
    var raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch(e) { return null; }
  };
  AuthModule.prototype.verifyPassword = async function(plainText, storedHash) {
    if (!plainText || !storedHash) return false;
    if (String(storedHash).indexOf('efp$') === 0) {
      return (await hashPasswordAsync(plainText)) === storedHash;
    }
    return hashPassword(plainText) === storedHash;
  };
  AuthModule.prototype.login = async function(email, password, remember) {
    // FIX: Brute force check
    var lockMins = isLockedOut();
    if (lockMins > 0) {
      showToast('Juda ko\'p urinish! ' + lockMins + ' daqiqadan keyin qayta urining.', 'error');
      return 'locked';
    }
    var users = db.get('users');
    var cleanEmail = String(email || '').trim().toLowerCase();
    var cleanPass = String(password || '').trim();
    if (!cleanEmail || !cleanPass) return false;
    var user = users.find(function(u) { return u && String(u.email || '').trim().toLowerCase() === cleanEmail; });
    var passwordMatches = user ? await this.verifyPassword(cleanPass, user.passwordHash) : false;
    // FIX #17: Generic error — email mavjudligini oshkor etmaslik
    if (!user || !passwordMatches) {
      recordFailedAttempt();
      var s = getBruteState();
      var remaining = 5 - (s.count || 0);
      if (remaining <= 2 && remaining > 0) {
        showToast('Diqqat: yana ' + remaining + ' ta xato urinish qoldi!', 'warning');
      }
      return false;
    }
    if (user.isFired || user.isActive === false) {
      showToast("Sizning hisobingiz faolsizlantirilgan! Administratorga murojaat qiling.", 'error');
      return 'fired';
    }
    clearBruteState();
    // Auto-upgrade legacy DJB2 hash to PBKDF2 on successful login
    if (String(user.passwordHash || '').indexOf('ef$') === 0) {
      var upgradedHash = await hashPasswordAsync(cleanPass);
      if (upgradedHash && upgradedHash.indexOf('efp$') === 0) {
        db.update('users', user.id, { passwordHash: upgradedHash });
        user.passwordHash = upgradedHash;
      }
    }
    this.currentUser = user;
    this.activeBranchId = (user.branchId && user.branchId !== 'all') ? user.branchId : 'all';
    var sessionData = { id: user.id, code: user.code, fullName: user.fullName, email: user.email, role: user.role, branchId: user.branchId, phone: user.phone };
    if (remember) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(sessionData));
    } else {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(sessionData));
    }
    return true;
  };
  AuthModule.prototype.logout = function() {
    this.currentUser = null;
    this.activeBranchId = 'all';
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    showToast('Tizimdan chiqdingiz', 'info');
  };
  AuthModule.prototype.isAuthenticated = function() { return !!this.currentUser; };
  AuthModule.prototype.getCurrentUser = function() { return this.currentUser; };
  AuthModule.prototype.isBranchRestricted = function() {
    return !!(this.currentUser && this.currentUser.branchId && this.currentUser.branchId !== 'all');
  };
  AuthModule.prototype.setActiveBranch = function(bId) {
    if (this.isBranchRestricted()) {
      this.activeBranchId = this.currentUser.branchId;
      return;
    }
    this.activeBranchId = bId || 'all';
  };
  AuthModule.prototype.getActiveBranch = function() {
    if (this.isBranchRestricted()) return this.currentUser.branchId;
    return this.activeBranchId || 'all';
  };
  AuthModule.prototype.hasPermission = function(route) {
    if (!this.currentUser) return false;
    // SEV-1-B FIX: Re-validate role from DB on every check — prevents localStorage tampering
    var dbUser = db.getById('users', this.currentUser.id);
    if (!dbUser || dbUser.isFired || dbUser.isActive === false) {
      // User deleted or deactivated from DB — force logout
      this.currentUser = null;
      this.activeBranchId = 'all';
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      return false;
    }
    // Sync role and profile from DB (always trust DB, not the stored session)
    this.currentUser.role = dbUser.role;
    this.currentUser.branchId = dbUser.branchId;
    this.currentUser.fullName = dbUser.fullName;
    this.currentUser.email = dbUser.email;
    if (dbUser.branchId && dbUser.branchId !== 'all') {
      this.activeBranchId = dbUser.branchId;
    }
    var allowed = ROLE_PERMISSIONS[dbUser.role] || [];
    return allowed.indexOf(route) !== -1;
  };
  var auth = new AuthModule();

  // ==========================================

export { auth, SESSION_KEY, BRUTE_KEY, getBruteState };