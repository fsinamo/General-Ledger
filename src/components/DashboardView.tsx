import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Filter,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  GLDatabase,
  JournalEntry,
  JournalStatus,
  JournalType,
  UserAccount,
} from '../types/gl';
import { formatDateID, formatIDR, roundMoney } from '../utils/format';
import { exportToCSV, exportToExcel } from '../utils/excelExport';
import { canPerformAction } from '../services/glEngine';

interface DashboardViewProps {
  db: GLDatabase;
  currentUser: UserAccount;
  onNavigate: (view: string) => void;
  onJournalAction: (
    entry: JournalEntry,
    action: 'submit' | 'approve' | 'reject' | 'post' | 'reverse'
  ) => void;
}

interface FlatLedgerRow {
  entry: JournalEntry;
  lineNo: number;
  accountCode: string;
  accountName: string;
  accountGroup: string;
  lineDesc: string;
  cabang: string;
  departemen: string;
  proyek: string;
  currency: string;
  rate: number;
  baseDebit: number;
  baseCredit: number;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  db,
  currentUser,
  onNavigate,
  onJournalAction,
}) => {
  const [search, setSearch] = useState('');
  const [periodFilter, setPeriodFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | JournalStatus>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | JournalType>('ALL');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [cabangFilter, setCabangFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'number' | 'accountCode' | 'baseDebit' | 'baseCredit'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedEntry, setSelectedEntry] = useState<JournalEntry | null>(null);

  const accountMap = useMemo(
    () => new Map(db.accounts.map((a) => [a.code, a])),
    [db.accounts]
  );

  const branches = useMemo(
    () => db.dimensions.filter((d) => d.type === 'Cabang' && d.isActive),
    [db.dimensions]
  );

  const flatRows = useMemo<FlatLedgerRow[]>(() => {
    const rows: FlatLedgerRow[] = [];
    for (const entry of db.journalEntries) {
      if (!entry.lines || entry.lines.length === 0) continue;
      for (const line of entry.lines) {
        const acc = accountMap.get(line.accountCode);
        rows.push({
          entry,
          lineNo: line.lineNo,
          accountCode: line.accountCode,
          accountName: line.accountName || acc?.name || '-',
          accountGroup: acc?.group || '-',
          lineDesc: line.description || entry.description,
          cabang: line.dimensions?.cabang || '-',
          departemen: line.dimensions?.departemen || '-',
          proyek: line.dimensions?.proyek || '-',
          currency: line.currency || 'IDR',
          rate: line.rate || 1,
          baseDebit: line.baseDebit || 0,
          baseCredit: line.baseCredit || 0,
        });
      }
    }
    return rows;
  }, [db.journalEntries, accountMap]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return flatRows
      .filter((r) => {
        if (periodFilter !== 'ALL' && r.entry.periodId !== periodFilter) return false;
        if (statusFilter !== 'ALL' && r.entry.status !== statusFilter) return false;
        if (typeFilter !== 'ALL' && r.entry.type !== typeFilter) return false;
        if (groupFilter !== 'ALL' && r.accountGroup !== groupFilter) return false;
        if (cabangFilter !== 'ALL' && r.cabang !== cabangFilter) return false;
        if (dateFrom && r.entry.date < dateFrom) return false;
        if (dateTo && r.entry.date > dateTo) return false;
        if (q) {
          const hay = `${r.entry.number} ${r.accountCode} ${r.accountName} ${r.lineDesc} ${r.entry.description} ${r.entry.sourceId} ${r.entry.createdBy}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === 'date') cmp = a.entry.date.localeCompare(b.entry.date) || a.entry.number.localeCompare(b.entry.number);
        else if (sortBy === 'number') cmp = a.entry.number.localeCompare(b.entry.number);
        else if (sortBy === 'accountCode') cmp = a.accountCode.localeCompare(b.accountCode);
        else if (sortBy === 'baseDebit') cmp = a.baseDebit - b.baseDebit;
        else if (sortBy === 'baseCredit') cmp = a.baseCredit - b.baseCredit;
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [
    flatRows,
    search,
    periodFilter,
    statusFilter,
    typeFilter,
    groupFilter,
    cabangFilter,
    dateFrom,
    dateTo,
    sortBy,
    sortDir,
  ]);

  const totals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    const entryIds = new Set<string>();
    let postedEntries = 0;
    const seenPosted = new Set<string>();
    for (const r of filteredRows) {
      debit = roundMoney(debit + r.baseDebit);
      credit = roundMoney(credit + r.baseCredit);
      entryIds.add(r.entry.id);
      if (r.entry.status === 'Diposting' && !seenPosted.has(r.entry.id)) {
        seenPosted.add(r.entry.id);
        postedEntries++;
      }
    }
    return {
      debit,
      credit,
      diff: roundMoney(debit - credit),
      entryCount: entryIds.size,
      postedEntries,
    };
  }, [filteredRows]);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'date' ? 'desc' : 'asc');
    }
  };

  const resetFilters = () => {
    setSearch('');
    setPeriodFilter('ALL');
    setStatusFilter('ALL');
    setTypeFilter('ALL');
    setGroupFilter('ALL');
    setCabangFilter('ALL');
    setDateFrom('');
    setDateTo('');
  };

  const handleExportExcel = () => {
    const headers = [
      'Tanggal',
      'No. Jurnal',
      'Jenis',
      'Status',
      'Periode',
      'Kode Akun',
      'Nama Akun',
      'Kelompok',
      'Keterangan',
      'Cabang',
      'Departemen',
      'Proyek',
      'Mata Uang',
      'Kurs',
      'Debit (IDR)',
      'Kredit (IDR)',
      'Referensi Sumber',
      'Dibuat Oleh',
      'Diposting Oleh',
    ];
    const rows = filteredRows.map((r) => [
      r.entry.date,
      r.entry.number,
      r.entry.type,
      r.entry.status,
      r.entry.periodId,
      r.accountCode,
      r.accountName,
      r.accountGroup,
      r.lineDesc,
      r.cabang,
      r.departemen,
      r.proyek,
      r.currency,
      r.rate,
      r.baseDebit,
      r.baseCredit,
      r.entry.sourceId ? `${r.entry.sourceType}: ${r.entry.sourceId}` : '-',
      r.entry.createdBy,
      r.entry.postedBy || '-',
    ]);

    exportToExcel(`Neraca_General_Ledger_${new Date().toISOString().slice(0, 10)}.xlsx`, [
      {
        name: 'General Ledger',
        headers,
        rows: [
          ...rows,
          [
            'TOTAL',
            `${totals.entryCount} Jurnal`,
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            'IDR',
            1,
            totals.debit,
            totals.credit,
            `Selisih: ${totals.diff}`,
            '',
            '',
          ],
        ],
      },
    ]);
  };

  const handleExportCSV = () => {
    const headers = [
      'Tanggal',
      'No. Jurnal',
      'Jenis',
      'Status',
      'Kode Akun',
      'Nama Akun',
      'Keterangan',
      'Cabang',
      'Departemen',
      'Debit (IDR)',
      'Kredit (IDR)',
    ];
    const rows = filteredRows.map((r) => [
      r.entry.date,
      r.entry.number,
      r.entry.type,
      r.entry.status,
      r.accountCode,
      r.accountName,
      r.lineDesc,
      r.cabang,
      r.departemen,
      r.baseDebit,
      r.baseCredit,
    ]);
    exportToCSV(`Neraca_GL_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  const statusTone = (status: JournalStatus) => {
    switch (status) {
      case 'Diposting':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'Disetujui':
        return 'bg-sky-50 text-sky-800 border-sky-200';
      case 'Diajukan':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'Ditolak':
        return 'bg-red-50 text-red-800 border-red-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const openPeriod = db.fiscalPeriods.find((p) => p.status === 'Terbuka');

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Debit (Terfilter)</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {formatIDR(totals.debit)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {filteredRows.length} baris transaksi · {totals.entryCount} jurnal
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Kredit (Terfilter)</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {formatIDR(totals.credit)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Selisih keseimbangan:{' '}
            <span className={`font-mono font-semibold ${totals.diff === 0 ? 'text-emerald-700' : 'text-red-700'}`}>
              {formatIDR(totals.diff)}
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Status Posting</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {totals.postedEntries} / {totals.entryCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Jurnal diposting permanen
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Periode Aktif</div>
          <div className="mt-1.5 font-display text-lg font-semibold text-slate-900 truncate">
            {openPeriod ? openPeriod.label : 'Tidak Ada Periode Terbuka'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {db.accounts.filter((a) => a.isPostable && a.isActive).length} akun aktif · Peran: {currentUser.role}
          </div>
        </div>
      </div>

      {/* Filter & Export Toolbar */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-slate-500" />
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Tabel Interaktif General Ledger
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Filter</span>
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export Excel (.xlsx)</span>
            </button>
            {canPerformAction(currentUser.role, 'create_journal') && (
              <button
                type="button"
                onClick={() => onNavigate('journals')}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Buat Jurnal</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <div className="relative xl:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari no. jurnal, kode/nama akun, keterangan..."
              className="w-full rounded-md border border-slate-300 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
            />
          </div>

          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="ALL">Semua Periode</option>
            {db.fiscalPeriods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | JournalStatus)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="ALL">Semua Status</option>
            <option value="Draft">Draft</option>
            <option value="Diajukan">Diajukan</option>
            <option value="Disetujui">Disetujui</option>
            <option value="Diposting">Diposting</option>
            <option value="Ditolak">Ditolak</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'ALL' | JournalType)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="ALL">Semua Jenis</option>
            <option value="Umum">Umum</option>
            <option value="Otomatis">Otomatis</option>
            <option value="Berulang">Berulang</option>
            <option value="Penyesuaian">Penyesuaian</option>
            <option value="Pembalik">Pembalik</option>
            <option value="Penutup">Penutup</option>
            <option value="Saldo Awal">Saldo Awal</option>
          </select>

          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="ALL">Semua Kelompok Akun</option>
            <option value="1xxx Aset">1xxx Aset</option>
            <option value="2xxx Liabilitas">2xxx Liabilitas</option>
            <option value="3xxx Ekuitas">3xxx Ekuitas</option>
            <option value="4xxx Pendapatan">4xxx Pendapatan</option>
            <option value="5xxx Harga Pokok">5xxx Harga Pokok</option>
            <option value="6xxx Beban Operasional">6xxx Beban Operasional</option>
            <option value="7xxx Pendapatan Lain-lain">7xxx Pendapatan Lain-lain</option>
            <option value="8xxx Beban Lain-lain dan Pajak">8xxx Beban Lain-lain & Pajak</option>
          </select>

          <select
            value={cabangFilter}
            onChange={(e) => setCabangFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="ALL">Semua Cabang</option>
            {branches.map((b) => (
              <option key={b.id} value={b.code}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="font-medium">Rentang Tanggal:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-800"
          />
          <span>s/d</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-800"
          />
        </div>
      </div>

      {/* Interactive Table */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3 py-3 font-semibold whitespace-nowrap">
                  <button type="button" onClick={() => toggleSort('date')} className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer">
                    <span>Tanggal</span>
                    <ArrowDownUp className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">
                  <button type="button" onClick={() => toggleSort('number')} className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer">
                    <span>No. Jurnal</span>
                    <ArrowDownUp className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">Jenis</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">
                  <button type="button" onClick={() => toggleSort('accountCode')} className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer">
                    <span>Akun</span>
                    <ArrowDownUp className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 font-semibold">Keterangan</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">Dimensi</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap text-right">
                  <button type="button" onClick={() => toggleSort('baseDebit')} className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer">
                    <span>Debit (IDR)</span>
                    <ArrowDownUp className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap text-right">
                  <button type="button" onClick={() => toggleSort('baseCredit')} className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer">
                    <span>Kredit (IDR)</span>
                    <ArrowDownUp className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">Status</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center">
                    <p className="text-sm font-medium text-slate-700">
                      Belum ada transaksi General Ledger yang sesuai filter.
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Buat jurnal manual di menu Jurnal & Posting atau proses peristiwa subledger otomatis.
                    </p>
                    {canPerformAction(currentUser.role, 'create_journal') && (
                      <button
                        type="button"
                        onClick={() => onNavigate('journals')}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Catat Jurnal Pertama</span>
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, idx) => (
                  <tr
                    key={`${row.entry.id}-${row.lineNo}-${idx}`}
                    onClick={() => setSelectedEntry(row.entry)}
                    className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                  >
                    <td className="px-3 py-2.5 font-mono text-slate-700 whitespace-nowrap tabular-nums">
                      {row.entry.date}
                    </td>
                    <td className="px-3 py-2.5 font-mono font-medium text-slate-900 whitespace-nowrap">
                      {row.entry.number}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">
                      {row.entry.type}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className="font-mono font-semibold text-slate-900">{row.accountCode}</span>
                      <span className="text-slate-400 mx-1">·</span>
                      <span className="text-slate-700">{row.accountName}</span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700 max-w-xs truncate">
                      {row.lineDesc}
                    </td>
                    <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap">
                      {row.cabang}/{row.departemen}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-right text-slate-900 whitespace-nowrap tabular-nums">
                      {row.baseDebit > 0 ? formatIDR(row.baseDebit) : '-'}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-right text-slate-900 whitespace-nowrap tabular-nums">
                      {row.baseCredit > 0 ? formatIDR(row.baseCredit) : '-'}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${statusTone(
                          row.entry.status
                        )}`}
                      >
                        {row.entry.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedEntry(row.entry);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Eye className="h-3 w-3" />
                        <span>Detail</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {filteredRows.length > 0 && (
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                  <td colSpan={6} className="px-3 py-3 text-right text-xs">
                    Total Terfilter ({filteredRows.length} baris):
                  </td>
                  <td className="px-3 py-3 font-mono text-right tabular-nums whitespace-nowrap">
                    {formatIDR(totals.debit)}
                  </td>
                  <td className="px-3 py-3 font-mono text-right tabular-nums whitespace-nowrap">
                    {formatIDR(totals.credit)}
                  </td>
                  <td colSpan={2} className="px-3 py-3 text-xs">
                    {totals.diff === 0 ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Seimbang
                      </span>
                    ) : (
                      <span className="text-red-700">Selisih {formatIDR(totals.diff)}</span>
                    )}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Drill-down Drawer / Modal */}
      {selectedEntry && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
          <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl border-l border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>{selectedEntry.type}</span>
                  <span>·</span>
                  <span>{formatDateID(selectedEntry.date)}</span>
                  <span>·</span>
                  <span>{selectedEntry.status}</span>
                </div>
                <h3 className="mt-0.5 font-mono text-lg font-bold text-slate-900">
                  {selectedEntry.number}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
                <div>
                  <span className="text-slate-500">Deskripsi:</span>
                  <p className="mt-0.5 font-medium text-slate-900">{selectedEntry.description}</p>
                </div>
                <div>
                  <span className="text-slate-500">Referensi Sumber:</span>
                  <p className="mt-0.5 font-mono text-slate-900">
                    {selectedEntry.sourceId ? `${selectedEntry.sourceType} / ${selectedEntry.sourceId}` : '-'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Dibuat Oleh:</span>
                  <p className="mt-0.5 text-slate-900">{selectedEntry.createdBy}</p>
                </div>
                <div>
                  <span className="text-slate-500">Disetujui / Diposting Oleh:</span>
                  <p className="mt-0.5 text-slate-900">
                    {selectedEntry.postedBy || selectedEntry.approvedBy || '-'}
                  </p>
                </div>
                {selectedEntry.evidenceUrl && (
                  <div className="col-span-2">
                    <span className="text-slate-500">Lampiran Bukti:</span>
                    <p className="mt-0.5 flex items-center gap-1 text-sky-700 font-medium break-all">
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      <span>{selectedEntry.evidenceUrl}</span>
                    </p>
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-2 text-xs font-semibold text-slate-700">Rincian Baris Jurnal</h4>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="px-3 py-2 text-left">Akun</th>
                        <th className="px-3 py-2 text-left">Dimensi</th>
                        <th className="px-3 py-2 text-right">Debit (IDR)</th>
                        <th className="px-3 py-2 text-right">Kredit (IDR)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedEntry.lines.map((l) => (
                        <tr key={l.id}>
                          <td className="px-3 py-2">
                            <div className="font-mono font-semibold text-slate-900">
                              {l.accountCode} · {l.accountName}
                            </div>
                            <div className="text-slate-500">{l.description}</div>
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {l.dimensions?.cabang || '-'} / {l.dimensions?.departemen || '-'}
                          </td>
                          <td className="px-3 py-2 font-mono text-right tabular-nums">
                            {l.baseDebit > 0 ? formatIDR(l.baseDebit) : '-'}
                          </td>
                          <td className="px-3 py-2 font-mono text-right tabular-nums">
                            {l.baseCredit > 0 ? formatIDR(l.baseCredit) : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4">
              {(selectedEntry.status === 'Draft' || selectedEntry.status === 'Ditolak') &&
                canPerformAction(currentUser.role, 'submit_journal') && (
                  <button
                    type="button"
                    onClick={() => {
                      onJournalAction(selectedEntry, 'submit');
                      setSelectedEntry(null);
                    }}
                    className="rounded-md bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 cursor-pointer"
                  >
                    Ajukan Persetujuan
                  </button>
                )}

              {selectedEntry.status === 'Diajukan' &&
                canPerformAction(currentUser.role, 'approve_journal') && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onJournalAction(selectedEntry, 'reject');
                        setSelectedEntry(null);
                      }}
                      className="rounded-md border border-red-300 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      Tolak ke Draft
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onJournalAction(selectedEntry, 'approve');
                        setSelectedEntry(null);
                      }}
                      className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      Setujui Jurnal
                    </button>
                  </>
                )}

              {selectedEntry.status === 'Disetujui' &&
                canPerformAction(currentUser.role, 'post_journal') && (
                  <button
                    type="button"
                    onClick={() => {
                      onJournalAction(selectedEntry, 'post');
                      setSelectedEntry(null);
                    }}
                    className="rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                  >
                    Posting ke Buku Besar
                  </button>
                )}

              {selectedEntry.status === 'Diposting' &&
                !selectedEntry.reversedBy &&
                canPerformAction(currentUser.role, 'reverse_journal') && (
                  <button
                    type="button"
                    onClick={() => {
                      onJournalAction(selectedEntry, 'reverse');
                      setSelectedEntry(null);
                    }}
                    className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    Buat Jurnal Balik
                  </button>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
