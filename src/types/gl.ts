export type UserRole =
  | 'Staf Akuntansi'
  | 'Supervisor'
  | 'Manajer Keuangan'
  | 'Manajemen'
  | 'Auditor'
  | 'Administrator';

export type AccountGroup =
  | '1xxx Aset'
  | '2xxx Liabilitas'
  | '3xxx Ekuitas'
  | '4xxx Pendapatan'
  | '5xxx Harga Pokok'
  | '6xxx Beban Operasional'
  | '7xxx Pendapatan Lain-lain'
  | '8xxx Beban Lain-lain dan Pajak';

export type NormalBalance = 'Debit' | 'Kredit';

export type ControlAccountType = '' | 'Piutang' | 'Utang' | 'Persediaan';

export type PeriodStatus = 'Belum Dibuka' | 'Terbuka' | 'Ditutup Sementara' | 'Terkunci';

export type JournalType =
  | 'Umum'
  | 'Otomatis'
  | 'Berulang'
  | 'Penyesuaian'
  | 'Pembalik'
  | 'Penutup'
  | 'Saldo Awal';

export type JournalStatus = 'Draft' | 'Diajukan' | 'Disetujui' | 'Diposting' | 'Ditolak';

export type DimensionType = 'Cabang' | 'Departemen' | 'Pusat Biaya' | 'Proyek';

export type RateType = 'Kurs Harian' | 'Kurs Tengah' | 'Kurs Pajak';

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: 'Aktif' | 'Nonaktif';
  createdAt: string;
  createdBy: string;
  lastLoginAt?: string;
}

export interface Account {
  id: string;
  code: string;
  name: string;
  group: AccountGroup;
  type: 'Induk' | 'Detail';
  parentId: string;
  normalBalance: NormalBalance;
  currency: string;
  isActive: boolean;
  isPostable: boolean;
  isControl: boolean;
  controlType: ControlAccountType;
  reportGroup: string;
}

export interface FiscalPeriod {
  id: string;
  year: number;
  month: number;
  label: string;
  startDate: string;
  endDate: string;
  status: PeriodStatus;
  closedAt?: string;
  closedBy?: string;
  reopenReason?: string;
}

export interface Dimension {
  id: string;
  type: DimensionType;
  code: string;
  name: string;
  isActive: boolean;
}

export interface ExchangeRate {
  id: string;
  currency: string;
  date: string;
  rateType: RateType;
  rate: number;
}

export interface TaxCode {
  id: string;
  code: string;
  name: string;
  ratePercent: number;
  accountCode: string;
  effectiveDate: string;
  isActive: boolean;
}

export interface PostingRule {
  id: string;
  eventType: string;
  description: string;
  debitAccountCode: string;
  creditAccountCode: string;
  taxAccountCode?: string;
  condition: string;
  isActive: boolean;
}

export interface DocumentNumbering {
  id: string;
  journalType: JournalType;
  prefix: string;
  format: string;
  nextSequence: number;
}

export interface JournalLineDimension {
  cabang?: string;
  departemen?: string;
  pusatBiaya?: string;
  proyek?: string;
}

export interface JournalLine {
  id: string;
  entryId: string;
  lineNo: number;
  accountId: string;
  accountCode: string;
  accountName: string;
  description: string;
  debit: number;
  credit: number;
  currency: string;
  rate: number;
  baseDebit: number;
  baseCredit: number;
  dimensions: JournalLineDimension;
}

export interface JournalEntry {
  id: string;
  number: string;
  date: string;
  periodId: string;
  type: JournalType;
  status: JournalStatus;
  description: string;
  sourceType: string;
  sourceId: string;
  evidenceUrl?: string;
  reversalOf?: string;
  reversedBy?: string;
  createdBy: string;
  createdAt: string;
  submittedBy?: string;
  submittedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  postedBy?: string;
  postedAt?: string;
  rejectedReason?: string;
  totalBaseDebit: number;
  totalBaseCredit: number;
  lines: JournalLine[];
}

export interface SubledgerEvent {
  id: string;
  idempotencyKey: string;
  eventType: string;
  eventDate: string;
  sourceId: string;
  description: string;
  amount: number;
  taxAmount: number;
  cabang: string;
  departemen: string;
  status: 'Berhasil Diposting' | 'Gagal Posting' | 'Antrean';
  journalEntryId?: string;
  journalNumber?: string;
  errorMessage?: string;
  retryCount: number;
  createdBy: string;
  createdAt: string;
}

export interface CashBankTx {
  id: string;
  date: string;
  txType: 'Kas Masuk' | 'Kas Keluar' | 'Transfer Antar Rekening' | 'Kas Kecil';
  bankAccountCode: string;
  counterAccountCode: string;
  reference: string;
  description: string;
  amount: number;
  reconciled: boolean;
  bankStatementRef?: string;
  journalEntryId?: string;
  createdBy: string;
}

export interface FixedAsset {
  id: string;
  assetCode: string;
  name: string;
  category: string;
  acquisitionDate: string;
  acquisitionCost: number;
  usefulLifeMonths: number;
  method: 'Garis Lurus' | 'Saldo Menurun';
  fiscalGroup: string;
  assetAccountCode: string;
  accumDeprAccountCode: string;
  deprExpenseAccountCode: string;
  accumulatedDepr: number;
  status: 'Aktif' | 'Dilepas';
}

export interface BudgetItem {
  id: string;
  periodId: string;
  accountCode: string;
  accountName: string;
  cabang: string;
  departemen: string;
  amount: number;
  enforcement: 'Peringatan' | 'Blokir';
}

export interface AuditLog {
  id: string;
  userId: string;
  userEmail: string;
  userRole: string;
  action: string;
  entity: string;
  entityId: string;
  before: string;
  after: string;
  timestamp: string;
}

export interface GLDatabase {
  users: UserAccount[];
  accounts: Account[];
  fiscalPeriods: FiscalPeriod[];
  dimensions: Dimension[];
  exchangeRates: ExchangeRate[];
  taxCodes: TaxCode[];
  postingRules: PostingRule[];
  documentNumbering: DocumentNumbering[];
  journalEntries: JournalEntry[];
  subledgerEvents: SubledgerEvent[];
  cashBankTxs: CashBankTx[];
  fixedAssets: FixedAsset[];
  budgets: BudgetItem[];
  auditLogs: AuditLog[];
}

export interface ConnectionConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  appsScriptUrl: string;
  mode: 'appscript' | 'sheets_api';
}
