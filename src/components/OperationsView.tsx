import React, { useMemo, useState } from 'react';
import { Building2, CheckCircle2, Landmark, Plus, Wallet } from 'lucide-react';
import {
  BudgetItem,
  CashBankTx,
  FixedAsset,
  GLDatabase,
  UserAccount,
} from '../types/gl';
import { canPerformAction, computeTrialBalance } from '../services/glEngine';
import { formatIDR, generateId, roundMoney } from '../utils/format';

interface OperationsViewProps {
  db: GLDatabase;
  currentUser: UserAccount;
  onAddCashBankTx: (tx: CashBankTx) => Promise<void>;
  onToggleReconcile: (txId: string) => Promise<void>;
  onAddFixedAsset: (asset: FixedAsset) => Promise<void>;
  onRunMonthlyDepreciation: (date: string) => Promise<void>;
  onAddBudget: (item: BudgetItem) => Promise<void>;
}

export const OperationsView: React.FC<OperationsViewProps> = ({
  db,
  currentUser,
  onAddCashBankTx,
  onToggleReconcile,
  onAddFixedAsset,
  onRunMonthlyDepreciation,
  onAddBudget,
}) => {
  const [subTab, setSubTab] = useState<'cash' | 'assets' | 'budget'>('cash');
  const canOperate = canPerformAction(currentUser.role, 'manage_operations');
  const canConfig = canPerformAction(currentUser.role, 'manage_coa');

  // Cash Bank state
  const [txType, setTxType] = useState<CashBankTx['txType']>('Kas Masuk');
  const [bankAcc, setBankAcc] = useState('1102');
  const [counterAcc, setCounterAcc] = useState('4101');
  const [cashDate, setCashDate] = useState(new Date().toISOString().slice(0, 10));
  const [cashRef, setCashRef] = useState('');
  const [cashDesc, setCashDesc] = useState('');
  const [cashAmount, setCashAmount] = useState('');

  // Fixed Asset state
  const [assetCode, setAssetCode] = useState('');
  const [assetName, setAssetName] = useState('');
  const [assetCat, setAssetCat] = useState('Peralatan & Mesin');
  const [assetCost, setAssetCost] = useState('');
  const [assetLife, setAssetLife] = useState('48');
  const [assetMethod, setAssetMethod] = useState<'Garis Lurus' | 'Saldo Menurun'>('Garis Lurus');

  // Budget state
  const [budPeriod, setBudPeriod] = useState(db.fiscalPeriods.find((p) => p.status === 'Terbuka')?.id || db.fiscalPeriods[0]?.id || '');
  const [budAcc, setBudAcc] = useState('6101');
  const [budCabang, setBudCabang] = useState('JKT');
  const [budAmount, setBudAmount] = useState('');
  const [budEnf, setBudEnf] = useState<'Peringatan' | 'Blokir'>('Peringatan');

  const tb = useMemo(() => computeTrialBalance(db, { periodId: budPeriod }), [db, budPeriod]);
  const cashAccounts = useMemo(
    () => db.accounts.filter((a) => ['1101', '1102', '1103'].includes(a.code)),
    [db.accounts]
  );
  const postableAccounts = useMemo(
    () => db.accounts.filter((a) => a.isPostable && a.isActive).sort((a, b) => a.code.localeCompare(b.code)),
    [db.accounts]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Kas & Bank, Aset Tetap, dan Anggaran
          </h2>
          <p className="text-xs text-slate-500">
            Pengelolaan transaksi kas/bank dan rekonsiliasi, penyusutan aset tetap otomatis, serta kontrol realisasi anggaran.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setSubTab('cash')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              subTab === 'cash' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Landmark className="h-3.5 w-3.5" />
            <span>Kas & Bank</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('assets')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              subTab === 'assets' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Aset Tetap</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('budget')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              subTab === 'budget' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Wallet className="h-3.5 w-3.5" />
            <span>Anggaran</span>
          </button>
        </div>
      </div>

      {subTab === 'cash' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {canOperate && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const amt = Number(cashAmount) || 0;
                if (amt <= 0 || !cashRef.trim()) return;
                await onAddCashBankTx({
                  id: generateId('CB'),
                  date: cashDate,
                  txType,
                  bankAccountCode: bankAcc,
                  counterAccountCode: counterAcc,
                  reference: cashRef.trim(),
                  description: cashDesc.trim() || `${txType} ${cashRef.trim()}`,
                  amount: amt,
                  reconciled: false,
                  createdBy: currentUser.email,
                });
                setCashRef('');
                setCashDesc('');
                setCashAmount('');
              }}
              className="lg:col-span-4 rounded-lg border border-slate-200 bg-white p-5 space-y-3"
            >
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Catat Bukti Kas / Bank
              </h3>
              <select
                value={txType}
                onChange={(e) => setTxType(e.target.value as CashBankTx['txType'])}
                className="w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                <option value="Kas Masuk">Bukti Kas/Bank Masuk</option>
                <option value="Kas Keluar">Bukti Kas/Bank Keluar</option>
                <option value="Transfer Antar Rekening">Transfer Antar Rekening</option>
                <option value="Kas Kecil">Pengisian / Biaya Kas Kecil</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={cashDate}
                  onChange={(e) => setCashDate(e.target.value)}
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder="No. Bukti (BKM-01)"
                  value={cashRef}
                  onChange={(e) => setCashRef(e.target.value)}
                  className="rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Akun Kas / Bank</label>
                <select
                  value={bankAcc}
                  onChange={(e) => setBankAcc(e.target.value)}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {cashAccounts.map((a) => (
                    <option key={a.id} value={a.code}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Akun Lawan</label>
                <select
                  value={counterAcc}
                  onChange={(e) => setCounterAcc(e.target.value)}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {postableAccounts.filter((a) => !a.isControl).map((a) => (
                    <option key={a.id} value={a.code}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="number"
                required
                min="1"
                placeholder="Nominal (IDR)"
                value={cashAmount}
                onChange={(e) => setCashAmount(e.target.value)}
                className="w-full rounded border border-slate-300 px-3 py-1.5 font-mono text-xs text-right"
              />
              <input
                type="text"
                placeholder="Keterangan"
                value={cashDesc}
                onChange={(e) => setCashDesc(e.target.value)}
                className="w-full rounded border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="w-full rounded-md bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Simpan & Buat Jurnal Otomatis
              </button>
            </form>
          )}

          <div className={`${canOperate ? 'lg:col-span-8' : 'lg:col-span-12'} overflow-hidden rounded-lg border border-slate-200 bg-white`}>
            <div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold text-slate-900">
              Buku Kas/Bank & Rekonsiliasi Mutasi ({db.cashBankTxs.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-4 py-2.5 font-semibold">Tanggal</th>
                    <th className="px-4 py-2.5 font-semibold">No. Bukti</th>
                    <th className="px-4 py-2.5 font-semibold">Jenis</th>
                    <th className="px-4 py-2.5 font-semibold">Akun</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Nominal</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Rekonsiliasi Bank</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {db.cashBankTxs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        Belum ada transaksi kas dan bank.
                      </td>
                    </tr>
                  ) : (
                    db.cashBankTxs.map((tx) => (
                      <tr key={tx.id}>
                        <td className="px-4 py-2.5 font-mono text-slate-600">{tx.date}</td>
                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{tx.reference}</td>
                        <td className="px-4 py-2.5 text-slate-700">{tx.txType}</td>
                        <td className="px-4 py-2.5 font-mono text-slate-600">
                          {tx.bankAccountCode} ↔ {tx.counterAccountCode}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-right tabular-nums">{formatIDR(tx.amount)}</td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            disabled={!canOperate}
                            onClick={() => onToggleReconcile(tx.id)}
                            className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                              tx.reconciled
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-slate-300 bg-white text-slate-600'
                            }`}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            <span>{tx.reconciled ? 'Cocok Rekening' : 'Tandai Cocok'}</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'assets' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-600">
              Register Aset Tetap & Perhitungan Penyusutan Komersial Bulanan
            </span>
            {canOperate && db.fixedAssets.length > 0 && (
              <button
                type="button"
                onClick={() => onRunMonthlyDepreciation(new Date().toISOString().slice(0, 10))}
                className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Jalankan Penyusutan Bulan Ini
              </button>
            )}
          </div>

          {canOperate && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!assetCode.trim() || !assetName.trim()) return;
                await onAddFixedAsset({
                  id: generateId('FA'),
                  assetCode: assetCode.trim().toUpperCase(),
                  name: assetName.trim(),
                  category: assetCat,
                  acquisitionDate: new Date().toISOString().slice(0, 10),
                  acquisitionCost: Number(assetCost) || 0,
                  usefulLifeMonths: Number(assetLife) || 48,
                  method: assetMethod,
                  fiscalGroup: 'Kelompok 1 (4 Tahun)',
                  assetAccountCode: '1201',
                  accumDeprAccountCode: '1290',
                  deprExpenseAccountCode: '6104',
                  accumulatedDepr: 0,
                  status: 'Aktif',
                });
                setAssetCode('');
                setAssetName('');
                setAssetCost('');
              }}
              className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-6"
            >
              <input
                type="text"
                required
                placeholder="Kode Aset (FA-001)"
                value={assetCode}
                onChange={(e) => setAssetCode(e.target.value)}
                className="rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
              />
              <input
                type="text"
                required
                placeholder="Nama Aset Tetap"
                value={assetName}
                onChange={(e) => setAssetName(e.target.value)}
                className="sm:col-span-2 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                required
                placeholder="Harga Perolehan"
                value={assetCost}
                onChange={(e) => setAssetCost(e.target.value)}
                className="rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-right"
              />
              <select
                value={assetMethod}
                onChange={(e) => setAssetMethod(e.target.value as 'Garis Lurus' | 'Saldo Menurun')}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="Garis Lurus">Garis Lurus</option>
                <option value="Saldo Menurun">Saldo Menurun</option>
              </select>
              <div className="flex gap-2">
                <input
                  type="number"
                  min="1"
                  placeholder="Bulan"
                  value={assetLife}
                  onChange={(e) => setAssetLife(e.target.value)}
                  className="w-20 rounded border border-slate-300 px-2 py-1.5 font-mono text-xs text-right"
                />
                <button
                  type="submit"
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Tambah
                </button>
              </div>
            </form>
          )}

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-3 font-semibold">Kode</th>
                  <th className="px-4 py-3 font-semibold">Nama Aset</th>
                  <th className="px-4 py-3 font-semibold">Metode</th>
                  <th className="px-4 py-3 font-semibold text-right">Harga Perolehan</th>
                  <th className="px-4 py-3 font-semibold text-right">Akum. Penyusutan</th>
                  <th className="px-4 py-3 font-semibold text-right">Nilai Buku</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.fixedAssets.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Belum ada aset tetap terdaftar.
                    </td>
                  </tr>
                ) : (
                  db.fixedAssets.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{a.assetCode}</td>
                      <td className="px-4 py-2.5 text-slate-800">{a.name}</td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {a.method} ({a.usefulLifeMonths} bln)
                      </td>
                      <td className="px-4 py-2.5 font-mono text-right tabular-nums">{formatIDR(a.acquisitionCost)}</td>
                      <td className="px-4 py-2.5 font-mono text-right tabular-nums">{formatIDR(a.accumulatedDepr)}</td>
                      <td className="px-4 py-2.5 font-mono text-right font-semibold tabular-nums">
                        {formatIDR(roundMoney(a.acquisitionCost - a.accumulatedDepr))}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{a.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'budget' && (
        <div className="space-y-4">
          {canConfig && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const acc = db.accounts.find((a) => a.code === budAcc);
                await onAddBudget({
                  id: generateId('BUD'),
                  periodId: budPeriod,
                  accountCode: budAcc,
                  accountName: acc?.name || budAcc,
                  cabang: budCabang,
                  departemen: 'ALL',
                  amount: Number(budAmount) || 0,
                  enforcement: budEnf,
                });
                setBudAmount('');
              }}
              className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-5"
            >
              <select
                value={budPeriod}
                onChange={(e) => setBudPeriod(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {db.fiscalPeriods.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
              <select
                value={budAcc}
                onChange={(e) => setBudAcc(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {postableAccounts.filter((a) => a.code.startsWith('6') || a.code.startsWith('5')).map((a) => (
                  <option key={a.id} value={a.code}>{a.code} — {a.name}</option>
                ))}
              </select>
              <select
                value={budCabang}
                onChange={(e) => setBudCabang(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {db.dimensions.filter((d) => d.type === 'Cabang').map((b) => (
                  <option key={b.id} value={b.code}>{b.code}</option>
                ))}
              </select>
              <input
                type="number"
                required
                placeholder="Plafon Anggaran (IDR)"
                value={budAmount}
                onChange={(e) => setBudAmount(e.target.value)}
                className="rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-right"
              />
              <div className="flex gap-2">
                <select
                  value={budEnf}
                  onChange={(e) => setBudEnf(e.target.value as 'Peringatan' | 'Blokir')}
                  className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="Peringatan">Peringatan</option>
                  <option value="Blokir">Blokir</option>
                </select>
                <button
                  type="submit"
                  className="flex-1 rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Simpan
                </button>
              </div>
            </form>
          )}

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-3 font-semibold">Periode</th>
                  <th className="px-4 py-3 font-semibold">Akun Beban</th>
                  <th className="px-4 py-3 font-semibold">Cabang</th>
                  <th className="px-4 py-3 font-semibold text-right">Anggaran</th>
                  <th className="px-4 py-3 font-semibold text-right">Realisasi</th>
                  <th className="px-4 py-3 font-semibold text-right">Sisa</th>
                  <th className="px-4 py-3 font-semibold">Status Kontrol</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.budgets.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Belum ada alokasi anggaran yang ditetapkan.
                    </td>
                  </tr>
                ) : (
                  db.budgets.map((b) => {
                    const real = tb.find((r) => r.account.code === b.accountCode)?.netBalance || 0;
                    const remaining = roundMoney(b.amount - real);
                    const over = remaining < 0;
                    return (
                      <tr key={b.id}>
                        <td className="px-4 py-2.5 font-mono text-slate-700">{b.periodId}</td>
                        <td className="px-4 py-2.5">
                          <span className="font-mono font-semibold">{b.accountCode}</span> · {b.accountName}
                        </td>
                        <td className="px-4 py-2.5 font-mono">{b.cabang}</td>
                        <td className="px-4 py-2.5 font-mono text-right tabular-nums">{formatIDR(b.amount)}</td>
                        <td className="px-4 py-2.5 font-mono text-right tabular-nums">{formatIDR(real)}</td>
                        <td className={`px-4 py-2.5 font-mono text-right font-semibold tabular-nums ${over ? 'text-red-700' : 'text-emerald-700'}`}>
                          {formatIDR(remaining)}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={over ? 'font-semibold text-red-700' : 'text-slate-600'}>
                            {over ? `Melebihi Batas (${b.enforcement})` : `Aman (${b.enforcement})`}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
