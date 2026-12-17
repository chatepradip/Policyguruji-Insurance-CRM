import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  ExternalLink,
  FileSpreadsheet,
  FolderLock,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { SheetMappingConfig, SheetModuleKey } from '../types/crm';
import { useCRM } from '../context/CRMContext';
import {
  getSpreadsheetMetadata,
  readWorksheetData,
  SheetTabInfo,
} from '../services/googleSheets';
import {
  autoDetectColumnMap,
  MODULE_META,
  MODULE_SCHEMAS,
} from '../services/mappingEngine';
import { GoogleSignInButton } from './GoogleSignInButton';
import { formatRelativeSyncTime } from '../utils/formatters';

const ORDERED_MODULES: SheetModuleKey[] = [
  'motor',
  'health',
  'life',
  'term',
  'leads',
  'motorClaims',
  'healthClaims',
  'claims',
  'kyc',
  'birthdays',
  'other',
  'customers',
];

export const SheetConnectionWizard: React.FC<{
  onDone?: () => void;
  initialModule?: SheetModuleKey;
}> = ({ onDone, initialModule = 'motor' }) => {
  const {
    user,
    isSignedIn,
    hasLiveSheetToken,
    isSigningIn,
    authError,
    signInWithGoogle,
    ensureLiveSheetToken,
    spreadsheets,
    loadingDrive,
    refreshDriveSpreadsheets,
    mappings,
    saveModuleMapping,
    syncSingleModule,
    syncAllMappedSheets,
    isSyncing,
    permissions,
    pushToast,
  } = useCRM();

  const [selectedModule, setSelectedModule] = useState<SheetModuleKey>(initialModule);
  const [driveSearch, setDriveSearch] = useState('');
  const [manualSheetId, setManualSheetId] = useState('');
  const [tabs, setTabs] = useState<SheetTabInfo[]>([]);
  const [loadingTabs, setLoadingTabs] = useState(false);
  const [inspectingHeaders, setInspectingHeaders] = useState(false);
  const [draft, setDraft] = useState<SheetMappingConfig>(mappings[initialModule]);
  const [showColumnMapper, setShowColumnMapper] = useState(true);

  useEffect(() => {
    setDraft(mappings[selectedModule]);
    setTabs([]);
    setManualSheetId(mappings[selectedModule].spreadsheetId || '');
  }, [selectedModule, mappings]);

  useEffect(() => {
    if (isSignedIn && hasLiveSheetToken && spreadsheets.length === 0 && !loadingDrive) {
      refreshDriveSpreadsheets();
    }
  }, [isSignedIn, hasLiveSheetToken, spreadsheets.length, loadingDrive, refreshDriveSpreadsheets]);

  const handleSelectSpreadsheet = async (spreadsheetId: string, fallbackName?: string) => {
    const token = await ensureLiveSheetToken();
    if (!token) return;
    const cleanId = extractSpreadsheetId(spreadsheetId);
    if (!cleanId) {
      pushToast('error', 'Please enter a valid Google Spreadsheet ID or URL.');
      return;
    }

    setLoadingTabs(true);
    try {
      const meta = await getSpreadsheetMetadata(token, cleanId);
      setTabs(meta.sheets);
      const chosenTab =
        meta.sheets.find((t) => t.title === draft.sheetName)?.title ||
        meta.sheets[0]?.title ||
        '';
      const nextDraft: SheetMappingConfig = {
        ...draft,
        enabled: true,
        spreadsheetId: meta.spreadsheetId,
        spreadsheetName: meta.title || fallbackName || cleanId,
        sheetName: chosenTab,
      };
      setDraft(nextDraft);
      if (chosenTab) {
        await inspectTabHeaders(nextDraft, chosenTab, nextDraft.headerRowIndex || 1);
      }
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Unable to inspect spreadsheet tabs.'
      );
    } finally {
      setLoadingTabs(false);
    }
  };

  const inspectTabHeaders = async (
    baseDraft: SheetMappingConfig,
    sheetName: string,
    headerRowIndex: number
  ) => {
    const token = await ensureLiveSheetToken();
    if (!token || !baseDraft.spreadsheetId || !sheetName) return;
    setInspectingHeaders(true);
    try {
      const res = await readWorksheetData(
        token,
        baseDraft.spreadsheetId,
        sheetName,
        headerRowIndex
      );
      const autoMap = autoDetectColumnMap(selectedModule, res.headers);
      const uniqueCandidate =
        res.headers.find(
          (h) => h.toLowerCase() === MODULE_META[selectedModule].defaultUniqueHeader.toLowerCase()
        ) ||
        autoMap.policyNo ||
        autoMap.claimId ||
        autoMap.customerMobile ||
        res.headers[0] ||
        '';

      setDraft({
        ...baseDraft,
        enabled: true,
        sheetName,
        headerRowIndex,
        detectedHeaders: res.headers,
        formulaColumns: res.formulaColumns,
        columnMap: { ...baseDraft.columnMap, ...autoMap },
        uniqueIdHeader: uniqueCandidate,
        rowCount: res.rows.length,
      });
      setShowColumnMapper(true);
      pushToast(
        'success',
        `Detected ${res.headers.length} columns and ${res.rows.length} rows in "${sheetName}".`
      );
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Could not inspect worksheet headers.'
      );
    } finally {
      setInspectingHeaders(false);
    }
  };

  const handleSaveAndSync = async () => {
    if (!draft.spreadsheetId || !draft.sheetName) {
      pushToast('error', 'Select a spreadsheet and worksheet tab first.');
      return;
    }
    const finalConfig: SheetMappingConfig = { ...draft, enabled: true };
    saveModuleMapping(selectedModule, finalConfig);
    try {
      // Wait a tick for state to commit then sync directly
      setTimeout(() => {
        syncSingleModule(selectedModule)
          .then(() => {
            pushToast('success', `${MODULE_META[selectedModule].title} synced with live Google Sheets data.`);
          })
          .catch(() => {});
      }, 60);
    } catch {
      // handled in syncSingleModule
    }
  };

  const handleDisconnectModule = () => {
    const cleared: SheetMappingConfig = {
      ...draft,
      enabled: false,
      spreadsheetId: '',
      spreadsheetName: '',
      sheetName: '',
      detectedHeaders: [],
      formulaColumns: [],
      rowCount: 0,
      lastSyncedAt: null,
    };
    setDraft(cleared);
    saveModuleMapping(selectedModule, cleared);
    pushToast('info', `Disconnected ${MODULE_META[selectedModule].title} sheet mapping.`);
  };

  const specs = MODULE_SCHEMAS[selectedModule];
  const matchedCount = specs.filter(
    (s) => draft.columnMap[s.key] && draft.detectedHeaders.includes(draft.columnMap[s.key])
  ).length;

  return (
    <div className="space-y-6">
      {/* Step 1: Google Workspace Account Authorization */}
      <div className="rounded-2xl bg-white border border-neutral-200 overflow-hidden">
        <div className="p-5 sm:p-6 bg-gradient-to-r from-[#064E3B] via-[#046047] to-[#0A0F0D] text-white">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-emerald-200 text-xs font-semibold">
                <ShieldCheck className="w-4 h-4" />
                <span>Live Google Workspace Integration · Zero Sample Data</span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold">
                Connect Your PolicyGuruji Google Sheets
              </h2>
              <p className="text-sm text-emerald-100/90 max-w-2xl">
                Sign in with Google to inspect your existing Motor (20 headers), Health (16 headers including Sum Insuard), Life (25 headers), Term, Claims, and KYC spreadsheets directly. Original headers and formulas are strictly preserved.
              </p>
            </div>
            <div className="shrink-0 flex flex-col items-start md:items-end gap-2">
              {isSignedIn ? (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-xs">
                    <div className="text-emerald-200">Connected Google Account</div>
                    <div className="font-semibold text-white">{user?.email || user?.displayName}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => syncAllMappedSheets()}
                    disabled={isSyncing}
                    className="h-10 px-4 rounded-xl bg-emerald-400 text-[#0A0F0D] text-xs font-bold hover:bg-emerald-300 inline-flex items-center gap-2 disabled:opacity-60"
                  >
                    <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>{isSyncing ? 'Syncing All...' : 'Sync All Mapped Sheets'}</span>
                  </button>
                </div>
              ) : (
                <GoogleSignInButton
                  onClick={signInWithGoogle}
                  loading={isSigningIn}
                  label="Sign in with Google"
                />
              )}
            </div>
          </div>
          {authError && (
            <div className="mt-4 rounded-xl bg-red-500/20 border border-red-300/30 px-4 py-2.5 text-xs text-red-100">
              {authError}
            </div>
          )}
        </div>

        {/* Module Connection Status Strip */}
        <div className="p-4 sm:p-5 bg-[#F6F9F7] border-t border-neutral-200">
          <div className="text-xs font-semibold text-neutral-600 mb-3">
            Select Insurance Module to Configure & Map
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {ORDERED_MODULES.map((mod) => {
              const cfg = mappings[mod];
              const isSelected = selectedModule === mod;
              const isConnected = cfg.enabled && Boolean(cfg.spreadsheetId) && Boolean(cfg.sheetName);
              return (
                <button
                  key={mod}
                  type="button"
                  onClick={() => setSelectedModule(mod)}
                  className={`text-left p-3 rounded-xl border transition-all ${
                    isSelected
                      ? 'bg-[#064E3B] text-white border-[#064E3B] shadow-xs'
                      : 'bg-white text-[#0A0F0D] border-neutral-200 hover:border-emerald-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-semibold text-xs sm:text-sm truncate">
                      {MODULE_META[mod].title}
                    </span>
                    {isConnected && (
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          isSelected ? 'text-emerald-300' : 'text-[#059669]'
                        }`}
                      />
                    )}
                  </div>
                  <div
                    className={`mt-1 text-[11px] truncate tabular-nums ${
                      isSelected ? 'text-emerald-100/90' : 'text-neutral-500'
                    }`}
                  >
                    {isConnected
                      ? `${cfg.rowCount} rows · ${formatRelativeSyncTime(cfg.lastSyncedAt)}`
                      : 'Not connected'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Step 2: Configure Selected Module Mapping */}
      {isSignedIn && permissions.manageSheetConnections && (
        <div className="rounded-2xl bg-white border border-neutral-200 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-100">
            <div>
              <h3 className="font-display text-lg font-bold text-[#0A0F0D]">
                {MODULE_META[selectedModule].title} · Sheet Mapping
              </h3>
              <p className="text-xs text-neutral-600 mt-0.5">
                {MODULE_META[selectedModule].subtitle}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {draft.enabled && draft.spreadsheetId && (
                <button
                  type="button"
                  onClick={handleDisconnectModule}
                  className="h-9 px-3 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50"
                >
                  Disconnect
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveAndSync}
                disabled={!draft.spreadsheetId || !draft.sheetName || isSyncing}
                className="h-10 px-4 rounded-xl bg-[#059669] text-white text-xs sm:text-sm font-semibold hover:bg-[#047857] disabled:opacity-50 inline-flex items-center gap-2"
              >
                <Database className="w-4 h-4" />
                <span>Save Mapping & Sync Live Data</span>
              </button>
            </div>
          </div>

          {/* Spreadsheet Selector: Browse Drive OR Paste Spreadsheet URL/ID */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-neutral-700">
                  1. Choose Spreadsheet from Your Google Drive
                </label>
                <button
                  type="button"
                  onClick={() => refreshDriveSpreadsheets(driveSearch)}
                  disabled={loadingDrive}
                  className="text-xs font-semibold text-[#059669] hover:text-[#064E3B] inline-flex items-center gap-1"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingDrive ? 'animate-spin' : ''}`} />
                  <span>Refresh Drive</span>
                </button>
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={driveSearch}
                  onChange={(e) => setDriveSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') refreshDriveSpreadsheets(driveSearch);
                  }}
                  placeholder="Search spreadsheets in Google Drive..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-neutral-300 text-sm focus:outline-none focus:border-[#059669]"
                />
              </div>

              <div className="max-h-52 overflow-y-auto rounded-xl border border-neutral-200 divide-y divide-neutral-100 bg-[#F8FAF9]">
                {loadingDrive ? (
                  <div className="p-6 flex items-center justify-center gap-2 text-xs text-neutral-500">
                    <Loader2 className="w-4 h-4 animate-spin text-[#059669]" />
                    <span>Loading your Google Spreadsheets...</span>
                  </div>
                ) : spreadsheets.length === 0 ? (
                  <div className="p-5 text-center text-xs text-neutral-500">
                    No spreadsheets listed yet. Click Refresh Drive or paste a Google Sheet URL on the right.
                  </div>
                ) : (
                  spreadsheets
                    .filter(
                      (s) =>
                        !driveSearch.trim() ||
                        s.name.toLowerCase().includes(driveSearch.toLowerCase())
                    )
                    .map((file) => {
                      const active = draft.spreadsheetId === file.id;
                      return (
                        <button
                          key={file.id}
                          type="button"
                          onClick={() => handleSelectSpreadsheet(file.id, file.name)}
                          className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors ${
                            active ? 'bg-emerald-50 text-[#064E3B]' : 'bg-white hover:bg-neutral-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileSpreadsheet className="w-4 h-4 text-[#059669] shrink-0" />
                            <span className="text-sm font-medium truncate">{file.name}</span>
                          </div>
                          {active && (
                            <span className="text-[11px] font-semibold text-[#059669] shrink-0">
                              Selected
                            </span>
                          )}
                        </button>
                      );
                    })
                )}
              </div>
            </div>

            {/* Direct URL / ID + Worksheet Tab + Header Row */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Or Paste Google Spreadsheet URL / ID
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={manualSheetId}
                    onChange={(e) => setManualSheetId(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="flex-1 h-10 px-3 rounded-xl border border-neutral-300 text-sm focus:outline-none focus:border-[#059669]"
                  />
                  <button
                    type="button"
                    onClick={() => handleSelectSpreadsheet(manualSheetId)}
                    disabled={loadingTabs || !manualSheetId.trim()}
                    className="h-10 px-4 rounded-xl bg-[#0A0F0D] text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    {loadingTabs ? 'Loading...' : 'Inspect'}
                  </button>
                </div>
              </div>

              {draft.spreadsheetId && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#F6F9F7] border border-emerald-900/10">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      2. Worksheet Tab
                    </label>
                    {tabs.length > 0 ? (
                      <select
                        value={draft.sheetName}
                        onChange={(e) =>
                          inspectTabHeaders(draft, e.target.value, draft.headerRowIndex || 1)
                        }
                        className="w-full h-10 px-3 rounded-lg border border-neutral-300 bg-white text-sm font-medium"
                      >
                        {tabs.map((t) => (
                          <option key={t.sheetId} value={t.title}>
                            {t.title} ({t.rowCount} rows)
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={draft.sheetName}
                          onChange={(e) => setDraft({ ...draft, sheetName: e.target.value })}
                          placeholder="Exact worksheet tab name"
                          className="flex-1 h-10 px-3 rounded-lg border border-neutral-300 bg-white text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => handleSelectSpreadsheet(draft.spreadsheetId, draft.spreadsheetName)}
                          className="h-10 px-3 rounded-lg border border-neutral-300 bg-white text-xs font-semibold hover:bg-neutral-50"
                        >
                          Load Tabs
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Header Row #
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={draft.headerRowIndex || 1}
                      onChange={(e) => {
                        const rowIdx = Math.max(1, Number(e.target.value) || 1);
                        setDraft({ ...draft, headerRowIndex: rowIdx });
                      }}
                      onBlur={() => {
                        if (draft.sheetName) {
                          inspectTabHeaders(draft, draft.sheetName, draft.headerRowIndex || 1);
                        }
                      }}
                      className="w-full h-10 px-3 rounded-lg border border-neutral-300 bg-white text-sm font-mono tabular-nums"
                    />
                  </div>
                </div>
              )}

              {draft.detectedHeaders.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600 px-1">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#059669]" />
                    <span>
                      Auto-matched <strong className="text-[#0A0F0D]">{matchedCount}/{specs.length}</strong> exact headers
                      {draft.formulaColumns.length > 0 && (
                        <> · Protected formulas: <span className="font-mono text-[#064E3B]">{draft.formulaColumns.join(', ')}</span></>
                      )}
                    </span>
                  </div>
                  <a
                    href={`https://docs.google.com/spreadsheets/d/${draft.spreadsheetId}/edit`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#059669] font-semibold hover:underline"
                  >
                    <span>Open Sheet</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Step 3: Exact Column Mapping Table (Editable Manual Overrides) */}
          <div className="border-t border-neutral-100 pt-4">
            <button
              type="button"
              onClick={() => setShowColumnMapper((v) => !v)}
              className="w-full flex items-center justify-between text-left py-1"
            >
              <div>
                <div className="text-sm font-bold text-[#0A0F0D]">
                  3. Exact Column Header Mapping ({specs.length} CRM fields)
                </div>
                <div className="text-xs text-neutral-500">
                  Defaults to your exact PolicyGuruji headers. Override any field if a worksheet uses a different column title.
                </div>
              </div>
              {showColumnMapper ? (
                <ChevronUp className="w-5 h-5 text-neutral-500" />
              ) : (
                <ChevronDown className="w-5 h-5 text-neutral-500" />
              )}
            </button>

            {inspectingHeaders ? (
              <div className="py-8 flex items-center justify-center gap-2 text-sm text-neutral-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#059669]" />
                <span>Inspecting exact headers & formula columns...</span>
              </div>
            ) : (
              showColumnMapper && (
                <div className="mt-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {specs.map((spec) => {
                    const mappedValue = draft.columnMap[spec.key] || '';
                    const isExactPresent =
                      draft.detectedHeaders.length > 0 &&
                      draft.detectedHeaders.includes(mappedValue);
                    const isFormula =
                      spec.isFormulaProtected ||
                      draft.formulaColumns.includes(mappedValue);
                    return (
                      <div
                        key={spec.key}
                        className="p-3 rounded-xl border border-neutral-200 bg-[#FAFCFB] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#0A0F0D] truncate">
                            {spec.label}
                            {spec.required && <span className="text-red-600 ml-0.5">*</span>}
                          </span>
                          <span className="text-[11px] font-mono text-neutral-500 truncate">
                            {isFormula
                              ? 'Formula-safe'
                              : spec.sensitive
                              ? 'Masked'
                              : isExactPresent
                              ? 'Matched'
                              : spec.exactHeader}
                          </span>
                        </div>
                        {draft.detectedHeaders.length > 0 ? (
                          <select
                            value={mappedValue}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                columnMap: { ...draft.columnMap, [spec.key]: e.target.value },
                              })
                            }
                            className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white text-xs font-mono text-[#0A0F0D] focus:outline-none focus:border-[#059669]"
                          >
                            <option value="">— Not Mapped —</option>
                            {Array.from(new Set(draft.detectedHeaders)).map((h, idx) => (
                              <option key={`${h}_${idx}`} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={mappedValue}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                columnMap: { ...draft.columnMap, [spec.key]: e.target.value },
                              })
                            }
                            placeholder={spec.exactHeader}
                            className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 bg-white text-xs font-mono text-[#0A0F0D]"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>

          {onDone && (
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={onDone}
                className="h-10 px-5 rounded-xl bg-[#0A0F0D] text-white text-sm font-semibold hover:bg-neutral-800"
              >
                Go to CRM Dashboard
              </button>
            </div>
          )}
        </div>
      )}

      {!isSignedIn && (
        <div className="rounded-2xl bg-white border border-neutral-200 p-6 grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="space-y-1.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#064E3B] flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <h4 className="font-display font-bold text-sm text-[#0A0F0D]">
              Exact Header Preservation
            </h4>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Pre-configured for your exact Motor (20 cols), Health (16 cols incl. Sum Insuard), and Life (25 cols) sheets without modifying columns or breaking formulas.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#064E3B] flex items-center justify-center">
              <RefreshCw className="w-5 h-5" />
            </div>
            <h4 className="font-display font-bold text-sm text-[#0A0F0D]">
              Safe Two-Way Sync
            </h4>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Updates made in Google Sheets reflect automatically, and CRM edits write back cell-by-cell after explicit confirmation with duplicate prevention.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#064E3B] flex items-center justify-center">
              <FolderLock className="w-5 h-5" />
            </div>
            <h4 className="font-display font-bold text-sm text-[#0A0F0D]">
              Restricted KYC Vault
            </h4>
            <p className="text-xs text-neutral-600 leading-relaxed">
              PAN, Aadhaar, and Bank Account numbers stay masked by default. Uploaded KYC files are stored privately inside your restricted Google Drive folder.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match) return match[1];
  return trimmed;
}
