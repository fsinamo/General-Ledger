import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { GLDatabase } from '../types/gl';
import { computeFinancialStatements, computeTrialBalance } from '../services/glEngine';
import { formatIDR, formatNumber, roundMoney } from '../utils/format';
import { exportToExcel } from '../utils/excelExport';

interface ReportsViewProps {
  db: GLDatabase;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ db }) => {
  const [category, setCategory] = useState<'keuangan' | 'manajemen' | 'pajak'>('keuangan');
  const [periodId, setPeriodId] = useState('ALL');
  const [cabang, setCabang] = useState('ALL');

  const tb = useMemo(
    () => computeTrialBalance(db, { periodId, cabang }),
    [db, periodId, cabang]
  );
  const fs = useMemo(() => computeFinancialStatements(tb), [tb]);

  const branches = useMemo(() => db.dimensions.filter((d) => d.type === 'Cabang'), [db.dimensions]);

  // Dimensional P&L
  const dimensionalPL = useMemo(() => {
    return branches.map((b) => {
      const bTb = computeTrialBalance(db, { periodId, cabang: b.code });
      const bFs = computeFinancialStatements(bTb);
      return {
        branch: b,
        revenue: bFs.revenue,
        cogs: bFs.cogs,
        opEx: bFs.opEx,
        netProfit: bFs.netProfit,
      };
    });
  }, [db, branches, periodId]);

  // Tax recap (PPN Masukan 1140, PPN Keluaran 2120, Utang PPh 2121)
  const taxRecap = useMemo(() => {
    const ppnIn = tb.find((r) => r.account.code === '1140')?.netBalance || 0;
    const ppnOut = tb.find((r) => r.account.code === '2120')?.netBalance || 0;
    const pph = tb.find((r) => r.account.code === '2121')?.netBalance || 0;
    return {
      ppnIn,
      ppnOut,
      ppnKurangBayar: roundMoney(ppnOut - ppnIn),
      pph,
    };
  }, [tb]);

  const handleExportAllReportsExcel = () => {
    exportToExcel(`Laporan_Keuangan_NeracaGL_${new Date().toISOString().slice(0, 10)}.xlsx`, [
      {
        name: 'Laba Rugi',
        headers: ['Pos Laba Rugi', 'Nilai (IDR)'],
        rows: [
          ['Pendapatan Usaha', fs.revenue],
          ['Harga Pokok Penjualan', -fs.cogs],
          ['Laba Kotor', fs.grossProfit],
          ['Beban Operasional', -fs.opEx],
          ['Laba Operasional', fs.operatingProfit],
          ['Pendapatan Lain-lain', fs.otherIncome],
          ['Beban Lain-lain & Pajak', -fs.otherExAndTax],
          ['Laba Bersih Periode Berjalan', fs.netProfit],
        ],
      },
      {
        name: 'Posisi Keuangan',
        headers: ['Pos Neraca', 'Nilai (IDR)'],
        rows: [
          ['Total Aset', fs.totalAssets],
          ['Total Liabilitas', fs.totalLiabilities],
          ['Ekuitas Dasar', fs.baseEquity],
          ['Laba Tahun Berjalan', fs.netProfit],
          ['Total Liabilitas & Ekuitas', roundMoney(fs.totalLiabilities + fs.totalEquityWithCurrentEarnings)],
        ],
      },
      {
        name: 'Laba Rugi Dimensi',
        headers: ['Cabang', 'Pendapatan', 'HPP', 'Beban Operasional', 'Laba Bersih'],
        rows: dimensionalPL.map((d) => [d.branch.name, d.revenue, d.cogs, d.opEx, d.netProfit]),
      },
      {
        name: 'Rekap Pajak',
        headers: ['Jenis Pajak', 'Nilai (IDR)'],
        rows: [
          ['PPN Masukan (1140)', taxRecap.ppnIn],
          ['PPN Keluaran (2120)', taxRecap.ppnOut],
          ['PPN Kurang/(Lebih) Bayar', taxRecap.ppnKurangBayar],
          ['Utang Pemotongan PPh (2121)', taxRecap.pph],
        ],
      },
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Laporan Keuangan & Analisis</h2>
          <p className="text-xs text-slate-500">
            Laporan Posisi Keuangan, Laba Rugi, Perubahan Ekuitas, Arus Kas, Dimensi, Rasio, dan Rekap Pajak.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak / PDF</span>
          </button>
          <button
            type="button"
            onClick={handleExportAllReportsExcel}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Export Paket Laporan (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Filters & Category */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 no-print">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
          {[
            { id: 'keuangan', label: 'Laporan Keuangan' },
            { id: 'manajemen', label: 'Manajemen & Rasio' },
            { id: 'pajak', label: 'Rekap Pajak' },
          ].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id as typeof category)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                category === c.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <select
            value={periodId}
            onChange={(e) => setPeriodId(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5"
          >
            <option value="ALL">Akumulasi Semua Periode</option>
            {db.fiscalPeriods.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
          <select
            value={cabang}
            onChange={(e) => setCabang(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5"
          >
            <option value="ALL">Konsolidasi Semua Cabang</option>
            {branches.map((b) => (
              <option key={b.id} value={b.code}>{b.code} — {b.name}</option>
            ))}
          </select>
        </div>
      </div>

      {category === 'keuangan' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Laba Rugi */}
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
              <h3 className="font-display text-sm font-semibold text-slate-900">Laporan Laba Rugi</h3>
            </div>
            <div className="divide-y divide-slate-100 px-5 text-xs">
              <div className="flex justify-between py-2.5">
                <span className="text-slate-700">Pendapatan Usaha (4xxx)</span>
                <span className="font-mono font-medium tabular-nums">{formatIDR(fs.revenue)}</span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="text-slate-700">Harga Pokok Penjualan (5xxx)</span>
                <span className="font-mono text-red-700 tabular-nums">({formatIDR(fs.cogs)})</span>
              </div>
              <div className="flex justify-between py-2.5 font-semibold bg-slate-50/50">
                <span>Laba Kotor</span>
                <span className="font-mono tabular-nums">{formatIDR(fs.grossProfit)}</span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="text-slate-700">Beban Operasional (6xxx)</span>
                <span className="font-mono text-red-700 tabular-nums">({formatIDR(fs.opEx)})</span>
              </div>
              <div className="flex justify-between py-2.5 font-semibold bg-slate-50/50">
                <span>Laba Operasional</span>
                <span className="font-mono tabular-nums">{formatIDR(fs.operatingProfit)}</span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="text-slate-700">Pendapatan Lain-lain (7xxx)</span>
                <span className="font-mono tabular-nums">{formatIDR(fs.otherIncome)}</span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="text-slate-700">Beban Lain-lain & Pajak (8xxx)</span>
                <span className="font-mono text-red-700 tabular-nums">({formatIDR(fs.otherExAndTax)})</span>
              </div>
              <div className="flex justify-between py-3 font-bold text-slate-900 text-sm">
                <span>Laba Bersih</span>
                <span className="font-mono tabular-nums">{formatIDR(fs.netProfit)}</span>
              </div>
            </div>
          </div>

          {/* Posisi Keuangan & Perubahan Ekuitas + Arus Kas Ringkas */}
          <div className="space-y-6">
            <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Laporan Posisi Keuangan (Neraca)
                </h3>
              </div>
              <div className="divide-y divide-slate-100 px-5 text-xs">
                <div className="flex justify-between py-2.5">
                  <span className="text-slate-700">Aset Lancar (11xx)</span>
                  <span className="font-mono tabular-nums">{formatIDR(fs.currentAssets)}</span>
                </div>
                <div className="flex justify-between py-2.5 font-bold text-slate-900">
                  <span>Total Aset (1xxx)</span>
                  <span className="font-mono tabular-nums">{formatIDR(fs.totalAssets)}</span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-slate-700">Total Liabilitas (2xxx)</span>
                  <span className="font-mono tabular-nums">{formatIDR(fs.totalLiabilities)}</span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-slate-700">Modal & Laba Ditahan (3xxx)</span>
                  <span className="font-mono tabular-nums">{formatIDR(fs.baseEquity)}</span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-slate-700">Laba Tahun Berjalan</span>
                  <span className="font-mono tabular-nums">{formatIDR(fs.netProfit)}</span>
                </div>
                <div className="flex justify-between py-3 font-bold text-slate-900 text-sm">
                  <span>Total Liabilitas & Ekuitas</span>
                  <span className="font-mono tabular-nums">
                    {formatIDR(roundMoney(fs.totalLiabilities + fs.totalEquityWithCurrentEarnings))}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Ringkasan Kas & Perubahan Ekuitas
                </h3>
              </div>
              <div className="divide-y divide-slate-100 px-5 text-xs">
                <div className="flex justify-between py-2.5">
                  <span className="text-slate-700">Saldo Kas & Setara Kas Akhir (1101–1103)</span>
                  <span className="font-mono font-semibold tabular-nums">{formatIDR(fs.cashAndBank)}</span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-slate-700">Total Ekuitas Akhir (Termasuk Laba Berjalan)</span>
                  <span className="font-mono font-semibold tabular-nums">{formatIDR(fs.totalEquityWithCurrentEarnings)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {category === 'manajemen' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Current Ratio (Rasio Lancar)</div>
              <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatNumber(fs.currentRatio, 2)}x
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Debt to Equity Ratio</div>
              <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatNumber(fs.debtToEquity, 2)}x
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Net Profit Margin</div>
              <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatNumber(fs.netProfitMargin, 2)}%
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-900">
              Laba Rugi Per Dimensi Cabang
            </div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5 font-semibold">Cabang</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Pendapatan</th>
                  <th className="px-4 py-2.5 font-semibold text-right">HPP</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Beban Operasional</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Laba Bersih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dimensionalPL.map((d) => (
                  <tr key={d.branch.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {d.branch.code} · {d.branch.name}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums">{formatIDR(d.revenue)}</td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums">{formatIDR(d.cogs)}</td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums">{formatIDR(d.opEx)}</td>
                    <td className="px-4 py-2.5 font-mono text-right font-semibold tabular-nums">{formatIDR(d.netProfit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {category === 'pajak' && (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Rekapitulasi Pajak (PPN Masukan/Keluaran & PPh)
            </h3>
          </div>
          <div className="divide-y divide-slate-100 px-5 text-xs">
            <div className="flex justify-between py-3">
              <span className="text-slate-700">PPN Keluaran (Akun 2120)</span>
              <span className="font-mono font-semibold tabular-nums">{formatIDR(taxRecap.ppnOut)}</span>
            </div>
            <div className="flex justify-between py-3">
              <span className="text-slate-700">PPN Masukan (Akun 1140)</span>
              <span className="font-mono font-semibold tabular-nums">{formatIDR(taxRecap.ppnIn)}</span>
            </div>
            <div className="flex justify-between py-3 bg-slate-50 font-bold text-slate-900">
              <span>Selisih PPN Kurang / (Lebih) Bayar</span>
              <span className="font-mono tabular-nums">{formatIDR(taxRecap.ppnKurangBayar)}</span>
            </div>
            <div className="flex justify-between py-3">
              <span className="text-slate-700">Utang Pemotongan PPh Pasal 21/23 (Akun 2121)</span>
              <span className="font-mono font-semibold tabular-nums">{formatIDR(taxRecap.pph)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
