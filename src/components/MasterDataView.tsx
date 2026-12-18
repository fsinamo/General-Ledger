import React, { useState } from 'react';
import { Plus, Save } from 'lucide-react';
import {
  Account,
  AccountGroup,
  ControlAccountType,
  Dimension,
  DimensionType,
  ExchangeRate,
  GLDatabase,
  RateType,
  TaxCode,
  UserAccount,
} from '../types/gl';
import { canPerformAction } from '../services/glEngine';
import { formatNumber, generateId } from '../utils/format';

interface MasterDataViewProps {
  db: GLDatabase;
  currentUser: UserAccount;
  onSaveAccount: (acc: Account, isNew: boolean) => Promise<void>;
  onSaveDimension: (dim: Dimension) => Promise<void>;
  onSaveRate: (rate: ExchangeRate) => Promise<void>;
  onSaveTaxCode: (tax: TaxCode) => Promise<void>;
}

export const MasterDataView: React.FC<MasterDataViewProps> = ({
  db,
  currentUser,
  onSaveAccount,
  onSaveDimension,
  onSaveRate,
  onSaveTaxCode,
}) => {
  const [subTab, setSubTab] = useState<'coa' | 'periods' | 'dimensions' | 'fx' | 'tax' | 'rules'>('coa');
  const canEditCOA = canPerformAction(currentUser.role, 'manage_coa');

  // COA Form
  const [showAccForm, setShowAccForm] = useState(false);
  const [accCode, setAccCode] = useState('');
  const [accName, setAccName] = useState('');
  const [accGroup, setAccGroup] = useState<AccountGroup>('6xxx Beban Operasional');
  const [accType, setAccType] = useState<'Induk' | 'Detail'>('Detail');
  const [accControl, setAccControl] = useState<ControlAccountType>('');
  const [accCurrency, setAccCurrency] = useState('IDR');

  // Dimension Form
  const [dimType, setDimType] = useState<DimensionType>('Cabang');
  const [dimCode, setDimCode] = useState('');
  const [dimName, setDimName] = useState('');

  // FX Form
  const [fxCurr, setFxCurr] = useState('USD');
  const [fxType, setFxType] = useState<RateType>('Kurs Tengah');
  const [fxRate, setFxRate] = useState('15850');

  // Tax Form
  const [taxCode, setTaxCode] = useState('');
  const [taxName, setTaxName] = useState('');
  const [taxPct, setTaxPct] = useState('11');
  const [taxAcc, setTaxAcc] = useState('2120');

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accCode.trim() || !accName.trim()) return;
    const isDebitNormal =
      accGroup.startsWith('1') ||
      accGroup.startsWith('5') ||
      accGroup.startsWith('6') ||
      accGroup.startsWith('8');
    await onSaveAccount(
      {
        id: `ACC-${accCode.trim()}`,
        code: accCode.trim(),
        name: accName.trim(),
        group: accGroup,
        type: accType,
        parentId: '',
        normalBalance: isDebitNormal ? 'Debit' : 'Kredit',
        currency: accCurrency,
        isActive: true,
        isPostable: accType === 'Detail',
        isControl: accControl !== '',
        controlType: accControl,
        reportGroup: accGroup.replace(/^\d+xxx\s*/, ''),
      },
      true
    );
    setAccCode('');
    setAccName('');
    setShowAccForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Master Data Akuntansi</h2>
          <p className="text-xs text-slate-500">
            Bagan Akun (COA), Periode Fiskal, Dimensi, Kurs Mata Uang, Kode Pajak, dan Aturan Pemetaan.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
          {[
            { id: 'coa', label: 'Bagan Akun (COA)' },
            { id: 'periods', label: 'Periode Fiskal' },
            { id: 'dimensions', label: 'Dimensi' },
            { id: 'fx', label: 'Mata Uang & Kurs' },
            { id: 'tax', label: 'Kode Pajak' },
            { id: 'rules', label: 'Pemetaan & Nomor' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as typeof subTab)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                subTab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'coa' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-600">
              Menampilkan {db.accounts.length} akun · Hanya akun bertipe <strong>Detail</strong> yang dapat dijurnal.
            </span>
            {canEditCOA && (
              <button
                type="button"
                onClick={() => setShowAccForm(!showAccForm)}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Akun COA</span>
              </button>
            )}
          </div>

          {showAccForm && canEditCOA && (
            <form
              onSubmit={handleAddAccount}
              className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-6"
            >
              <input
                type="text"
                required
                placeholder="Kode (cth: 6105)"
                value={accCode}
                onChange={(e) => setAccCode(e.target.value)}
                className="rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
              />
              <input
                type="text"
                required
                placeholder="Nama Akun"
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                className="sm:col-span-2 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <select
                value={accGroup}
                onChange={(e) => setAccGroup(e.target.value as AccountGroup)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="1xxx Aset">1xxx Aset</option>
                <option value="2xxx Liabilitas">2xxx Liabilitas</option>
                <option value="3xxx Ekuitas">3xxx Ekuitas</option>
                <option value="4xxx Pendapatan">4xxx Pendapatan</option>
                <option value="5xxx Harga Pokok">5xxx Harga Pokok</option>
                <option value="6xxx Beban Operasional">6xxx Beban Operasional</option>
                <option value="7xxx Pendapatan Lain-lain">7xxx Pendapatan Lain-lain</option>
                <option value="8xxx Beban Lain-lain dan Pajak">8xxx Beban Lain-lain dan Pajak</option>
              </select>
              <select
                value={accType}
                onChange={(e) => setAccType(e.target.value as 'Induk' | 'Detail')}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="Detail">Detail (Bisa Dijurnal)</option>
                <option value="Induk">Induk (Header)</option>
              </select>
              <div className="flex gap-2">
                <select
                  value={accCurrency}
                  onChange={(e) => setAccCurrency(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
                >
                  <option value="IDR">IDR</option>
                  <option value="USD">USD</option>
                  <option value="SGD">SGD</option>
                </select>
                <select
                  value={accControl}
                  onChange={(e) => setAccControl(e.target.value as ControlAccountType)}
                  className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">Non-Kontrol</option>
                  <option value="Piutang">Kontrol Piutang</option>
                  <option value="Utang">Kontrol Utang</option>
                  <option value="Persediaan">Kontrol Persediaan</option>
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
          )}

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-3 font-semibold">Kode</th>
                  <th className="px-4 py-3 font-semibold">Nama Akun</th>
                  <th className="px-4 py-3 font-semibold">Kelompok</th>
                  <th className="px-4 py-3 font-semibold">Tipe</th>
                  <th className="px-4 py-3 font-semibold">Saldo Normal</th>
                  <th className="px-4 py-3 font-semibold">Mata Uang</th>
                  <th className="px-4 py-3 font-semibold">Kontrol</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...db.accounts]
                  .sort((a, b) => a.code.localeCompare(b.code))
                  .map((acc) => (
                    <tr
                      key={acc.id}
                      className={acc.type === 'Induk' ? 'bg-slate-50/70 font-semibold' : 'hover:bg-slate-50'}
                    >
                      <td className="px-4 py-2.5 font-mono text-slate-900">{acc.code}</td>
                      <td className={`px-4 py-2.5 text-slate-900 ${acc.type === 'Detail' ? 'pl-8' : ''}`}>
                        {acc.name}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{acc.group}</td>
                      <td className="px-4 py-2.5 text-slate-700">{acc.type}</td>
                      <td className="px-4 py-2.5 text-slate-700">{acc.normalBalance}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-700">{acc.currency}</td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {acc.isControl ? `Akun Kontrol (${acc.controlType})` : '-'}
                      </td>
                      <td className="px-4 py-2.5">
                        {canEditCOA ? (
                          <button
                            type="button"
                            onClick={() => onSaveAccount({ ...acc, isActive: !acc.isActive }, false)}
                            className={`rounded border px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                              acc.isActive
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-slate-200 bg-slate-100 text-slate-600'
                            }`}
                          >
                            {acc.isActive ? 'Aktif' : 'Nonaktif'}
                          </button>
                        ) : (
                          <span>{acc.isActive ? 'Aktif' : 'Nonaktif'}</span>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'periods' && (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-3 font-semibold">Kode Periode</th>
                <th className="px-4 py-3 font-semibold">Nama Periode</th>
                <th className="px-4 py-3 font-semibold">Tanggal Mulai</th>
                <th className="px-4 py-3 font-semibold">Tanggal Selesai</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Keterangan Tutup/Buka</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {db.fiscalPeriods.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{p.id}</td>
                  <td className="px-4 py-2.5 text-slate-800">{p.label}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-600">{p.startDate}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-600">{p.endDate}</td>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{p.status}</td>
                  <td className="px-4 py-2.5 text-slate-500">
                    {p.reopenReason || (p.closedBy ? `Ditutup oleh ${p.closedBy}` : '-')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'dimensions' && (
        <div className="space-y-4">
          {canEditCOA && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!dimCode.trim() || !dimName.trim()) return;
                await onSaveDimension({
                  id: generateId('DIM'),
                  type: dimType,
                  code: dimCode.trim().toUpperCase(),
                  name: dimName.trim(),
                  isActive: true,
                });
                setDimCode('');
                setDimName('');
              }}
              className="flex flex-wrap gap-3 rounded-lg border border-slate-200 bg-white p-4"
            >
              <select
                value={dimType}
                onChange={(e) => setDimType(e.target.value as DimensionType)}
                className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                <option value="Cabang">Cabang</option>
                <option value="Departemen">Departemen</option>
                <option value="Pusat Biaya">Pusat Biaya</option>
                <option value="Proyek">Proyek</option>
              </select>
              <input
                type="text"
                required
                placeholder="Kode (cth: MDN)"
                value={dimCode}
                onChange={(e) => setDimCode(e.target.value)}
                className="rounded border border-slate-300 px-3 py-1.5 font-mono text-xs"
              />
              <input
                type="text"
                required
                placeholder="Nama Dimensi"
                value={dimName}
                onChange={(e) => setDimName(e.target.value)}
                className="flex-1 min-w-[200px] rounded border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                Tambah Dimensi
              </button>
            </form>
          )}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-3 font-semibold">Tipe Dimensi</th>
                  <th className="px-4 py-3 font-semibold">Kode</th>
                  <th className="px-4 py-3 font-semibold">Nama</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.dimensions.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-2.5 text-slate-700">{d.type}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{d.code}</td>
                    <td className="px-4 py-2.5 text-slate-800">{d.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{d.isActive ? 'Aktif' : 'Nonaktif'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'fx' && (
        <div className="space-y-4">
          {canEditCOA && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onSaveRate({
                  id: generateId('FX'),
                  currency: fxCurr,
                  date: new Date().toISOString().slice(0, 10),
                  rateType: fxType,
                  rate: Number(fxRate) || 1,
                });
              }}
              className="flex flex-wrap gap-3 rounded-lg border border-slate-200 bg-white p-4"
            >
              <select
                value={fxCurr}
                onChange={(e) => setFxCurr(e.target.value)}
                className="rounded border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
              >
                <option value="USD">USD</option>
                <option value="SGD">SGD</option>
                <option value="EUR">EUR</option>
                <option value="JPY">JPY</option>
              </select>
              <select
                value={fxType}
                onChange={(e) => setFxType(e.target.value as RateType)}
                className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                <option value="Kurs Harian">Kurs Harian</option>
                <option value="Kurs Tengah">Kurs Tengah</option>
                <option value="Kurs Pajak">Kurs Pajak</option>
              </select>
              <input
                type="number"
                required
                value={fxRate}
                onChange={(e) => setFxRate(e.target.value)}
                className="w-36 rounded border border-slate-300 px-3 py-1.5 font-mono text-xs text-right"
              />
              <button
                type="submit"
                className="rounded bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                Simpan Kurs
              </button>
            </form>
          )}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-3 font-semibold">Mata Uang</th>
                  <th className="px-4 py-3 font-semibold">Tanggal Berlaku</th>
                  <th className="px-4 py-3 font-semibold">Jenis Kurs</th>
                  <th className="px-4 py-3 font-semibold text-right">Nilai Tukar (IDR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.exchangeRates.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{r.currency}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-600">{r.date}</td>
                    <td className="px-4 py-2.5 text-slate-700">{r.rateType}</td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums text-slate-900">
                      {formatNumber(r.rate, 2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'tax' && (
        <div className="space-y-4">
          {canEditCOA && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!taxCode.trim() || !taxName.trim()) return;
                await onSaveTaxCode({
                  id: generateId('TAX'),
                  code: taxCode.trim().toUpperCase(),
                  name: taxName.trim(),
                  ratePercent: Number(taxPct) || 0,
                  accountCode: taxAcc,
                  effectiveDate: new Date().toISOString().slice(0, 10),
                  isActive: true,
                });
                setTaxCode('');
                setTaxName('');
              }}
              className="flex flex-wrap gap-3 rounded-lg border border-slate-200 bg-white p-4"
            >
              <input
                type="text"
                required
                placeholder="Kode Pajak (PPH-21)"
                value={taxCode}
                onChange={(e) => setTaxCode(e.target.value)}
                className="rounded border border-slate-300 px-3 py-1.5 font-mono text-xs"
              />
              <input
                type="text"
                required
                placeholder="Nama Pajak"
                value={taxName}
                onChange={(e) => setTaxName(e.target.value)}
                className="flex-1 min-w-[180px] rounded border border-slate-300 px-3 py-1.5 text-xs"
              />
              <input
                type="number"
                step="0.1"
                placeholder="Tarif %"
                value={taxPct}
                onChange={(e) => setTaxPct(e.target.value)}
                className="w-24 rounded border border-slate-300 px-3 py-1.5 font-mono text-xs text-right"
              />
              <input
                type="text"
                placeholder="Kode Akun"
                value={taxAcc}
                onChange={(e) => setTaxAcc(e.target.value)}
                className="w-28 rounded border border-slate-300 px-3 py-1.5 font-mono text-xs"
              />
              <button
                type="submit"
                className="rounded bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                Tambah Kode Pajak
              </button>
            </form>
          )}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-3 font-semibold">Kode</th>
                  <th className="px-4 py-3 font-semibold">Nama Pajak</th>
                  <th className="px-4 py-3 font-semibold text-right">Tarif (%)</th>
                  <th className="px-4 py-3 font-semibold">Akun Terkait</th>
                  <th className="px-4 py-3 font-semibold">Tanggal Berlaku</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.taxCodes.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{t.code}</td>
                    <td className="px-4 py-2.5 text-slate-800">{t.name}</td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums">{t.ratePercent}%</td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">{t.accountCode}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-600">{t.effectiveDate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'rules' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3 font-display text-xs font-semibold text-slate-900">
              Aturan Pemetaan Akun Otomatis
            </div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5 font-semibold">Peristiwa Bisnis</th>
                  <th className="px-4 py-2.5 font-semibold">Debit</th>
                  <th className="px-4 py-2.5 font-semibold">Kredit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.postingRules.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{r.eventType}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">{r.debitAccountCode}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">
                      {r.creditAccountCode}
                      {r.taxAccountCode ? ` (+${r.taxAccountCode})` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3 font-display text-xs font-semibold text-slate-900">
              Format Penomoran Dokumen Jurnal
            </div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5 font-semibold">Jenis Jurnal</th>
                  <th className="px-4 py-2.5 font-semibold">Format</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Urutan Berikutnya</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.documentNumbering.map((n) => (
                  <tr key={n.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{n.journalType}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">{n.format}</td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums">{n.nextSequence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
