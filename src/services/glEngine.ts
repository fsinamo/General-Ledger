import {
  Account,
  FiscalPeriod,
  GLDatabase,
  JournalEntry,
  JournalLine,
  UserRole,
} from '../types/gl';
import { roundMoney, toCents } from '../utils/format';

export interface PostingValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateJournalBeforePosting(
  entry: JournalEntry,
  db: GLDatabase,
  approverEmail?: string,
  options?: { allowControlAccounts?: boolean }
): PostingValidationResult {
  const errors: string[] = [];

  if (!entry.lines || entry.lines.length < 2) {
    errors.push('Jurnal minimal harus memiliki 2 baris (debit dan kredit).');
  }

  let totalDebitCents = 0;
  let totalCreditCents = 0;
  const accountMap = new Map(db.accounts.map((a) => [a.code, a]));

  for (const line of entry.lines) {
    const acc = accountMap.get(line.accountCode);
    if (!acc) {
      errors.push(`Baris ${line.lineNo}: Kode akun "${line.accountCode}" tidak ditemukan di COA.`);
      continue;
    }
    if (!acc.isActive) {
      errors.push(`Baris ${line.lineNo}: Akun ${acc.code} (${acc.name}) berstatus Nonaktif.`);
    }
    if (!acc.isPostable || acc.type === 'Induk') {
      errors.push(`Baris ${line.lineNo}: Akun ${acc.code} (${acc.name}) adalah akun Induk, hanya akun Detail yang boleh dijurnal.`);
    }
    if (acc.isControl && !options?.allowControlAccounts && entry.type === 'Umum') {
      errors.push(`Baris ${line.lineNo}: Akun ${acc.code} (${acc.name}) adalah akun kontrol (${acc.controlType}), tidak boleh dijurnal manual.`);
    }

    const dCents = toCents(line.baseDebit);
    const cCents = toCents(line.baseCredit);
    if (dCents < 0 || cCents < 0) {
      errors.push(`Baris ${line.lineNo}: Nilai debit dan kredit tidak boleh negatif.`);
    }
    if (dCents === 0 && cCents === 0) {
      errors.push(`Baris ${line.lineNo}: Nilai debit atau kredit harus lebih dari 0.`);
    }
    if (dCents > 0 && cCents > 0) {
      errors.push(`Baris ${line.lineNo}: Satu baris tidak boleh mengisi debit dan kredit sekaligus.`);
    }

    if (acc.group.startsWith('5') || acc.group.startsWith('6')) {
      if (!line.dimensions?.cabang || !line.dimensions?.departemen) {
        errors.push(`Baris ${line.lineNo}: Akun beban/HPP ${acc.code} wajib mengisi dimensi Cabang dan Departemen.`);
      }
    }

    totalDebitCents += dCents;
    totalCreditCents += cCents;
  }

  if (totalDebitCents !== totalCreditCents || totalDebitCents === 0) {
    errors.push(
      `Jurnal tidak seimbang: Total Debit (${roundMoney(totalDebitCents / 100)}) != Total Kredit (${roundMoney(totalCreditCents / 100)}).`
    );
  }

  const period = db.fiscalPeriods.find((p) => p.id === entry.periodId);
  if (!period) {
    errors.push(`Periode fiskal "${entry.periodId}" tidak ditemukan.`);
  } else if (period.status !== 'Terbuka') {
    errors.push(`Periode ${period.label} berstatus "${period.status}". Hanya periode Terbuka yang boleh diposting.`);
  }

  if (
    approverEmail &&
    entry.createdBy &&
    entry.createdBy.toLowerCase() === approverEmail.toLowerCase()
  ) {
    errors.push('Pembuat jurnal tidak diperbolehkan menyetujui atau memposting jurnalnya sendiri (Pemisahan Tugas).');
  }

  if (entry.sourceId && entry.sourceId.trim() !== '') {
    const duplicate = db.journalEntries.find(
      (j) =>
        j.id !== entry.id &&
        j.status === 'Diposting' &&
        j.sourceType === entry.sourceType &&
        j.sourceId.trim().toLowerCase() === entry.sourceId.trim().toLowerCase() &&
        entry.type !== 'Pembalik'
    );
    if (duplicate) {
      errors.push(`Referensi sumber "${entry.sourceType}: ${entry.sourceId}" sudah pernah diposting pada jurnal ${duplicate.number}.`);
    }
  }

  return { valid: errors.length === 0, errors };
}

export interface TrialBalanceRow {
  account: Account;
  openingDebit: number;
  openingCredit: number;
  mutationDebit: number;
  mutationCredit: number;
  closingDebit: number;
  closingCredit: number;
  netBalance: number; // positive = normal balance direction
}

export function computeTrialBalance(
  db: GLDatabase,
  options?: { periodId?: string; dateFrom?: string; dateTo?: string; cabang?: string }
): TrialBalanceRow[] {
  const postedJournals = db.journalEntries.filter((j) => j.status === 'Diposting');

  const openingMap = new Map<string, { d: number; c: number }>();
  const mutationMap = new Map<string, { d: number; c: number }>();

  const targetPeriod = options?.periodId && options.periodId !== 'ALL'
    ? db.fiscalPeriods.find((p) => p.id === options.periodId)
    : undefined;

  for (const j of postedJournals) {
    const isBeforeRange =
      (options?.dateFrom && j.date < options.dateFrom) ||
      (targetPeriod && j.date < targetPeriod.startDate);
    const isAfterRange =
      (options?.dateTo && j.date > options.dateTo) ||
      (targetPeriod && j.date > targetPeriod.endDate);

    if (isAfterRange) continue;

    for (const line of j.lines) {
      if (options?.cabang && options.cabang !== 'ALL' && line.dimensions?.cabang !== options.cabang) {
        continue;
      }
      if (isBeforeRange || j.type === 'Saldo Awal') {
        if (isBeforeRange) {
          const prev = openingMap.get(line.accountCode) || { d: 0, c: 0 };
          prev.d = roundMoney(prev.d + line.baseDebit);
          prev.c = roundMoney(prev.c + line.baseCredit);
          openingMap.set(line.accountCode, prev);
          continue;
        }
      }
      const mut = mutationMap.get(line.accountCode) || { d: 0, c: 0 };
      mut.d = roundMoney(mut.d + line.baseDebit);
      mut.c = roundMoney(mut.c + line.baseCredit);
      mutationMap.set(line.accountCode, mut);
    }
  }

  return db.accounts
    .filter((a) => a.type === 'Detail')
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((acc) => {
      const op = openingMap.get(acc.code) || { d: 0, c: 0 };
      const mut = mutationMap.get(acc.code) || { d: 0, c: 0 };
      const opNet = roundMoney(op.d - op.c);
      const openingDebit = opNet > 0 ? opNet : 0;
      const openingCredit = opNet < 0 ? Math.abs(opNet) : 0;

      const totalNet = roundMoney(op.d + mut.d - (op.c + mut.c));
      const closingDebit = totalNet > 0 ? totalNet : 0;
      const closingCredit = totalNet < 0 ? Math.abs(totalNet) : 0;

      const netBalance =
        acc.normalBalance === 'Debit'
          ? roundMoney(closingDebit - closingCredit)
          : roundMoney(closingCredit - closingDebit);

      return {
        account: acc,
        openingDebit,
        openingCredit,
        mutationDebit: mut.d,
        mutationCredit: mut.c,
        closingDebit,
        closingCredit,
        netBalance,
      };
    });
}

export interface LedgerTransactionRow {
  journalId: string;
  journalNumber: string;
  date: string;
  type: string;
  sourceRef: string;
  description: string;
  cabang: string;
  departemen: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export function computeAccountLedger(
  db: GLDatabase,
  accountCode: string,
  dateFrom?: string,
  dateTo?: string
): { openingBalance: number; rows: LedgerTransactionRow[]; closingBalance: number } {
  const account = db.accounts.find((a) => a.code === accountCode);
  if (!account) return { openingBalance: 0, rows: [], closingBalance: 0 };

  const posted = db.journalEntries
    .filter((j) => j.status === 'Diposting')
    .sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));

  let openingBalance = 0;
  const rows: LedgerTransactionRow[] = [];

  for (const j of posted) {
    if (dateTo && j.date > dateTo) continue;
    for (const line of j.lines) {
      if (line.accountCode !== accountCode) continue;
      const delta =
        account.normalBalance === 'Debit'
          ? roundMoney(line.baseDebit - line.baseCredit)
          : roundMoney(line.baseCredit - line.baseDebit);

      if (dateFrom && j.date < dateFrom) {
        openingBalance = roundMoney(openingBalance + delta);
      } else {
        const prevRunning = rows.length > 0 ? rows[rows.length - 1].runningBalance : openingBalance;
        const runningBalance = roundMoney(prevRunning + delta);
        rows.push({
          journalId: j.id,
          journalNumber: j.number,
          date: j.date,
          type: j.type,
          sourceRef: j.sourceId ? `${j.sourceType}: ${j.sourceId}` : '-',
          description: line.description || j.description,
          cabang: line.dimensions?.cabang || '-',
          departemen: line.dimensions?.departemen || '-',
          debit: line.baseDebit,
          credit: line.baseCredit,
          runningBalance,
        });
      }
    }
  }

  const closingBalance = rows.length > 0 ? rows[rows.length - 1].runningBalance : openingBalance;
  return { openingBalance, rows, closingBalance };
}

export function computeFinancialStatements(tb: TrialBalanceRow[]) {
  const sumByPrefix = (prefix: string) =>
    roundMoney(
      tb
        .filter((r) => r.account.code.startsWith(prefix))
        .reduce((acc, r) => acc + r.netBalance, 0)
    );

  // Laba Rugi
  const revenue = sumByPrefix('4');
  const cogs = sumByPrefix('5');
  const grossProfit = roundMoney(revenue - cogs);
  const opEx = sumByPrefix('6');
  const operatingProfit = roundMoney(grossProfit - opEx);
  const otherIncome = sumByPrefix('7');
  const otherExAndTax = sumByPrefix('8');
  const netProfit = roundMoney(operatingProfit + otherIncome - otherExAndTax);

  // Posisi Keuangan (Neraca)
  // Note: 1290 Akumulasi Penyusutan has normalBalance 'Kredit', so its netBalance is positive credit -> subtract from Aset
  const totalAssets = roundMoney(
    tb
      .filter((r) => r.account.code.startsWith('1'))
      .reduce((acc, r) => acc + (r.account.normalBalance === 'Debit' ? r.netBalance : -r.netBalance), 0)
  );
  const totalLiabilities = sumByPrefix('2');
  const baseEquity = sumByPrefix('3');
  const totalEquityWithCurrentEarnings = roundMoney(baseEquity + netProfit);

  const currentAssets = roundMoney(
    tb
      .filter((r) => r.account.code.startsWith('11'))
      .reduce((acc, r) => acc + r.netBalance, 0)
  );
  const cashAndBank = roundMoney(
    tb
      .filter((r) => ['1101', '1102', '1103'].includes(r.account.code))
      .reduce((acc, r) => acc + r.netBalance, 0)
  );
  const currentLiabilities = sumByPrefix('21');

  return {
    revenue,
    cogs,
    grossProfit,
    opEx,
    operatingProfit,
    otherIncome,
    otherExAndTax,
    netProfit,
    totalAssets,
    totalLiabilities,
    baseEquity,
    totalEquityWithCurrentEarnings,
    currentAssets,
    currentLiabilities,
    cashAndBank,
    currentRatio: currentLiabilities > 0 ? roundMoney(currentAssets / currentLiabilities) : 0,
    debtToEquity: totalEquityWithCurrentEarnings > 0 ? roundMoney(totalLiabilities / totalEquityWithCurrentEarnings) : 0,
    netProfitMargin: revenue > 0 ? roundMoney((netProfit / revenue) * 100) : 0,
  };
}

export function canPerformAction(
  role: UserRole,
  action:
    | 'create_journal'
    | 'submit_journal'
    | 'approve_journal'
    | 'post_journal'
    | 'reverse_journal'
    | 'manage_coa'
    | 'close_period'
    | 'reopen_period'
    | 'view_reports'
    | 'view_audit'
    | 'manage_users'
    | 'manage_subledger'
    | 'manage_operations'
): boolean {
  switch (action) {
    case 'create_journal':
    case 'submit_journal':
      return role === 'Staf Akuntansi' || role === 'Supervisor' || role === 'Manajer Keuangan';
    case 'approve_journal':
    case 'post_journal':
    case 'reverse_journal':
      return role === 'Supervisor' || role === 'Manajer Keuangan';
    case 'manage_coa':
    case 'close_period':
    case 'reopen_period':
      return role === 'Manajer Keuangan';
    case 'manage_subledger':
    case 'manage_operations':
      return role === 'Staf Akuntansi' || role === 'Supervisor' || role === 'Manajer Keuangan';
    case 'view_audit':
      return role === 'Auditor' || role === 'Administrator' || role === 'Manajer Keuangan';
    case 'manage_users':
      return role === 'Administrator';
    case 'view_reports':
      return true;
    default:
      return false;
  }
}

export function findPeriodForDate(periods: FiscalPeriod[], dateStr: string): FiscalPeriod | undefined {
  return periods.find((p) => dateStr >= p.startDate && dateStr <= p.endDate);
}

export function nextJournalNumber(db: GLDatabase, type: JournalEntry['type'], dateStr: string): string {
  const rule = db.documentNumbering.find((n) => n.journalType === type);
  const prefix = rule?.prefix || 'JU';
  const d = dateStr ? dateStr.replace(/-/g, '') : new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const ym = d.slice(0, 6);
  const samePeriodCount = db.journalEntries.filter(
    (j) => j.type === type && j.number.startsWith(`${prefix}-${ym}`)
  ).length;
  const seq = Math.max(rule?.nextSequence || 1, samePeriodCount + 1);
  return `${prefix}-${ym}-${String(seq).padStart(4, '0')}`;
}
