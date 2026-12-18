import React, { useMemo, useState } from 'react';
import { CheckSquare, Lock, Unlock } from 'lucide-react';
import { FiscalPeriod, GLDatabase, UserAccount } from '../types/gl';
import { canPerformAction, computeTrialBalance } from '../services/glEngine';
import { formatIDR, roundMoney } from '../utils/format';

interface ClosingViewProps {
  db: GLDatabase;
  currentUser: UserAccount;
  onChangePeriodStatus: (
    period: FiscalPeriod,
    newStatus: FiscalPeriod['status'],
    reason?: string
  ) => void;
  onRunYearEndClosing: (year: number) => void;
}

export const ClosingView: React.FC<ClosingViewProps> = ({
  db,
  currentUser,
  onChangePeriodStatus,
  onRunYearEndClosing,
}) => {
  const canClose = canPerformAction(currentUser.role, 'close_period');
  const [selectedPeriodId, setSelectedPeriodId] = useState(
    db.fiscalPeriods.find((p) => p.status === 'Terbuka')?.id || db.fiscalPeriods[0]?.id || ''
  );
  const [reopenReason, setReopenReason] = useState('');
  const [checks, setChecks] = useState<Record<number, boolean>>({
    1: false,
    2: false,
    3: false,
    4: false,
    5: false,
  });

  const selectedPeriod = db.fiscalPeriods.find((p) => p.id === selectedPeriodId);

  const pendingJournalsInPeriod = useMemo(
    () =>
      db.journalEntries.filter(
        (j) =>
          j.periodId === selectedPeriodId &&
          (j.status === 'Draft' || j.status === 'Diajukan' || j.status === 'Disetujui')
      ),
    [db.journalEntries, selectedPeriodId]
  );

  const failedSubledger = useMemo(
    () => db.subledgerEvents.filter((e) => e.status !== 'Berhasil Diposting'),
    [db.subledgerEvents]
  );

  const tb = useMemo(
    () => computeTrialBalance(db, { periodId: selectedPeriodId }),
    [db, selectedPeriodId]
  );

  const tbDiff = useMemo(() => {
    const d = tb.reduce((a, r) => roundMoney(a + r.closingDebit), 0);
    const c = tb.reduce((a, r) => roundMoney(a + r.closingCredit), 0);
    return roundMoney(d - c);
  }, [tb]);

  const checklistSteps = [
    {
      num: 1,
      title: 'Pastikan semua transaksi subledger sudah diposting',
      statusText:
        failedSubledger.length === 0 && pendingJournalsInPeriod.length === 0
          ? 'Tidak ada antrean gagal atau jurnal menggantung'
          : `${failedSubledger.length} subledger gagal · ${pendingJournalsInPeriod.length} jurnal belum diposting`,
    },
    {
      num: 2,
      title: 'Rekonsiliasi bank, piutang, utang, dan persediaan',
      statusText: `${db.cashBankTxs.filter((t) => !t.reconciled).length} transaksi kas/bank belum direkonsiliasi`,
    },
    {
      num: 3,
      title: 'Buat penyusutan, akrual, amortisasi, dan provisi',
      statusText: `${db.fixedAssets.length} aset tetap terdaftar`,
    },
    {
      num: 4,
      title: 'Revaluasi saldo mata uang asing (kurs akhir periode)',
      statusText: `${db.accounts.filter((a) => a.currency !== 'IDR' && a.isPostable).length} akun valas aktif`,
    },
    {
      num: 5,
      title: 'Periksa neraca saldo dan akun sementara',
      statusText: tbDiff === 0 ? 'Neraca saldo seimbang (Selisih Rp 0)' : `Selisih neraca saldo: ${formatIDR(tbDiff)}`,
    },
  ];

  const allChecked = Object.values(checks).every(Boolean);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Tutup Buku Periode & Akhir Tahun</h2>
          <p className="text-xs text-slate-500">
            Periode terkunci tidak menerima posting jurnal baru. Pembukaan kembali periode memerlukan wewenang Manajer Keuangan dan alasan tercatat.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedPeriodId}
            onChange={(e) => setSelectedPeriodId(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
          >
            {db.fiscalPeriods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} — [{p.status}]
              </option>
            ))}
          </select>

          {canClose && selectedPeriod && (
            <button
              type="button"
              onClick={() => onRunYearEndClosing(selectedPeriod.year)}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              Tutup Tahun Buku {selectedPeriod.year} (Pindah ke Laba Ditahan)
            </button>
          )}
        </div>
      </div>

      {!canClose && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          Hanya peran <strong>Manajer Keuangan</strong> yang dapat menutup, mengunci, atau membuka kembali periode fiskal.
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Prosedur Daftar Periksa Tutup Buku ({selectedPeriod?.label})
          </h3>

          <div className="divide-y divide-slate-100">
            {checklistSteps.map((step) => (
              <label
                key={step.num}
                className="flex items-start gap-3 py-3 cursor-pointer hover:bg-slate-50/60 px-2 rounded"
              >
                <input
                  type="checkbox"
                  checked={Boolean(checks[step.num])}
                  onChange={(e) => setChecks((prev) => ({ ...prev, [step.num]: e.target.checked }))}
                  className="mt-0.5 rounded border-slate-300"
                />
                <div className="flex-1">
                  <div className="text-xs font-semibold text-slate-900">
                    {step.num}. {step.title}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">{step.statusText}</div>
                </div>
              </label>
            ))}
          </div>

          {selectedPeriod && canClose && (
            <div className="border-t border-slate-200 pt-4 flex flex-wrap items-center gap-3">
              {selectedPeriod.status === 'Belum Dibuka' && (
                <button
                  type="button"
                  onClick={() => onChangePeriodStatus(selectedPeriod, 'Terbuka')}
                  className="inline-flex items-center gap-1.5 rounded-md bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 cursor-pointer"
                >
                  <Unlock className="h-3.5 w-3.5" /> Buka Periode Ini
                </button>
              )}

              {selectedPeriod.status === 'Terbuka' && (
                <>
                  <button
                    type="button"
                    onClick={() => onChangePeriodStatus(selectedPeriod, 'Ditutup Sementara')}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <CheckSquare className="h-3.5 w-3.5" /> Tutup Sementara
                  </button>
                  <button
                    type="button"
                    disabled={!allChecked || tbDiff !== 0 || pendingJournalsInPeriod.length > 0}
                    onClick={() => onChangePeriodStatus(selectedPeriod, 'Terkunci')}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  >
                    <Lock className="h-3.5 w-3.5" /> 6. Kunci Periode Permanen
                  </button>
                </>
              )}

              {(selectedPeriod.status === 'Terkunci' || selectedPeriod.status === 'Ditutup Sementara') && (
                <div className="w-full space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Otorisasi Pembukaan Kembali Periode (Alasan Wajib Tercatat)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={reopenReason}
                      onChange={(e) => setReopenReason(e.target.value)}
                      placeholder="Masukkan alasan audit pembukaan kembali periode..."
                      className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={!reopenReason.trim()}
                      onClick={() => {
                        onChangePeriodStatus(selectedPeriod, 'Terbuka', reopenReason.trim());
                        setReopenReason('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md bg-amber-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-40 cursor-pointer"
                    >
                      <Unlock className="h-3.5 w-3.5" /> Buka Kembali
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold text-slate-900">
            Status Seluruh Periode Fiskal
          </div>
          <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100">
            {db.fiscalPeriods.map((p) => (
              <div
                key={p.id}
                onClick={() => setSelectedPeriodId(p.id)}
                className={`flex items-center justify-between px-4 py-3 text-xs cursor-pointer ${
                  p.id === selectedPeriodId ? 'bg-slate-50' : 'hover:bg-slate-50/50'
                }`}
              >
                <div>
                  <div className="font-semibold text-slate-900">{p.label}</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {p.startDate} s/d {p.endDate}
                  </div>
                </div>
                <span
                  className={`font-semibold ${
                    p.status === 'Terbuka'
                      ? 'text-emerald-700'
                      : p.status === 'Terkunci'
                      ? 'text-slate-900'
                      : 'text-slate-500'
                  }`}
                >
                  {p.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
