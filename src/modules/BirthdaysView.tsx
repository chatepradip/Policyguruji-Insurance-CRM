import React, { useEffect, useMemo, useState } from 'react';
import {
  Cake,
  Calendar,
  Check,
  CheckCircle2,
  FileSpreadsheet,
  FolderSearch,
  Gift,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings2,
  X,
} from 'lucide-react';
import { useCRM } from '../context/CRMContext';
import { BirthdayRecord, SheetMappingConfig } from '../types/crm';
import { CommunicationButtons } from '../components/CommunicationButtons';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { SheetConnectionWizard } from '../components/SheetConnectionWizard';
import {
  getSpreadsheetMetadata,
  readWorksheetData,
  SheetTabInfo,
} from '../services/googleSheets';
import { autoDetectColumnMap, MODULE_SCHEMAS } from '../services/mappingEngine';
import { formatIndianDate, formatRelativeSyncTime } from '../utils/formatters';

type BirthdayFilterTab = 'today' | 'next7' | 'next30' | 'thisMonth' | 'all';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const BIRTHDAY_NAME_REGEX = /birth|bday|b'day|dob|वाढदिवस|janma|wish/i;
const LOCAL_WISHED_KEY = 'pg_crm_bday_wished_year_v1';

function loadLocalWishedMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(LOCAL_WISHED_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export const BirthdaysView: React.FC = () => {
  const {
    isSignedIn,
    hasLiveSheetToken,
    isSigningIn,
    signInWithGoogle,
    ensureLiveSheetToken,
    spreadsheets,
    loadingDrive,
    refreshDriveSpreadsheets,
    mappings,
    saveModuleMapping,
    syncSingleModule,
    birthdayRecords,
    todayBirthdaysCount,
    openWhatsAppComposer,
    requestRowUpdate,
    requestRowAppend,
    permissions,
    pushToast,
  } = useCRM();

  const bdayMapping = mappings.birthdays;
  const isSheetConnected = Boolean(
    bdayMapping?.enabled && bdayMapping.spreadsheetId && bdayMapping.sheetName
  );

  const [activeTab, setActiveTab] = useState<BirthdayFilterTab>(() =>
    todayBirthdaysCount > 0 ? 'today' : 'all'
  );
  const [search, setSearch] = useState('');
  const [syncingSheet, setSyncingSheet] = useState(false);

  // Quick Drive Birthday Sheet Picker state
  const [showPicker, setShowPicker] = useState(!isSheetConnected);
  const [showFullWizard, setShowFullWizard] = useState(false);
  const [driveSearch, setDriveSearch] = useState('');
  const [selectedSpreadsheetId, setSelectedSpreadsheetId] = useState(bdayMapping?.spreadsheetId || '');
  const [selectedSpreadsheetName, setSelectedSpreadsheetName] = useState(
    bdayMapping?.spreadsheetName || ''
  );
  const [tabs, setTabs] = useState<SheetTabInfo[]>([]);
  const [loadingTabs, setLoadingTabs] = useState(false);
  const [selectedTabName, setSelectedTabName] = useState(bdayMapping?.sheetName || '');
  const [headerRowIndex, setHeaderRowIndex] = useState(bdayMapping?.headerRowIndex || 1);
  const [detectedHeaders, setDetectedHeaders] = useState<string[]>(
    bdayMapping?.detectedHeaders || []
  );
  const [formulaColumns, setFormulaColumns] = useState<string[]>(
    bdayMapping?.formulaColumns || []
  );
  const [detectedRowCount, setDetectedRowCount] = useState<number>(bdayMapping?.rowCount || 0);
  const [columnMap, setColumnMap] = useState<Record<string, string>>(
    bdayMapping?.columnMap || {}
  );
  const [inspectingSheet, setInspectingSheet] = useState(false);

  // Local wished tracker (fallback when the Birthday sheet doesn't have a "Last Wished" column)
  const [localWishedMap, setLocalWishedMap] = useState<Record<string, string>>(loadLocalWishedMap);

  // Add Birthday Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMobile, setNewMobile] = useState('');
  const [newDob, setNewDob] = useState('');
  const [newAltMobile, setNewAltMobile] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newRemarks, setNewRemarks] = useState('');

  const currentYear = String(new Date().getFullYear());
  const currentMonth = new Date().getMonth();

  // Auto-load Drive spreadsheets when signed in with live token and picker is visible
  useEffect(() => {
    if (isSignedIn && hasLiveSheetToken && showPicker && spreadsheets.length === 0 && !loadingDrive) {
      refreshDriveSpreadsheets();
    }
  }, [isSignedIn, hasLiveSheetToken, showPicker, spreadsheets.length, loadingDrive, refreshDriveSpreadsheets]);

  // If today's birthdays arrive after first sync and user hasn't filtered manually, keep helpful count visible
  useEffect(() => {
    if (isSheetConnected) {
      setShowPicker(false);
    }
  }, [isSheetConnected]);

  // Sort Drive spreadsheets so Birthday-related sheets appear first!
  const sortedSpreadsheets = useMemo(() => {
    const q = driveSearch.trim().toLowerCase();
    const filtered = q
      ? spreadsheets.filter((s) => s.name.toLowerCase().includes(q))
      : spreadsheets;

    return [...filtered].sort((a, b) => {
      const aMatch = BIRTHDAY_NAME_REGEX.test(a.name) ? 1 : 0;
      const bMatch = BIRTHDAY_NAME_REGEX.test(b.name) ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return a.name.localeCompare(b.name);
    });
  }, [spreadsheets, driveSearch]);

  const suggestedBirthdaySheets = useMemo(
    () => sortedSpreadsheets.filter((s) => BIRTHDAY_NAME_REGEX.test(s.name)),
    [sortedSpreadsheets]
  );

  const inspectTab = async (
    spreadsheetId: string,
    tabName: string,
    hdrRow = 1
  ) => {
    const token = await ensureLiveSheetToken();
    if (!token) return;
    setInspectingSheet(true);
    try {
      const res = await readWorksheetData(token, spreadsheetId, tabName, hdrRow);
      const autoMap = autoDetectColumnMap('birthdays', res.headers);
      setDetectedHeaders(res.headers);
      setFormulaColumns(res.formulaColumns);
      setDetectedRowCount(res.rows.length);
      setColumnMap((prev) => ({ ...prev, ...autoMap }));
      setSelectedTabName(tabName);
      pushToast(
        'success',
        `"${tabName}" मधून ${res.headers.length} कॉलम्स आणि ${res.rows.length} नोंदी सापडल्या.`
      );
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Unable to read birthday worksheet headers.'
      );
    } finally {
      setInspectingSheet(false);
    }
  };

  const handleSelectSpreadsheet = async (spreadsheetId: string, spreadsheetName: string) => {
    const token = await ensureLiveSheetToken();
    if (!token) return;
    setSelectedSpreadsheetId(spreadsheetId);
    setSelectedSpreadsheetName(spreadsheetName);
    setTabs([]);
    setDetectedHeaders([]);
    setLoadingTabs(true);
    try {
      const meta = await getSpreadsheetMetadata(token, spreadsheetId);
      setTabs(meta.sheets);
      if (meta.sheets.length > 0) {
        const preferredTab =
          meta.sheets.find((t) => BIRTHDAY_NAME_REGEX.test(t.title)) || meta.sheets[0];
        setSelectedTabName(preferredTab.title);
        await inspectTab(spreadsheetId, preferredTab.title, headerRowIndex);
      }
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Failed to load spreadsheet tabs.'
      );
    } finally {
      setLoadingTabs(false);
    }
  };

  const handleConnectBirthdaySheet = async () => {
    if (!selectedSpreadsheetId || !selectedTabName) {
      pushToast('error', 'कृपया आधी तुमची Birthday Google Sheet आणि Tab निवडा.');
      return;
    }
    const nextConfig: SheetMappingConfig = {
      ...bdayMapping,
      module: 'birthdays',
      enabled: true,
      spreadsheetId: selectedSpreadsheetId,
      spreadsheetName: selectedSpreadsheetName,
      sheetName: selectedTabName,
      headerRowIndex,
      detectedHeaders,
      formulaColumns,
      columnMap,
      uniqueIdHeader: columnMap.mobileNumber || columnMap.customerName || detectedHeaders[0] || 'Mobile Number',
      rowCount: detectedRowCount,
    };
    saveModuleMapping('birthdays', nextConfig);
    setSyncingSheet(true);
    setTimeout(async () => {
      try {
        await syncSingleModule('birthdays');
        setShowPicker(false);
        pushToast('success', `"${selectedSpreadsheetName}" Birthday Sheet यशस्वीरित्या जोडली गेली!`);
      } catch {
        // Error already toasted/logged by syncSingleModule
      } finally {
        setSyncingSheet(false);
      }
    }, 80);
  };

  const handleSyncNow = async () => {
    if (!isSheetConnected) {
      setShowPicker(true);
      return;
    }
    setSyncingSheet(true);
    try {
      await syncSingleModule('birthdays');
      pushToast('success', 'Birthday Google Sheet सिंक झाली.');
    } catch {
      // handled in context
    } finally {
      setSyncingSheet(false);
    }
  };

  // KPI Metrics
  const metrics = useMemo(() => {
    const today = birthdayRecords.filter((b) => b.isToday).length;
    const next7 = birthdayRecords.filter(
      (b) => b.daysUntilBirthday !== null && b.daysUntilBirthday >= 0 && b.daysUntilBirthday <= 7
    ).length;
    const next30 = birthdayRecords.filter(
      (b) => b.daysUntilBirthday !== null && b.daysUntilBirthday >= 0 && b.daysUntilBirthday <= 30
    ).length;
    const thisMonth = birthdayRecords.filter((b) => b.birthMonth === currentMonth).length;
    return { today, next7, next30, thisMonth, total: birthdayRecords.length };
  }, [birthdayRecords, currentMonth]);

  // Filtered Birthday list
  const filteredBirthdays = useMemo(() => {
    const q = search.trim().toLowerCase();
    return birthdayRecords.filter((b) => {
      if (activeTab === 'today' && !b.isToday) return false;
      if (
        activeTab === 'next7' &&
        (b.daysUntilBirthday === null || b.daysUntilBirthday < 0 || b.daysUntilBirthday > 7)
      ) {
        return false;
      }
      if (
        activeTab === 'next30' &&
        (b.daysUntilBirthday === null || b.daysUntilBirthday < 0 || b.daysUntilBirthday > 30)
      ) {
        return false;
      }
      if (activeTab === 'thisMonth' && b.birthMonth !== currentMonth) return false;

      if (q) {
        const hay = `${b.customerName} ${b.mobileNumber} ${b.alternateMobile} ${b.city} ${b.dob} ${b.remarks}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [birthdayRecords, activeTab, search, currentMonth]);

  const isWishedThisYear = (rec: BirthdayRecord): boolean => {
    if (rec.lastWished && rec.lastWished.includes(currentYear)) return true;
    return localWishedMap[rec.id] === currentYear;
  };

  const handleWishBirthday = (rec: BirthdayRecord) => {
    const contact = rec.mobileNumber || rec.alternateMobile;
    openWhatsAppComposer({
      customerName: rec.customerName,
      mobile: contact,
      moduleLabel: 'Birthday Wishes',
      defaultTemplateId: 'birthday_wishes',
      defaultLanguage: 'mr',
      variables: {
        CustomerName: rec.customerName,
        MobileNumber: contact,
      },
      policyOrClaimId: rec.dob ? `DOB: ${rec.dob}` : 'Birthday',
    });
  };

  const handleMarkWished = (rec: BirthdayRecord) => {
    const todayFormatted = formatIndianDate(new Date());
    const lastWishedHeader = bdayMapping?.columnMap?.lastWished;
    const hasSheetLastWishedCol =
      rec.source === 'sheet' &&
      rec.sheetRowNumber > 0 &&
      isSheetConnected &&
      Boolean(lastWishedHeader) &&
      bdayMapping.detectedHeaders.includes(lastWishedHeader);

    if (hasSheetLastWishedCol && lastWishedHeader) {
      requestRowUpdate({
        module: 'birthdays',
        rowNumber: rec.sheetRowNumber,
        recordLabel: `${rec.customerName} (Birthday Wished)`,
        originalRow: rec.rawRow,
        updatesByExactHeader: { [lastWishedHeader]: todayFormatted },
        title: 'Confirm Birthday Wish Status Update',
        description: `Record "${todayFormatted}" in column "${lastWishedHeader}" for ${rec.customerName} in your Birthday Google Sheet.`,
        confirmLabel: 'Confirm & Mark Wished',
      });
    } else {
      const updated = { ...localWishedMap, [rec.id]: currentYear };
      setLocalWishedMap(updated);
      try {
        localStorage.setItem(LOCAL_WISHED_KEY, JSON.stringify(updated));
      } catch {
        // ignore quota
      }
      pushToast('success', `${rec.customerName} यांना ${currentYear} च्या वाढदिवसाच्या शुभेच्छा नोंदवल्या.`);
    }
  };

  const handleAddBirthdaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newDob.trim()) {
      pushToast('error', 'ग्राहकाचे नाव आणि जन्मतारीख (Date of Birth) आवश्यक आहे.');
      return;
    }
    const cm = bdayMapping.columnMap;
    const valuesByExactHeader: Record<string, string> = {};
    if (cm.customerName) valuesByExactHeader[cm.customerName] = newName.trim();
    if (cm.mobileNumber && newMobile.trim()) valuesByExactHeader[cm.mobileNumber] = newMobile.trim();
    if (cm.dob) valuesByExactHeader[cm.dob] = newDob.trim();
    if (cm.alternateMobile && newAltMobile.trim()) valuesByExactHeader[cm.alternateMobile] = newAltMobile.trim();
    if (cm.city && newCity.trim()) valuesByExactHeader[cm.city] = newCity.trim();
    if (cm.remarks && newRemarks.trim()) valuesByExactHeader[cm.remarks] = newRemarks.trim();

    requestRowAppend({
      module: 'birthdays',
      recordLabel: `${newName.trim()} (${newDob.trim()})`,
      valuesByExactHeader,
      title: 'Confirm New Birthday Record',
      description: `Add ${newName.trim()} (DOB: ${newDob.trim()}) to "${bdayMapping.sheetName}" in your live Birthday Google Sheet.`,
    });
    setShowAddModal(false);
    setNewName('');
    setNewMobile('');
    setNewDob('');
    setNewAltMobile('');
    setNewCity('');
    setNewRemarks('');
  };

  if (showFullWizard) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display font-bold text-lg text-[#0A0F0D]">
            Configure Birthday Google Sheet Mapping
          </h2>
          <button
            type="button"
            onClick={() => setShowFullWizard(false)}
            className="h-9 px-3.5 rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            Back to Birthdays
          </button>
        </div>
        <SheetConnectionWizard
          initialModule="birthdays"
          onDone={() => setShowFullWizard(false)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Hero Header Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-[#064E3B] via-[#046449] to-[#0A0F0D] text-white p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-200">
              <Cake className="w-4 h-4" />
              <span>वाढदिवसाच्या शुभेच्छा केंद्र · Birthday Wishes Hub</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              {metrics.today > 0
                ? `आज ${metrics.today} ग्राहकांचा वाढदिवस आहे`
                : 'Customer Birthdays & Wishes'}
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100/85">
              {isSheetConnected
                ? `Connected Sheet: ${bdayMapping.spreadsheetName} / ${bdayMapping.sheetName} · Synced ${formatRelativeSyncTime(
                    bdayMapping.lastSyncedAt
                  )}`
                : 'तुमच्या Google Drive मधील Birthday Google Sheet जोडा आणि एका क्लिकवर मराठी / हिंदी / इंग्रजी शुभेच्छा पाठवा.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isSheetConnected && (
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={syncingSheet}
                className="h-10 px-3.5 rounded-xl bg-emerald-400 text-[#0A0F0D] text-xs font-bold hover:bg-emerald-300 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingSheet ? 'animate-spin' : ''}`} />
                <span>{syncingSheet ? 'Syncing...' : 'Sync Sheet'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowPicker((v) => !v)}
              className="h-10 px-3.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{isSheetConnected ? 'Change Birthday Sheet' : 'Connect Drive Sheet'}</span>
            </button>

            {isSheetConnected && permissions.editCustomers && (
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="h-10 px-3.5 rounded-xl bg-white text-[#064E3B] hover:bg-emerald-50 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Birthday</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Quick Google Drive Birthday Sheet Picker */}
      {showPicker && (
        <div className="rounded-2xl bg-white border-2 border-emerald-200 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-base text-[#0A0F0D] flex items-center gap-2">
                <FolderSearch className="w-4 h-4 text-[#059669]" />
                <span>Google Drive मधील Birthday Sheet निवडा (Select Birthday Google Sheet)</span>
              </h2>
              <p className="text-xs text-neutral-600 mt-0.5">
                तुमच्या त्याच Google Drive मधून वाढदिवसाची शीट निवडा — मूळ कॉलम्स आणि फॉरमॅटिंग जसेच्या तसे राहतील.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {isSignedIn && (
                <button
                  type="button"
                  onClick={() => refreshDriveSpreadsheets(driveSearch.trim() || undefined)}
                  disabled={loadingDrive}
                  className="h-9 px-3 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingDrive ? 'animate-spin' : ''}`} />
                  <span>Refresh Drive</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowFullWizard(true)}
                className="h-9 px-3 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-semibold text-[#064E3B] hover:bg-emerald-100 inline-flex items-center gap-1.5"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Advanced Mapping</span>
              </button>
              {isSheetConnected && (
                <button
                  type="button"
                  onClick={() => setShowPicker(false)}
                  className="h-9 w-9 rounded-xl border border-neutral-200 text-neutral-500 hover:bg-neutral-50 flex items-center justify-center"
                  aria-label="Close picker"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {!isSignedIn ? (
            <div className="rounded-xl bg-[#F6F9F7] border border-neutral-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="font-display font-bold text-sm text-[#0A0F0D]">
                  Google Account Sign-In आवश्यक आहे
                </div>
                <p className="text-xs text-neutral-600 mt-0.5">
                  तुमच्या Google Drive मधील Birthday Google Sheet वाचण्यासाठी Google ने Sign-In करा.
                </p>
              </div>
              <GoogleSignInButton
                onClick={signInWithGoogle}
                loading={isSigningIn}
                label="Connect Google Drive"
              />
            </div>
          ) : (
            <div className="space-y-4">
              {/* Search inside Drive */}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={driveSearch}
                    onChange={(e) => setDriveSearch(e.target.value)}
                    placeholder="Search Birthday sheet in your Google Drive (e.g. Birthday, DOB, वाढदिवस)..."
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-neutral-200 bg-[#F6F9F7] text-xs sm:text-sm focus:outline-none focus:border-[#059669] focus:bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => refreshDriveSpreadsheets(driveSearch.trim() || undefined)}
                  className="h-10 px-4 rounded-xl bg-[#064E3B] text-white text-xs font-semibold hover:bg-[#053F30] whitespace-nowrap"
                >
                  Search Drive
                </button>
              </div>

              {/* Suggested Birthday Sheets Highlight */}
              {suggestedBirthdaySheets.length > 0 && (
                <div className="text-xs font-semibold text-[#064E3B]">
                  तुमच्या Drive मध्ये {suggestedBirthdaySheets.length} Birthday शीट सापडल्या (पहिल्या क्रमांकावर दाखवल्या आहेत):
                </div>
              )}

              {/* Spreadsheets List */}
              {loadingDrive ? (
                <div className="py-6 text-center text-xs text-neutral-500">
                  Loading spreadsheets from your Google Drive...
                </div>
              ) : sortedSpreadsheets.length === 0 ? (
                <div className="py-6 text-center text-xs text-neutral-500">
                  No Google Spreadsheets matched your search. Click "Refresh Drive" to list all sheets.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
                  {sortedSpreadsheets.map((file) => {
                    const isSuggested = BIRTHDAY_NAME_REGEX.test(file.name);
                    const isSelected = selectedSpreadsheetId === file.id;
                    return (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => handleSelectSpreadsheet(file.id, file.name)}
                        className={`text-left p-3 rounded-xl border transition-colors flex items-start gap-2.5 min-h-[52px] ${
                          isSelected
                            ? 'border-[#059669] bg-emerald-50'
                            : isSuggested
                            ? 'border-emerald-300 bg-[#F4FBF7] hover:border-[#059669]'
                            : 'border-neutral-200 bg-white hover:border-neutral-300'
                        }`}
                      >
                        <FileSpreadsheet
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            isSelected || isSuggested ? 'text-[#059669]' : 'text-neutral-400'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[#0A0F0D] truncate">
                            {file.name}
                          </div>
                          <div className="text-[11px] text-neutral-500 mt-0.5">
                            {isSuggested ? 'Birthday Sheet Match' : 'Google Sheet'}
                          </div>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-[#059669] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Step 2: Worksheet Tab + Column Auto-Mapping Preview */}
              {selectedSpreadsheetId && (
                <div className="rounded-xl bg-[#F6F9F7] border border-neutral-200 p-4 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                    <div className="flex-1">
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Worksheet Tab ({selectedSpreadsheetName})
                      </label>
                      <select
                        value={selectedTabName}
                        disabled={loadingTabs || inspectingSheet}
                        onChange={(e) => {
                          setSelectedTabName(e.target.value);
                          inspectTab(selectedSpreadsheetId, e.target.value, headerRowIndex);
                        }}
                        className="w-full h-10 px-3 rounded-xl border border-neutral-200 bg-white text-xs sm:text-sm font-medium focus:outline-none focus:border-[#059669]"
                      >
                        {tabs.map((t) => (
                          <option key={t.sheetId} value={t.title}>
                            {t.title} ({t.rowCount} rows)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="w-full sm:w-28">
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Header Row
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={headerRowIndex}
                        onChange={(e) => {
                          const nextRow = Math.max(1, Number(e.target.value) || 1);
                          setHeaderRowIndex(nextRow);
                          if (selectedTabName) {
                            inspectTab(selectedSpreadsheetId, selectedTabName, nextRow);
                          }
                        }}
                        className="w-full h-10 px-3 rounded-xl border border-neutral-200 bg-white text-xs sm:text-sm font-medium tabular-nums"
                      />
                    </div>
                  </div>

                  {inspectingSheet ? (
                    <div className="text-xs text-neutral-500">Detecting columns from worksheet...</div>
                  ) : detectedHeaders.length > 0 ? (
                    <div className="space-y-3">
                      <div className="text-xs font-semibold text-[#064E3B]">
                        Auto-Detected Columns ({detectedHeaders.length} headers · {detectedRowCount} rows) — verify or adjust if needed:
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        {MODULE_SCHEMAS.birthdays.map((spec) => (
                          <div key={spec.key}>
                            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                              {spec.label}
                              {spec.required && <span className="text-red-500 ml-0.5">*</span>}
                            </label>
                            <select
                              value={columnMap[spec.key] || ''}
                              onChange={(e) =>
                                setColumnMap((prev) => ({ ...prev, [spec.key]: e.target.value }))
                              }
                              className="w-full h-9 px-2.5 rounded-lg border border-neutral-200 bg-white text-xs focus:outline-none focus:border-[#059669]"
                            >
                              <option value="">— Not Mapped —</option>
                              {Array.from(new Set(detectedHeaders)).map((h, idx) => (
                                <option key={`${h}_${idx}`} value={h}>
                                  {h}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-neutral-200">
                        <button
                          type="button"
                          onClick={handleConnectBirthdaySheet}
                          disabled={syncingSheet}
                          className="h-10 px-5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold inline-flex items-center gap-2"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>
                            {syncingSheet ? 'Syncing...' : 'Save & Sync Birthday Sheet'}
                          </span>
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('today')}
          className={`text-left p-4 rounded-2xl border transition-colors ${
            activeTab === 'today'
              ? 'bg-[#064E3B] text-white border-[#064E3B]'
              : 'bg-white text-[#0A0F0D] border-neutral-200 hover:border-emerald-400'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs font-semibold ${
                activeTab === 'today' ? 'text-emerald-200' : 'text-neutral-600'
              }`}
            >
              आजचे वाढदिवस (Today)
            </span>
            <Cake
              className={`w-4 h-4 ${
                activeTab === 'today' ? 'text-emerald-300' : 'text-[#059669]'
              }`}
            />
          </div>
          <div className="font-display text-2xl font-bold tabular-nums mt-2">{metrics.today}</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('next7')}
          className={`text-left p-4 rounded-2xl border transition-colors ${
            activeTab === 'next7'
              ? 'bg-[#064E3B] text-white border-[#064E3B]'
              : 'bg-white text-[#0A0F0D] border-neutral-200 hover:border-emerald-400'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs font-semibold ${
                activeTab === 'next7' ? 'text-emerald-200' : 'text-neutral-600'
              }`}
            >
              पुढील 7 दिवस (Next 7 Days)
            </span>
            <Gift
              className={`w-4 h-4 ${
                activeTab === 'next7' ? 'text-emerald-300' : 'text-amber-600'
              }`}
            />
          </div>
          <div className="font-display text-2xl font-bold tabular-nums mt-2">{metrics.next7}</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('thisMonth')}
          className={`text-left p-4 rounded-2xl border transition-colors ${
            activeTab === 'thisMonth'
              ? 'bg-[#064E3B] text-white border-[#064E3B]'
              : 'bg-white text-[#0A0F0D] border-neutral-200 hover:border-emerald-400'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs font-semibold ${
                activeTab === 'thisMonth' ? 'text-emerald-200' : 'text-neutral-600'
              }`}
            >
              या महिन्यात ({MONTH_SHORT[currentMonth]})
            </span>
            <Calendar
              className={`w-4 h-4 ${
                activeTab === 'thisMonth' ? 'text-emerald-300' : 'text-blue-600'
              }`}
            />
          </div>
          <div className="font-display text-2xl font-bold tabular-nums mt-2">
            {metrics.thisMonth}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`text-left p-4 rounded-2xl border transition-colors ${
            activeTab === 'all'
              ? 'bg-[#064E3B] text-white border-[#064E3B]'
              : 'bg-white text-[#0A0F0D] border-neutral-200 hover:border-emerald-400'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs font-semibold ${
                activeTab === 'all' ? 'text-emerald-200' : 'text-neutral-600'
              }`}
            >
              एकूण नोंदी (Total Birthdays)
            </span>
            <FileSpreadsheet
              className={`w-4 h-4 ${
                activeTab === 'all' ? 'text-emerald-300' : 'text-neutral-500'
              }`}
            />
          </div>
          <div className="font-display text-2xl font-bold tabular-nums mt-2">{metrics.total}</div>
        </button>
      </div>

      {/* Filter Tabs + Search */}
      <div className="rounded-2xl bg-white border border-neutral-200 p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
            {(
              [
                { id: 'today', label: `आज (${metrics.today})` },
                { id: 'next7', label: `Next 7 Days (${metrics.next7})` },
                { id: 'next30', label: `Next 30 Days (${metrics.next30})` },
                { id: 'thisMonth', label: `${MONTH_SHORT[currentMonth]} (${metrics.thisMonth})` },
                { id: 'all', label: `All (${metrics.total})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`h-9 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-[#064E3B] text-white'
                    : 'bg-[#F6F9F7] text-neutral-700 hover:bg-emerald-50 hover:text-[#064E3B]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="नाव, मोबाईल किंवा शहर शोधा..."
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-neutral-200 bg-[#F6F9F7] text-xs sm:text-sm focus:outline-none focus:border-[#059669] focus:bg-white"
            />
          </div>
        </div>
      </div>

      {/* Birthday Records List */}
      <div className="rounded-2xl bg-white border border-neutral-200 overflow-hidden">
        {filteredBirthdays.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Cake className="w-9 h-9 text-emerald-600/50 mx-auto" />
            <div className="font-display font-bold text-sm text-[#0A0F0D]">
              {!isSheetConnected && birthdayRecords.length === 0
                ? 'अद्याप Birthday Google Sheet जोडलेली नाही'
                : activeTab === 'today'
                ? 'आज कोणाचाही वाढदिवस नाही'
                : 'या फिल्टरमध्ये कोणत्याही वाढदिवसाच्या नोंदी नाहीत'}
            </div>
            <p className="text-xs text-neutral-500 max-w-md mx-auto">
              {!isSheetConnected && birthdayRecords.length === 0
                ? 'वरील "Connect Drive Sheet" वर क्लिक करून तुमच्या Google Drive मधील वाढदिवसाची गुगल शीट निवडा.'
                : 'पुढील वाढदिवस पाहण्यासाठी "Next 7 Days" किंवा "All" टॅब निवडा.'}
            </p>
            {activeTab !== 'all' && birthdayRecords.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className="mt-2 h-9 px-4 rounded-xl bg-emerald-50 text-[#064E3B] text-xs font-bold hover:bg-emerald-100"
              >
                सर्व वाढदिवस पहा ({birthdayRecords.length})
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {filteredBirthdays.map((rec) => {
              const wished = isWishedThisYear(rec);
              const dateBadgeDay =
                rec.birthDay !== null ? String(rec.birthDay).padStart(2, '0') : '—';
              const dateBadgeMonth =
                rec.birthMonth !== null ? MONTH_SHORT[rec.birthMonth] : 'DOB';
              const contact = rec.mobileNumber || rec.alternateMobile;

              return (
                <div
                  key={rec.id}
                  className={`p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                    rec.isToday ? 'bg-emerald-50/45 hover:bg-emerald-50/70' : 'hover:bg-[#F8FAF9]'
                  }`}
                >
                  {/* Left: Calendar Day Tile + Customer Info */}
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center shrink-0 border tabular-nums ${
                        rec.isToday
                          ? 'bg-[#064E3B] text-white border-[#064E3B]'
                          : 'bg-[#F6F9F7] text-[#0A0F0D] border-neutral-200'
                      }`}
                    >
                      <span className="text-base font-display font-bold leading-none">
                        {dateBadgeDay}
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase mt-0.5 ${
                          rec.isToday ? 'text-emerald-200' : 'text-[#059669]'
                        }`}
                      >
                        {dateBadgeMonth}
                      </span>
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-display font-bold text-sm sm:text-base text-[#0A0F0D] truncate">
                          {rec.customerName}
                        </span>
                        {rec.isToday && (
                          <span className="text-xs font-bold text-[#059669]">
                            आज वाढदिवस! (Today)
                          </span>
                        )}
                        {!rec.isToday && rec.daysUntilBirthday !== null && (
                          <span className="text-xs font-medium text-neutral-500 tabular-nums">
                            {rec.daysUntilBirthday === 1
                              ? 'उद्या (Tomorrow)'
                              : `${rec.daysUntilBirthday} दिवसांत`}
                          </span>
                        )}
                        {wished && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Wished ({currentYear})</span>
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-neutral-600 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums">
                        <span>DOB: {rec.dob || '—'}</span>
                        {rec.ageTurning !== null && rec.ageTurning > 0 && (
                          <>
                            <span>·</span>
                            <span>
                              {rec.isToday ? `Turning ${rec.ageTurning}` : `Turns ${rec.ageTurning}`}
                            </span>
                          </>
                        )}
                        <span>·</span>
                        <span className="font-medium text-[#0A0F0D]">{contact || 'No Mobile'}</span>
                        {rec.city && (
                          <>
                            <span>·</span>
                            <span>{rec.city}</span>
                          </>
                        )}
                      </div>

                      {rec.remarks && (
                        <div className="text-[11px] text-neutral-500 truncate max-w-xl">
                          {rec.remarks}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: 1-Tap Birthday Wish Button + Call/WhatsApp + Mark Wished */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleWishBirthday(rec)}
                      disabled={!contact}
                      className="min-h-[40px] px-4 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>वाढदिवस शुभेच्छा</span>
                    </button>

                    <CommunicationButtons
                      customerName={rec.customerName}
                      mobile={rec.mobileNumber}
                      fallbackMobile={rec.alternateMobile}
                      moduleLabel="Birthdays"
                      defaultTemplateId="birthday_wishes"
                      policyOrClaimId={rec.dob ? `DOB ${rec.dob}` : 'Birthday'}
                      variables={{
                        CustomerName: rec.customerName,
                        MobileNumber: contact,
                      }}
                    />

                    {!wished && (
                      <button
                        type="button"
                        onClick={() => handleMarkWished(rec)}
                        className="min-h-[36px] px-3 rounded-lg border border-neutral-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-xs font-semibold text-neutral-700 hover:text-[#064E3B] inline-flex items-center gap-1 whitespace-nowrap"
                        title="Mark as wished for this year"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Mark Wished</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Birthday Record Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-base text-[#0A0F0D]">
                  नवीन वाढदिवस नोंद जोडा (Add Birthday)
                </h3>
                <p className="text-xs text-neutral-500">
                  Saves to "{bdayMapping.sheetName}" after your confirmation
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-neutral-100 flex items-center justify-center text-neutral-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddBirthdaySubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Rajesh Deshmukh"
                  className="w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#059669]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    value={newMobile}
                    onChange={(e) => setNewMobile(e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#059669]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Date of Birth *
                  </label>
                  <input
                    type="text"
                    required
                    value={newDob}
                    onChange={(e) => setNewDob(e.target.value)}
                    placeholder="DD/MM/YYYY or 07 Dec"
                    className="w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#059669]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Alternate Mobile
                  </label>
                  <input
                    type="tel"
                    value={newAltMobile}
                    onChange={(e) => setNewAltMobile(e.target.value)}
                    placeholder="Optional"
                    className="w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#059669]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">City</label>
                  <input
                    type="text"
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    placeholder="Optional"
                    className="w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#059669]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Remarks</label>
                <input
                  type="text"
                  value={newRemarks}
                  onChange={(e) => setNewRemarks(e.target.value)}
                  placeholder="Optional note"
                  className="w-full h-10 px-3 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[#059669]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="h-10 px-4 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold"
                >
                  Review & Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
