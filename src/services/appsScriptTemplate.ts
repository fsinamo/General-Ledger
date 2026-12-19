export function generateAppsScriptManifest(): string {
  return JSON.stringify(
    {
      timeZone: 'Asia/Jakarta',
      dependencies: {},
      exceptionLogging: 'STACKDRIVER',
      runtimeVersion: 'V8',
      webapp: {
        executeAs: 'USER_DEPLOYING',
        access: 'ANYONE_ANONYMOUS',
      },
      oauthScopes: [
        'https://www.googleapis.com/auth/spreadsheets',
        'https://www.googleapis.com/auth/script.external_request',
      ],
    },
    null,
    2
  );
}

export function generateAppsScriptCode(spreadsheetId: string): string {
  const safeId = spreadsheetId.trim() || 'MASUKKAN_SPREADSHEET_ID_ANDA_DI_SINI';
  return `/**
 * Neraca Ledger — Google Apps Script Web App Backend
 * Database: Google Sheets (${safeId})
 * Keamanan: Verifikasi Token Google OAuth + Kontrol Akses Berbasis Peran (RBAC)
 *
 * Cara Deploy / Perbarui Izin:
 * 1. Buka Google Sheet Anda -> Ekstensi -> Apps Script
 * 2. Tempel seluruh kode ini ke Code.gs dan simpan
 * 3. (Disarankan) Aktifkan "Tampilkan file manifes appsscript.json" di Setelan Proyek,
 *    lalu tempel isi appsscript.json agar izin script.external_request & spreadsheets tercatat eksplisit
 * 4. Pilih fungsi "authorizePermissions" di toolbar atas -> klik Jalankan (Run)
 *    -> Tinjau izin (Review permissions) -> Pilih akun Google Anda -> Izinkan (Allow)
 * 5. Klik Terapkan (Deploy) -> Kelola deployment (Manage deployments) -> ikon Edit ->
 *    pilih "Versi baru (New version)" -> Terapkan (atau Deployment Baru -> Aplikasi Web)
 *    - Jalankan sebagai: Saya (Me)
 *    - Yang memiliki akses: Siapa saja (Anyone) — identitas tetap diverifikasi via token Google OAuth!
 * 6. Salin URL Web App (/exec) dan tempel ke halaman Koneksi di Neraca Ledger
 */

const SPREADSHEET_ID = '${safeId}';

const SHEET_NAMES = [
  'users',
  'accounts',
  'fiscal_periods',
  'dimensions',
  'exchange_rates',
  'tax_codes',
  'posting_rules',
  'document_numbering',
  'journal_entries',
  'journal_lines',
  'subledger_events',
  'cash_bank_txs',
  'fixed_assets',
  'budgets',
  'audit_logs'
];

/**
 * Jalankan fungsi ini SEKALI secara manual di editor Apps Script
 * untuk memberikan izin Google Sheets DAN UrlFetchApp (script.external_request).
 */
function authorizePermissions() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  Logger.log('Akses Google Sheets OK: ' + ss.getName());
  var check = UrlFetchApp.fetch('https://www.googleapis.com/oauth2/v3/tokeninfo', {
    muteHttpExceptions: true
  });
  Logger.log('Akses UrlFetchApp OK (status ' + check.getResponseCode() + ')');
}

function doGet(e) {
  return jsonResponse({
    ok: true,
    service: 'Neraca Ledger Apps Script API',
    spreadsheetId: SPREADSHEET_ID,
    timestamp: new Date().toISOString()
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = body.action || '';
    const accessToken = body.accessToken || '';

    // 1. Verifikasi Identitas Akun Google melalui Google UserInfo API
    const caller = verifyGoogleAccessToken(accessToken);
    if (!caller || !caller.email) {
      return jsonResponse({ ok: false, error: 'UNAUTHORIZED', message: 'Token Google tidak valid atau kedaluwarsa.' });
    }

    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    ensureSheetsExist(ss);

    const users = readSheetObjects(ss, 'users');

    // 2. Aturan Pertama Kali Login = Administrator
    if (action === 'bootstrapOrAuth') {
      if (users.length === 0) {
        const firstAdmin = {
          id: 'USR-' + Date.now(),
          email: caller.email.toLowerCase(),
          name: caller.name || caller.email.split('@')[0],
          role: 'Administrator',
          status: 'Aktif',
          createdAt: new Date().toISOString(),
          createdBy: 'SYSTEM_FIRST_LOGIN',
          lastLoginAt: new Date().toISOString()
        };
        writeSheetObjects(ss, 'users', [firstAdmin]);
        appendAuditLog(ss, caller.email, 'Administrator', 'BOOTSTRAP_ADMIN', 'users', firstAdmin.id, '', JSON.stringify(firstAdmin));
        return jsonResponse({ ok: true, currentUser: firstAdmin, isFirstAdmin: true, data: loadDatabaseObject(ss) });
      }

      const found = findUserByEmail(users, caller.email);
      if (!found || found.status !== 'Aktif') {
        return jsonResponse({
          ok: false,
          error: 'FORBIDDEN_UNREGISTERED',
          message: 'Akses ditolak. Akun ' + caller.email + ' belum didaftarkan oleh Administrator.'
        });
      }

      // Perbarui waktu login terakhir
      const updatedUsers = users.map(function(u) {
        if (String(u.email).toLowerCase() === caller.email.toLowerCase()) {
          u.lastLoginAt = new Date().toISOString();
        }
        return u;
      });
      writeSheetObjects(ss, 'users', updatedUsers);
      return jsonResponse({ ok: true, currentUser: found, isFirstAdmin: false, data: loadDatabaseObject(ss) });
    }

    // 3. Semua aksi berikutnya wajib akun terdaftar & aktif
    const activeUser = findUserByEmail(users, caller.email);
    if (!activeUser || activeUser.status !== 'Aktif') {
      return jsonResponse({ ok: false, error: 'FORBIDDEN_UNREGISTERED', message: 'Akun Anda tidak terdaftar atau nonaktif.' });
    }

    if (action === 'loadAll') {
      return jsonResponse({ ok: true, currentUser: activeUser, data: loadDatabaseObject(ss) });
    }

    if (action === 'saveTable') {
      const tableName = body.tableName;
      const rows = body.rows || [];
      assertRolePermission(activeUser.role, tableName, body.operation || 'write');
      if (SHEET_NAMES.indexOf(tableName) === -1) {
        return jsonResponse({ ok: false, error: 'INVALID_TABLE', message: 'Tabel tidak dikenal: ' + tableName });
      }
      writeSheetObjects(ss, tableName, rows);
      if (body.auditLog) {
        appendAuditLog(
          ss,
          activeUser.email,
          activeUser.role,
          body.auditLog.action || 'UPDATE_' + tableName.toUpperCase(),
          tableName,
          body.auditLog.entityId || '-',
          body.auditLog.before || '',
          body.auditLog.after || ''
        );
      }
      return jsonResponse({ ok: true, data: loadDatabaseObject(ss) });
    }

    if (action === 'saveBatch') {
      const updates = body.updates || {};
      const keys = Object.keys(updates);
      for (var i = 0; i < keys.length; i++) {
        var tbl = keys[i];
        assertRolePermission(activeUser.role, tbl, body.operation || 'write');
        if (SHEET_NAMES.indexOf(tbl) !== -1) {
          writeSheetObjects(ss, tbl, updates[tbl]);
        }
      }
      if (body.auditLog) {
        appendAuditLog(
          ss,
          activeUser.email,
          activeUser.role,
          body.auditLog.action || 'BATCH_UPDATE',
          body.auditLog.entity || 'database',
          body.auditLog.entityId || '-',
          body.auditLog.before || '',
          body.auditLog.after || ''
        );
      }
      return jsonResponse({ ok: true, data: loadDatabaseObject(ss) });
    }

    return jsonResponse({ ok: false, error: 'UNKNOWN_ACTION', message: 'Aksi tidak dikenal: ' + action });
  } catch (err) {
    var msg = String(err && err.message ? err.message : err);
    if (msg.indexOf('script.external_request') !== -1 || msg.indexOf('UrlFetchApp.fetch') !== -1) {
      return jsonResponse({
        ok: false,
        error: 'MISSING_APPS_SCRIPT_PERMISSION',
        message: 'Izin script.external_request belum diberikan di Apps Script. Jalankan fungsi authorizePermissions() di editor Apps Script, setujui izin, lalu deploy ulang sebagai Versi Baru.'
      });
    }
    return jsonResponse({ ok: false, error: 'SERVER_ERROR', message: msg });
  } finally {
    lock.releaseLock();
  }
}

function assertRolePermission(role, tableName, operation) {
  if (tableName === 'users' && role !== 'Administrator') {
    throw new Error('Hanya Administrator yang dapat mengelola akun pengguna.');
  }
  if (role === 'Administrator' && (tableName === 'journal_entries' || tableName === 'journal_lines' || tableName === 'subledger_events')) {
    throw new Error('Administrator tidak memiliki hak transaksi jurnal.');
  }
  if (tableName === 'audit_logs') {
    throw new Error('Jejak audit tidak dapat diubah secara langsung.');
  }
  if ((tableName === 'accounts' || tableName === 'fiscal_periods') && role !== 'Manajer Keuangan' && role !== 'Administrator') {
    throw new Error('Hanya Manajer Keuangan yang dapat mengubah COA atau Periode Fiskal.');
  }
}

function verifyGoogleAccessToken(token) {
  if (!token) return null;
  var resp = UrlFetchApp.fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: 'Bearer ' + token },
    muteHttpExceptions: true
  });
  if (resp.getResponseCode() !== 200) return null;
  var info = JSON.parse(resp.getContentText());
  if (!info.email || info.email_verified === false) return null;
  return info;
}

function findUserByEmail(users, email) {
  var target = String(email || '').toLowerCase().trim();
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].email || '').toLowerCase().trim() === target) {
      return users[i];
    }
  }
  return null;
}

function ensureSheetsExist(ss) {
  for (var i = 0; i < SHEET_NAMES.length; i++) {
    if (!ss.getSheetByName(SHEET_NAMES[i])) {
      ss.insertSheet(SHEET_NAMES[i]);
    }
  }
}

function readSheetObjects(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  var headers = values[0];
  var result = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    if (row.join('').trim() === '') continue;
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      var key = String(headers[c]);
      var val = row[c];
      if (typeof val === 'string' && (val.charAt(0) === '{' || val.charAt(0) === '[')) {
        try { val = JSON.parse(val); } catch (e) {}
      }
      obj[key] = val;
    }
    result.push(obj);
  }
  return result;
}

function writeSheetObjects(ss, sheetName, rows) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) sheet = ss.insertSheet(sheetName);
  sheet.clearContents();
  if (!rows || rows.length === 0) return;

  var headerSet = {};
  var headers = [];
  for (var i = 0; i < rows.length; i++) {
    var keys = Object.keys(rows[i]);
    for (var k = 0; k < keys.length; k++) {
      if (!headerSet[keys[k]]) {
        headerSet[keys[k]] = true;
        headers.push(keys[k]);
      }
    }
  }

  var matrix = [headers];
  for (var r = 0; r < rows.length; r++) {
    var rowArr = [];
    for (var c = 0; c < headers.length; c++) {
      var v = rows[r][headers[c]];
      if (v === undefined || v === null) v = '';
      else if (typeof v === 'object') v = JSON.stringify(v);
      rowArr.push(v);
    }
    matrix.push(rowArr);
  }
  sheet.getRange(1, 1, matrix.length, headers.length).setValues(matrix);
}

function appendAuditLog(ss, email, role, action, entity, entityId, before, after) {
  var logs = readSheetObjects(ss, 'audit_logs');
  logs.unshift({
    id: 'AUD-' + Date.now(),
    userId: email,
    userEmail: email,
    userRole: role,
    action: action,
    entity: entity,
    entityId: entityId,
    before: before,
    after: after,
    timestamp: new Date().toISOString()
  });
  writeSheetObjects(ss, 'audit_logs', logs.slice(0, 2000));
}

function loadDatabaseObject(ss) {
  var journalEntries = readSheetObjects(ss, 'journal_entries');
  var journalLines = readSheetObjects(ss, 'journal_lines');
  var linesByEntry = {};
  for (var i = 0; i < journalLines.length; i++) {
    var l = journalLines[i];
    if (!linesByEntry[l.entryId]) linesByEntry[l.entryId] = [];
    linesByEntry[l.entryId].push(l);
  }
  for (var j = 0; j < journalEntries.length; j++) {
    journalEntries[j].lines = linesByEntry[journalEntries[j].id] || [];
  }

  return {
    users: readSheetObjects(ss, 'users'),
    accounts: readSheetObjects(ss, 'accounts'),
    fiscalPeriods: readSheetObjects(ss, 'fiscal_periods'),
    dimensions: readSheetObjects(ss, 'dimensions'),
    exchangeRates: readSheetObjects(ss, 'exchange_rates'),
    taxCodes: readSheetObjects(ss, 'tax_codes'),
    postingRules: readSheetObjects(ss, 'posting_rules'),
    documentNumbering: readSheetObjects(ss, 'document_numbering'),
    journalEntries: journalEntries,
    subledgerEvents: readSheetObjects(ss, 'subledger_events'),
    cashBankTxs: readSheetObjects(ss, 'cash_bank_txs'),
    fixedAssets: readSheetObjects(ss, 'fixed_assets'),
    budgets: readSheetObjects(ss, 'budgets'),
    auditLogs: readSheetObjects(ss, 'audit_logs')
  };
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
}
