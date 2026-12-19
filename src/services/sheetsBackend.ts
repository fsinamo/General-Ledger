import {
  Account,
  AuditLog,
  BudgetItem,
  CashBankTx,
  ConnectionConfig,
  Dimension,
  DocumentNumbering,
  ExchangeRate,
  FiscalPeriod,
  FixedAsset,
  GLDatabase,
  JournalEntry,
  JournalLine,
  PostingRule,
  SubledgerEvent,
  TaxCode,
  UserAccount,
} from '../types/gl';
import {
  getDefaultAccounts,
  getDefaultDimensions,
  getDefaultDocumentNumbering,
  getDefaultExchangeRates,
  getDefaultFiscalPeriods,
  getDefaultPostingRules,
  getDefaultTaxCodes,
} from './seedData';

const CONNECTION_STORAGE_KEY = 'neraca_gl_connection_v1';

const ALL_SHEET_TABS = [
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
  'audit_logs',
] as const;

export type SheetTabName = (typeof ALL_SHEET_TABS)[number];

export class AuthAccessError extends Error {
  code: 'FORBIDDEN_UNREGISTERED' | 'UNAUTHORIZED' | 'SETUP_ERROR';
  constructor(
    code: 'FORBIDDEN_UNREGISTERED' | 'UNAUTHORIZED' | 'SETUP_ERROR',
    message: string
  ) {
    super(message);
    this.code = code;
  }
}

export function loadSavedConnectionConfig(): ConnectionConfig | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const paramSheet = params.get('sheet');
    const paramGas = params.get('gas');
    if (paramSheet || paramGas) {
      const cfg: ConnectionConfig = {
        spreadsheetId: paramSheet || '',
        spreadsheetTitle: 'Database General Ledger (Terhubung via Link)',
        appsScriptUrl: paramGas || '',
        mode: paramGas ? 'appscript' : 'sheets_api',
      };
      localStorage.setItem(CONNECTION_STORAGE_KEY, JSON.stringify(cfg));
      return cfg;
    }
    const raw = localStorage.getItem(CONNECTION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ConnectionConfig;
    if (!parsed.spreadsheetId && !parsed.appsScriptUrl) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveConnectionConfig(config: ConnectionConfig): void {
  localStorage.setItem(CONNECTION_STORAGE_KEY, JSON.stringify(config));
}

export function clearConnectionConfig(): void {
  localStorage.removeItem(CONNECTION_STORAGE_KEY);
}

function objectsToMatrix<T extends object>(rows: T[]): (string | number | boolean)[][] {
  if (!rows || rows.length === 0) return [];
  const headerSet = new Set<string>();
  const headers: string[] = [];
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!headerSet.has(key)) {
        headerSet.add(key);
        headers.push(key);
      }
    }
  }
  const matrix: (string | number | boolean)[][] = [headers];
  for (const row of rows) {
    const rec = row as Record<string, unknown>;
    matrix.push(
      headers.map((h) => {
        const val = rec[h];
        if (val === undefined || val === null) return '';
        if (typeof val === 'object') return JSON.stringify(val);
        if (typeof val === 'number' || typeof val === 'boolean') return val;
        return String(val);
      })
    );
  }
  return matrix;
}

function parseCellValue(val: unknown): unknown {
  if (typeof val !== 'string') return val;
  const trimmed = val.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return val;
    }
  }
  return val;
}

function matrixToObjects<T>(values?: unknown[][]): T[] {
  if (!values || values.length < 2) return [];
  const headers = values[0].map((h) => String(h));
  const result: T[] = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    if (!row || row.every((c) => c === '' || c === null || c === undefined)) continue;
    const obj: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      const raw = c < row.length ? row[c] : '';
      obj[key] = parseCellValue(raw);
    }
    result.push(obj as T);
  }
  return result;
}

function normalizeDatabase(raw: Partial<GLDatabase> & { journalLines?: JournalLine[] }): GLDatabase {
  const num = (v: unknown, def = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : def;
  };
  const bool = (v: unknown, def = false) => {
    if (typeof v === 'boolean') return v;
    if (typeof v === 'string') return v.toLowerCase() === 'true';
    return def;
  };

  const accounts: Account[] = (raw.accounts || []).map((a) => ({
    ...a,
    isActive: bool(a.isActive, true),
    isPostable: bool(a.isPostable, true),
    isControl: bool(a.isControl, false),
  }));

  const fiscalPeriods: FiscalPeriod[] = (raw.fiscalPeriods || []).map((p) => ({
    ...p,
    year: num(p.year),
    month: num(p.month),
  }));

  const dimensions: Dimension[] = (raw.dimensions || []).map((d) => ({
    ...d,
    isActive: bool(d.isActive, true),
  }));

  const exchangeRates: ExchangeRate[] = (raw.exchangeRates || []).map((r) => ({
    ...r,
    rate: num(r.rate, 1),
  }));

  const taxCodes: TaxCode[] = (raw.taxCodes || []).map((t) => ({
    ...t,
    ratePercent: num(t.ratePercent, 0),
    isActive: bool(t.isActive, true),
  }));

  const postingRules: PostingRule[] = (raw.postingRules || []).map((r) => ({
    ...r,
    isActive: bool(r.isActive, true),
  }));

  const documentNumbering: DocumentNumbering[] = (raw.documentNumbering || []).map((d) => ({
    ...d,
    nextSequence: num(d.nextSequence, 1),
  }));

  const linesByEntry = new Map<string, JournalLine[]>();
  if (raw.journalLines && Array.isArray(raw.journalLines)) {
    for (const l of raw.journalLines) {
      const normalizedLine: JournalLine = {
        ...l,
        lineNo: num(l.lineNo, 1),
        debit: num(l.debit, 0),
        credit: num(l.credit, 0),
        rate: num(l.rate, 1),
        baseDebit: num(l.baseDebit, 0),
        baseCredit: num(l.baseCredit, 0),
        dimensions: typeof l.dimensions === 'object' && l.dimensions ? l.dimensions : {},
      };
      const arr = linesByEntry.get(l.entryId) || [];
      arr.push(normalizedLine);
      linesByEntry.set(l.entryId, arr);
    }
  }

  const journalEntries: JournalEntry[] = (raw.journalEntries || []).map((e) => {
    const rawLines = Array.isArray(e.lines) && e.lines.length > 0 ? e.lines : linesByEntry.get(e.id) || [];
    const lines = rawLines
      .map((l) => ({
        ...l,
        lineNo: num(l.lineNo, 1),
        debit: num(l.debit, 0),
        credit: num(l.credit, 0),
        rate: num(l.rate, 1),
        baseDebit: num(l.baseDebit, 0),
        baseCredit: num(l.baseCredit, 0),
        dimensions: typeof l.dimensions === 'object' && l.dimensions ? l.dimensions : {},
      }))
      .sort((a, b) => a.lineNo - b.lineNo);

    return {
      ...e,
      totalBaseDebit: num(e.totalBaseDebit, 0),
      totalBaseCredit: num(e.totalBaseCredit, 0),
      lines,
    };
  });

  const subledgerEvents: SubledgerEvent[] = (raw.subledgerEvents || []).map((s) => ({
    ...s,
    amount: num(s.amount, 0),
    taxAmount: num(s.taxAmount, 0),
    retryCount: num(s.retryCount, 0),
  }));

  const cashBankTxs: CashBankTx[] = (raw.cashBankTxs || []).map((c) => ({
    ...c,
    amount: num(c.amount, 0),
    reconciled: bool(c.reconciled, false),
  }));

  const fixedAssets: FixedAsset[] = (raw.fixedAssets || []).map((f) => ({
    ...f,
    acquisitionCost: num(f.acquisitionCost, 0),
    usefulLifeMonths: num(f.usefulLifeMonths, 48),
    accumulatedDepr: num(f.accumulatedDepr, 0),
  }));

  const budgets: BudgetItem[] = (raw.budgets || []).map((b) => ({
    ...b,
    amount: num(b.amount, 0),
  }));

  return {
    users: (raw.users || []) as UserAccount[],
    accounts,
    fiscalPeriods,
    dimensions,
    exchangeRates,
    taxCodes,
    postingRules,
    documentNumbering,
    journalEntries,
    subledgerEvents,
    cashBankTxs,
    fixedAssets,
    budgets,
    auditLogs: (raw.auditLogs || []) as AuditLog[],
  };
}

async function sheetsFetch(url: string, accessToken: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (res.status === 401) {
    throw new AuthAccessError('UNAUTHORIZED', 'Sesi login Google telah kedaluwarsa. Silakan login kembali.');
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google Sheets API error (${res.status}): ${text}`);
  }
  return res.json();
}

async function writeTabDirect(
  spreadsheetId: string,
  accessToken: string,
  tabName: string,
  matrix: (string | number | boolean)[][]
) {
  const clearUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(tabName)}:clear`;
  await sheetsFetch(clearUrl, accessToken, { method: 'POST', body: '{}' });

  if (matrix.length === 0) return;
  const updateUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(`${tabName}!A1`)}?valueInputOption=RAW`;
  await sheetsFetch(updateUrl, accessToken, {
    method: 'PUT',
    body: JSON.stringify({ values: matrix }),
  });
}

async function ensureSheetTabsDirect(spreadsheetId: string, accessToken: string) {
  const meta = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties.title`,
    accessToken
  );
  const existing = new Set<string>(
    (meta.sheets || []).map((s: { properties?: { title?: string } }) => s.properties?.title || '')
  );
  const missing = ALL_SHEET_TABS.filter((t) => !existing.has(t));
  if (missing.length > 0) {
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missing.map((title) => ({ addSheet: { properties: { title } } })),
        }),
      }
    );
  }
  return String(meta.properties?.title || 'Neraca Ledger Database');
}

export async function createGLSpreadsheet(
  accessToken: string,
  title: string,
  creatorEmail: string,
  creatorName: string
): Promise<{ spreadsheetId: string; spreadsheetTitle: string; db: GLDatabase; currentUser: UserAccount }> {
  const created = await sheetsFetch('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: title || 'Neraca Ledger — Database GL' },
      sheets: ALL_SHEET_TABS.map((t) => ({ properties: { title: t } })),
    }),
  });

  const spreadsheetId = created.spreadsheetId as string;
  const spreadsheetTitle = (created.properties?.title as string) || title;

  const firstAdmin: UserAccount = {
    id: `USR-${Date.now()}`,
    email: creatorEmail.toLowerCase(),
    name: creatorName || creatorEmail.split('@')[0],
    role: 'Administrator',
    status: 'Aktif',
    createdAt: new Date().toISOString(),
    createdBy: 'SYSTEM_FIRST_LOGIN',
    lastLoginAt: new Date().toISOString(),
  };

  const initialAudit: AuditLog = {
    id: `AUD-${Date.now()}`,
    userId: firstAdmin.email,
    userEmail: firstAdmin.email,
    userRole: firstAdmin.role,
    action: 'CREATE_DATABASE_AND_ADMIN',
    entity: 'users',
    entityId: firstAdmin.id,
    before: '',
    after: JSON.stringify(firstAdmin),
    timestamp: new Date().toISOString(),
  };

  const initialDb: GLDatabase = {
    users: [firstAdmin],
    accounts: getDefaultAccounts(),
    fiscalPeriods: getDefaultFiscalPeriods(),
    dimensions: getDefaultDimensions(),
    exchangeRates: getDefaultExchangeRates(),
    taxCodes: getDefaultTaxCodes(),
    postingRules: getDefaultPostingRules(),
    documentNumbering: getDefaultDocumentNumbering(),
    journalEntries: [],
    subledgerEvents: [],
    cashBankTxs: [],
    fixedAssets: [],
    budgets: [],
    auditLogs: [initialAudit],
  };

  const valueData = [
    { range: 'users!A1', values: objectsToMatrix(initialDb.users) },
    { range: 'accounts!A1', values: objectsToMatrix(initialDb.accounts) },
    { range: 'fiscal_periods!A1', values: objectsToMatrix(initialDb.fiscalPeriods) },
    { range: 'dimensions!A1', values: objectsToMatrix(initialDb.dimensions) },
    { range: 'exchange_rates!A1', values: objectsToMatrix(initialDb.exchangeRates) },
    { range: 'tax_codes!A1', values: objectsToMatrix(initialDb.taxCodes) },
    { range: 'posting_rules!A1', values: objectsToMatrix(initialDb.postingRules) },
    { range: 'document_numbering!A1', values: objectsToMatrix(initialDb.documentNumbering) },
    { range: 'audit_logs!A1', values: objectsToMatrix(initialDb.auditLogs) },
  ];

  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: valueData,
      }),
    }
  );

  return { spreadsheetId, spreadsheetTitle, db: initialDb, currentUser: firstAdmin };
}

async function loadAllDirect(
  spreadsheetId: string,
  accessToken: string
): Promise<{ title: string; db: GLDatabase }> {
  const title = await ensureSheetTabsDirect(spreadsheetId, accessToken);
  const rangesParam = ALL_SHEET_TABS.map((t) => `ranges=${encodeURIComponent(`${t}!A:Z`)}`).join('&');
  const res = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchGet?${rangesParam}&valueRenderOption=UNFORMATTED_VALUE`,
    accessToken
  );

  const ranges: { values?: unknown[][] }[] = res.valueRanges || [];
  const byTab: Record<string, unknown[][] | undefined> = {};
  ALL_SHEET_TABS.forEach((t, idx) => {
    byTab[t] = ranges[idx]?.values;
  });

  const db = normalizeDatabase({
    users: matrixToObjects<UserAccount>(byTab.users),
    accounts: matrixToObjects<Account>(byTab.accounts),
    fiscalPeriods: matrixToObjects<FiscalPeriod>(byTab.fiscal_periods),
    dimensions: matrixToObjects<Dimension>(byTab.dimensions),
    exchangeRates: matrixToObjects<ExchangeRate>(byTab.exchange_rates),
    taxCodes: matrixToObjects<TaxCode>(byTab.tax_codes),
    postingRules: matrixToObjects<PostingRule>(byTab.posting_rules),
    documentNumbering: matrixToObjects<DocumentNumbering>(byTab.document_numbering),
    journalEntries: matrixToObjects<JournalEntry>(byTab.journal_entries),
    journalLines: matrixToObjects<JournalLine>(byTab.journal_lines),
    subledgerEvents: matrixToObjects<SubledgerEvent>(byTab.subledger_events),
    cashBankTxs: matrixToObjects<CashBankTx>(byTab.cash_bank_txs),
    fixedAssets: matrixToObjects<FixedAsset>(byTab.fixed_assets),
    budgets: matrixToObjects<BudgetItem>(byTab.budgets),
    auditLogs: matrixToObjects<AuditLog>(byTab.audit_logs),
  });

  return { title, db };
}

async function callAppsScript(
  appsScriptUrl: string,
  accessToken: string,
  action: string,
  payload?: Record<string, unknown>
) {
  const res = await fetch(appsScriptUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action,
      accessToken,
      ...(payload || {}),
    }),
  });
  if (!res.ok) {
    throw new Error(`Apps Script merespons status ${res.status}`);
  }
  const data = await res.json();
  if (!data.ok) {
    if (data.error === 'FORBIDDEN_UNREGISTERED') {
      throw new AuthAccessError('FORBIDDEN_UNREGISTERED', data.message);
    }
    if (data.error === 'UNAUTHORIZED') {
      throw new AuthAccessError('UNAUTHORIZED', data.message);
    }
    const rawMsg = String(data.message || '');
    if (
      data.error === 'MISSING_APPS_SCRIPT_PERMISSION' ||
      rawMsg.includes('script.external_request') ||
      rawMsg.includes('UrlFetchApp.fetch')
    ) {
      throw new Error(
        'Izin Apps Script belum lengkap (script.external_request). Buka editor Apps Script, perbarui Code.gs & appsscript.json, jalankan fungsi authorizePermissions() sekali lalu klik Izinkan, kemudian Deploy ulang sebagai Versi Baru.'
      );
    }
    throw new Error(rawMsg || 'Gagal memproses permintaan Apps Script.');
  }
  return data;
}

export async function connectAndAuthenticate(
  config: ConnectionConfig,
  accessToken: string,
  userEmail: string,
  userName: string
): Promise<{
  db: GLDatabase;
  currentUser: UserAccount;
  isFirstAdmin: boolean;
  resolvedTitle: string;
}> {
  if (config.mode === 'appscript' && config.appsScriptUrl) {
    const res = await callAppsScript(config.appsScriptUrl, accessToken, 'bootstrapOrAuth');
    let db = normalizeDatabase(res.data || {});
    const currentUser = res.currentUser as UserAccount;
    const isFirstAdmin = Boolean(res.isFirstAdmin);

    // If first time via Apps Script and COA/periods are empty, seed default Indonesian PSAK structure
    if (db.accounts.length === 0 || db.fiscalPeriods.length === 0) {
      const seedUpdates: Record<string, unknown[]> = {};
      if (db.accounts.length === 0) seedUpdates.accounts = getDefaultAccounts();
      if (db.fiscalPeriods.length === 0) seedUpdates.fiscal_periods = getDefaultFiscalPeriods();
      if (db.dimensions.length === 0) seedUpdates.dimensions = getDefaultDimensions();
      if (db.exchangeRates.length === 0) seedUpdates.exchange_rates = getDefaultExchangeRates();
      if (db.taxCodes.length === 0) seedUpdates.tax_codes = getDefaultTaxCodes();
      if (db.postingRules.length === 0) seedUpdates.posting_rules = getDefaultPostingRules();
      if (db.documentNumbering.length === 0) seedUpdates.document_numbering = getDefaultDocumentNumbering();
      const seededRes = await callAppsScript(config.appsScriptUrl, accessToken, 'saveBatch', {
        updates: seedUpdates,
        auditLog: {
          action: 'INIT_DEFAULT_MASTER_DATA',
          entity: 'master_data',
          entityId: 'PSAK_SEED',
          before: '',
          after: 'Inisialisasi COA & Master Data Standar PSAK',
        },
      });
      db = normalizeDatabase(seededRes.data || {});
    }

    return {
      db,
      currentUser,
      isFirstAdmin,
      resolvedTitle: config.spreadsheetTitle || 'Neraca Ledger (Apps Script)',
    };
  }

  // Direct Google Sheets API v4 mode
  const { title, db } = await loadAllDirect(config.spreadsheetId, accessToken);
  const normalizedEmail = userEmail.toLowerCase().trim();

  if (db.users.length === 0) {
    // First login sets the user as Administrator
    const firstAdmin: UserAccount = {
      id: `USR-${Date.now()}`,
      email: normalizedEmail,
      name: userName || normalizedEmail.split('@')[0],
      role: 'Administrator',
      status: 'Aktif',
      createdAt: new Date().toISOString(),
      createdBy: 'SYSTEM_FIRST_LOGIN',
      lastLoginAt: new Date().toISOString(),
    };

    const nextAccounts = db.accounts.length > 0 ? db.accounts : getDefaultAccounts();
    const nextPeriods = db.fiscalPeriods.length > 0 ? db.fiscalPeriods : getDefaultFiscalPeriods();
    const nextDims = db.dimensions.length > 0 ? db.dimensions : getDefaultDimensions();
    const nextFx = db.exchangeRates.length > 0 ? db.exchangeRates : getDefaultExchangeRates();
    const nextTax = db.taxCodes.length > 0 ? db.taxCodes : getDefaultTaxCodes();
    const nextRules = db.postingRules.length > 0 ? db.postingRules : getDefaultPostingRules();
    const nextNum = db.documentNumbering.length > 0 ? db.documentNumbering : getDefaultDocumentNumbering();

    const firstAudit: AuditLog = {
      id: `AUD-${Date.now()}`,
      userId: firstAdmin.email,
      userEmail: firstAdmin.email,
      userRole: firstAdmin.role,
      action: 'BOOTSTRAP_ADMIN',
      entity: 'users',
      entityId: firstAdmin.id,
      before: '',
      after: JSON.stringify(firstAdmin),
      timestamp: new Date().toISOString(),
    };

    const updatedDb: GLDatabase = {
      ...db,
      users: [firstAdmin],
      accounts: nextAccounts,
      fiscalPeriods: nextPeriods,
      dimensions: nextDims,
      exchangeRates: nextFx,
      taxCodes: nextTax,
      postingRules: nextRules,
      documentNumbering: nextNum,
      auditLogs: [firstAudit, ...db.auditLogs],
    };

    await persistUpdates(
      { ...config, spreadsheetTitle: title },
      accessToken,
      {
        users: updatedDb.users,
        accounts: updatedDb.accounts,
        fiscal_periods: updatedDb.fiscalPeriods,
        dimensions: updatedDb.dimensions,
        exchange_rates: updatedDb.exchangeRates,
        tax_codes: updatedDb.taxCodes,
        posting_rules: updatedDb.postingRules,
        document_numbering: updatedDb.documentNumbering,
        audit_logs: updatedDb.auditLogs,
      }
    );

    return { db: updatedDb, currentUser: firstAdmin, isFirstAdmin: true, resolvedTitle: title };
  }

  const matchedUser = db.users.find(
    (u) => u.email.toLowerCase().trim() === normalizedEmail
  );
  if (!matchedUser || matchedUser.status !== 'Aktif') {
    throw new AuthAccessError(
      'FORBIDDEN_UNREGISTERED',
      `Akses ditolak. Akun ${userEmail} belum terdaftar atau berstatus nonaktif. Hubungi Administrator untuk mendaftarkan email Anda.`
    );
  }

  // Update lastLoginAt
  const updatedUsers = db.users.map((u) =>
    u.email.toLowerCase().trim() === normalizedEmail
      ? { ...u, lastLoginAt: new Date().toISOString() }
      : u
  );
  await writeTabDirect(config.spreadsheetId, accessToken, 'users', objectsToMatrix(updatedUsers));
  db.users = updatedUsers;

  return { db, currentUser: matchedUser, isFirstAdmin: false, resolvedTitle: title };
}

export async function reloadDatabase(
  config: ConnectionConfig,
  accessToken: string
): Promise<GLDatabase> {
  if (config.mode === 'appscript' && config.appsScriptUrl) {
    const res = await callAppsScript(config.appsScriptUrl, accessToken, 'loadAll');
    return normalizeDatabase(res.data || {});
  }
  const { db } = await loadAllDirect(config.spreadsheetId, accessToken);
  return db;
}

export async function persistUpdates(
  config: ConnectionConfig,
  accessToken: string,
  updates: Partial<Record<SheetTabName, unknown[]>>,
  auditEntry?: Omit<AuditLog, 'id' | 'timestamp'>,
  currentAuditLogs?: AuditLog[]
): Promise<GLDatabase | null> {
  if (config.mode === 'appscript' && config.appsScriptUrl) {
    const res = await callAppsScript(config.appsScriptUrl, accessToken, 'saveBatch', {
      updates,
      auditLog: auditEntry,
    });
    return normalizeDatabase(res.data || {});
  }

  const allUpdates: Partial<Record<SheetTabName, unknown[]>> = { ...updates };
  if (auditEntry && currentAuditLogs) {
    const newLog: AuditLog = {
      id: `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      ...auditEntry,
      timestamp: new Date().toISOString(),
    };
    allUpdates.audit_logs = [newLog, ...currentAuditLogs].slice(0, 2000);
  }

  for (const [tab, rows] of Object.entries(allUpdates)) {
    if (!rows) continue;
    await writeTabDirect(
      config.spreadsheetId,
      accessToken,
      tab,
      objectsToMatrix(rows as object[])
    );
  }
  return null;
}

export function flattenJournalTables(entries: JournalEntry[]): {
  journalEntriesRows: Omit<JournalEntry, 'lines'>[];
  journalLinesRows: JournalLine[];
} {
  const journalEntriesRows: Omit<JournalEntry, 'lines'>[] = [];
  const journalLinesRows: JournalLine[] = [];
  for (const e of entries) {
    const { lines, ...header } = e;
    journalEntriesRows.push(header);
    for (const l of lines) {
      journalLinesRows.push(l);
    }
  }
  return { journalEntriesRows, journalLinesRows };
}
