import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Fingerprint,
  FolderLock,
  History,
  LogOut,
  RefreshCw,
  Shield,
  Smartphone,
  UserPlus,
} from 'lucide-react';
import { ROLE_PERMISSION_MATRIX, UserRole } from '../types/crm';
import { useCRM } from '../context/CRMContext';
import { SheetConnectionWizard } from '../components/SheetConnectionWizard';
import { FingerprintSecurityCard } from '../components/FingerprintSecurityCard';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { formatRelativeSyncTime } from '../utils/formatters';
import { createRestrictedKycFolder } from '../services/googleDrive';

const ALL_ROLES: UserRole[] = ['Super Admin', 'Admin', 'Manager', 'Staff', 'Read Only User'];

export const SettingsView: React.FC<{
  initialTab?: 'sheets' | 'security' | 'sync' | 'users' | 'audit' | 'brand';
}> = ({ initialTab = 'sheets' }) => {
  const {
    user,
    isSignedIn,
    ensureLiveSheetToken,
    signOutGoogle,
    isSyncing,
    lastGlobalSyncAt,
    syncAllMappedSheets,
    syncErrors,
    clearSyncErrors,
    duplicateWarnings,
    syncConflicts,
    activeRole,
    setActiveRole,
    teamMembers,
    addTeamMember,
    updateTeamMemberRole,
    toggleTeamMemberActive,
    auditLogs,
    businessProfile,
    updateBusinessProfile,
    driveFolders,
    refreshDriveFolders,
    pushToast,
  } = useCRM();

  const [tab, setTab] = useState<'sheets' | 'security' | 'sync' | 'users' | 'audit' | 'brand'>(initialTab);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('Staff');
  const [creatingFolder, setCreatingFolder] = useState(false);

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) return;
    addTeamMember({ name: newName.trim(), email: newEmail.trim(), role: newRole, active: true });
    setNewName('');
    setNewEmail('');
    pushToast('success', `Added ${newName.trim()} (${newRole}).`);
  };

  const handleCreateKycFolder = async () => {
    const token = await ensureLiveSheetToken();
    if (!token) return;
    setCreatingFolder(true);
    try {
      const folder = await createRestrictedKycFolder(token, 'PolicyGuruji_KYC_Vault');
      updateBusinessProfile({ kycDriveFolderId: folder.id, kycDriveFolderName: folder.name });
      await refreshDriveFolders();
      pushToast('success', `Created restricted folder "${folder.name}" in your Google Drive.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to create Drive folder.');
    } finally {
      setCreatingFolder(false);
    }
  };

  const exportAuditCsv = () => {
    const header = 'Timestamp,User,Role,Action,Module,Record ID,Old Value,New Value';
    const lines = auditLogs.map((a) =>
      [a.timestamp, a.user, a.role, a.action, a.module, a.recordId, a.oldValue, a.newValue]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const blob = new Blob(['\uFEFF' + [header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `PolicyGuruji_Audit_Logs_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Settings Tabs */}
      <div className="rounded-2xl bg-white border border-neutral-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {(
            [
              { id: 'sheets', label: 'Google Sheets Mapping', icon: FileSpreadsheet },
              { id: 'security', label: 'Fingerprint Security', icon: Fingerprint },
              { id: 'sync', label: 'Sync & Diagnostics', icon: RefreshCw },
              { id: 'users', label: 'Users & Roles', icon: Shield },
              { id: 'audit', label: `Audit Logs (${auditLogs.length})`, icon: History },
              { id: 'brand', label: 'Business Profile & App', icon: Building2 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`h-10 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  tab === t.id
                    ? 'bg-[#064E3B] text-white'
                    : 'bg-[#F6F9F7] text-neutral-700 hover:bg-emerald-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {isSignedIn && (
          <button
            type="button"
            onClick={signOutGoogle}
            className="h-9 px-3 rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out Google</span>
          </button>
        )}
      </div>

      {tab === 'sheets' && <SheetConnectionWizard />}

      {tab === 'security' && <FingerprintSecurityCard />}

      {tab === 'sync' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white border border-neutral-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display font-bold text-base text-[#0A0F0D]">
                Two-Way Synchronisation Controls
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
                Last synced: {formatRelativeSyncTime(lastGlobalSyncAt)} · Connected user: {user?.email || 'Not signed in'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-neutral-600 font-medium">Auto-Sync:</span>
                <select
                  value={businessProfile.autoSyncIntervalMinutes}
                  onChange={(e) =>
                    updateBusinessProfile({ autoSyncIntervalMinutes: Number(e.target.value) })
                  }
                  className="h-9 px-2.5 rounded-lg border border-neutral-300 bg-white font-semibold"
                >
                  <option value={2}>Every 2 min</option>
                  <option value={5}>Every 5 min</option>
                  <option value={15}>Every 15 min</option>
                  <option value={30}>Every 30 min</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => syncAllMappedSheets()}
                disabled={isSyncing || !isSignedIn}
                className="h-10 px-4 rounded-xl bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857] inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Syncing...' : 'Sync Now'}</span>
              </button>
            </div>
          </div>

          {/* Duplicate Warnings */}
          <div className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-3">
            <h3 className="font-display font-bold text-sm text-[#0A0F0D]">
              Duplicate Policy Detection ({duplicateWarnings.length})
            </h3>
            {duplicateWarnings.length === 0 ? (
              <div className="text-xs text-[#059669] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>No duplicate policy numbers detected across your synced worksheets.</span>
              </div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {duplicateWarnings.map((d, idx) => (
                  <div key={idx} className="py-2 text-xs flex items-center justify-between">
                    <span className="font-mono font-semibold text-amber-800">
                      [{d.module.toUpperCase()}] {d.identifier}
                    </span>
                    <span className="text-neutral-600">
                      Found in sheet rows: {d.rowNumbers.join(', ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Conflict Detection & Error Logs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm text-[#0A0F0D]">
                  Sync Error Logs ({syncErrors.length})
                </h3>
                {syncErrors.length > 0 && (
                  <button
                    type="button"
                    onClick={clearSyncErrors}
                    className="text-xs font-semibold text-neutral-500 hover:text-neutral-800"
                  >
                    Clear
                  </button>
                )}
              </div>
              {syncErrors.length === 0 ? (
                <p className="text-xs text-neutral-500">Zero sync errors recorded.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {syncErrors.map((e) => (
                    <div key={e.id} className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                      <div className="font-semibold flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>{e.module.toUpperCase()} · {new Date(e.timestamp).toLocaleTimeString('en-IN')}</span>
                      </div>
                      <p className="mt-1">{e.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-3">
              <h3 className="font-display font-bold text-sm text-[#0A0F0D]">
                Concurrent Edit Conflicts ({syncConflicts.length})
              </h3>
              {syncConflicts.length === 0 ? (
                <p className="text-xs text-neutral-500">
                  No concurrent sheet edit conflicts detected.
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {syncConflicts.map((c) => (
                    <div key={c.id} className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                      <div className="font-semibold">{c.policyOrRecordId} · {c.field}</div>
                      <div className="mt-0.5">
                        Sheet had "{c.remoteValue}" → Updated to "{c.localValue}"
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="space-y-5">
          {/* Active Role Context */}
          <div className="rounded-2xl bg-white border border-neutral-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display font-bold text-base text-[#0A0F0D]">
                Active Role & Access Enforcement
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                Controls policy editing, KYC/Bank Account unmasking, claim updates, CSV/Excel exports, and Sheet Mapping access.
              </p>
            </div>
            <select
              value={activeRole}
              onChange={(e) => setActiveRole(e.target.value as UserRole)}
              className="h-10 px-3.5 rounded-xl border border-emerald-300 bg-emerald-50 text-sm font-bold text-[#064E3B]"
            >
              {ALL_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          {/* Role Permission Matrix */}
          <div className="rounded-2xl bg-white border border-neutral-200 overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F6F9F7] border-b border-neutral-200 font-display font-bold text-sm">
              Role-Based Access Permission Matrix
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 text-neutral-600">
                    <th className="py-2.5 px-4">Role</th>
                    <th className="py-2.5 px-3">Edit Customers</th>
                    <th className="py-2.5 px-3">View KYC Docs</th>
                    <th className="py-2.5 px-3">Unmask PAN/Bank</th>
                    <th className="py-2.5 px-3">Manage Claims</th>
                    <th className="py-2.5 px-3">Update Policies</th>
                    <th className="py-2.5 px-3">Export Data</th>
                    <th className="py-2.5 px-3">Manage Sheets</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {ALL_ROLES.map((r) => {
                    const p = ROLE_PERMISSION_MATRIX[r];
                    const flag = (v: boolean) => (
                      <span className={v ? 'font-bold text-[#059669]' : 'text-neutral-400'}>
                        {v ? 'Allowed' : 'No'}
                      </span>
                    );
                    return (
                      <tr key={r} className={activeRole === r ? 'bg-emerald-50/50' : ''}>
                        <td className="py-2.5 px-4 font-semibold text-[#0A0F0D]">{r}</td>
                        <td className="py-2.5 px-3">{flag(p.editCustomers)}</td>
                        <td className="py-2.5 px-3">{flag(p.viewKycDocs)}</td>
                        <td className="py-2.5 px-3">{flag(p.unmaskSensitive)}</td>
                        <td className="py-2.5 px-3">{flag(p.manageClaims)}</td>
                        <td className="py-2.5 px-3">{flag(p.updatePolicies)}</td>
                        <td className="py-2.5 px-3">{flag(p.exportData)}</td>
                        <td className="py-2.5 px-3">{flag(p.manageSheetConnections)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Team Directory */}
          <div className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-4">
            <h3 className="font-display font-bold text-sm text-[#0A0F0D]">
              Authorised Team Directory (Google Sign-In Only — Zero Plain-Text Passwords)
            </h3>
            <form onSubmit={handleAddUser} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Staff Full Name"
                className="h-10 px-3 rounded-xl border border-neutral-300 text-sm"
              />
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Google Workspace Email"
                className="h-10 px-3 rounded-xl border border-neutral-300 text-sm"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="h-10 px-3 rounded-xl border border-neutral-300 text-sm bg-white"
              >
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-[#059669] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add Member</span>
              </button>
            </form>

            <div className="divide-y divide-neutral-100">
              {teamMembers.map((m) => (
                <div key={m.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-[#0A0F0D]">{m.name}</div>
                    <div className="text-neutral-500">{m.email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={m.role}
                      onChange={(e) => updateTeamMemberRole(m.id, e.target.value as UserRole)}
                      className="h-8 px-2 rounded-lg border border-neutral-300 bg-white font-semibold"
                    >
                      {ALL_ROLES.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => toggleTeamMemberActive(m.id)}
                      className={`h-8 px-2.5 rounded-lg font-semibold ${
                        m.active ? 'bg-emerald-50 text-[#064E3B]' : 'bg-neutral-100 text-neutral-500'
                      }`}
                    >
                      {m.active ? 'Active' : 'Suspended'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="rounded-2xl bg-white border border-neutral-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
            <div>
              <h2 className="font-display font-bold text-base text-[#0A0F0D]">Security & Change Audit Logs</h2>
              <p className="text-xs text-neutral-500">Every sheet write, KYC upload, unmask event, export, and role change is recorded.</p>
            </div>
            <button
              type="button"
              onClick={exportAuditCsv}
              className="h-9 px-3.5 rounded-xl border border-neutral-300 bg-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-neutral-500">No audit entries yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 bg-[#F6F9F7] text-neutral-600">
                    <th className="py-2.5 px-4">Date & Time</th>
                    <th className="py-2.5 px-4">User / Role</th>
                    <th className="py-2.5 px-4">Action</th>
                    <th className="py-2.5 px-4">Record ID</th>
                    <th className="py-2.5 px-4">Old → New Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {auditLogs.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap text-neutral-600">
                        {new Date(a.timestamp).toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-[#0A0F0D]">{a.user}</div>
                        <div className="text-neutral-500">{a.role}</div>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-[#064E3B]">{a.action}</td>
                      <td className="py-2.5 px-4 font-mono">{a.recordId}</td>
                      <td className="py-2.5 px-4 max-w-xs truncate">
                        <span className="text-neutral-400">{a.oldValue}</span> →{' '}
                        <span className="text-[#0A0F0D] font-medium">{a.newValue}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'brand' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Business Profile & Logo */}
          <div className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-4">
            <h2 className="font-display font-bold text-base text-[#0A0F0D]">
              PolicyGuruji Business Profile & Logo
            </h2>
            <div className="space-y-3">
              {(
                [
                  ['brandName', 'Brand Name'],
                  ['tagline', 'Tagline'],
                  ['website', 'Official Website'],
                  ['phone', 'Official Phone'],
                  ['email', 'Official Email'],
                  ['logoUrl', 'Custom Official Logo URL (optional)'],
                ] as const
              ).map(([field, label]) => (
                <div key={field}>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">{label}</label>
                  <input
                    type="text"
                    value={businessProfile[field]}
                    onChange={(e) => updateBusinessProfile({ [field]: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl border border-neutral-300 text-sm"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Restricted KYC Drive Folder & Android PWA Install */}
          <div className="space-y-5">
            <div className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <FolderLock className="w-5 h-5 text-[#059669]" />
                <h2 className="font-display font-bold text-base text-[#0A0F0D]">
                  Restricted KYC Google Drive Folder
                </h2>
              </div>
              <p className="text-xs text-neutral-600">
                Choose or create a private Google Drive folder where customer PAN, Aadhaar, RC Book, and DL documents are uploaded with restricted access.
              </p>
              <div className="flex flex-wrap gap-2">
                <select
                  value={businessProfile.kycDriveFolderId}
                  onChange={(e) => {
                    const found = driveFolders.find((f) => f.id === e.target.value);
                    updateBusinessProfile({
                      kycDriveFolderId: e.target.value,
                      kycDriveFolderName: found?.name || '',
                    });
                  }}
                  className="flex-1 h-10 px-3 rounded-xl border border-neutral-300 bg-white text-xs font-semibold"
                >
                  <option value="">Auto-create "PolicyGuruji_KYC_Vault" on first upload</option>
                  {driveFolders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleCreateKycFolder}
                  disabled={creatingFolder || !isSignedIn}
                  className="h-10 px-3.5 rounded-xl bg-[#064E3B] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {creatingFolder ? 'Creating...' : 'Create Vault Folder'}
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#059669]" />
                <h2 className="font-display font-bold text-base text-[#0A0F0D]">
                  Android Mobile App Installation (PWA & APK Ready)
                </h2>
              </div>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Install PolicyGuruji directly on Android smartphones for full-screen app navigation, one-tap native phone dialer, native WhatsApp launch, and offline shell caching. Architecture is TWA/Bubblewrap compatible for future Play Store APK packaging.
              </p>
              <div className="pt-1">
                <PWAInstallButton />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
