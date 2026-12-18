import React, { useMemo, useState } from 'react';
import { RefreshCw, Send, ShieldCheck } from 'lucide-react';
import { GLDatabase, SubledgerEvent, UserAccount } from '../types/gl';
import { canPerformAction, computeTrialBalance } from '../services/glEngine';
import { formatIDR, roundMoney } from '../utils/format';

interface SubledgerViewProps {
  db: GLDatabase;
  currentUser: UserAccount;
  onTriggerSubledgerEvent: (input: {
    eventType: string;
    eventDate: string;
    sourceId: string;
    description: string;
    amount: number;
    includePPN: boolean;
    cabang: string;
    departemen: string;
  }) => Promise<void>;
  onRetryFailedEvent: (ev: SubledgerEvent) => Promise<void>;
}

export const SubledgerView: React.FC<SubledgerViewProps> = ({
  db,
  currentUser,
  onTriggerSubledgerEvent,
  onRetryFailedEvent,
}) => {
  const canOperate = canPerformAction(currentUser.role, 'manage_subledger');
  const branches = useMemo(() => db.dimensions.filter((d) => d.type === 'Cabang' && d.isActive), [db.dimensions]);
  const departments = useMemo(() => db.dimensions.filter((d) => d.type === 'Departemen' && d.isActive), [db.dimensions]);

  const [eventType, setEventType] = useState(db.postingRules[0]?.eventType || 'Faktur penjualan');
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [sourceId, setSourceId] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [includePPN, setIncludePPN] = useState(true);
  const [cabang, setCabang] = useState(branches[0]?.code || 'JKT');
  const [departemen, setDepartemen] = useState(departments[0]?.code || 'OPS');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedRule = db.postingRules.find((r) => r.eventType === eventType);
  const ppnRate = db.taxCodes.find((t) => t.code === 'PPN-OUT')?.ratePercent ?? 11;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount) || 0;
    if (numAmount <= 0 || !sourceId.trim()) {
      setErrorMsg('Nomor referensi dokumen dan nominal wajib diisi.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await onTriggerSubledgerEvent({
        eventType,
        eventDate,
        sourceId: sourceId.trim(),
        description: description.trim() || `${eventType} - ${sourceId.trim()}`,
        amount: numAmount,
        includePPN: Boolean(selectedRule?.taxAccountCode && includePPN),
        cabang,
        departemen,
      });
      setSourceId('');
      setDescription('');
      setAmount('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim peristiwa ke mesin posting.');
    } finally {
      setBusy(false);
    }
  };

  // Subledger vs Control Account Reconciliation
  const tb = useMemo(() => computeTrialBalance(db), [db]);
  const reconciliationRows = useMemo(() => {
    const controlAccounts = db.accounts.filter((a) => a.isControl);
    return controlAccounts.map((acc) => {
      const glRow = tb.find((r) => r.account.code === acc.code);
      const glBalance = glRow?.netBalance || 0;

      // Compute subledger expected balance from posted automatic events affecting this account
      let subBalance = 0;
      for (const j of db.journalEntries) {
        if (j.status !== 'Diposting' || j.type !== 'Otomatis') continue;
        for (const l of j.lines) {
          if (l.accountCode !== acc.code) continue;
          const delta =
            acc.normalBalance === 'Debit'
              ? roundMoney(l.baseDebit - l.baseCredit)
              : roundMoney(l.baseCredit - l.baseDebit);
          subBalance = roundMoney(subBalance + delta);
        }
      }
      return {
        account: acc,
        subBalance,
        glBalance,
        diff: roundMoney(glBalance - subBalance),
      };
    });
  }, [db, tb]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900">
          Integrasi Subledger & Mesin Posting Otomatis
        </h2>
        <p className="text-xs text-slate-500">
          Peristiwa operasional diterjemahkan otomatis menjadi jurnal seimbang dengan validasi idempoten (anti-posting ganda) dan rekonsiliasi akun kontrol.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Operational Event Emitter */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Kirim Peristiwa Operasional
            </h3>
            <span className="font-mono text-[11px] text-slate-500">Idempoten Aktif</span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Jenis Peristiwa</label>
            <select
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            >
              {db.postingRules.map((r) => (
                <option key={r.id} value={r.eventType}>
                  {r.eventType}
                </option>
              ))}
            </select>
            {selectedRule && (
              <p className="mt-1 text-[11px] text-slate-500">
                Pemetaan: Debit <span className="font-mono">{selectedRule.debitAccountCode}</span> · Kredit{' '}
                <span className="font-mono">{selectedRule.creditAccountCode}</span>
                {selectedRule.taxAccountCode ? ` · Pajak ${selectedRule.taxAccountCode}` : ''}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Tanggal</label>
              <input
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">No. Dokumen Sumber</label>
              <input
                type="text"
                required
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                placeholder="GRN-001 / INV-001"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Cabang</label>
              <select
                value={cabang}
                onChange={(e) => setCabang(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.code}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Departemen</label>
              <select
                value={departemen}
                onChange={(e) => setDepartemen(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.code}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Nominal DPP / Transaksi (IDR)</label>
            <input
              type="number"
              min="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="10000000"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-right"
            />
          </div>

          {selectedRule?.taxAccountCode && (
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includePPN}
                onChange={(e) => setIncludePPN(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Hitung PPN ({ppnRate}%) ke akun {selectedRule.taxAccountCode}</span>
            </label>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">Keterangan</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Keterangan peristiwa bisnis"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs"
            />
          </div>

          {errorMsg && (
            <div className="rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={!canOperate || busy}
            className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{busy ? 'Memproses Mesin Posting...' : 'Kirim & Posting Jurnal Otomatis'}</span>
          </button>
        </form>

        {/* Reconciliation & Queue */}
        <div className="lg:col-span-7 space-y-6">
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                <span>Rekonsiliasi Subledger vs Akun Kontrol GL</span>
              </div>
            </div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5 font-semibold">Akun Kontrol</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Saldo Subledger</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Saldo GL</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Selisih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reconciliationRows.map((row) => (
                  <tr key={row.account.id}>
                    <td className="px-4 py-2.5">
                      <span className="font-mono font-semibold text-slate-900">{row.account.code}</span>
                      <span className="text-slate-400 mx-1">·</span>
                      <span>{row.account.name}</span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums">{formatIDR(row.subBalance)}</td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums">{formatIDR(row.glBalance)}</td>
                    <td
                      className={`px-4 py-2.5 font-mono text-right font-semibold tabular-nums ${
                        row.diff === 0 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {formatIDR(row.diff)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold text-slate-900">
              Riwayat & Antrean Peristiwa Subledger ({db.subledgerEvents.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-4 py-2.5 font-semibold">Tanggal</th>
                    <th className="px-4 py-2.5 font-semibold">Peristiwa</th>
                    <th className="px-4 py-2.5 font-semibold">Referensi</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Total</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {db.subledgerEvents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        Belum ada peristiwa subledger yang dikirim.
                      </td>
                    </tr>
                  ) : (
                    db.subledgerEvents.map((ev) => (
                      <tr key={ev.id}>
                        <td className="px-4 py-2.5 font-mono text-slate-600">{ev.eventDate}</td>
                        <td className="px-4 py-2.5 text-slate-900">{ev.eventType}</td>
                        <td className="px-4 py-2.5 font-mono text-slate-700">{ev.sourceId}</td>
                        <td className="px-4 py-2.5 font-mono text-right tabular-nums">
                          {formatIDR(ev.amount + ev.taxAmount)}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`font-medium ${
                              ev.status === 'Berhasil Diposting' ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {ev.status}
                          </span>
                          {ev.journalNumber && (
                            <span className="block font-mono text-[10px] text-slate-500">
                              {ev.journalNumber}
                            </span>
                          )}
                          {ev.errorMessage && (
                            <span className="block text-[10px] text-red-600">{ev.errorMessage}</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {ev.status !== 'Berhasil Diposting' && canOperate && (
                            <button
                              type="button"
                              onClick={() => onRetryFailedEvent(ev)}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <RefreshCw className="h-3 w-3" /> Coba Lagi
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
