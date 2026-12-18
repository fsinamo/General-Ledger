import React, { useMemo, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { GLDatabase } from '../types/gl';
import { computeAccountLedger, computeTrialBalance } from '../services/glEngine';
import { formatIDR, roundMoney } from '../utils/format';
import { exportToExcel } from '../utils/excelExport';

interface LedgerViewProps {
  db: GLDatabase;
}

export const LedgerView: React.FC<LedgerViewProps> = ({ db }) => {
  const [viewMode, setViewMode] = useState<'ledger' | 'trial_balance'>('ledger');
  const postableAccounts = useMemo(
    () => db.accounts.filter((a) => a.isPostable).sort((a, b) => a.code.localeCompare(b.code)),
    [db.accounts]
  );

  const [selectedAccountCode, setSelectedAccountCode] = useState(
    postableAccounts[0]?.code || '1102'
  );
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [periodId, setPeriodId] = useState('ALL');

  const ledger = useMemo(
    () => computeAccountLedger(db, selectedAccountCode, dateFrom, dateTo),
    [db, selectedAccountCode, dateFrom, dateTo]
  );

  const trialBalance = useMemo(
    () => computeTrialBalance(db, { periodId, dateFrom, dateTo }),
    [db, periodId, dateFrom, dateTo]
  );

  const tbTotals = useMemo(() => {
    return trialBalance.reduce(
      (acc, r) => ({
        opD: roundMoney(acc.opD + r.openingDebit),
        opC: roundMoney(acc.opC + r.openingCredit),
        mutD: roundMoney(acc.mutD + r.mutationDebit),
        mutC: roundMoney(acc.mutC + r.mutationCredit),
        clD: roundMoney(acc.clD + r.closingDebit),
        clC: roundMoney(acc.clC + r.closingCredit),
      }),
      { opD: 0, opC: 0, mutD: 0, mutC: 0, clD: 0, clC: 0 }
    );
  }, [trialBalance]);

  const handleExport = () => {
    if (viewMode === 'ledger') {
      const acc = db.accounts.find((a) => a.code === selectedAccountCode);
      exportToExcel(`Buku_Besar_${selectedAccountCode}.xlsx`, [
        {
          name: `Buku Besar ${selectedAccountCode}`,
          headers: [
            'Tanggal',
            'No. Jurnal',
            'Jenis',
            'Referensi',
            'Keterangan',
            'Cabang',
            'Departemen',
            'Debit (IDR)',
            'Kredit (IDR)',
            'Saldo Berjalan (IDR)',
          ],
          rows: [
            ['', 'SALDO AWAL', '', '', acc?.name || '', '', '', 0, 0, ledger.openingBalance],
            ...ledger.rows.map((r) => [
              r.date,
              r.journalNumber,
              r.type,
              r.sourceRef,
              r.description,
              r.cabang,
              r.departemen,
              r.debit,
              r.credit,
              r.runningBalance,
            ]),
          ],
        },
      ]);
    } else {
      exportToExcel(`Neraca_Saldo_${new Date().toISOString().slice(0, 10)}.xlsx`, [
        {
          name: 'Neraca Saldo',
          headers: [
            'Kode Akun',
            'Nama Akun',
            'Saldo Normal',
            'Awal Debit',
            'Awal Kredit',
            'Mutasi Debit',
            'Mutasi Kredit',
            'Akhir Debit',
            'Akhir Kredit',
          ],
          rows: [
            ...trialBalance.map((r) => [
              r.account.code,
              r.account.name,
              r.account.normalBalance,
              r.openingDebit,
              r.openingCredit,
              r.mutationDebit,
              r.mutationCredit,
              r.closingDebit,
              r.closingCredit,
            ]),
            [
              'TOTAL',
              '',
              '',
              tbTotals.opD,
              tbTotals.opC,
              tbTotals.mutD,
              tbTotals.mutC,
              tbTotals.clD,
              tbTotals.clC,
            ],
          ],
        },
      ]);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Buku Besar & Neraca Saldo
          </h2>
          <p className="text-xs text-slate-500">
            Hanya menghitung jurnal berstatus Diposting. Penelusuran lengkap ke dokumen sumber.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode('ledger')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === 'ledger' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Buku Besar Per Akun
            </button>
            <button
              type="button"
              onClick={() => setViewMode('trial_balance')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === 'trial_balance' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Neraca Saldo (Trial Balance)
            </button>
          </div>

          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-4 text-xs">
        {viewMode === 'ledger' ? (
          <div className="flex-1 min-w-[260px]">
            <label className="block font-semibold text-slate-600 mb-1">Pilih Akun Detail</label>
            <select
              value={selectedAccountCode}
              onChange={(e) => setSelectedAccountCode(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
            >
              {postableAccounts.map((a) => (
                <option key={a.id} value={a.code}>
                  {a.code} — {a.name} ({a.normalBalance})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="min-w-[220px]">
            <label className="block font-semibold text-slate-600 mb-1">Periode Fiskal</label>
            <select
              value={periodId}
              onChange={(e) => setPeriodId(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
            >
              <option value="ALL">Semua Periode</option>
              {db.fiscalPeriods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block font-semibold text-slate-600 mb-1">Dari Tanggal</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Sampai Tanggal</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
          />
        </div>
      </div>

      {viewMode === 'ledger' ? (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs">
            <span className="font-semibold text-slate-800">
              Mutasi Buku Besar · Saldo Awal: <span className="font-mono">{formatIDR(ledger.openingBalance)}</span>
            </span>
            <span className="font-semibold text-slate-900">
              Saldo Akhir: <span className="font-mono">{formatIDR(ledger.closingBalance)}</span>
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5 font-semibold">Tanggal</th>
                  <th className="px-4 py-2.5 font-semibold">No. Jurnal</th>
                  <th className="px-4 py-2.5 font-semibold">Referensi</th>
                  <th className="px-4 py-2.5 font-semibold">Keterangan</th>
                  <th className="px-4 py-2.5 font-semibold">Dimensi</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Debit</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Kredit</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Saldo Berjalan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                      Belum ada transaksi Diposting untuk akun {selectedAccountCode}.
                    </td>
                  </tr>
                ) : (
                  ledger.rows.map((r, i) => (
                    <tr key={`${r.journalId}-${i}`} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono text-slate-700">{r.date}</td>
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{r.journalNumber}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-500">{r.sourceRef}</td>
                      <td className="px-4 py-2.5 text-slate-800">{r.description}</td>
                      <td className="px-4 py-2.5 text-slate-500">{r.cabang}/{r.departemen}</td>
                      <td className="px-4 py-2.5 font-mono text-right tabular-nums">
                        {r.debit > 0 ? formatIDR(r.debit) : '-'}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-right tabular-nums">
                        {r.credit > 0 ? formatIDR(r.credit) : '-'}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-right font-semibold tabular-nums text-slate-900">
                        {formatIDR(r.runningBalance)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3 py-3 font-semibold">Kode</th>
                  <th className="px-3 py-3 font-semibold">Nama Akun</th>
                  <th className="px-3 py-3 font-semibold text-right">Awal Debit</th>
                  <th className="px-3 py-3 font-semibold text-right">Awal Kredit</th>
                  <th className="px-3 py-3 font-semibold text-right">Mutasi Debit</th>
                  <th className="px-3 py-3 font-semibold text-right">Mutasi Kredit</th>
                  <th className="px-3 py-3 font-semibold text-right">Akhir Debit</th>
                  <th className="px-3 py-3 font-semibold text-right">Akhir Kredit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {trialBalance.map((r) => (
                  <tr key={r.account.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-mono font-semibold text-slate-900">{r.account.code}</td>
                    <td className="px-3 py-2 text-slate-800">{r.account.name}</td>
                    <td className="px-3 py-2 font-mono text-right tabular-nums">{formatIDR(r.openingDebit)}</td>
                    <td className="px-3 py-2 font-mono text-right tabular-nums">{formatIDR(r.openingCredit)}</td>
                    <td className="px-3 py-2 font-mono text-right tabular-nums">{formatIDR(r.mutationDebit)}</td>
                    <td className="px-3 py-2 font-mono text-right tabular-nums">{formatIDR(r.mutationCredit)}</td>
                    <td className="px-3 py-2 font-mono text-right font-semibold tabular-nums">{formatIDR(r.closingDebit)}</td>
                    <td className="px-3 py-2 font-mono text-right font-semibold tabular-nums">{formatIDR(r.closingCredit)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                  <td colSpan={2} className="px-3 py-3 text-right">TOTAL NERACA SALDO:</td>
                  <td className="px-3 py-3 font-mono text-right tabular-nums">{formatIDR(tbTotals.opD)}</td>
                  <td className="px-3 py-3 font-mono text-right tabular-nums">{formatIDR(tbTotals.opC)}</td>
                  <td className="px-3 py-3 font-mono text-right tabular-nums">{formatIDR(tbTotals.mutD)}</td>
                  <td className="px-3 py-3 font-mono text-right tabular-nums">{formatIDR(tbTotals.mutC)}</td>
                  <td className="px-3 py-3 font-mono text-right tabular-nums">{formatIDR(tbTotals.clD)}</td>
                  <td className="px-3 py-3 font-mono text-right tabular-nums">{formatIDR(tbTotals.clC)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
