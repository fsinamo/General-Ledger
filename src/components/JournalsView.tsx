import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  FileUp,
  Plus,
  Repeat,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  GLDatabase,
  JournalEntry,
  JournalLine,
  JournalType,
  UserAccount,
} from '../types/gl';
import {
  canPerformAction,
  findPeriodForDate,
  nextJournalNumber,
  validateJournalBeforePosting,
} from '../services/glEngine';
import { formatIDR, generateId, parseCSVText, roundMoney, toCents } from '../utils/format';

interface JournalsViewProps {
  db: GLDatabase;
  currentUser: UserAccount;
  onSaveDraft: (entry: JournalEntry, isNew: boolean) => Promise<void>;
  onDeleteDraft: (entry: JournalEntry) => void;
  onJournalAction: (
    entry: JournalEntry,
    action: 'submit' | 'approve' | 'reject' | 'post' | 'reverse'
  ) => void;
}

const JOURNAL_TEMPLATES: { label: string; type: JournalType; desc: string; lines: { code: string; d: number; c: number; desc: string }[] }[] = [
  {
    label: 'Setoran Modal Awal',
    type: 'Saldo Awal',
    desc: 'Setoran modal pemilik ke rekening bank operasional',
    lines: [
      { code: '1102', d: 500000000, c: 0, desc: 'Penerimaan modal disetor di Bank Mandiri' },
      { code: '3101', d: 0, c: 500000000, desc: 'Pengakuan modal disetor pemilik' },
    ],
  },
  {
    label: 'Biaya Gaji Bulanan',
    type: 'Umum',
    desc: 'Pembayaran gaji dan tunjangan karyawan bulanan',
    lines: [
      { code: '6101', d: 45000000, c: 0, desc: 'Beban gaji departemen operasional & keuangan' },
      { code: '1102', d: 0, c: 45000000, desc: 'Transfer payroll dari Bank Mandiri' },
    ],
  },
  {
    label: 'Penyesuaian Akrual Listrik & Internet',
    type: 'Penyesuaian',
    desc: 'Akrual tagihan utilitas akhir bulan',
    lines: [
      { code: '6103', d: 3500000, c: 0, desc: 'Beban listrik & internet periode berjalan' },
      { code: '2130', d: 0, c: 3500000, desc: 'Beban masih harus dibayar' },
    ],
  },
];

export const JournalsView: React.FC<JournalsViewProps> = ({
  db,
  currentUser,
  onSaveDraft,
  onDeleteDraft,
  onJournalAction,
}) => {
  const canCreate = canPerformAction(currentUser.role, 'create_journal');
  const postableAccounts = useMemo(
    () => db.accounts.filter((a) => a.isActive && a.isPostable).sort((a, b) => a.code.localeCompare(b.code)),
    [db.accounts]
  );
  const branches = useMemo(() => db.dimensions.filter((d) => d.type === 'Cabang' && d.isActive), [db.dimensions]);
  const departments = useMemo(() => db.dimensions.filter((d) => d.type === 'Departemen' && d.isActive), [db.dimensions]);

  const [showComposer, setShowComposer] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [type, setType] = useState<JournalType>('Umum');
  const [description, setDescription] = useState('');
  const [sourceType, setSourceType] = useState('MANUAL');
  const [sourceId, setSourceId] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [lines, setLines] = useState<JournalLine[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [recurringInterval, setRecurringInterval] = useState<'Bulanan' | 'Triwulanan'>('Bulanan');

  const initBlankComposer = () => {
    const entryId = generateId('JRN');
    const defBranch = branches[0]?.code || 'JKT';
    const defDept = departments[0]?.code || 'FIN';
    setEditingId(null);
    setDate(new Date().toISOString().slice(0, 10));
    setType('Umum');
    setDescription('');
    setSourceType('MANUAL');
    setSourceId('');
    setEvidenceUrl('');
    setFormError(null);
    setLines([
      {
        id: generateId('LN'),
        entryId,
        lineNo: 1,
        accountId: '',
        accountCode: '1102',
        accountName: db.accounts.find((a) => a.code === '1102')?.name || '',
        description: '',
        debit: 0,
        credit: 0,
        currency: 'IDR',
        rate: 1,
        baseDebit: 0,
        baseCredit: 0,
        dimensions: { cabang: defBranch, departemen: defDept },
      },
      {
        id: generateId('LN'),
        entryId,
        lineNo: 2,
        accountId: '',
        accountCode: '4101',
        accountName: db.accounts.find((a) => a.code === '4101')?.name || '',
        description: '',
        debit: 0,
        credit: 0,
        currency: 'IDR',
        rate: 1,
        baseDebit: 0,
        baseCredit: 0,
        dimensions: { cabang: defBranch, departemen: defDept },
      },
    ]);
    setShowComposer(true);
  };

  const applyTemplate = (tpl: (typeof JOURNAL_TEMPLATES)[number]) => {
    const entryId = generateId('JRN');
    const defBranch = branches[0]?.code || 'JKT';
    const defDept = departments[0]?.code || 'FIN';
    setEditingId(null);
    setType(tpl.type);
    setDescription(tpl.desc);
    setLines(
      tpl.lines.map((l, idx) => {
        const acc = db.accounts.find((a) => a.code === l.code);
        return {
          id: generateId('LN'),
          entryId,
          lineNo: idx + 1,
          accountId: acc?.id || '',
          accountCode: l.code,
          accountName: acc?.name || '',
          description: l.desc,
          debit: l.d,
          credit: l.c,
          currency: 'IDR',
          rate: 1,
          baseDebit: l.d,
          baseCredit: l.c,
          dimensions: { cabang: defBranch, departemen: defDept },
        };
      })
    );
    setShowComposer(true);
  };

  const editDraft = (entry: JournalEntry) => {
    setEditingId(entry.id);
    setDate(entry.date);
    setType(entry.type);
    setDescription(entry.description);
    setSourceType(entry.sourceType || 'MANUAL');
    setSourceId(entry.sourceId || '');
    setEvidenceUrl(entry.evidenceUrl || '');
    setLines(entry.lines.map((l) => ({ ...l })));
    setFormError(null);
    setShowComposer(true);
  };

  const addLine = () => {
    const entryId = lines[0]?.entryId || generateId('JRN');
    const defBranch = branches[0]?.code || 'JKT';
    const defDept = departments[0]?.code || 'FIN';
    const firstAcc = postableAccounts[0];
    setLines((prev) => [
      ...prev,
      {
        id: generateId('LN'),
        entryId,
        lineNo: prev.length + 1,
        accountId: firstAcc?.id || '',
        accountCode: firstAcc?.code || '',
        accountName: firstAcc?.name || '',
        description: '',
        debit: 0,
        credit: 0,
        currency: 'IDR',
        rate: 1,
        baseDebit: 0,
        baseCredit: 0,
        dimensions: { cabang: defBranch, departemen: defDept },
      },
    ]);
  };

  const updateLine = (idx: number, patch: Partial<JournalLine>) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const next = { ...l, ...patch };
        if (patch.accountCode !== undefined) {
          const acc = db.accounts.find((a) => a.code === patch.accountCode);
          next.accountId = acc?.id || '';
          next.accountName = acc?.name || '';
          if (acc?.currency && acc.currency !== 'IDR') {
            next.currency = acc.currency;
            const fx = db.exchangeRates.find((r) => r.currency === acc.currency);
            if (fx) next.rate = fx.rate;
          }
        }
        if (patch.currency !== undefined) {
          if (patch.currency === 'IDR') {
            next.rate = 1;
          } else {
            const fx = db.exchangeRates.find((r) => r.currency === patch.currency);
            if (fx) next.rate = fx.rate;
          }
        }
        next.baseDebit = roundMoney(Number(next.debit || 0) * Number(next.rate || 1));
        next.baseCredit = roundMoney(Number(next.credit || 0) * Number(next.rate || 1));
        return next;
      })
    );
  };

  const handleImportCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const rows = parseCSVText(text);
    if (rows.length < 2) {
      setFormError('File CSV kosong atau tidak memiliki baris data.');
      return;
    }
    const entryId = lines[0]?.entryId || generateId('JRN');
    const defBranch = branches[0]?.code || 'JKT';
    const defDept = departments[0]?.code || 'FIN';
    // Expected columns: accountCode, description, debit, credit, cabang, departemen
    const imported: JournalLine[] = [];
    for (let i = 1; i < rows.length; i++) {
      const cols = rows[i];
      const accCode = String(cols[0] || '').trim();
      if (!accCode) continue;
      const acc = db.accounts.find((a) => a.code === accCode);
      const d = Number(String(cols[2] || '0').replace(/[^0-9.-]/g, '')) || 0;
      const c = Number(String(cols[3] || '0').replace(/[^0-9.-]/g, '')) || 0;
      imported.push({
        id: generateId('LN'),
        entryId,
        lineNo: imported.length + 1,
        accountId: acc?.id || '',
        accountCode: accCode,
        accountName: acc?.name || 'Akun Tidak Dikenal',
        description: cols[1] || '',
        debit: d,
        credit: c,
        currency: 'IDR',
        rate: 1,
        baseDebit: roundMoney(d),
        baseCredit: roundMoney(c),
        dimensions: {
          cabang: cols[4] || defBranch,
          departemen: cols[5] || defDept,
        },
      });
    }
    if (imported.length > 0) {
      setLines(imported);
      setFormError(null);
    }
    e.target.value = '';
  };

  const totals = useMemo(() => {
    let d = 0;
    let c = 0;
    for (const l of lines) {
      d = roundMoney(d + l.baseDebit);
      c = roundMoney(c + l.baseCredit);
    }
    return { d, c, balanced: toCents(d) === toCents(c) && toCents(d) > 0 };
  }, [lines]);

  const matchedPeriod = useMemo(() => findPeriodForDate(db.fiscalPeriods, date), [db.fiscalPeriods, date]);

  const buildDraftEntry = (): JournalEntry => {
    const existing = editingId ? db.journalEntries.find((j) => j.id === editingId) : undefined;
    const entryId = existing?.id || lines[0]?.entryId || generateId('JRN');
    const number = existing?.number || nextJournalNumber(db, type, date);
    return {
      id: entryId,
      number,
      date,
      periodId: matchedPeriod?.id || `PER-${date.slice(0, 7)}`,
      type,
      status: 'Draft',
      description: description.trim(),
      sourceType: type === 'Berulang' ? `RECURRING_${recurringInterval.toUpperCase()}` : sourceType,
      sourceId: sourceId.trim(),
      evidenceUrl: evidenceUrl.trim(),
      createdBy: existing?.createdBy || currentUser.email,
      createdAt: existing?.createdAt || new Date().toISOString(),
      totalBaseDebit: totals.d,
      totalBaseCredit: totals.c,
      lines: lines.map((l, i) => ({ ...l, entryId, lineNo: i + 1 })),
    };
  };

  const validationPreview = useMemo(() => {
    if (!showComposer) return { valid: true, errors: [] };
    const candidate = buildDraftEntry();
    return validateJournalBeforePosting(candidate, db);
  }, [showComposer, date, type, description, sourceId, lines, db]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setFormError('Deskripsi jurnal wajib diisi.');
      return;
    }
    const candidate = buildDraftEntry();
    const check = validateJournalBeforePosting(candidate, db);
    if (!check.valid) {
      setFormError(check.errors[0]);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await onSaveDraft(candidate, !editingId);
      setShowComposer(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan jurnal ke Google Sheets.');
    } finally {
      setSaving(false);
    }
  };

  const sortedEntries = useMemo(
    () =>
      [...db.journalEntries].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
      ),
    [db.journalEntries]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Jurnal & Proses Posting
          </h2>
          <p className="text-xs text-slate-500">
            Alur persetujuan: Draft → Diajukan → Disetujui → Diposting · Jurnal diposting bersifat permanen dan hanya dapat dikoreksi dengan Jurnal Balik.
          </p>
        </div>

        {canCreate && (
          <div className="flex flex-wrap items-center gap-2">
            {JOURNAL_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5 text-slate-500" />
                <span>{tpl.label}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={initBlankComposer}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Jurnal Baru</span>
            </button>
          </div>
        )}
      </div>

      {!canCreate && currentUser.role === 'Administrator' && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          Peran <strong>Administrator</strong> hanya memiliki wewenang pengguna dan konfigurasi tanpa hak transaksi jurnal (sesuai pemisahan wewenang kerangka GL).
        </div>
      )}

      {showComposer && (
        <form
          onSubmit={handleSave}
          className="rounded-lg border border-slate-300 bg-white p-6 space-y-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              {editingId ? 'Edit Draft Jurnal' : 'Entri Jurnal Baru'}
            </h3>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                <FileUp className="h-3.5 w-3.5 text-sky-700" />
                <span>Impor Baris CSV</span>
                <input type="file" accept=".csv,.txt" onChange={handleImportCSV} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => setShowComposer(false)}
                className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Tanggal Transaksi</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
              />
              <span className="mt-1 block text-[11px] text-slate-500">
                Periode: {matchedPeriod ? `${matchedPeriod.label} (${matchedPeriod.status})` : 'Tidak ditemukan'}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Jenis Jurnal</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as JournalType)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
              >
                <option value="Umum">Umum</option>
                <option value="Penyesuaian">Penyesuaian</option>
                <option value="Berulang">Berulang (Jadwal)</option>
                <option value="Saldo Awal">Saldo Awal</option>
                <option value="Penutup">Penutup</option>
              </select>
            </div>

            {type === 'Berulang' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700">Jadwal Pengulangan</label>
                <select
                  value={recurringInterval}
                  onChange={(e) => setRecurringInterval(e.target.value as 'Bulanan' | 'Triwulanan')}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                >
                  <option value="Bulanan">Setiap Bulan</option>
                  <option value="Triwulanan">Setiap Triwulan</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700">Referensi Sumber (Opsional)</label>
                <input
                  type="text"
                  value={sourceId}
                  onChange={(e) => setSourceId(e.target.value)}
                  placeholder="Contoh: INV-2026-001"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700">Tautan Lampiran Bukti</label>
              <input
                type="text"
                value={evidenceUrl}
                onChange={(e) => setEvidenceUrl(e.target.value)}
                placeholder="URL Drive / No. Arsip Fisik"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Keterangan Umum Jurnal</label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Jelaskan tujuan transaksi jurnal secara jelas..."
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-2.5 py-2 text-left">Akun Detail</th>
                  <th className="px-2.5 py-2 text-left">Deskripsi Baris</th>
                  <th className="px-2.5 py-2 text-left">Cabang / Dept</th>
                  <th className="px-2.5 py-2 text-left">Kurs</th>
                  <th className="px-2.5 py-2 text-right">Debit</th>
                  <th className="px-2.5 py-2 text-right">Kredit</th>
                  <th className="px-2.5 py-2 text-right">Base IDR</th>
                  <th className="px-2.5 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((line, idx) => (
                  <tr key={line.id}>
                    <td className="p-2 min-w-[210px]">
                      <select
                        value={line.accountCode}
                        onChange={(e) => updateLine(idx, { accountCode: e.target.value })}
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="">-- Pilih Akun Detail --</option>
                        {postableAccounts.map((a) => (
                          <option key={a.id} value={a.code} disabled={a.isControl && type === 'Umum'}>
                            {a.code} — {a.name} {a.isControl ? `[Kontrol: ${a.controlType}]` : ''}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-2 min-w-[160px]">
                      <input
                        type="text"
                        value={line.description}
                        onChange={(e) => updateLine(idx, { description: e.target.value })}
                        placeholder="Catatan baris"
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                      />
                    </td>
                    <td className="p-2 min-w-[150px]">
                      <div className="flex gap-1">
                        <select
                          value={line.dimensions?.cabang || ''}
                          onChange={(e) =>
                            updateLine(idx, {
                              dimensions: { ...line.dimensions, cabang: e.target.value },
                            })
                          }
                          className="w-1/2 rounded border border-slate-300 bg-white px-1.5 py-1.5 text-xs"
                        >
                          {branches.map((b) => (
                            <option key={b.id} value={b.code}>
                              {b.code}
                            </option>
                          ))}
                        </select>
                        <select
                          value={line.dimensions?.departemen || ''}
                          onChange={(e) =>
                            updateLine(idx, {
                              dimensions: { ...line.dimensions, departemen: e.target.value },
                            })
                          }
                          className="w-1/2 rounded border border-slate-300 bg-white px-1.5 py-1.5 text-xs"
                        >
                          {departments.map((d) => (
                            <option key={d.id} value={d.code}>
                              {d.code}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td className="p-2 min-w-[100px]">
                      <div className="flex gap-1">
                        <select
                          value={line.currency}
                          onChange={(e) => updateLine(idx, { currency: e.target.value })}
                          className="rounded border border-slate-300 bg-white px-1.5 py-1.5 text-xs font-mono"
                        >
                          <option value="IDR">IDR</option>
                          <option value="USD">USD</option>
                          <option value="SGD">SGD</option>
                          <option value="EUR">EUR</option>
                        </select>
                        <input
                          type="number"
                          min="1"
                          step="any"
                          value={line.rate}
                          onChange={(e) => updateLine(idx, { rate: Number(e.target.value) || 1 })}
                          className="w-16 rounded border border-slate-300 px-1.5 py-1.5 font-mono text-xs text-right"
                        />
                      </div>
                    </td>
                    <td className="p-2 w-32">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={line.debit || ''}
                        onChange={(e) =>
                          updateLine(idx, {
                            debit: Number(e.target.value) || 0,
                            credit: Number(e.target.value) > 0 ? 0 : line.credit,
                          })
                        }
                        className="w-full rounded border border-slate-300 px-2 py-1.5 font-mono text-xs text-right"
                      />
                    </td>
                    <td className="p-2 w-32">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={line.credit || ''}
                        onChange={(e) =>
                          updateLine(idx, {
                            credit: Number(e.target.value) || 0,
                            debit: Number(e.target.value) > 0 ? 0 : line.debit,
                          })
                        }
                        className="w-full rounded border border-slate-300 px-2 py-1.5 font-mono text-xs text-right"
                      />
                    </td>
                    <td className="p-2 font-mono text-right text-slate-700 whitespace-nowrap tabular-nums">
                      {line.baseDebit > 0
                        ? `D ${formatIDR(line.baseDebit)}`
                        : line.baseCredit > 0
                        ? `K ${formatIDR(line.baseCredit)}`
                        : '-'}
                    </td>
                    <td className="p-2 text-right">
                      {lines.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
                  <td colSpan={4} className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={addLine}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" /> Tambah Baris
                    </button>
                  </td>
                  <td className="px-2 py-2.5 font-mono text-right tabular-nums">
                    {formatIDR(totals.d)}
                  </td>
                  <td className="px-2 py-2.5 font-mono text-right tabular-nums">
                    {formatIDR(totals.c)}
                  </td>
                  <td colSpan={2} className="px-2 py-2.5 text-xs">
                    {totals.balanced ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Seimbang
                      </span>
                    ) : (
                      <span className="text-red-700">
                        Selisih {formatIDR(Math.abs(totals.d - totals.c))}
                      </span>
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {!validationPreview.valid && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-3 space-y-1 text-xs text-amber-900">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>Validasi Aturan Posting:</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {validationPreview.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {formError && (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowComposer(false)}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || !validationPreview.valid}
              className="rounded-md bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Menyimpan ke Google Sheets...' : 'Simpan Draft Jurnal'}
            </button>
          </div>
        </form>
      )}

      {/* Journal List */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-3 font-semibold">No. Jurnal</th>
                <th className="px-4 py-3 font-semibold">Tanggal</th>
                <th className="px-4 py-3 font-semibold">Jenis</th>
                <th className="px-4 py-3 font-semibold">Keterangan</th>
                <th className="px-4 py-3 font-semibold">Pembuat</th>
                <th className="px-4 py-3 font-semibold text-right">Nilai (IDR)</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Alur Kerja</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedEntries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    Belum ada jurnal tersimpan. Klik "Jurnal Baru" atau pilih templat di atas.
                  </td>
                </tr>
              ) : (
                sortedEntries.map((entry) => {
                  const isOwnJournal =
                    entry.createdBy.toLowerCase() === currentUser.email.toLowerCase();
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {entry.number}
                        {entry.reversalOf && (
                          <span className="block text-[10px] font-normal text-slate-500">
                            Balik dari {entry.reversalOf}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap tabular-nums">
                        {entry.date}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        {entry.type === 'Berulang' ? (
                          <span className="inline-flex items-center gap-1">
                            <Repeat className="h-3 w-3 text-sky-700" /> Berulang
                          </span>
                        ) : (
                          entry.type
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-800 max-w-xs">
                        <div className="truncate font-medium">{entry.description}</div>
                        {entry.rejectedReason && (
                          <div className="text-[11px] text-red-700">Ditolak: {entry.rejectedReason}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {entry.createdBy}
                      </td>
                      <td className="px-4 py-3 font-mono text-right font-medium text-slate-900 whitespace-nowrap tabular-nums">
                        {formatIDR(entry.totalBaseDebit)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-medium text-slate-800">{entry.status}</span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        {(entry.status === 'Draft' || entry.status === 'Ditolak') && canCreate && (
                          <>
                            <button
                              type="button"
                              onClick={() => editDraft(entry)}
                              className="rounded border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => onJournalAction(entry, 'submit')}
                              className="inline-flex items-center gap-1 rounded bg-sky-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-800 cursor-pointer"
                            >
                              <Send className="h-3 w-3" /> Ajukan
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteDraft(entry)}
                              className="rounded border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              Hapus
                            </button>
                          </>
                        )}

                        {entry.status === 'Diajukan' &&
                          canPerformAction(currentUser.role, 'approve_journal') && (
                            <>
                              <button
                                type="button"
                                onClick={() => onJournalAction(entry, 'reject')}
                                className="rounded border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                              >
                                Tolak
                              </button>
                              <button
                                type="button"
                                disabled={isOwnJournal}
                                title={
                                  isOwnJournal
                                    ? 'Pembuat jurnal tidak boleh menyetujui jurnalnya sendiri'
                                    : 'Setujui jurnal'
                                }
                                onClick={() => onJournalAction(entry, 'approve')}
                                className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                              >
                                <ShieldCheck className="h-3 w-3" /> Setujui
                              </button>
                            </>
                          )}

                        {entry.status === 'Disetujui' &&
                          canPerformAction(currentUser.role, 'post_journal') && (
                            <button
                              type="button"
                              onClick={() => onJournalAction(entry, 'post')}
                              className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Posting
                            </button>
                          )}

                        {entry.status === 'Diposting' &&
                          !entry.reversedBy &&
                          canPerformAction(currentUser.role, 'reverse_journal') && (
                            <button
                              type="button"
                              onClick={() => onJournalAction(entry, 'reverse')}
                              className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" /> Jurnal Balik
                            </button>
                          )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
