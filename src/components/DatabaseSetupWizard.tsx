import React, { useState } from 'react';
import {
  Check,
  Copy,
  Database,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  LogOut,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import { ConnectionConfig } from '../types/gl';
import {
  generateAppsScriptCode,
  generateAppsScriptManifest,
} from '../services/appsScriptTemplate';
import { PWAInstallButton } from './PWAControls';

interface DatabaseSetupWizardProps {
  userEmail: string;
  userName: string;
  initialConfig: ConnectionConfig | null;
  isBusy: boolean;
  errorMsg: string | null;
  onCreateNewSheet: (title: string) => Promise<void>;
  onConnectExisting: (config: ConnectionConfig) => Promise<void>;
  onLogout: () => Promise<void>;
}

export const DatabaseSetupWizard: React.FC<DatabaseSetupWizardProps> = ({
  userEmail,
  userName,
  initialConfig,
  isBusy,
  errorMsg,
  onCreateNewSheet,
  onConnectExisting,
  onLogout,
}) => {
  const [tab, setTab] = useState<'new' | 'connect'>(initialConfig ? 'connect' : 'new');
  const [newSheetTitle, setNewSheetTitle] = useState('Neraca Ledger — Database GL');
  const [spreadsheetIdInput, setSpreadsheetIdInput] = useState(initialConfig?.spreadsheetId || '');
  const [appsScriptUrlInput, setAppsScriptUrlInput] = useState(initialConfig?.appsScriptUrl || '');
  const [mode, setMode] = useState<'appscript' | 'sheets_api'>(
    initialConfig?.appsScriptUrl ? 'appscript' : 'sheets_api'
  );
  const [copiedCode, setCopiedCode] = useState(false);
  const [showCodePreview, setShowCodePreview] = useState(false);
  const [scriptFile, setScriptFile] = useState<'code' | 'manifest'>('code');

  const extractSpreadsheetId = (val: string): string => {
    const match = val.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    return match ? match[1] : val.trim();
  };

  const resolvedId = extractSpreadsheetId(spreadsheetIdInput);
  const gasCode = generateAppsScriptCode(resolvedId);
  const gasManifest = generateAppsScriptManifest();
  const activeFileContent = scriptFile === 'code' ? gasCode : gasManifest;
  const activeFileName = scriptFile === 'code' ? 'Code.gs' : 'appsscript.json';

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(activeFileContent);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleConnectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = extractSpreadsheetId(spreadsheetIdInput);
    const cleanGas = appsScriptUrlInput.trim();
    if (mode === 'appscript' && !cleanGas) return;
    if (mode === 'sheets_api' && !cleanId) return;

    onConnectExisting({
      spreadsheetId: cleanId,
      spreadsheetTitle: 'Neraca Ledger Database',
      appsScriptUrl: cleanGas,
      mode,
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-6 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="font-display text-lg font-bold text-slate-900 whitespace-nowrap">
              Neraca Ledger
            </span>
            <span className="text-slate-300">/</span>
            <span className="text-sm font-medium text-slate-600 whitespace-nowrap">
              Konfigurasi Database Google Sheets & Apps Script
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton compact />
            <span className="hidden sm:inline text-xs text-slate-600">{userEmail}</span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
        <div className="mb-6">
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Selamat datang, {userName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pilih untuk membuat database Google Sheets baru (Anda otomatis menjadi <strong>Administrator pertama</strong>) atau hubungkan ke Google Sheet / Web App Apps Script perusahaan yang sudah ada.
          </p>
        </div>

        {errorMsg && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {errorMsg}
          </div>
        )}

        <div className="mb-6 inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab('new')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'new' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            1. Buat Database Google Sheet Baru
          </button>
          <button
            type="button"
            onClick={() => setTab('connect')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'connect' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            2. Hubungkan Apps Script / Sheet yang Ada
          </button>
        </div>

        {tab === 'new' ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2.5 text-slate-900">
                <FileSpreadsheet className="h-5 w-5 text-emerald-700" />
                <h2 className="font-display text-base font-semibold">
                  Inisialisasi Otomatis Google Spreadsheet
                </h2>
              </div>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Aplikasi akan membuat file Google Spreadsheet baru di Google Drive Anda lengkap dengan 15 tabel GL (COA Standar Indonesia PSAK, Periode Fiskal, Dimensi, Kurs, Pajak, Jurnal, Subledger, Kas/Bank, Aset Tetap, Anggaran, dan Jejak Audit) serta mendaftarkan <strong>{userEmail}</strong> sebagai <strong>Administrator</strong>.
              </p>

              <div className="mt-5">
                <label className="block text-xs font-semibold text-slate-700">
                  Nama Spreadsheet Database
                </label>
                <input
                  type="text"
                  value={newSheetTitle}
                  onChange={(e) => setNewSheetTitle(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none"
                  placeholder="Contoh: PT Maju Jaya — General Ledger 2026"
                />
              </div>

              <button
                type="button"
                disabled={isBusy || !newSheetTitle.trim()}
                onClick={() => onCreateNewSheet(newSheetTitle.trim())}
                className="mt-5 inline-flex items-center gap-2 rounded-md bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                <Database className="h-4 w-4" />
                <span>{isBusy ? 'Membuat Google Sheet & Memuat COA...' : 'Buat Database Google Sheet & Masuk sebagai Admin'}</span>
              </button>
            </div>

            <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-6 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Alur Setup & Keamanan Akun
              </h3>
              <ol className="space-y-2.5 text-xs text-slate-600 list-decimal pl-4 leading-relaxed">
                <li>Pengguna pertama yang menginisialisasi database otomatis tercatat sebagai <strong>Administrator</strong> di tab <code className="font-mono text-slate-800">users</code>.</li>
                <li>Setelah masuk, Administrator dapat mendaftarkan email staf akuntansi, supervisor, manajer keuangan, manajemen, dan auditor.</li>
                <li>Akun Google lain yang belum didaftarkan di tab <code className="font-mono text-slate-800">users</code> tidak akan diizinkan masuk.</li>
                <li>Anda juga dapat menempelkan skrip <code className="font-mono text-slate-800">Code.gs</code> ke Apps Script spreadsheet tersebut kapan saja melalui menu Pengaturan Admin.</li>
              </ol>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleConnectSubmit}
              className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-6 space-y-4"
            >
              <div className="flex items-center gap-2.5 text-slate-900">
                <Link2 className="h-5 w-5 text-sky-700" />
                <h2 className="font-display text-base font-semibold">
                  Hubungkan ke Database yang Sudah Ada
                </h2>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Metode Koneksi
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMode('appscript')}
                    className={`rounded-md border px-3 py-2 text-xs font-semibold text-left cursor-pointer ${
                      mode === 'appscript'
                        ? 'border-sky-600 bg-sky-50 text-sky-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Google Apps Script Web App
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('sheets_api')}
                    className={`rounded-md border px-3 py-2 text-xs font-semibold text-left cursor-pointer ${
                      mode === 'sheets_api'
                        ? 'border-sky-600 bg-sky-50 text-sky-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Google Sheets ID Langsung
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  ID atau URL Google Spreadsheet
                </label>
                <input
                  type="text"
                  value={spreadsheetIdInput}
                  onChange={(e) => setSpreadsheetIdInput(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/1BxiM.../edit atau ID langsung"
                  className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>

              {mode === 'appscript' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    URL Deployment Web App Apps Script (<code className="font-mono">/exec</code>)
                  </label>
                  <input
                    type="url"
                    required
                    value={appsScriptUrlInput}
                    onChange={(e) => setAppsScriptUrlInput(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </div>
              )}

              <div className="pt-2 flex items-center gap-3">
                <button
                  type="submit"
                  disabled={isBusy}
                  className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  <Database className="h-4 w-4" />
                  <span>{isBusy ? 'Memverifikasi Akses...' : 'Hubungkan & Masuk'}</span>
                </button>
              </div>
            </form>

            <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Terminal className="h-4 w-4 text-slate-600" />
                  <span>Skrip Backend Apps Script</span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1.5 rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedCode ? 'Tersalin' : `Salin ${activeFileName}`}</span>
                </button>
              </div>
              <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setScriptFile('code');
                    setCopiedCode(false);
                  }}
                  className={`rounded px-2.5 py-1 text-[11px] font-semibold font-mono cursor-pointer ${
                    scriptFile === 'code' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Code.gs
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScriptFile('manifest');
                    setCopiedCode(false);
                  }}
                  className={`rounded px-2.5 py-1 text-[11px] font-semibold font-mono cursor-pointer ${
                    scriptFile === 'manifest' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  appsscript.json
                </button>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Tempel <code className="font-mono text-slate-800">Code.gs</code> dan manifes <code className="font-mono text-slate-800">appsscript.json</code>, lalu jalankan <code className="font-mono font-semibold text-slate-800">authorizePermissions()</code> sekali di editor Apps Script sebelum deploy Web App agar izin <code className="font-mono">script.external_request</code> aktif.
              </p>
              <button
                type="button"
                onClick={() => setShowCodePreview(!showCodePreview)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{showCodePreview ? 'Sembunyikan Kode' : `Lihat Pratinjau ${activeFileName}`}</span>
              </button>
              {showCodePreview && (
                <pre className="max-h-56 overflow-auto rounded-md border border-slate-200 bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
                  {activeFileContent}
                </pre>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export const AccessDeniedScreen: React.FC<{
  email: string;
  message: string;
  onRetry: () => void;
  onResetConnection: () => void;
  onLogout: () => void;
}> = ({ email, message, onRetry, onResetConnection, onLogout }) => {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex h-11 w-11 items-center justify-center rounded-md bg-red-50 text-red-700">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-4 font-display text-xl font-bold text-slate-900">
          Akses Ditolak — Akun Belum Terdaftar
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{message}</p>
        <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-700">
          Akun Google aktif: {email}
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onRetry}
            className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            Coba Lagi
          </button>
          <button
            type="button"
            onClick={onResetConnection}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Ganti Koneksi Sheet
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Keluar Akun
          </button>
        </div>
      </div>
    </div>
  );
};
