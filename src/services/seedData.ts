import {
  Account,
  Dimension,
  DocumentNumbering,
  ExchangeRate,
  FiscalPeriod,
  PostingRule,
  TaxCode,
} from '../types/gl';

export function getDefaultAccounts(): Account[] {
  return [
    // 1xxx Aset
    { id: 'ACC-1000', code: '1000', name: 'Aset', group: '1xxx Aset', type: 'Induk', parentId: '', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: false, isControl: false, controlType: '', reportGroup: 'Posisi Keuangan - Aset' },
    { id: 'ACC-1100', code: '1100', name: 'Aset Lancar', group: '1xxx Aset', type: 'Induk', parentId: 'ACC-1000', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: false, isControl: false, controlType: '', reportGroup: 'Aset Lancar' },
    { id: 'ACC-1101', code: '1101', name: 'Kas Kecil', group: '1xxx Aset', type: 'Detail', parentId: 'ACC-1100', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Kas dan Setara Kas' },
    { id: 'ACC-1102', code: '1102', name: 'Bank Mandiri Operasional', group: '1xxx Aset', type: 'Detail', parentId: 'ACC-1100', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Kas dan Setara Kas' },
    { id: 'ACC-1103', code: '1103', name: 'Bank BCA Valas USD', group: '1xxx Aset', type: 'Detail', parentId: 'ACC-1100', normalBalance: 'Debit', currency: 'USD', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Kas dan Setara Kas' },
    { id: 'ACC-1120', code: '1120', name: 'Piutang Usaha', group: '1xxx Aset', type: 'Detail', parentId: 'ACC-1100', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: true, isControl: true, controlType: 'Piutang', reportGroup: 'Piutang Usaha' },
    { id: 'ACC-1130', code: '1130', name: 'Persediaan Barang Dagang', group: '1xxx Aset', type: 'Detail', parentId: 'ACC-1100', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: true, isControl: true, controlType: 'Persediaan', reportGroup: 'Persediaan' },
    { id: 'ACC-1140', code: '1140', name: 'PPN Masukan', group: '1xxx Aset', type: 'Detail', parentId: 'ACC-1100', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Pajak Dibayar Dimuka' },
    { id: 'ACC-1150', code: '1150', name: 'Biaya Dibayar Dimuka', group: '1xxx Aset', type: 'Detail', parentId: 'ACC-1100', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Aset Lancar Lainnya' },
    { id: 'ACC-1200', code: '1200', name: 'Aset Tetap', group: '1xxx Aset', type: 'Induk', parentId: 'ACC-1000', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: false, isControl: false, controlType: '', reportGroup: 'Aset Tetap' },
    { id: 'ACC-1201', code: '1201', name: 'Peralatan dan Mesin', group: '1xxx Aset', type: 'Detail', parentId: 'ACC-1200', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Aset Tetap' },
    { id: 'ACC-1202', code: '1202', name: 'Kendaraan Operasional', group: '1xxx Aset', type: 'Detail', parentId: 'ACC-1200', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Aset Tetap' },
    { id: 'ACC-1290', code: '1290', name: 'Akumulasi Penyusutan Aset Tetap', group: '1xxx Aset', type: 'Detail', parentId: 'ACC-1200', normalBalance: 'Kredit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Akumulasi Penyusutan' },

    // 2xxx Liabilitas
    { id: 'ACC-2000', code: '2000', name: 'Liabilitas', group: '2xxx Liabilitas', type: 'Induk', parentId: '', normalBalance: 'Kredit', currency: 'IDR', isActive: true, isPostable: false, isControl: false, controlType: '', reportGroup: 'Posisi Keuangan - Liabilitas' },
    { id: 'ACC-2101', code: '2101', name: 'Utang Usaha', group: '2xxx Liabilitas', type: 'Detail', parentId: 'ACC-2000', normalBalance: 'Kredit', currency: 'IDR', isActive: true, isPostable: true, isControl: true, controlType: 'Utang', reportGroup: 'Liabilitas Jangka Pendek' },
    { id: 'ACC-2102', code: '2102', name: 'Utang Belum Ditagih (GRNI)', group: '2xxx Liabilitas', type: 'Detail', parentId: 'ACC-2000', normalBalance: 'Kredit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Liabilitas Jangka Pendek' },
    { id: 'ACC-2110', code: '2110', name: 'Uang Muka Diterima Pelanggan', group: '2xxx Liabilitas', type: 'Detail', parentId: 'ACC-2000', normalBalance: 'Kredit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Liabilitas Jangka Pendek' },
    { id: 'ACC-2120', code: '2120', name: 'PPN Keluaran', group: '2xxx Liabilitas', type: 'Detail', parentId: 'ACC-2000', normalBalance: 'Kredit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Utang Pajak' },
    { id: 'ACC-2121', code: '2121', name: 'Utang PPh Pasal 21/23', group: '2xxx Liabilitas', type: 'Detail', parentId: 'ACC-2000', normalBalance: 'Kredit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Utang Pajak' },
    { id: 'ACC-2130', code: '2130', name: 'Beban Masih Harus Dibayar (Akrual)', group: '2xxx Liabilitas', type: 'Detail', parentId: 'ACC-2000', normalBalance: 'Kredit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Liabilitas Jangka Pendek' },

    // 3xxx Ekuitas
    { id: 'ACC-3000', code: '3000', name: 'Ekuitas', group: '3xxx Ekuitas', type: 'Induk', parentId: '', normalBalance: 'Kredit', currency: 'IDR', isActive: true, isPostable: false, isControl: false, controlType: '', reportGroup: 'Ekuitas' },
    { id: 'ACC-3101', code: '3101', name: 'Modal Disetor', group: '3xxx Ekuitas', type: 'Detail', parentId: 'ACC-3000', normalBalance: 'Kredit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Modal Saham' },
    { id: 'ACC-3201', code: '3201', name: 'Laba Ditahan', group: '3xxx Ekuitas', type: 'Detail', parentId: 'ACC-3000', normalBalance: 'Kredit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Saldo Laba' },

    // 4xxx Pendapatan
    { id: 'ACC-4000', code: '4000', name: 'Pendapatan Usaha', group: '4xxx Pendapatan', type: 'Induk', parentId: '', normalBalance: 'Kredit', currency: 'IDR', isActive: true, isPostable: false, isControl: false, controlType: '', reportGroup: 'Pendapatan' },
    { id: 'ACC-4101', code: '4101', name: 'Pendapatan Penjualan Barang', group: '4xxx Pendapatan', type: 'Detail', parentId: 'ACC-4000', normalBalance: 'Kredit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Pendapatan Usaha' },
    { id: 'ACC-4102', code: '4102', name: 'Pendapatan Jasa Profesional', group: '4xxx Pendapatan', type: 'Detail', parentId: 'ACC-4000', normalBalance: 'Kredit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Pendapatan Usaha' },

    // 5xxx Harga Pokok
    { id: 'ACC-5000', code: '5000', name: 'Harga Pokok Penjualan', group: '5xxx Harga Pokok', type: 'Induk', parentId: '', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: false, isControl: false, controlType: '', reportGroup: 'Harga Pokok' },
    { id: 'ACC-5101', code: '5101', name: 'Harga Pokok Penjualan (HPP)', group: '5xxx Harga Pokok', type: 'Detail', parentId: 'ACC-5000', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Harga Pokok Penjualan' },
    { id: 'ACC-5102', code: '5102', name: 'Beban Selisih Persediaan', group: '5xxx Harga Pokok', type: 'Detail', parentId: 'ACC-5000', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Harga Pokok Penjualan' },

    // 6xxx Beban Operasional
    { id: 'ACC-6000', code: '6000', name: 'Beban Operasional', group: '6xxx Beban Operasional', type: 'Induk', parentId: '', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: false, isControl: false, controlType: '', reportGroup: 'Beban Operasional' },
    { id: 'ACC-6101', code: '6101', name: 'Beban Gaji dan Tunjangan', group: '6xxx Beban Operasional', type: 'Detail', parentId: 'ACC-6000', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Beban Operasional' },
    { id: 'ACC-6102', code: '6102', name: 'Beban Sewa Kantor', group: '6xxx Beban Operasional', type: 'Detail', parentId: 'ACC-6000', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Beban Operasional' },
    { id: 'ACC-6103', code: '6103', name: 'Beban Listrik, Air, dan Internet', group: '6xxx Beban Operasional', type: 'Detail', parentId: 'ACC-6000', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Beban Operasional' },
    { id: 'ACC-6104', code: '6104', name: 'Beban Penyusutan Aset Tetap', group: '6xxx Beban Operasional', type: 'Detail', parentId: 'ACC-6000', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Beban Penyusutan' },

    // 7xxx Pendapatan Lain-lain
    { id: 'ACC-7000', code: '7000', name: 'Pendapatan Lain-lain', group: '7xxx Pendapatan Lain-lain', type: 'Induk', parentId: '', normalBalance: 'Kredit', currency: 'IDR', isActive: true, isPostable: false, isControl: false, controlType: '', reportGroup: 'Pendapatan Lain-lain' },
    { id: 'ACC-7101', code: '7101', name: 'Pendapatan Jasa Giro & Bunga', group: '7xxx Pendapatan Lain-lain', type: 'Detail', parentId: 'ACC-7000', normalBalance: 'Kredit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Pendapatan Lain-lain' },
    { id: 'ACC-7102', code: '7102', name: 'Laba Selisih Kurs', group: '7xxx Pendapatan Lain-lain', type: 'Detail', parentId: 'ACC-7000', normalBalance: 'Kredit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Pendapatan Lain-lain' },

    // 8xxx Beban Lain-lain dan Pajak
    { id: 'ACC-8000', code: '8000', name: 'Beban Lain-lain dan Pajak', group: '8xxx Beban Lain-lain dan Pajak', type: 'Induk', parentId: '', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: false, isControl: false, controlType: '', reportGroup: 'Beban Lain dan Pajak' },
    { id: 'ACC-8101', code: '8101', name: 'Beban Administrasi Bank', group: '8xxx Beban Lain-lain dan Pajak', type: 'Detail', parentId: 'ACC-8000', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Beban Lain-lain' },
    { id: 'ACC-8102', code: '8102', name: 'Rugi Selisih Kurs', group: '8xxx Beban Lain-lain dan Pajak', type: 'Detail', parentId: 'ACC-8000', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Beban Lain-lain' },
    { id: 'ACC-8201', code: '8201', name: 'Beban Pajak Penghasilan Badan', group: '8xxx Beban Lain-lain dan Pajak', type: 'Detail', parentId: 'ACC-8000', normalBalance: 'Debit', currency: 'IDR', isActive: true, isPostable: true, isControl: false, controlType: '', reportGroup: 'Pajak Penghasilan' },
  ];
}

export function getDefaultFiscalPeriods(): FiscalPeriod[] {
  const now = new Date();
  const year = now.getFullYear();
  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];
  const currentMonth = now.getMonth() + 1;
  return monthNames.map((mName, idx) => {
    const m = idx + 1;
    const mm = String(m).padStart(2, '0');
    const lastDay = new Date(year, m, 0).getDate();
    return {
      id: `PER-${year}-${mm}`,
      year,
      month: m,
      label: `${mName} ${year}`,
      startDate: `${year}-${mm}-01`,
      endDate: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
      status: m === currentMonth || m === currentMonth - 1 ? 'Terbuka' : m < currentMonth ? 'Ditutup Sementara' : 'Belum Dibuka',
    };
  });
}

export function getDefaultDimensions(): Dimension[] {
  return [
    { id: 'DIM-CBG-JKT', type: 'Cabang', code: 'JKT', name: 'Kantor Pusat Jakarta', isActive: true },
    { id: 'DIM-CBG-SBY', type: 'Cabang', code: 'SBY', name: 'Cabang Surabaya', isActive: true },
    { id: 'DIM-CBG-BDG', type: 'Cabang', code: 'BDG', name: 'Cabang Bandung', isActive: true },
    { id: 'DIM-DEP-FIN', type: 'Departemen', code: 'FIN', name: 'Keuangan & Akuntansi', isActive: true },
    { id: 'DIM-DEP-OPS', type: 'Departemen', code: 'OPS', name: 'Operasional & Gudang', isActive: true },
    { id: 'DIM-DEP-SLS', type: 'Departemen', code: 'SLS', name: 'Penjualan & Pemasaran', isActive: true },
    { id: 'DIM-CC-01', type: 'Pusat Biaya', code: 'CC-HQ', name: 'Pusat Biaya Umum', isActive: true },
    { id: 'DIM-PRJ-01', type: 'Proyek', code: 'PRJ-REG', name: 'Operasional Reguler', isActive: true },
  ];
}

export function getDefaultExchangeRates(): ExchangeRate[] {
  const today = new Date().toISOString().slice(0, 10);
  return [
    { id: 'FX-IDR', currency: 'IDR', date: today, rateType: 'Kurs Tengah', rate: 1 },
    { id: 'FX-USD-T', currency: 'USD', date: today, rateType: 'Kurs Tengah', rate: 15850 },
    { id: 'FX-USD-P', currency: 'USD', date: today, rateType: 'Kurs Pajak', rate: 15820 },
    { id: 'FX-SGD-T', currency: 'SGD', date: today, rateType: 'Kurs Tengah', rate: 11820 },
    { id: 'FX-EUR-T', currency: 'EUR', date: today, rateType: 'Kurs Tengah', rate: 17150 },
  ];
}

export function getDefaultTaxCodes(): TaxCode[] {
  return [
    { id: 'TAX-PPN-IN', code: 'PPN-IN', name: 'PPN Masukan 11%', ratePercent: 11, accountCode: '1140', effectiveDate: '2022-04-01', isActive: true },
    { id: 'TAX-PPN-OUT', code: 'PPN-OUT', name: 'PPN Keluaran 11%', ratePercent: 11, accountCode: '2120', effectiveDate: '2022-04-01', isActive: true },
    { id: 'TAX-PPH23', code: 'PPH-23', name: 'PPh Pasal 23 (2%)', ratePercent: 2, accountCode: '2121', effectiveDate: '2020-01-01', isActive: true },
  ];
}

export function getDefaultPostingRules(): PostingRule[] {
  return [
    { id: 'RULE-GRN', eventType: 'Penerimaan barang (GRN)', description: 'Penerimaan persediaan ke gudang sebelum faktur pemasok', debitAccountCode: '1130', creditAccountCode: '2102', condition: 'Subledger Pembelian', isActive: true },
    { id: 'RULE-AP-INV', eventType: 'Faktur pembelian', description: 'Pengakuan utang usaha dan PPN masukan dari faktur vendor', debitAccountCode: '2102', creditAccountCode: '2101', taxAccountCode: '1140', condition: 'PPN Masukan Opsional', isActive: true },
    { id: 'RULE-AP-PAY', eventType: 'Pembayaran pemasok', description: 'Pelunasan utang usaha melalui kas atau bank', debitAccountCode: '2101', creditAccountCode: '1102', condition: 'Kas/Bank Keluar', isActive: true },
    { id: 'RULE-AR-INV', eventType: 'Faktur penjualan', description: 'Pengakuan piutang usaha, pendapatan, dan PPN keluaran', debitAccountCode: '1120', creditAccountCode: '4101', taxAccountCode: '2120', condition: 'PPN Keluaran Opsional', isActive: true },
    { id: 'RULE-COGS', eventType: 'Pengakuan HPP', description: 'Pembebanan harga pokok penjualan saat barang dikirim', debitAccountCode: '5101', creditAccountCode: '1130', condition: 'Subledger Persediaan', isActive: true },
    { id: 'RULE-AR-REC', eventType: 'Penerimaan pelanggan', description: 'Pelunasan piutang usaha dari pelanggan ke kas/bank', debitAccountCode: '1102', creditAccountCode: '1120', condition: 'Kas/Bank Masuk', isActive: true },
    { id: 'RULE-AR-ADV', eventType: 'Uang muka pelanggan', description: 'Penerimaan uang muka dari pelanggan', debitAccountCode: '1102', creditAccountCode: '2110', condition: 'Liabilitas Kontrak', isActive: true },
    { id: 'RULE-OPNAME', eventType: 'Selisih stock opname (kurang)', description: 'Penyesuaian kekurangan fisik persediaan', debitAccountCode: '5102', creditAccountCode: '1130', condition: 'Stock Opname', isActive: true },
    { id: 'RULE-DEPR', eventType: 'Penyusutan', description: 'Penyusutan bulanan aset tetap komersial', debitAccountCode: '6104', creditAccountCode: '1290', condition: 'Aset Tetap', isActive: true },
  ];
}

export function getDefaultDocumentNumbering(): DocumentNumbering[] {
  return [
    { id: 'NUM-UMUM', journalType: 'Umum', prefix: 'JU', format: 'JU-{YYYY}{MM}-{SEQ}', nextSequence: 1 },
    { id: 'NUM-AUTO', journalType: 'Otomatis', prefix: 'JA', format: 'JA-{YYYY}{MM}-{SEQ}', nextSequence: 1 },
    { id: 'NUM-BERULANG', journalType: 'Berulang', prefix: 'JB', format: 'JB-{YYYY}{MM}-{SEQ}', nextSequence: 1 },
    { id: 'NUM-ADJ', journalType: 'Penyesuaian', prefix: 'JP', format: 'JP-{YYYY}{MM}-{SEQ}', nextSequence: 1 },
    { id: 'NUM-REV', journalType: 'Pembalik', prefix: 'JR', format: 'JR-{YYYY}{MM}-{SEQ}', nextSequence: 1 },
    { id: 'NUM-CLS', journalType: 'Penutup', prefix: 'JC', format: 'JC-{YYYY}{MM}-{SEQ}', nextSequence: 1 },
    { id: 'NUM-OPN', journalType: 'Saldo Awal', prefix: 'JS', format: 'JS-{YYYY}{MM}-{SEQ}', nextSequence: 1 },
  ];
}
