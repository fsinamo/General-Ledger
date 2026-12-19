import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  Shield,
  UserPlus,
} from 'lucide-react';
import {
  ConnectionConfig,
  GLDatabase,
  UserAccount,
  UserRole,
} from '../types/gl';
import { canPerformAction } from '../services/glEngine';
import {
  generateAppsScriptCode,
  generateAppsScriptManifest,
} from '../services/appsScriptTemplate';
import { formatDateTimeID, generateId } from '../utils/format';
import { exportToExcel } from '../utils/excelExport';

interface AdminAuditViewProps {
  db: GLDatabase;
  currentUser: UserAccount;
  connection: ConnectionConfig;
  onAddUser: (newUser: UserAccount) => void;
  onUpdateUser: (updatedUser: UserAccount) => void;
  onUpdateConnection: (nextConfig: ConnectionConfig) => Promise<void>;
}

const ALL_ROLES: { role: UserRole; desc: string }[] = [
  { role: 'Staf Akuntansi', desc: 'Membuat dan mengajukan jurnal' },
  { role: 'Supervisor', desc: 'Menyetujui, memposting, dan jurnal balik' },
  { role: 'Manajer Keuangan', desc: 'Tutup periode, buka kembali, mengubah COA' },
  { role: 'Manajemen', desc: 'Melihat seluruh laporan' },
  { role: 'Auditor', desc: 'Akses baca penuh termasuk jejak audit' },
  { role: 'Administrator', desc: 'Mengelola pengguna dan konfigurasi, tanpa hak transaksi' },
];

export const AdminAuditView: React.FC<AdminAuditViewProps> = ({
  db,
  currentUser,
  connection,
  onAddUser,
  onUpdateUser,
  onUpdateConnection,
}) => {
  const isAdmin = canPerformAction(currentUser.role, 'manage_users');
  const canViewAudit = canPerformAction(currentUser.role, 'view_audit');

  const [tab, setTab] = useState<'users' | 'audit' | 'appscript'>(
    isAdmin ? 'users' : canViewAudit ? 'audit' : 'appscript'
  );

  // Add user state
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('Staf Akuntansi');
  const [auditSearch, setAuditSearch] = useState('');

  // Apps Script config state
  const [gasUrl, setGasUrl] = useState(connection.appsScriptUrl || '');
  const [connMode, setConnMode] = useState<'appscript' | 'sheets_api'>(connection.mode);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [scriptFile, setScriptFile] = useState<'code' | 'manifest'>('code');

  const gasCode = generateAppsScriptCode(connection.spreadsheetId);
  const gasManifest = generateAppsScriptManifest();
  const activeFileContent = scriptFile === 'code' ? gasCode : gasManifest;
  const activeFileName = scriptFile === 'code' ? 'Code.gs' : 'appsscript.json';

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(activeFileContent);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleDownloadActiveFile = () => {
    const blob = new Blob([activeFileContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopyInviteLink = async () => {
    const url = new URL(window.location.origin);
    if (connection.spreadsheetId) url.searchParams.set('sheet', connection.spreadsheetId);
    if (gasUrl.trim()) url.searchParams.set('gas', gasUrl.trim());
    await navigator.clipboard.writeText(url.toString());
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2500);
  };

  const filteredLogs = db.auditLogs.filter((l) => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return true;
    return `${l.userEmail} ${l.action} ${l.entity} ${l.entityId} ${l.after}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Pengaturan Akses, Jejak Audit & Koneksi Apps Script
          </h2>
          <p className="text-xs text-slate-500">
            Hanya Administrator yang dapat mendaftarkan akun baru. Semua mutasi tercatat permanen di Jejak Audit Google Sheets.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              tab === 'users' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Pengguna & Hak Akses
          </button>
          {canViewAudit && (
            <button
              type="button"
              onClick={() => setTab('audit')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === 'audit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Jejak Audit ({db.auditLogs.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('appscript')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              tab === 'appscript' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Google Sheets & Apps Script
          </button>
        </div>
      </div>

      {tab === 'users' && (
        <div className="space-y-6">
          {!isAdmin && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              Hanya akun dengan peran <strong>Administrator</strong> yang diizinkan menambah atau mengubah akun pengguna. Anda login sebagai <strong>{currentUser.role}</strong>.
            </div>
          )}

          {isAdmin && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const email = newEmail.trim().toLowerCase();
                if (!email) return;
                onAddUser({
                  id: generateId('USR'),
                  email,
                  name: newName.trim() || email.split('@')[0],
                  role: newRole,
                  status: 'Aktif',
                  createdAt: new Date().toISOString(),
                  createdBy: currentUser.email,
                });
                setNewEmail('');
                setNewName('');
              }}
              className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <UserPlus className="h-4 w-4 text-sky-700" />
                <span>Daftarkan Akun Google Baru (Allowlist)</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <input
                  type="email"
                  required
                  placeholder="Email Akun Google (cth: staf@perusahaan.com)"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="sm:col-span-2 rounded-md border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder="Nama Lengkap"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="rounded-md border border-slate-300 px-3 py-2 text-xs"
                />
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r.role} value={r.role}>
                      {r.role}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] text-slate-500">
                  Wewenang {newRole}: {ALL_ROLES.find((r) => r.role === newRole)?.desc}
                </p>
                <button
                  type="submit"
                  className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Tambah Akun Terdaftar
                </button>
              </div>
            </form>
          )}

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-3 font-semibold">Email Google</th>
                  <th className="px-4 py-3 font-semibold">Nama</th>
                  <th className="px-4 py-3 font-semibold">Level Akses (Peran)</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Didaftarkan Oleh</th>
                  <th className="px-4 py-3 font-semibold text-right">Aksi Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.users.map((u) => {
                  const isSelf = u.email.toLowerCase() === currentUser.email.toLowerCase();
                  return (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">{u.email}</td>
                      <td className="px-4 py-3 text-slate-800">{u.name}</td>
                      <td className="px-4 py-3">
                        {isAdmin && !isSelf ? (
                          <select
                            value={u.role}
                            onChange={(e) => onUpdateUser({ ...u, role: e.target.value as UserRole })}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          >
                            {ALL_ROLES.map((r) => (
                              <option key={r.role} value={r.role}>
                                {r.role}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                            <Shield className="h-3 w-3 text-sky-700" />
                            {u.role}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={u.status === 'Aktif' ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                          {u.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500">{u.createdBy}</td>
                      <td className="px-4 py-3 text-right">
                        {isAdmin && !isSelf && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateUser({
                                ...u,
                                status: u.status === 'Aktif' ? 'Nonaktif' : 'Aktif',
                              })
                            }
                            className="rounded border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            {u.status === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                        )}
                        {isSelf && <span className="text-[11px] text-slate-400">Akun Anda</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'audit' && canViewAudit && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Filter log berdasarkan email, aksi, entitas..."
              className="w-full max-w-md rounded-md border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={() =>
                exportToExcel(`Audit_Log_GL_${new Date().toISOString().slice(0, 10)}.xlsx`, [
                  {
                    name: 'Jejak Audit',
                    headers: ['Waktu', 'Pengguna', 'Peran', 'Aksi', 'Entitas', 'ID Entitas', 'Sesudah'],
                    rows: filteredLogs.map((l) => [
                      l.timestamp,
                      l.userEmail,
                      l.userRole,
                      l.action,
                      l.entity,
                      l.entityId,
                      l.after,
                    ]),
                  },
                ])
              }
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export Audit (.xlsx)</span>
            </button>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-4 py-3 font-semibold">Waktu</th>
                    <th className="px-4 py-3 font-semibold">Pengguna</th>
                    <th className="px-4 py-3 font-semibold">Peran</th>
                    <th className="px-4 py-3 font-semibold">Aksi</th>
                    <th className="px-4 py-3 font-semibold">Entitas</th>
                    <th className="px-4 py-3 font-semibold">Ringkasan Perubahan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                        {formatDateTimeID(log.timestamp)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-800">{log.userEmail}</td>
                      <td className="px-4 py-2.5 text-slate-700">{log.userRole}</td>
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{log.action}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-600">
                        {log.entity} ({log.entityId})
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 max-w-sm truncate">{log.after || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'appscript' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-6 space-y-4">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Status Koneksi Database Google Sheets
            </h3>

            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-xs">
              <div>
                <span className="text-slate-500">Spreadsheet ID:</span>
                <div className="font-mono font-semibold text-slate-900 break-all">
                  {connection.spreadsheetId || '-'}
                </div>
              </div>
              {connection.spreadsheetId && (
                <a
                  href={`https://docs.google.com/spreadsheets/d/${connection.spreadsheetId}/edit`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sky-700 font-semibold hover:underline pt-1"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Buka Google Spreadsheet</span>
                </a>
              )}
            </div>

            {isAdmin && (
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <label className="block text-xs font-semibold text-slate-700">
                  Mode Transport Database
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConnMode('appscript')}
                    className={`rounded border px-3 py-2 text-xs font-semibold cursor-pointer ${
                      connMode === 'appscript'
                        ? 'border-sky-600 bg-sky-50 text-sky-900'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    Apps Script Web App
                  </button>
                  <button
                    type="button"
                    onClick={() => setConnMode('sheets_api')}
                    className={`rounded border px-3 py-2 text-xs font-semibold cursor-pointer ${
                      connMode === 'sheets_api'
                        ? 'border-sky-600 bg-sky-50 text-sky-900'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    Google Sheets API
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    URL Web App Apps Script (<code className="font-mono">/exec</code>)
                  </label>
                  <input
                    type="url"
                    value={gasUrl}
                    onChange={(e) => setGasUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateConnection({
                        ...connection,
                        appsScriptUrl: gasUrl.trim(),
                        mode: connMode,
                      })
                    }
                    className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Simpan Konfigurasi
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyInviteLink}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {copiedInvite ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Link2 className="h-3.5 w-3.5" />}
                    <span>{copiedInvite ? 'Link Tersalin' : 'Salin Link Koneksi Staf'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setScriptFile('code');
                    setCopiedCode(false);
                  }}
                  className={`rounded px-3 py-1.5 text-xs font-semibold font-mono cursor-pointer ${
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
                  className={`rounded px-3 py-1.5 text-xs font-semibold font-mono cursor-pointer ${
                    scriptFile === 'manifest' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  appsscript.json
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadActiveFile}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh {activeFileName}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedCode ? 'Tersalin' : `Salin ${activeFileName}`}</span>
                </button>
              </div>
            </div>

            <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 space-y-1">
              <div className="font-semibold">
                Penting — Mengatasi error izin <code className="font-mono">script.external_request</code>:
              </div>
              <ol className="list-decimal pl-4 space-y-0.5 text-[11px] leading-relaxed">
                <li>Tempel <strong>Code.gs</strong> dan aktifkan <em>Tampilkan file manifes appsscript.json</em> di Setelan Proyek Apps Script, lalu tempel isi tab <strong>appsscript.json</strong>.</li>
                <li>Pilih fungsi <code className="font-mono font-semibold">authorizePermissions</code> di toolbar atas editor Apps Script, lalu klik <strong>Jalankan (Run)</strong> dan setujui izin.</li>
                <li>Klik <strong>Terapkan → Kelola deployment → Edit → Versi baru</strong> (Jalankan sebagai: <em>Saya</em>, Akses: <em>Siapa saja</em>).</li>
              </ol>
            </div>

            <pre className="max-h-96 overflow-auto rounded-md border border-slate-200 bg-slate-900 p-4 font-mono text-[11px] text-slate-100 leading-relaxed">
              {activeFileContent}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
