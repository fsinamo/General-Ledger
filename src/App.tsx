import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  BarChart3,
  BookOpen,
  Briefcase,
  Database,
  FileSpreadsheet,
  FileText,
  Layers,
  Lock,
  LogOut,
  Menu,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  Account,
  BudgetItem,
  CashBankTx,
  ConnectionConfig,
  Dimension,
  ExchangeRate,
  FiscalPeriod,
  FixedAsset,
  GLDatabase,
  JournalEntry,
  JournalLine,
  SubledgerEvent,
  TaxCode,
  UserAccount,
} from './types/gl';
import {
  formatAuthError,
  googleSignIn,
  googleSignInWithRedirect,
  initAuth,
  logout,
} from './services/auth';
import {
  AuthAccessError,
  clearConnectionConfig,
  connectAndAuthenticate,
  createGLSpreadsheet,
  flattenJournalTables,
  loadSavedConnectionConfig,
  persistUpdates,
  reloadDatabase,
  saveConnectionConfig,
  SheetTabName,
} from './services/sheetsBackend';
import {
  canPerformAction,
  computeTrialBalance,
  findPeriodForDate,
  nextJournalNumber,
  validateJournalBeforePosting,
} from './services/glEngine';
import { generateId, roundMoney } from './utils/format';
import { SignedOutLanding } from './components/SignedOutLanding';
import {
  AccessDeniedScreen,
  DatabaseSetupWizard,
} from './components/DatabaseSetupWizard';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { ConfirmModal } from './components/ConfirmModal';
import { DashboardView } from './components/DashboardView';
import { JournalsView } from './components/JournalsView';
import { MasterDataView } from './components/MasterDataView';
import { SubledgerView } from './components/SubledgerView';
import { LedgerView } from './components/LedgerView';
import { OperationsView } from './components/OperationsView';
import { ClosingView } from './components/ClosingView';
import { ReportsView } from './components/ReportsView';
import { AdminAuditView } from './components/AdminAuditView';

type NavKey =
  | 'dashboard'
  | 'journals'
  | 'subledger'
  | 'ledger'
  | 'master'
  | 'operations'
  | 'closing'
  | 'reports'
  | 'admin';

const NAV_ITEMS: { key: NavKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'dashboard', label: 'Dashboard Utama', icon: FileSpreadsheet },
  { key: 'journals', label: 'Jurnal & Posting', icon: FileText },
  { key: 'subledger', label: 'Integrasi Subledger', icon: Layers },
  { key: 'ledger', label: 'Buku Besar & Neraca Saldo', icon: BookOpen },
  { key: 'master', label: 'Master Data (COA)', icon: Database },
  { key: 'operations', label: 'Kas, Aset & Anggaran', icon: Briefcase },
  { key: 'closing', label: 'Tutup Buku', icon: Lock },
  { key: 'reports', label: 'Laporan Keuangan', icon: BarChart3 },
  { key: 'admin', label: 'Akses, Audit & Apps Script', icon: ShieldCheck },
];

interface PendingConfirm {
  title: string;
  description: string;
  details?: string[];
  confirmLabel: string;
  variant: 'primary' | 'danger';
  onConfirm: () => Promise<void>;
}

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [canRedirectFallback, setCanRedirectFallback] = useState(false);

  const [connection, setConnection] = useState<ConnectionConfig | null>(() =>
    loadSavedConnectionConfig()
  );
  const [db, setDb] = useState<GLDatabase | null>(null);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [connectingDb, setConnectingDb] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [accessDeniedMsg, setAccessDeniedMsg] = useState<string | null>(null);
  const [firstAdminBanner, setFirstAdminBanner] = useState(false);

  const [activeNav, setActiveNav] = useState<NavKey>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), type === 'err' ? 9000 : 4500);
  };

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      (notice) => {
        setUser(null);
        setToken(null);
        setDb(null);
        setCurrentUser(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
        if (notice) setAuthNotice(notice);
      }
    );
    return unsubscribe;
  }, []);

  const authenticateWithBackend = async (
    cfg: ConnectionConfig,
    accessToken: string,
    email: string,
    name: string
  ) => {
    setConnectingDb(true);
    setSetupError(null);
    setAccessDeniedMsg(null);
    try {
      const res = await connectAndAuthenticate(cfg, accessToken, email, name);
      const updatedCfg = { ...cfg, spreadsheetTitle: res.resolvedTitle };
      saveConnectionConfig(updatedCfg);
      setConnection(updatedCfg);
      setDb(res.db);
      setCurrentUser(res.currentUser);
      if (res.isFirstAdmin) {
        setFirstAdminBanner(true);
      }
      try {
        localStorage.setItem(`neraca_gl_cache_${updatedCfg.spreadsheetId}`, JSON.stringify(res.db));
      } catch {
        // Ignore cache quota error
      }
    } catch (err) {
      if (err instanceof AuthAccessError) {
        if (err.code === 'FORBIDDEN_UNREGISTERED') {
          setAccessDeniedMsg(err.message);
        } else if (err.code === 'UNAUTHORIZED') {
          setNeedsAuth(true);
          setToken(null);
          setAuthNotice(err.message);
        }
      } else {
        // Offline cache fallback if network unavailable
        const cachedRaw = cfg.spreadsheetId
          ? localStorage.getItem(`neraca_gl_cache_${cfg.spreadsheetId}`)
          : null;
        if (!navigator.onLine && cachedRaw) {
          const cachedDb = JSON.parse(cachedRaw) as GLDatabase;
          const cachedUser = cachedDb.users.find(
            (u) => u.email.toLowerCase() === email.toLowerCase() && u.status === 'Aktif'
          );
          if (cachedUser) {
            setDb(cachedDb);
            setCurrentUser(cachedUser);
            return;
          }
        }
        setSetupError(err instanceof Error ? err.message : 'Gagal terhubung ke Google Sheets / Apps Script.');
      }
    } finally {
      setConnectingDb(false);
    }
  };

  useEffect(() => {
    if (!needsAuth && user?.email && token && connection && !db && !accessDeniedMsg && !connectingDb) {
      authenticateWithBackend(connection, token, user.email, user.displayName || user.email);
    }
  }, [needsAuth, user, token, connection]);

  const handleLogin = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    setCanRedirectFallback(false);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setToken(result.accessToken);
        setNeedsAuth(false);
      }
    } catch (err) {
      const formatted = formatAuthError(err);
      setAuthNotice(formatted.message);
      setCanRedirectFallback(formatted.canUseRedirect);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleLoginRedirect = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      await googleSignInWithRedirect();
    } catch (err) {
      setAuthNotice(formatAuthError(err).message);
      setIsSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setDb(null);
    setCurrentUser(null);
    setAccessDeniedMsg(null);
    setNeedsAuth(true);
  };

  const handleCreateNewSheet = async (title: string) => {
    if (!token || !user?.email) return;
    setConnectingDb(true);
    setSetupError(null);
    try {
      const created = await createGLSpreadsheet(
        token,
        title,
        user.email,
        user.displayName || user.email.split('@')[0]
      );
      const cfg: ConnectionConfig = {
        spreadsheetId: created.spreadsheetId,
        spreadsheetTitle: created.spreadsheetTitle,
        appsScriptUrl: '',
        mode: 'sheets_api',
      };
      saveConnectionConfig(cfg);
      setConnection(cfg);
      setDb(created.db);
      setCurrentUser(created.currentUser);
      setFirstAdminBanner(true);
      showToast('ok', 'Database Google Sheet berhasil dibuat dan Anda terdaftar sebagai Administrator.');
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : 'Gagal membuat Google Spreadsheet.');
    } finally {
      setConnectingDb(false);
    }
  };

  const handleConnectExisting = async (cfg: ConnectionConfig) => {
    if (!token || !user?.email) return;
    await authenticateWithBackend(cfg, token, user.email, user.displayName || user.email);
  };

  const commitTables = async (
    nextDb: GLDatabase,
    tabUpdates: Partial<Record<SheetTabName, unknown[]>>,
    auditAction: string,
    entity: string,
    entityId: string,
    before: string,
    after: string
  ) => {
    if (!connection || !token || !currentUser) return;
    setSyncing(true);
    try {
      const auditMeta = {
        userId: currentUser.email,
        userEmail: currentUser.email,
        userRole: currentUser.role,
        action: auditAction,
        entity,
        entityId,
        before,
        after,
      };
      const serverDb = await persistUpdates(
        connection,
        token,
        tabUpdates,
        auditMeta,
        nextDb.auditLogs
      );

      const finalDb: GLDatabase = serverDb || {
        ...nextDb,
        auditLogs: [
          {
            id: generateId('AUD'),
            ...auditMeta,
            timestamp: new Date().toISOString(),
          },
          ...nextDb.auditLogs,
        ],
      };
      setDb(finalDb);
      try {
        localStorage.setItem(`neraca_gl_cache_${connection.spreadsheetId}`, JSON.stringify(finalDb));
      } catch {
        // Ignore
      }
    } catch (err) {
      if (err instanceof AuthAccessError && err.code === 'UNAUTHORIZED') {
        setNeedsAuth(true);
        setAuthNotice(err.message);
      } else {
        showToast('err', err instanceof Error ? err.message : 'Gagal menyimpan ke Google Sheets.');
      }
      throw err;
    } finally {
      setSyncing(false);
    }
  };

  const handleManualRefresh = async () => {
    if (!connection || !token) return;
    setSyncing(true);
    try {
      const fresh = await reloadDatabase(connection, token);
      setDb(fresh);
      showToast('ok', 'Data berhasil disinkronkan dari Google Sheets.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Gagal menyinkronkan data.');
    } finally {
      setSyncing(false);
    }
  };

  // --- Journal Handlers ---
  const handleSaveDraft = async (entry: JournalEntry, isNew: boolean) => {
    if (!db) return;
    const nextEntries = isNew
      ? [entry, ...db.journalEntries]
      : db.journalEntries.map((j) => (j.id === entry.id ? entry : j));
    const { journalEntriesRows, journalLinesRows } = flattenJournalTables(nextEntries);
    await commitTables(
      { ...db, journalEntries: nextEntries },
      { journal_entries: journalEntriesRows, journal_lines: journalLinesRows },
      isNew ? 'CREATE_JOURNAL_DRAFT' : 'UPDATE_JOURNAL_DRAFT',
      'journal_entries',
      entry.number,
      '',
      `${entry.description} (${entry.totalBaseDebit})`
    );
    showToast('ok', `Draft jurnal ${entry.number} tersimpan.`);
  };

  const handleDeleteDraft = (entry: JournalEntry) => {
    if (!db) return;
    setPendingConfirm({
      title: `Hapus Draft Jurnal ${entry.number}?`,
      description: 'Draft jurnal ini akan dihapus permanen dari Google Sheets.',
      details: [`Deskripsi: ${entry.description}`, `Total: Rp ${entry.totalBaseDebit.toLocaleString('id-ID')}`],
      confirmLabel: 'Hapus Draft',
      variant: 'danger',
      onConfirm: async () => {
        const nextEntries = db.journalEntries.filter((j) => j.id !== entry.id);
        const { journalEntriesRows, journalLinesRows } = flattenJournalTables(nextEntries);
        await commitTables(
          { ...db, journalEntries: nextEntries },
          { journal_entries: journalEntriesRows, journal_lines: journalLinesRows },
          'DELETE_JOURNAL_DRAFT',
          'journal_entries',
          entry.number,
          JSON.stringify(entry),
          'DELETED'
        );
        showToast('ok', `Draft ${entry.number} dihapus.`);
      },
    });
  };

  const handleJournalAction = (
    entry: JournalEntry,
    action: 'submit' | 'approve' | 'reject' | 'post' | 'reverse'
  ) => {
    if (!db || !currentUser) return;

    if (action === 'submit') {
      const updated: JournalEntry = {
        ...entry,
        status: 'Diajukan',
        submittedBy: currentUser.email,
        submittedAt: new Date().toISOString(),
        rejectedReason: undefined,
      };
      const nextEntries = db.journalEntries.map((j) => (j.id === entry.id ? updated : j));
      const { journalEntriesRows, journalLinesRows } = flattenJournalTables(nextEntries);
      commitTables(
        { ...db, journalEntries: nextEntries },
        { journal_entries: journalEntriesRows, journal_lines: journalLinesRows },
        'SUBMIT_JOURNAL',
        'journal_entries',
        entry.number,
        entry.status,
        'Diajukan'
      ).then(() => showToast('ok', `Jurnal ${entry.number} diajukan untuk persetujuan.`));
      return;
    }

    if (action === 'reject') {
      setPendingConfirm({
        title: `Tolak Jurnal ${entry.number}?`,
        description: 'Jurnal akan dikembalikan ke status Draft untuk diperbaiki oleh pembuatnya.',
        confirmLabel: 'Tolak ke Draft',
        variant: 'danger',
        onConfirm: async () => {
          const updated: JournalEntry = {
            ...entry,
            status: 'Ditolak',
            rejectedReason: `Ditolak oleh ${currentUser.email}`,
          };
          const nextEntries = db.journalEntries.map((j) => (j.id === entry.id ? updated : j));
          const { journalEntriesRows, journalLinesRows } = flattenJournalTables(nextEntries);
          await commitTables(
            { ...db, journalEntries: nextEntries },
            { journal_entries: journalEntriesRows, journal_lines: journalLinesRows },
            'REJECT_JOURNAL',
            'journal_entries',
            entry.number,
            entry.status,
            'Ditolak'
          );
          showToast('ok', `Jurnal ${entry.number} dikembalikan ke Draft.`);
        },
      });
      return;
    }

    if (action === 'approve') {
      const check = validateJournalBeforePosting(entry, db, currentUser.email, {
        allowControlAccounts: entry.type !== 'Umum',
      });
      if (!check.valid) {
        showToast('err', check.errors[0]);
        return;
      }
      setPendingConfirm({
        title: `Setujui Jurnal ${entry.number}?`,
        description: 'Jurnal yang disetujui siap diposting ke Buku Besar.',
        details: [`Pembuat: ${entry.createdBy}`, `Penyetuju: ${currentUser.email}`],
        confirmLabel: 'Setujui Jurnal',
        variant: 'primary',
        onConfirm: async () => {
          const updated: JournalEntry = {
            ...entry,
            status: 'Disetujui',
            approvedBy: currentUser.email,
            approvedAt: new Date().toISOString(),
          };
          const nextEntries = db.journalEntries.map((j) => (j.id === entry.id ? updated : j));
          const { journalEntriesRows, journalLinesRows } = flattenJournalTables(nextEntries);
          await commitTables(
            { ...db, journalEntries: nextEntries },
            { journal_entries: journalEntriesRows, journal_lines: journalLinesRows },
            'APPROVE_JOURNAL',
            'journal_entries',
            entry.number,
            entry.status,
            'Disetujui'
          );
          showToast('ok', `Jurnal ${entry.number} disetujui.`);
        },
      });
      return;
    }

    if (action === 'post') {
      const check = validateJournalBeforePosting(entry, db, undefined, {
        allowControlAccounts: entry.type !== 'Umum',
      });
      if (!check.valid) {
        showToast('err', check.errors[0]);
        return;
      }
      setPendingConfirm({
        title: `Posting Permanen Jurnal ${entry.number}?`,
        description:
          'Jurnal yang sudah diposting tidak dapat diubah atau dihapus. Koreksi di kemudian hari hanya bisa dilakukan melalui Jurnal Balik.',
        details: [
          `Periode: ${entry.periodId}`,
          `Total Debit = Kredit: Rp ${entry.totalBaseDebit.toLocaleString('id-ID')}`,
        ],
        confirmLabel: 'Posting ke Buku Besar',
        variant: 'primary',
        onConfirm: async () => {
          const updated: JournalEntry = {
            ...entry,
            status: 'Diposting',
            postedBy: currentUser.email,
            postedAt: new Date().toISOString(),
          };
          const nextEntries = db.journalEntries.map((j) => (j.id === entry.id ? updated : j));
          const { journalEntriesRows, journalLinesRows } = flattenJournalTables(nextEntries);
          await commitTables(
            { ...db, journalEntries: nextEntries },
            { journal_entries: journalEntriesRows, journal_lines: journalLinesRows },
            'POST_JOURNAL',
            'journal_entries',
            entry.number,
            entry.status,
            'Diposting'
          );
          showToast('ok', `Jurnal ${entry.number} berhasil diposting.`);
        },
      });
      return;
    }

    if (action === 'reverse') {
      const today = new Date().toISOString().slice(0, 10);
      const revPeriod = findPeriodForDate(db.fiscalPeriods, today);
      if (!revPeriod || revPeriod.status !== 'Terbuka') {
        showToast('err', 'Tidak ada periode Terbuka untuk tanggal hari ini guna membuat jurnal balik.');
        return;
      }
      const revNumber = nextJournalNumber(db, 'Pembalik', today);
      setPendingConfirm({
        title: `Buat Jurnal Balik untuk ${entry.number}?`,
        description: `Sistem akan membuat dan memposting jurnal pembalik (${revNumber}) dengan posisi debit & kredit terbalik.`,
        confirmLabel: 'Buat & Posting Jurnal Balik',
        variant: 'danger',
        onConfirm: async () => {
          const revId = generateId('JRN');
          const revLines: JournalLine[] = entry.lines.map((l, idx) => ({
            ...l,
            id: generateId('LN'),
            entryId: revId,
            lineNo: idx + 1,
            debit: l.credit,
            credit: l.debit,
            baseDebit: l.baseCredit,
            baseCredit: l.baseDebit,
            description: `Pembalik ${entry.number}: ${l.description}`,
          }));
          const revEntry: JournalEntry = {
            id: revId,
            number: revNumber,
            date: today,
            periodId: revPeriod.id,
            type: 'Pembalik',
            status: 'Diposting',
            description: `Jurnal Balik atas ${entry.number} — ${entry.description}`,
            sourceType: 'REVERSAL',
            sourceId: entry.number,
            reversalOf: entry.number,
            createdBy: currentUser.email,
            createdAt: new Date().toISOString(),
            approvedBy: currentUser.email,
            approvedAt: new Date().toISOString(),
            postedBy: currentUser.email,
            postedAt: new Date().toISOString(),
            totalBaseDebit: entry.totalBaseCredit,
            totalBaseCredit: entry.totalBaseDebit,
            lines: revLines,
          };
          const nextEntries = [
            revEntry,
            ...db.journalEntries.map((j) =>
              j.id === entry.id ? { ...j, reversedBy: revNumber } : j
            ),
          ];
          const { journalEntriesRows, journalLinesRows } = flattenJournalTables(nextEntries);
          await commitTables(
            { ...db, journalEntries: nextEntries },
            { journal_entries: journalEntriesRows, journal_lines: journalLinesRows },
            'REVERSE_JOURNAL',
            'journal_entries',
            revNumber,
            entry.number,
            `Dibalik dengan ${revNumber}`
          );
          showToast('ok', `Jurnal balik ${revNumber} berhasil diposting.`);
        },
      });
    }
  };

  // --- Subledger Handler ---
  const processSubledgerEvent = async (input: {
    eventType: string;
    eventDate: string;
    sourceId: string;
    description: string;
    amount: number;
    includePPN: boolean;
    cabang: string;
    departemen: string;
    existingEventId?: string;
    prevRetries?: number;
  }) => {
    if (!db || !currentUser) return;
    const idempotencyKey = `${input.eventType}::${input.sourceId.trim().toLowerCase()}`;
    const alreadyPosted = db.subledgerEvents.find(
      (e) => e.idempotencyKey === idempotencyKey && e.status === 'Berhasil Diposting'
    );
    if (alreadyPosted) {
      throw new Error(`Transaksi idempoten ditolak: ${input.sourceId} sudah diposting (${alreadyPosted.journalNumber}).`);
    }

    const rule = db.postingRules.find((r) => r.eventType === input.eventType);
    if (!rule) throw new Error(`Aturan pemetaan untuk "${input.eventType}" tidak ditemukan.`);

    const ppnRate = db.taxCodes.find((t) => t.code === 'PPN-OUT')?.ratePercent ?? 11;
    const taxAmount = input.includePPN && rule.taxAccountCode ? roundMoney((input.amount * ppnRate) / 100) : 0;

    const entryId = generateId('JRN');
    const jNumber = nextJournalNumber(db, 'Otomatis', input.eventDate);
    const period = findPeriodForDate(db.fiscalPeriods, input.eventDate);

    const accName = (code: string) => db.accounts.find((a) => a.code === code)?.name || code;
    const accId = (code: string) => db.accounts.find((a) => a.code === code)?.id || '';

    const lines: JournalLine[] = [];
    // Handle debit/credit structure depending on whether tax is on Debit (Faktur pembelian) or Credit (Faktur penjualan)
    if (input.eventType === 'Faktur pembelian') {
      lines.push({
        id: generateId('LN'),
        entryId,
        lineNo: 1,
        accountId: accId(rule.debitAccountCode),
        accountCode: rule.debitAccountCode,
        accountName: accName(rule.debitAccountCode),
        description: input.description,
        debit: input.amount,
        credit: 0,
        currency: 'IDR',
        rate: 1,
        baseDebit: input.amount,
        baseCredit: 0,
        dimensions: { cabang: input.cabang, departemen: input.departemen },
      });
      if (taxAmount > 0 && rule.taxAccountCode) {
        lines.push({
          id: generateId('LN'),
          entryId,
          lineNo: 2,
          accountId: accId(rule.taxAccountCode),
          accountCode: rule.taxAccountCode,
          accountName: accName(rule.taxAccountCode),
          description: `PPN Masukan ${input.sourceId}`,
          debit: taxAmount,
          credit: 0,
          currency: 'IDR',
          rate: 1,
          baseDebit: taxAmount,
          baseCredit: 0,
          dimensions: { cabang: input.cabang, departemen: input.departemen },
        });
      }
      lines.push({
        id: generateId('LN'),
        entryId,
        lineNo: lines.length + 1,
        accountId: accId(rule.creditAccountCode),
        accountCode: rule.creditAccountCode,
        accountName: accName(rule.creditAccountCode),
        description: input.description,
        debit: 0,
        credit: roundMoney(input.amount + taxAmount),
        currency: 'IDR',
        rate: 1,
        baseDebit: 0,
        baseCredit: roundMoney(input.amount + taxAmount),
        dimensions: { cabang: input.cabang, departemen: input.departemen },
      });
    } else if (input.eventType === 'Faktur penjualan') {
      lines.push({
        id: generateId('LN'),
        entryId,
        lineNo: 1,
        accountId: accId(rule.debitAccountCode),
        accountCode: rule.debitAccountCode,
        accountName: accName(rule.debitAccountCode),
        description: input.description,
        debit: roundMoney(input.amount + taxAmount),
        credit: 0,
        currency: 'IDR',
        rate: 1,
        baseDebit: roundMoney(input.amount + taxAmount),
        baseCredit: 0,
        dimensions: { cabang: input.cabang, departemen: input.departemen },
      });
      lines.push({
        id: generateId('LN'),
        entryId,
        lineNo: 2,
        accountId: accId(rule.creditAccountCode),
        accountCode: rule.creditAccountCode,
        accountName: accName(rule.creditAccountCode),
        description: input.description,
        debit: 0,
        credit: input.amount,
        currency: 'IDR',
        rate: 1,
        baseDebit: 0,
        baseCredit: input.amount,
        dimensions: { cabang: input.cabang, departemen: input.departemen },
      });
      if (taxAmount > 0 && rule.taxAccountCode) {
        lines.push({
          id: generateId('LN'),
          entryId,
          lineNo: 3,
          accountId: accId(rule.taxAccountCode),
          accountCode: rule.taxAccountCode,
          accountName: accName(rule.taxAccountCode),
          description: `PPN Keluaran ${input.sourceId}`,
          debit: 0,
          credit: taxAmount,
          currency: 'IDR',
          rate: 1,
          baseDebit: 0,
          baseCredit: taxAmount,
          dimensions: { cabang: input.cabang, departemen: input.departemen },
        });
      }
    } else {
      lines.push(
        {
          id: generateId('LN'),
          entryId,
          lineNo: 1,
          accountId: accId(rule.debitAccountCode),
          accountCode: rule.debitAccountCode,
          accountName: accName(rule.debitAccountCode),
          description: input.description,
          debit: input.amount,
          credit: 0,
          currency: 'IDR',
          rate: 1,
          baseDebit: input.amount,
          baseCredit: 0,
          dimensions: { cabang: input.cabang, departemen: input.departemen },
        },
        {
          id: generateId('LN'),
          entryId,
          lineNo: 2,
          accountId: accId(rule.creditAccountCode),
          accountCode: rule.creditAccountCode,
          accountName: accName(rule.creditAccountCode),
          description: input.description,
          debit: 0,
          credit: input.amount,
          currency: 'IDR',
          rate: 1,
          baseDebit: 0,
          baseCredit: input.amount,
          dimensions: { cabang: input.cabang, departemen: input.departemen },
        }
      );
    }

    const totalVal = roundMoney(input.amount + taxAmount);
    const candidateEntry: JournalEntry = {
      id: entryId,
      number: jNumber,
      date: input.eventDate,
      periodId: period?.id || `PER-${input.eventDate.slice(0, 7)}`,
      type: 'Otomatis',
      status: 'Diposting',
      description: input.description,
      sourceType: input.eventType,
      sourceId: input.sourceId,
      createdBy: currentUser.email,
      createdAt: new Date().toISOString(),
      approvedBy: 'AUTO_POSTING_ENGINE',
      approvedAt: new Date().toISOString(),
      postedBy: 'AUTO_POSTING_ENGINE',
      postedAt: new Date().toISOString(),
      totalBaseDebit: totalVal,
      totalBaseCredit: totalVal,
      lines,
    };

    const validation = validateJournalBeforePosting(candidateEntry, db, undefined, {
      allowControlAccounts: true,
    });

    const evRecord: SubledgerEvent = {
      id: input.existingEventId || generateId('EV'),
      idempotencyKey,
      eventType: input.eventType,
      eventDate: input.eventDate,
      sourceId: input.sourceId,
      description: input.description,
      amount: input.amount,
      taxAmount,
      cabang: input.cabang,
      departemen: input.departemen,
      status: validation.valid ? 'Berhasil Diposting' : 'Gagal Posting',
      journalEntryId: validation.valid ? entryId : undefined,
      journalNumber: validation.valid ? jNumber : undefined,
      errorMessage: validation.valid ? undefined : validation.errors[0],
      retryCount: input.prevRetries ? input.prevRetries + 1 : 0,
      createdBy: currentUser.email,
      createdAt: new Date().toISOString(),
    };

    const nextEvents = input.existingEventId
      ? db.subledgerEvents.map((e) => (e.id === input.existingEventId ? evRecord : e))
      : [evRecord, ...db.subledgerEvents];

    const nextEntries = validation.valid ? [candidateEntry, ...db.journalEntries] : db.journalEntries;
    const { journalEntriesRows, journalLinesRows } = flattenJournalTables(nextEntries);

    await commitTables(
      { ...db, journalEntries: nextEntries, subledgerEvents: nextEvents },
      {
        subledger_events: nextEvents,
        journal_entries: journalEntriesRows,
        journal_lines: journalLinesRows,
      },
      validation.valid ? 'SUBLEDGER_AUTO_POST' : 'SUBLEDGER_POST_FAILED',
      'subledger_events',
      evRecord.id,
      '',
      validation.valid ? `${jNumber} (${totalVal})` : validation.errors[0]
    );

    if (validation.valid) {
      showToast('ok', `Jurnal otomatis ${jNumber} berhasil diposting.`);
    } else {
      showToast('err', `Masuk daftar gagal posting: ${validation.errors[0]}`);
    }
  };

  // --- Master Data Handlers ---
  const handleSaveAccount = async (acc: Account, isNew: boolean) => {
    if (!db) return;
    const nextAccounts = isNew
      ? [...db.accounts, acc]
      : db.accounts.map((a) => (a.id === acc.id ? acc : a));
    await commitTables(
      { ...db, accounts: nextAccounts },
      { accounts: nextAccounts },
      isNew ? 'ADD_COA_ACCOUNT' : 'UPDATE_COA_ACCOUNT',
      'accounts',
      acc.code,
      '',
      `${acc.code} ${acc.name}`
    );
    showToast('ok', `Akun ${acc.code} disimpan.`);
  };

  const handleSaveDimension = async (dim: Dimension) => {
    if (!db) return;
    const next = [...db.dimensions, dim];
    await commitTables({ ...db, dimensions: next }, { dimensions: next }, 'ADD_DIMENSION', 'dimensions', dim.code, '', dim.name);
    showToast('ok', `Dimensi ${dim.code} ditambahkan.`);
  };

  const handleSaveRate = async (rate: ExchangeRate) => {
    if (!db) return;
    const next = [rate, ...db.exchangeRates];
    await commitTables({ ...db, exchangeRates: next }, { exchange_rates: next }, 'ADD_EXCHANGE_RATE', 'exchange_rates', rate.currency, '', String(rate.rate));
    showToast('ok', `Kurs ${rate.currency} disimpan.`);
  };

  const handleSaveTaxCode = async (tax: TaxCode) => {
    if (!db) return;
    const next = [...db.taxCodes, tax];
    await commitTables({ ...db, taxCodes: next }, { tax_codes: next }, 'ADD_TAX_CODE', 'tax_codes', tax.code, '', `${tax.ratePercent}%`);
    showToast('ok', `Kode pajak ${tax.code} ditambahkan.`);
  };

  // --- Operations Handlers ---
  const handleAddCashBankTx = async (tx: CashBankTx) => {
    if (!db || !currentUser) return;
    const period = findPeriodForDate(db.fiscalPeriods, tx.date);
    if (!period || period.status !== 'Terbuka') {
      showToast('err', `Periode untuk tanggal ${tx.date} tidak berstatus Terbuka.`);
      return;
    }
    const entryId = generateId('JRN');
    const jNumber = nextJournalNumber(db, 'Umum', tx.date);
    const isIn = tx.txType === 'Kas Masuk';
    const debitCode = isIn ? tx.bankAccountCode : tx.counterAccountCode;
    const creditCode = isIn ? tx.counterAccountCode : tx.bankAccountCode;
    const accName = (c: string) => db.accounts.find((a) => a.code === c)?.name || c;

    const entry: JournalEntry = {
      id: entryId,
      number: jNumber,
      date: tx.date,
      periodId: period.id,
      type: 'Umum',
      status: 'Diposting',
      description: tx.description,
      sourceType: tx.txType,
      sourceId: tx.reference,
      createdBy: currentUser.email,
      createdAt: new Date().toISOString(),
      approvedBy: currentUser.email,
      postedBy: currentUser.email,
      postedAt: new Date().toISOString(),
      totalBaseDebit: tx.amount,
      totalBaseCredit: tx.amount,
      lines: [
        {
          id: generateId('LN'),
          entryId,
          lineNo: 1,
          accountId: '',
          accountCode: debitCode,
          accountName: accName(debitCode),
          description: tx.description,
          debit: tx.amount,
          credit: 0,
          currency: 'IDR',
          rate: 1,
          baseDebit: tx.amount,
          baseCredit: 0,
          dimensions: { cabang: 'JKT', departemen: 'FIN' },
        },
        {
          id: generateId('LN'),
          entryId,
          lineNo: 2,
          accountId: '',
          accountCode: creditCode,
          accountName: accName(creditCode),
          description: tx.description,
          debit: 0,
          credit: tx.amount,
          currency: 'IDR',
          rate: 1,
          baseDebit: 0,
          baseCredit: tx.amount,
          dimensions: { cabang: 'JKT', departemen: 'FIN' },
        },
      ],
    };

    const nextTx = { ...tx, journalEntryId: entryId };
    const nextCash = [nextTx, ...db.cashBankTxs];
    const nextEntries = [entry, ...db.journalEntries];
    const { journalEntriesRows, journalLinesRows } = flattenJournalTables(nextEntries);
    await commitTables(
      { ...db, cashBankTxs: nextCash, journalEntries: nextEntries },
      { cash_bank_txs: nextCash, journal_entries: journalEntriesRows, journal_lines: journalLinesRows },
      'CASH_BANK_TX',
      'cash_bank_txs',
      tx.reference,
      '',
      `${jNumber} (${tx.amount})`
    );
    showToast('ok', `Transaksi kas/bank & jurnal ${jNumber} tersimpan.`);
  };

  const handleToggleReconcile = async (txId: string) => {
    if (!db) return;
    const nextCash = db.cashBankTxs.map((t) => (t.id === txId ? { ...t, reconciled: !t.reconciled } : t));
    await commitTables({ ...db, cashBankTxs: nextCash }, { cash_bank_txs: nextCash }, 'RECONCILE_BANK_TX', 'cash_bank_txs', txId, '', 'Toggled');
  };

  const handleAddFixedAsset = async (asset: FixedAsset) => {
    if (!db) return;
    const next = [...db.fixedAssets, asset];
    await commitTables({ ...db, fixedAssets: next }, { fixed_assets: next }, 'ADD_FIXED_ASSET', 'fixed_assets', asset.assetCode, '', asset.name);
    showToast('ok', `Aset ${asset.assetCode} ditambahkan.`);
  };

  const handleRunMonthlyDepreciation = async (date: string) => {
    if (!db || !currentUser) return;
    const activeAssets = db.fixedAssets.filter((a) => a.status === 'Aktif' && a.accumulatedDepr < a.acquisitionCost);
    if (activeAssets.length === 0) {
      showToast('err', 'Tidak ada aset aktif yang perlu disusutkan.');
      return;
    }
    const totalDepr = activeAssets.reduce(
      (acc, a) => roundMoney(acc + roundMoney(a.acquisitionCost / a.usefulLifeMonths)),
      0
    );
    await processSubledgerEvent({
      eventType: 'Penyusutan',
      eventDate: date,
      sourceId: `DEPR-${date.slice(0, 7)}`,
      description: `Penyusutan bulanan ${activeAssets.length} aset tetap`,
      amount: totalDepr,
      includePPN: false,
      cabang: 'JKT',
      departemen: 'FIN',
    });
    const nextAssets = db.fixedAssets.map((a) => {
      if (a.status !== 'Aktif') return a;
      const monthly = roundMoney(a.acquisitionCost / a.usefulLifeMonths);
      return { ...a, accumulatedDepr: Math.min(a.acquisitionCost, roundMoney(a.accumulatedDepr + monthly)) };
    });
    await commitTables({ ...db, fixedAssets: nextAssets }, { fixed_assets: nextAssets }, 'RUN_DEPRECIATION', 'fixed_assets', date.slice(0, 7), '', String(totalDepr));
  };

  const handleAddBudget = async (item: BudgetItem) => {
    if (!db) return;
    const next = [...db.budgets, item];
    await commitTables({ ...db, budgets: next }, { budgets: next }, 'SET_BUDGET', 'budgets', item.accountCode, '', String(item.amount));
    showToast('ok', 'Anggaran disimpan.');
  };

  // --- Closing Handlers ---
  const handleChangePeriodStatus = (
    period: FiscalPeriod,
    newStatus: FiscalPeriod['status'],
    reason?: string
  ) => {
    if (!db || !currentUser) return;
    setPendingConfirm({
      title: `Ubah Status Periode ${period.label} ke "${newStatus}"?`,
      description:
        newStatus === 'Terkunci'
          ? 'Periode yang dikunci tidak dapat menerima posting jurnal apa pun kecuali dibuka kembali oleh Manajer Keuangan.'
          : `Status periode akan diperbarui di Google Sheets.`,
      details: reason ? [`Alasan tercatat: ${reason}`] : undefined,
      confirmLabel: `Tetapkan ${newStatus}`,
      variant: newStatus === 'Terkunci' ? 'danger' : 'primary',
      onConfirm: async () => {
        const nextPeriods = db.fiscalPeriods.map((p) =>
          p.id === period.id
            ? {
                ...p,
                status: newStatus,
                closedAt: newStatus === 'Terkunci' ? new Date().toISOString() : p.closedAt,
                closedBy: newStatus === 'Terkunci' ? currentUser.email : p.closedBy,
                reopenReason: reason || p.reopenReason,
              }
            : p
        );
        await commitTables(
          { ...db, fiscalPeriods: nextPeriods },
          { fiscal_periods: nextPeriods },
          'CHANGE_PERIOD_STATUS',
          'fiscal_periods',
          period.id,
          period.status,
          `${newStatus}${reason ? ` (${reason})` : ''}`
        );
        showToast('ok', `Periode ${period.label} kini berstatus ${newStatus}.`);
      },
    });
  };

  const handleRunYearEndClosing = (year: number) => {
    if (!db || !currentUser) return;
    const decPeriod = db.fiscalPeriods.find((p) => p.year === year && p.month === 12);
    if (!decPeriod || decPeriod.status !== 'Terbuka') {
      showToast('err', `Periode Desember ${year} harus berstatus Terbuka untuk membuat jurnal penutup akhir tahun.`);
      return;
    }

    const tb = computeTrialBalance(db, { dateFrom: `${year}-01-01`, dateTo: `${year}-12-31` });
    const tempRows = tb.filter((r) =>
      ['4', '5', '6', '7', '8'].some((p) => r.account.code.startsWith(p)) && r.netBalance !== 0
    );
    if (tempRows.length === 0) {
      showToast('err', `Tidak ada saldo pendapatan/beban pada tahun ${year} untuk ditutup.`);
      return;
    }

    setPendingConfirm({
      title: `Jalankan Tutup Tahun Buku ${year}?`,
      description:
        'Saldo seluruh akun pendapatan (4xxx, 7xxx) dan beban (5xxx, 6xxx, 8xxx) akan dinolkan dan dipindahkan ke akun Laba Ditahan (3201).',
      confirmLabel: 'Buat & Posting Jurnal Penutup',
      variant: 'danger',
      onConfirm: async () => {
        const entryId = generateId('JRN');
        const jNumber = nextJournalNumber(db, 'Penutup', `${year}-12-31`);
        const lines: JournalLine[] = [];
        let netProfit = 0;

        tempRows.forEach((r, idx) => {
          const isRev = r.account.normalBalance === 'Kredit';
          const d = isRev ? r.netBalance : 0;
          const c = isRev ? 0 : r.netBalance;
          netProfit = roundMoney(netProfit + (isRev ? r.netBalance : -r.netBalance));
          lines.push({
            id: generateId('LN'),
            entryId,
            lineNo: idx + 1,
            accountId: r.account.id,
            accountCode: r.account.code,
            accountName: r.account.name,
            description: `Tutup buku ${year}`,
            debit: d,
            credit: c,
            currency: 'IDR',
            rate: 1,
            baseDebit: d,
            baseCredit: c,
            dimensions: { cabang: 'JKT', departemen: 'FIN' },
          });
        });

        lines.push({
          id: generateId('LN'),
          entryId,
          lineNo: lines.length + 1,
          accountId: 'ACC-3201',
          accountCode: '3201',
          accountName: 'Laba Ditahan',
          description: `Pemindahan laba bersih tahun ${year}`,
          debit: netProfit < 0 ? Math.abs(netProfit) : 0,
          credit: netProfit >= 0 ? netProfit : 0,
          currency: 'IDR',
          rate: 1,
          baseDebit: netProfit < 0 ? Math.abs(netProfit) : 0,
          baseCredit: netProfit >= 0 ? netProfit : 0,
          dimensions: { cabang: 'JKT', departemen: 'FIN' },
        });

        const totalD = lines.reduce((a, l) => roundMoney(a + l.baseDebit), 0);
        const closingEntry: JournalEntry = {
          id: entryId,
          number: jNumber,
          date: `${year}-12-31`,
          periodId: decPeriod.id,
          type: 'Penutup',
          status: 'Diposting',
          description: `Jurnal Penutup Akhir Tahun ${year}`,
          sourceType: 'YEAR_END_CLOSE',
          sourceId: `CLOSE-${year}`,
          createdBy: currentUser.email,
          createdAt: new Date().toISOString(),
          approvedBy: currentUser.email,
          postedBy: currentUser.email,
          postedAt: new Date().toISOString(),
          totalBaseDebit: totalD,
          totalBaseCredit: totalD,
          lines,
        };

        const nextEntries = [closingEntry, ...db.journalEntries];
        const { journalEntriesRows, journalLinesRows } = flattenJournalTables(nextEntries);
        await commitTables(
          { ...db, journalEntries: nextEntries },
          { journal_entries: journalEntriesRows, journal_lines: journalLinesRows },
          'YEAR_END_CLOSING',
          'journal_entries',
          jNumber,
          '',
          `Laba bersih dipindahkan: ${netProfit}`
        );
        showToast('ok', `Jurnal penutup ${jNumber} diposting.`);
      },
    });
  };

  // --- Admin User Handlers ---
  const handleAddUser = (newUser: UserAccount) => {
    if (!db) return;
    if (db.users.some((u) => u.email.toLowerCase() === newUser.email.toLowerCase())) {
      showToast('err', `Email ${newUser.email} sudah terdaftar.`);
      return;
    }
    setPendingConfirm({
      title: `Daftarkan Akun ${newUser.email}?`,
      description: `Pengguna ini akan diizinkan masuk menggunakan akun Google dengan peran ${newUser.role}.`,
      confirmLabel: 'Daftarkan Akun',
      variant: 'primary',
      onConfirm: async () => {
        const nextUsers = [...db.users, newUser];
        await commitTables(
          { ...db, users: nextUsers },
          { users: nextUsers },
          'ADD_REGISTERED_USER',
          'users',
          newUser.email,
          '',
          `${newUser.email} (${newUser.role})`
        );
        showToast('ok', `${newUser.email} berhasil didaftarkan.`);
      },
    });
  };

  const handleUpdateUser = (updatedUser: UserAccount) => {
    if (!db) return;
    setPendingConfirm({
      title: `Perbarui Akses ${updatedUser.email}?`,
      description: `Peran akan diatur menjadi ${updatedUser.role} dengan status ${updatedUser.status}.`,
      confirmLabel: 'Simpan Perubahan',
      variant: 'primary',
      onConfirm: async () => {
        const nextUsers = db.users.map((u) => (u.id === updatedUser.id ? updatedUser : u));
        await commitTables(
          { ...db, users: nextUsers },
          { users: nextUsers },
          'UPDATE_USER_ROLE',
          'users',
          updatedUser.email,
          '',
          `${updatedUser.role} (${updatedUser.status})`
        );
        showToast('ok', `Akses ${updatedUser.email} diperbarui.`);
      },
    });
  };

  const handleUpdateConnection = async (nextConfig: ConnectionConfig) => {
    saveConnectionConfig(nextConfig);
    setConnection(nextConfig);
    showToast('ok', 'Konfigurasi koneksi Google Sheets / Apps Script diperbarui.');
    if (token && user?.email) {
      await authenticateWithBackend(nextConfig, token, user.email, user.displayName || user.email);
    }
  };

  // --- Render Gates ---
  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="h-7 w-7 mx-auto animate-spin rounded-full border-2 border-slate-300 border-t-slate-900" />
          <p className="text-xs font-medium text-slate-600">Memeriksa sesi Google...</p>
        </div>
      </div>
    );
  }

  if (needsAuth || !user) {
    return (
      <>
        <SignedOutLanding
          onSignIn={handleLogin}
          onSignInRedirect={handleLoginRedirect}
          showRedirectOption={canRedirectFallback}
          isSigningIn={isSigningIn}
          notice={authNotice}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (accessDeniedMsg) {
    return (
      <>
        <AccessDeniedScreen
          email={user.email || ''}
          message={accessDeniedMsg}
          onRetry={() => {
            if (connection && token && user.email) {
              authenticateWithBackend(connection, token, user.email, user.displayName || user.email);
            }
          }}
          onResetConnection={() => {
            clearConnectionConfig();
            setConnection(null);
            setAccessDeniedMsg(null);
          }}
          onLogout={handleLogout}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (!connection || !db || !currentUser) {
    return (
      <>
        <DatabaseSetupWizard
          userEmail={user.email || ''}
          userName={user.displayName || user.email || 'Pengguna'}
          initialConfig={connection}
          isBusy={connectingDb}
          errorMsg={setupError}
          onCreateNewSheet={handleCreateNewSheet}
          onConnectExisting={handleConnectExisting}
          onLogout={handleLogout}
        />
        <OfflineIndicator />
      </>
    );
  }

  const activeNavMeta = NAV_ITEMS.find((n) => n.key === activeNav);

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 w-64 border-r border-slate-200 bg-white flex flex-col transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Neraca Ledger
          </span>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded p-1 text-slate-500 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveNav(item.key);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-sky-300' : 'text-slate-500'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-2 text-xs">
          <div className="font-semibold text-slate-900 truncate">{currentUser.name}</div>
          <div className="font-mono text-[11px] text-slate-500 truncate">{currentUser.email}</div>
          <div className="text-[11px] font-medium text-sky-800">{currentUser.role}</div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2 w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white px-4 sm:px-6 py-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="rounded-md border border-slate-200 p-1.5 text-slate-700 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
                <span className="hidden sm:inline font-medium text-slate-500 truncate">
                  {connection.spreadsheetTitle}
                </span>
                <span className="hidden sm:inline text-slate-300">/</span>
                <span className="font-display font-semibold text-slate-900 truncate">
                  {activeNavMeta?.label}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{syncing ? 'Menyinkronkan...' : 'Sinkronkan Sheet'}</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-5">
          {firstAdminBanner && currentUser.role === 'Administrator' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-950">
              <div>
                <strong>Setup Administrator Pertama Berhasil.</strong> Anda otomatis terdaftar sebagai Administrator. Anda dapat mendaftarkan akun Staf Akuntansi, Supervisor, Manajer Keuangan, dan Auditor serta menyalin skrip <code className="font-mono">Code.gs</code> di menu <strong>Akses, Audit & Apps Script</strong>.
              </div>
              <button
                type="button"
                onClick={() => {
                  setFirstAdminBanner(false);
                  setActiveNav('admin');
                }}
                className="rounded-md bg-sky-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-900 whitespace-nowrap cursor-pointer"
              >
                Kelola Pengguna & Apps Script
              </button>
            </div>
          )}

          {toast && (
            <div
              className={`rounded-md border px-4 py-2.5 text-xs font-medium ${
                toast.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              {toast.text}
            </div>
          )}

          {activeNav === 'dashboard' && (
            <DashboardView
              db={db}
              currentUser={currentUser}
              onNavigate={(v) => setActiveNav(v as NavKey)}
              onJournalAction={handleJournalAction}
            />
          )}

          {activeNav === 'journals' && (
            <JournalsView
              db={db}
              currentUser={currentUser}
              onSaveDraft={handleSaveDraft}
              onDeleteDraft={handleDeleteDraft}
              onJournalAction={handleJournalAction}
            />
          )}

          {activeNav === 'subledger' && (
            <SubledgerView
              db={db}
              currentUser={currentUser}
              onTriggerSubledgerEvent={(input) => processSubledgerEvent(input)}
              onRetryFailedEvent={(ev) =>
                processSubledgerEvent({
                  eventType: ev.eventType,
                  eventDate: ev.eventDate,
                  sourceId: ev.sourceId,
                  description: ev.description,
                  amount: ev.amount,
                  includePPN: ev.taxAmount > 0,
                  cabang: ev.cabang,
                  departemen: ev.departemen,
                  existingEventId: ev.id,
                  prevRetries: ev.retryCount,
                })
              }
            />
          )}

          {activeNav === 'ledger' && <LedgerView db={db} />}

          {activeNav === 'master' && (
            <MasterDataView
              db={db}
              currentUser={currentUser}
              onSaveAccount={handleSaveAccount}
              onSaveDimension={handleSaveDimension}
              onSaveRate={handleSaveRate}
              onSaveTaxCode={handleSaveTaxCode}
            />
          )}

          {activeNav === 'operations' && (
            <OperationsView
              db={db}
              currentUser={currentUser}
              onAddCashBankTx={handleAddCashBankTx}
              onToggleReconcile={handleToggleReconcile}
              onAddFixedAsset={handleAddFixedAsset}
              onRunMonthlyDepreciation={handleRunMonthlyDepreciation}
              onAddBudget={handleAddBudget}
            />
          )}

          {activeNav === 'closing' && (
            <ClosingView
              db={db}
              currentUser={currentUser}
              onChangePeriodStatus={handleChangePeriodStatus}
              onRunYearEndClosing={handleRunYearEndClosing}
            />
          )}

          {activeNav === 'reports' && <ReportsView db={db} />}

          {activeNav === 'admin' && (
            <AdminAuditView
              db={db}
              currentUser={currentUser}
              connection={connection}
              onAddUser={handleAddUser}
              onUpdateUser={handleUpdateUser}
              onUpdateConnection={handleUpdateConnection}
            />
          )}
        </main>
      </div>

      <ConfirmModal
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        description={pendingConfirm?.description || ''}
        details={pendingConfirm?.details}
        confirmLabel={pendingConfirm?.confirmLabel}
        variant={pendingConfirm?.variant}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setPendingConfirm(null);
        }}
        onConfirm={async () => {
          if (!pendingConfirm) return;
          setConfirmBusy(true);
          try {
            await pendingConfirm.onConfirm();
            setPendingConfirm(null);
          } finally {
            setConfirmBusy(false);
          }
        }}
      />

      <OfflineIndicator />
    </div>
  );
}
