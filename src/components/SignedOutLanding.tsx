import React from 'react';
import { BookOpenCheck, FileSpreadsheet, Lock, ShieldCheck } from 'lucide-react';
import { PWAInstallButton } from './PWAControls';

interface SignedOutLandingProps {
  onSignIn: () => void;
  onSignInRedirect?: () => void;
  showRedirectOption?: boolean;
  isSigningIn: boolean;
  notice: string | null;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  onSignIn,
  onSignInRedirect,
  showRedirectOption,
  isSigningIn,
  notice,
}) => {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Neraca Ledger
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <span className="whitespace-nowrap shrink-0">Bagan Akun PSAK</span>
            <span className="whitespace-nowrap shrink-0">Jurnal & Posting</span>
            <span className="whitespace-nowrap shrink-0">Tutup Buku</span>
            <span className="whitespace-nowrap shrink-0">Laporan & Excel</span>
          </nav>
          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton compact />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-6 py-12">
        <div className="grid w-full grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="text-xs font-medium text-slate-500 flex items-center gap-2">
              <span>Sistem Akuntansi Terpadu</span>
              <span aria-hidden="true">·</span>
              <span>Google Sheets & Apps Script</span>
              <span aria-hidden="true">·</span>
              <span>Progressive Web App</span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance leading-tight">
              Pusat pencatatan General Ledger dengan kendali peran dan penyimpanan Google Sheets.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-slate-600">
              Catat jurnal seimbang, jalankan alur persetujuan berjenjang, integrasikan transaksi subledger otomatis, lakukan tutup buku periode, dan ekspor laporan keuangan langsung ke Excel.
            </p>

            <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-sky-700" />
                  <span>Otorisasi Ketat Berbasis Peran</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Pengguna pertama saat setup otomatis ditetapkan sebagai Administrator. Hanya akun terdaftar yang dapat masuk sesuai level akses.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                  <span>Database Google Sheets + Apps Script</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Seluruh master data, jurnal, saldo periode, dan jejak audit tersimpan terstruktur di Google Spreadsheet Anda sendiri.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
              <div className="flex items-center gap-2.5 text-slate-900">
                <BookOpenCheck className="h-5 w-5 text-sky-700" />
                <h2 className="font-display text-lg font-semibold">Masuk ke Ruang Kerja GL</h2>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Masuk menggunakan akun Google Anda untuk mengakses database Google Sheets dan layanan Google Drive yang terhubung dengan izin Anda.
              </p>

              {notice && (
                <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800 space-y-2">
                  <p>{notice}</p>
                  {showRedirectOption && onSignInRedirect && (
                    <button
                      type="button"
                      onClick={onSignInRedirect}
                      disabled={isSigningIn}
                      className="inline-flex items-center rounded border border-red-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100 cursor-pointer"
                    >
                      Masuk via Redirect Halaman Penuh
                    </button>
                  )}
                </div>
              )}

              <div className="mt-6">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={isSigningIn}
                  className="gsi-material-button w-full"
                >
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                        <path fill="none" d="M0 0h48v48H0z" />
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {isSigningIn ? 'Menghubungkan Akun Google...' : 'Sign in with Google'}
                    </span>
                  </div>
                </button>
              </div>

              <div className="mt-6 border-t border-slate-100 pt-5 space-y-2 text-xs text-slate-500">
                <div className="flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span>Prinsip akuntansi terjaga: Debit = Kredit & Periode Terkunci.</span>
                </div>
                <p>
                  Belum memiliki database? Setelah masuk, Anda dapat langsung membuat Google Sheet baru secara otomatis atau menghubungkan URL Web App Apps Script perusahaan Anda.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
