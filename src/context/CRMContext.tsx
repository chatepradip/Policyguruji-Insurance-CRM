import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { User } from 'firebase/auth';
import {
  AuditLogEntry,
  BirthdayRecord,
  BusinessProfile,
  ClaimRecord,
  CommunicationLog,
  Customer360,
  DriveFolderItem,
  DriveSpreadsheetItem,
  DuplicateWarning,
  GenericPolicy,
  HealthPolicy,
  KycRecord,
  LeadRecord,
  LifePolicy,
  MessageLanguage,
  MessageTemplateId,
  MotorPolicy,
  NavSection,
  PendingMutation,
  PolicySubTab,
  ROLE_PERMISSION_MATRIX,
  RolePermissions,
  SheetMappingConfig,
  SheetModuleKey,
  SyncConflictItem,
  SyncErrorLog,
  TeamMember,
  UserRole,
  WhatsAppTemplate,
} from '../types/crm';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from '../services/googleAuth';
import {
  createRestrictedKycFolder,
  GoogleApiAuthError,
  listUserFolders,
  listUserSpreadsheets,
  uploadKycDocumentToDrive,
} from '../services/googleDrive';
import {
  appendWorksheetRow,
  createManagedSpreadsheet,
  readWorksheetData,
  updateWorksheetRowCells,
} from '../services/googleSheets';
import {
  buildCustomers360,
  computeBirthdayMetrics,
  createDefaultMappings,
  HEALTH_CLAIMS_DEFAULT_HEADERS,
  LEADS_DEFAULT_HEADERS,
  mapRowsToBirthdays,
  mapRowsToClaims,
  mapRowsToGenericPolicies,
  mapRowsToHealthPolicies,
  mapRowsToKyc,
  mapRowsToLeads,
  mapRowsToLifePolicies,
  mapRowsToMotorPolicies,
  MOTOR_CLAIMS_DEFAULT_HEADERS,
  refreshBirthdayDateMetrics,
  refreshClaimDateMetrics,
  refreshGenericPolicyDateMetrics,
  refreshHealthDateMetrics,
  refreshLifeDateMetrics,
  refreshMotorDateMetrics,
} from '../services/mappingEngine';
import {
  DEFAULT_WHATSAPP_TEMPLATES,
  normalizeIndianMobileNumber,
  WhatsAppVariables,
} from '../utils/communication';
import { DEFAULT_BRAND_EMBLEM } from '../components/PolicyGurujiLogo';
import {
  clearCachedCRMData,
  loadCachedCRMData,
  saveCachedCRMData,
} from '../services/localDataCache';
import {
  syncAllClaimTracksToFirestore,
  testFirestoreConnection,
} from '../services/claimTracking';
import {
  loadCloudUserConfig,
  mergeCloudAndLocalMappings,
  saveCloudUserConfig,
} from '../services/userConfigSync';

const STORAGE_KEYS = {
  MAPPINGS: 'pg_crm_sheet_mappings_v1',
  TEMPLATES: 'pg_crm_wa_templates_v2',
  PROFILE: 'pg_crm_business_profile_v1',
  COMM_LOGS: 'pg_crm_comm_logs_v1',
  AUDIT_LOGS: 'pg_crm_audit_logs_v1',
  TEAM: 'pg_crm_team_members_v1',
  ACTIVE_ROLE: 'pg_crm_active_role_v1',
};

const DEFAULT_PROFILE: BusinessProfile = {
  brandName: 'PolicyGuruji Insurance',
  tagline: 'Insurance Ki Sanjivani',
  website: 'https://policyguruji.com',
  phone: '+91 7588191875',
  email: 'info@policyguruji.com',
  logoUrl: DEFAULT_BRAND_EMBLEM,
  kycDriveFolderId: '',
  kycDriveFolderName: '',
  autoSyncIntervalMinutes: 5,
  renewalReminderDays: 30,
};

export interface WhatsAppComposerRequest {
  customerName: string;
  mobile: string;
  moduleLabel: string;
  defaultTemplateId?: MessageTemplateId;
  defaultLanguage?: MessageLanguage;
  variables: WhatsAppVariables;
  policyOrClaimId?: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export type PolicyRenewalTarget =
  | { module: 'motor'; policy: MotorPolicy }
  | { module: 'health'; policy: HealthPolicy }
  | { module: 'life'; policy: LifePolicy };

export type PolicyBucketFilter =
  | 'all'
  | 'expired'
  | 'expired7'
  | 'expired15'
  | 'today'
  | 'next7'
  | 'next15'
  | 'next30'
  | 'future';

export type RenewalBucketFilter =
  | 'expired'
  | 'expired7'
  | 'expired15'
  | 'today'
  | 'next7'
  | 'next15'
  | 'next30'
  | 'future';

interface CRMContextValue {
  // Navigation
  activeSection: NavSection;
  setActiveSection: (s: NavSection) => void;
  activePolicyTab: PolicySubTab;
  setActivePolicyTab: (t: PolicySubTab) => void;
  policyBucketFilter: PolicyBucketFilter;
  setPolicyBucketFilter: (b: PolicyBucketFilter) => void;
  renewalBucketFilter: RenewalBucketFilter;
  setRenewalBucketFilter: (b: RenewalBucketFilter) => void;
  selectedCustomerId: string | null;
  openCustomerProfile: (customerId: string) => void;
  closeCustomerProfile: () => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;

  // Google Auth (Firebase session persists until explicit logout; OAuth token is strictly in-memory)
  user: User | null;
  isAuthInitializing: boolean;
  isSignedIn: boolean;
  hasLiveSheetToken: boolean;
  needsAuth: boolean;
  isSigningIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<boolean>;
  ensureLiveSheetToken: () => Promise<string | null>;
  signOutGoogle: () => Promise<void>;

  // Google Drive & Sheet Mapping
  spreadsheets: DriveSpreadsheetItem[];
  driveFolders: DriveFolderItem[];
  loadingDrive: boolean;
  refreshDriveSpreadsheets: (search?: string) => Promise<void>;
  refreshDriveFolders: () => Promise<void>;
  mappings: Record<SheetModuleKey, SheetMappingConfig>;
  saveModuleMapping: (module: SheetModuleKey, config: SheetMappingConfig) => void;
  hasAnyConnectedSheet: boolean;

  // Sync Status & Live Data
  isSyncing: boolean;
  lastGlobalSyncAt: string | null;
  syncAllMappedSheets: () => Promise<void>;
  syncSingleModule: (module: SheetModuleKey) => Promise<void>;
  syncErrors: SyncErrorLog[];
  clearSyncErrors: () => void;
  duplicateWarnings: DuplicateWarning[];
  syncConflicts: SyncConflictItem[];

  // Live CRM Datasets (100% from user's connected Google Sheets)
  motorPolicies: MotorPolicy[];
  healthPolicies: HealthPolicy[];
  lifePolicies: LifePolicy[];
  termPolicies: GenericPolicy[];
  otherPolicies: GenericPolicy[];
  claims: ClaimRecord[];
  kycRecords: KycRecord[];
  leads: LeadRecord[];
  upcomingCallbacksCount: number;
  birthdayRecords: BirthdayRecord[];
  todayBirthdaysCount: number;
  customers360: Customer360[];

  // Two-Way Write-Back with Mandatory Confirmation
  pendingMutation: PendingMutation | null;
  closePendingMutation: () => void;
  requestCreateLeadsSheet: () => void;
  requestCreateLead: (params: {
    recordLabel: string;
    valuesByExactHeader: Record<string, string>;
  }) => void;
  requestCreateClaim: (params: {
    category: 'motor' | 'health';
    recordLabel: string;
    uniqueIdentifierValue?: string;
    valuesByExactHeader: Record<string, string>;
  }) => void;
  requestRowUpdate: (params: {
    module: SheetModuleKey;
    rowNumber: number;
    recordLabel: string;
    originalRow: Record<string, string>;
    updatesByExactHeader: Record<string, string>;
    title?: string;
    description?: string;
    confirmLabel?: string;
  }) => void;
  requestRowAppend: (params: {
    module: SheetModuleKey;
    recordLabel: string;
    uniqueIdentifierValue?: string;
    valuesByExactHeader: Record<string, string>;
    title?: string;
    description?: string;
  }) => void;
  requestKycDriveUpload: (params: {
    file: File;
    customerName: string;
    documentType: 'PAN Card' | 'Aadhaar Card' | 'RC Book' | 'Driving Licence' | 'Other Document';
    kycRowNumber?: number;
    existingKycRow?: Record<string, string>;
    targetExactHeader?: string;
  }) => void;
  executeRowUpdateDirect: (params: {
    module: SheetModuleKey;
    rowNumber: number;
    recordLabel: string;
    originalRow: Record<string, string>;
    updatesByExactHeader: Record<string, string>;
    auditAction?: string;
  }) => Promise<{ ok: true; updatedCount: number; sheetName: string } | { ok: false; error: string }>;

  // Policy Renewal Modal
  renewalTarget: PolicyRenewalTarget | null;
  openPolicyRenewal: (target: PolicyRenewalTarget) => void;
  closePolicyRenewal: () => void;

  // Communication System
  whatsappRequest: WhatsAppComposerRequest | null;
  openWhatsAppComposer: (req: WhatsAppComposerRequest) => void;
  closeWhatsAppComposer: () => void;
  templates: WhatsAppTemplate[];
  updateTemplate: (tpl: WhatsAppTemplate) => void;
  resetTemplates: () => void;
  commLogs: CommunicationLog[];
  logCommunication: (entry: Omit<CommunicationLog, 'id' | 'timestamp' | 'staffUser'>) => void;

  // Roles, Team, Audit, Profile
  activeRole: UserRole;
  setActiveRole: (r: UserRole) => void;
  permissions: RolePermissions;
  teamMembers: TeamMember[];
  addTeamMember: (m: Omit<TeamMember, 'id' | 'addedAt'>) => void;
  updateTeamMemberRole: (id: string, role: UserRole) => void;
  toggleTeamMemberActive: (id: string) => void;
  auditLogs: AuditLogEntry[];
  addAuditLog: (entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'user' | 'role'>) => void;
  businessProfile: BusinessProfile;
  updateBusinessProfile: (patch: Partial<BusinessProfile>) => void;

  // Toast notifications
  toasts: ToastMessage[];
  pushToast: (type: ToastMessage['type'], text: string) => void;
}

const CRMContext = createContext<CRMContextValue | null>(null);

function safeLoadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const CRMProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [activePolicyTab, setActivePolicyTab] = useState<PolicySubTab>('motor');
  const [policyBucketFilter, setPolicyBucketFilter] = useState<PolicyBucketFilter>('all');
  const [renewalBucketFilter, setRenewalBucketFilter] = useState<RenewalBucketFilter>('expired');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');

  // Auth state (Firebase Auth stays signed in until explicit logout; OAuth token is strictly in-memory)
  const [user, setUser] = useState<User | null>(null);
  const [isAuthInitializing, setIsAuthInitializing] = useState(true);
  const [hasLiveSheetToken, setHasLiveSheetToken] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const userRef = useRef<User | null>(null);
  userRef.current = user;
  const cacheHydratedUidRef = useRef<string | null>(null);
  const cacheWriteReadyRef = useRef(false);
  const cloudConfigLoadedUidRef = useRef<string | null>(null);
  const cloudHydratePromiseRef = useRef<{ uid: string; promise: Promise<boolean> } | null>(null);
  const lastCloudConfigSigRef = useRef<string>('');
  const isSigningInRef = useRef(false);
  const isSyncingRef = useRef(false);
  const autoSyncedUidRef = useRef<string | null>(null);
  const formulaScannedKeysRef = useRef<Set<string>>(new Set());
  const [cloudHydrationTick, setCloudHydrationTick] = useState(0);

  // Drive listings
  const [spreadsheets, setSpreadsheets] = useState<DriveSpreadsheetItem[]>([]);
  const [driveFolders, setDriveFolders] = useState<DriveFolderItem[]>([]);
  const [loadingDrive, setLoadingDrive] = useState(false);

  // Configurable Sheet Mappings
  const [mappings, setMappings] = useState<Record<SheetModuleKey, SheetMappingConfig>>(() => {
    const defaults = createDefaultMappings();
    const saved = safeLoadJson<Partial<Record<SheetModuleKey, SheetMappingConfig>>>(
      STORAGE_KEYS.MAPPINGS,
      {}
    );
    const merged = { ...defaults };
    (Object.keys(defaults) as SheetModuleKey[]).forEach((k) => {
      if (saved[k]) {
        merged[k] = {
          ...defaults[k],
          ...saved[k],
          columnMap: { ...defaults[k].columnMap, ...(saved[k]?.columnMap ?? {}) },
        };
      }
    });
    return merged;
  });

  // Live Sheet Data
  const [motorPolicies, setMotorPolicies] = useState<MotorPolicy[]>([]);
  const [healthPolicies, setHealthPolicies] = useState<HealthPolicy[]>([]);
  const [lifePolicies, setLifePolicies] = useState<LifePolicy[]>([]);
  const [termPolicies, setTermPolicies] = useState<GenericPolicy[]>([]);
  const [otherPolicies, setOtherPolicies] = useState<GenericPolicy[]>([]);
  const [legacyClaims, setLegacyClaims] = useState<ClaimRecord[]>([]);
  const [motorClaims, setMotorClaims] = useState<ClaimRecord[]>([]);
  const [healthClaims, setHealthClaims] = useState<ClaimRecord[]>([]);
  const claims = useMemo(
    () => [...motorClaims, ...healthClaims, ...legacyClaims],
    [motorClaims, healthClaims, legacyClaims]
  );
  const [kycRecords, setKycRecords] = useState<KycRecord[]>([]);
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [sheetBirthdayRecords, setSheetBirthdayRecords] = useState<BirthdayRecord[]>([]);
  const [customerSheetRows, setCustomerSheetRows] = useState<
    Array<{ rowNumber: number; values: Record<string, string> }>
  >([]);

  // Live local calendar day key (YYYY-MM-DD) so birthdays & expiry counts auto-rollover at midnight
  const getLocalDateKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const [todayKey, setTodayKey] = useState<string>(getLocalDateKey);

  // Sync telemetry
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastGlobalSyncAt, setLastGlobalSyncAt] = useState<string | null>(null);
  const [syncErrors, setSyncErrors] = useState<SyncErrorLog[]>([]);
  const [duplicateWarnings, setDuplicateWarnings] = useState<DuplicateWarning[]>([]);
  const [syncConflicts, setSyncConflicts] = useState<SyncConflictItem[]>([]);

  // Mandatory Confirmation Modal
  const [pendingMutation, setPendingMutation] = useState<PendingMutation | null>(null);
  const [renewalTarget, setRenewalTarget] = useState<PolicyRenewalTarget | null>(null);

  // WhatsApp Composer & Templates (auto-merge any new built-in templates like lead_callback)
  const [whatsappRequest, setWhatsappRequest] = useState<WhatsAppComposerRequest | null>(null);
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>(() => {
    const saved = safeLoadJson<WhatsAppTemplate[]>(STORAGE_KEYS.TEMPLATES, DEFAULT_WHATSAPP_TEMPLATES);
    const defaultById = new Map(DEFAULT_WHATSAPP_TEMPLATES.map((t) => [t.id, t]));
    const cleanedSaved = saved.map((tpl) => {
      const def = defaultById.get(tpl.id);
      if (!def) return tpl;
      const fixBody = (savedText: string | undefined, defText: string) => {
        if (!savedText || savedText.includes('\uFFFD')) return defText;
        return savedText
          .replace(/🥳/g, '🎈✨')
          .replace(/👨‍👩‍👧‍👦/g, '🛡️');
      };
      return {
        ...tpl,
        body: {
          en: fixBody(tpl.body?.en, def.body.en),
          hi: fixBody(tpl.body?.hi, def.body.hi),
          mr: fixBody(tpl.body?.mr, def.body.mr),
        },
      };
    });
    const savedIds = new Set(cleanedSaved.map((t) => t.id));
    const missing = DEFAULT_WHATSAPP_TEMPLATES.filter((t) => !savedIds.has(t.id));
    return [...cleanedSaved, ...missing];
  });
  const [commLogs, setCommLogs] = useState<CommunicationLog[]>(() =>
    safeLoadJson<CommunicationLog[]>(STORAGE_KEYS.COMM_LOGS, [])
  );

  // Roles, Team, Audit, Business Profile
  const [activeRole, setActiveRoleState] = useState<UserRole>(() =>
    safeLoadJson<UserRole>(STORAGE_KEYS.ACTIVE_ROLE, 'Super Admin')
  );
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(() =>
    safeLoadJson<TeamMember[]>(STORAGE_KEYS.TEAM, [
      {
        id: 'tm-owner',
        name: 'PolicyGuruji Principal',
        email: 'info@policyguruji.com',
        role: 'Super Admin',
        active: true,
        addedAt: new Date().toISOString(),
      },
    ])
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() =>
    safeLoadJson<AuditLogEntry[]>(STORAGE_KEYS.AUDIT_LOGS, [])
  );
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>(() => {
    const saved = safeLoadJson<Partial<BusinessProfile>>(STORAGE_KEYS.PROFILE, {});
    const savedLogo = saved.logoUrl?.trim() ?? '';
    const migratedLogoUrl =
      !savedLogo || savedLogo.includes('policyguruji_brand_emblem')
        ? DEFAULT_BRAND_EMBLEM
        : savedLogo;
    return {
      ...DEFAULT_PROFILE,
      ...saved,
      logoUrl: migratedLogoUrl,
    };
  });

  // Toasts (deduplicate identical messages & replace repeated sync summary banners cleanly)
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const pushToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const isSyncSummary =
      /^Synced \d+ (live Google )?sheet/i.test(text);
    setToasts((prev) => {
      const filtered = prev.filter((item) => {
        if (item.type === type && item.text === text) return false;
        if (isSyncSummary && /^Synced \d+ (live Google )?sheet/i.test(item.text)) return false;
        return true;
      });
      return [...filtered.slice(-2), { id, type, text }];
    });
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const permissions = useMemo(() => ROLE_PERMISSION_MATRIX[activeRole], [activeRole]);

  // Persist non-secret configuration cleanly
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.MAPPINGS, JSON.stringify(mappings));
    } catch {
      // ignore quota errors
    }
  }, [mappings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(templates));
    } catch {}
  }, [templates]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(businessProfile));
    } catch {}
  }, [businessProfile]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.COMM_LOGS, JSON.stringify(commLogs.slice(0, 300)));
    } catch {}
  }, [commLogs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(auditLogs.slice(0, 500)));
    } catch {}
  }, [auditLogs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.TEAM, JSON.stringify(teamMembers));
    } catch {}
  }, [teamMembers]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_ROLE, JSON.stringify(activeRole));
    } catch {}
  }, [activeRole]);

  const addAuditLog = useCallback(
    (entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'user' | 'role'>) => {
      const log: AuditLogEntry = {
        ...entry,
        id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        user: user?.email || user?.displayName || 'Staff User',
        role: activeRole,
      };
      setAuditLogs((prev) => [log, ...prev].slice(0, 500));
    },
    [user, activeRole]
  );

  const logCommunication = useCallback(
    (entry: Omit<CommunicationLog, 'id' | 'timestamp' | 'staffUser'>) => {
      const log: CommunicationLog = {
        ...entry,
        id: `comm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        staffUser: user?.displayName || user?.email || 'PolicyGuruji Staff',
      };
      setCommLogs((prev) => [log, ...prev].slice(0, 300));
    },
    [user]
  );

  const ensureLiveSheetToken = useCallback(async (): Promise<string | null> => {
    const existing = getAccessToken();
    if (existing) {
      setHasLiveSheetToken(true);
      return existing;
    }
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const res = await googleSignIn(userRef.current?.email || undefined);
      setUser(res.user);
      setHasLiveSheetToken(true);
      return res.accessToken;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Drive/Sheets reconnection cancelled.';
      setAuthError(msg);
      pushToast('error', msg);
      return null;
    } finally {
      setIsSigningIn(false);
    }
  }, [pushToast]);

  const refreshDriveSpreadsheets = useCallback(
    async (search?: string) => {
      const token = await ensureLiveSheetToken();
      if (!token) return;
      setLoadingDrive(true);
      try {
        const files = await listUserSpreadsheets(token, search);
        setSpreadsheets(files);
      } catch (err) {
        if (err instanceof GoogleApiAuthError) {
          clearAccessToken();
          setHasLiveSheetToken(false);
          pushToast('error', err.message);
        } else {
          pushToast(
            'error',
            err instanceof Error ? err.message : 'Unable to load Google Spreadsheets.'
          );
        }
      } finally {
        setLoadingDrive(false);
      }
    },
    [ensureLiveSheetToken, pushToast]
  );

  const refreshDriveFolders = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const folders = await listUserFolders(token);
      setDriveFolders(folders);
    } catch {
      // silent secondary refresh
    }
  }, []);

  const syncSingleModule = useCallback(
    async (moduleKey: SheetModuleKey, options?: { forceFormulaScan?: boolean }) => {
      const token = await ensureLiveSheetToken();
      if (!token) return;
      const cfg = mappingsRef.current[moduleKey];
      if (!cfg?.enabled || !cfg.spreadsheetId || !cfg.sheetName) return;

      const scanKey = `${cfg.spreadsheetId}|${cfg.sheetName}|${cfg.headerRowIndex || 1}`;
      const skipFormulaScan =
        !options?.forceFormulaScan &&
        formulaScannedKeysRef.current.has(scanKey);

      try {
        const result = await readWorksheetData(
          token,
          cfg.spreadsheetId,
          cfg.sheetName,
          cfg.headerRowIndex || 1,
          {
            skipFormulaScan,
            knownFormulaColumns: cfg.formulaColumns,
          }
        );

        formulaScannedKeysRef.current.add(scanKey);

        const nowIso = new Date().toISOString();
        const updatedConfig: SheetMappingConfig = {
          ...cfg,
          detectedHeaders: result.headers.length ? result.headers : cfg.detectedHeaders,
          formulaColumns: result.formulaColumns,
          lastSyncedAt: nowIso,
          rowCount: result.rows.length,
        };

        mappingsRef.current = { ...mappingsRef.current, [moduleKey]: updatedConfig };
        setMappings((prev) => ({ ...prev, [moduleKey]: updatedConfig }));

        let moduleDuplicates: DuplicateWarning[] = [];
        if (moduleKey === 'motor') {
          const mapped = mapRowsToMotorPolicies(result.rows, updatedConfig);
          setMotorPolicies(mapped.records);
          moduleDuplicates = mapped.duplicates;
        } else if (moduleKey === 'health') {
          const mapped = mapRowsToHealthPolicies(result.rows, updatedConfig);
          setHealthPolicies(mapped.records);
          moduleDuplicates = mapped.duplicates;
        } else if (moduleKey === 'life') {
          const mapped = mapRowsToLifePolicies(result.rows, updatedConfig);
          setLifePolicies(mapped.records);
          moduleDuplicates = mapped.duplicates;
        } else if (moduleKey === 'term') {
          const mapped = mapRowsToGenericPolicies(result.rows, updatedConfig, 'term');
          setTermPolicies(mapped.records);
          moduleDuplicates = mapped.duplicates;
        } else if (moduleKey === 'other') {
          const mapped = mapRowsToGenericPolicies(result.rows, updatedConfig, 'other');
          setOtherPolicies(mapped.records);
          moduleDuplicates = mapped.duplicates;
        } else if (moduleKey === 'claims') {
          setLegacyClaims(mapRowsToClaims(result.rows, updatedConfig, 'claims'));
        } else if (moduleKey === 'motorClaims') {
          setMotorClaims(mapRowsToClaims(result.rows, updatedConfig, 'motorClaims'));
        } else if (moduleKey === 'healthClaims') {
          setHealthClaims(mapRowsToClaims(result.rows, updatedConfig, 'healthClaims'));
        } else if (moduleKey === 'kyc') {
          setKycRecords(mapRowsToKyc(result.rows, updatedConfig));
        } else if (moduleKey === 'birthdays') {
          setSheetBirthdayRecords(mapRowsToBirthdays(result.rows, updatedConfig));
        } else if (moduleKey === 'leads') {
          setLeads(mapRowsToLeads(result.rows, updatedConfig));
        } else if (moduleKey === 'customers') {
          setCustomerSheetRows(result.rows);
        }

        setDuplicateWarnings((prev) => [
          ...prev.filter((d) => d.module !== moduleKey),
          ...moduleDuplicates,
        ]);
        cacheWriteReadyRef.current = true;
        setLastGlobalSyncAt(nowIso);
      } catch (err) {
        if (err instanceof GoogleApiAuthError) {
          clearAccessToken();
          setHasLiveSheetToken(false);
        }
        const message = err instanceof Error ? err.message : `Failed to sync ${moduleKey}`;
        setSyncErrors((prev) => [
          {
            id: `err_${Date.now()}_${moduleKey}`,
            timestamp: new Date().toISOString(),
            module: moduleKey,
            message,
            resolved: false,
          },
          ...prev.slice(0, 49),
        ]);
        throw err;
      }
    },
    [ensureLiveSheetToken]
  );

  const mappingsRef = useRef(mappings);
  mappingsRef.current = mappings;
  const businessProfileRef = useRef(businessProfile);
  businessProfileRef.current = businessProfile;
  const templatesRef = useRef(templates);
  templatesRef.current = templates;

  const buildCloudConfigSignature = useCallback(
    (
      m: Record<SheetModuleKey, SheetMappingConfig>,
      p: BusinessProfile,
      t: WhatsAppTemplate[]
    ): string => {
      const mappingSig = (Object.keys(m) as SheetModuleKey[])
        .sort()
        .map((k) => {
          const c = m[k];
          return {
            k,
            enabled: c.enabled,
            spreadsheetId: c.spreadsheetId,
            spreadsheetName: c.spreadsheetName,
            sheetName: c.sheetName,
            headerRowIndex: c.headerRowIndex,
            uniqueIdHeader: c.uniqueIdHeader,
            columnMap: c.columnMap,
            detectedHeaders: c.detectedHeaders,
            formulaColumns: c.formulaColumns,
          };
        });
      return JSON.stringify({ mappingSig, p, t });
    },
    []
  );

  const hydrateCloudConfigForUser = useCallback(async (uid: string): Promise<boolean> => {
    const hasAnyMappedSheet = (m: Record<SheetModuleKey, SheetMappingConfig>) =>
      (Object.keys(m) as SheetModuleKey[]).some(
        (k) => Boolean(m[k].enabled && m[k].spreadsheetId && m[k].sheetName)
      );

    if (cloudConfigLoadedUidRef.current === uid) {
      return hasAnyMappedSheet(mappingsRef.current);
    }

    if (cloudHydratePromiseRef.current?.uid === uid) {
      return cloudHydratePromiseRef.current.promise;
    }

    const promise = (async () => {
      try {
        const cloud = await loadCloudUserConfig(uid);
        if (cloud) {
          if (cloud.mappings) {
            const mergedMappings = mergeCloudAndLocalMappings(
              createDefaultMappings(),
              mappingsRef.current,
              cloud.mappings
            );
            mappingsRef.current = mergedMappings;
            setMappings(mergedMappings);
          }
          if (cloud.businessProfile) {
            const cloudProfile = cloud.businessProfile;
            const savedLogo = cloudProfile.logoUrl?.trim() ?? '';
            const resolvedLogo =
              !savedLogo || savedLogo.includes('policyguruji_brand_emblem')
                ? businessProfileRef.current.logoUrl || DEFAULT_BRAND_EMBLEM
                : savedLogo;
            const nextProfile: BusinessProfile = {
              ...DEFAULT_PROFILE,
              ...businessProfileRef.current,
              ...cloudProfile,
              logoUrl: resolvedLogo,
            };
            businessProfileRef.current = nextProfile;
            setBusinessProfile(nextProfile);
          }
          if (cloud.templates && Array.isArray(cloud.templates) && cloud.templates.length > 0) {
            const defaultById = new Map(DEFAULT_WHATSAPP_TEMPLATES.map((t) => [t.id, t]));
            const cleanedCloud = cloud.templates.map((tpl) => {
              const def = defaultById.get(tpl.id);
              if (!def) return tpl;
              const fixBody = (savedText: string | undefined, defText: string) => {
                if (!savedText || savedText.includes('\uFFFD')) return defText;
                return savedText.replace(/🥳/g, '🎈✨').replace(/👨‍👩‍👧‍👦/g, '🛡️');
              };
              return {
                ...tpl,
                body: {
                  en: fixBody(tpl.body?.en, def.body.en),
                  hi: fixBody(tpl.body?.hi, def.body.hi),
                  mr: fixBody(tpl.body?.mr, def.body.mr),
                },
              };
            });
            const cloudIds = new Set(cleanedCloud.map((t) => t.id));
            const missing = DEFAULT_WHATSAPP_TEMPLATES.filter((t) => !cloudIds.has(t.id));
            const mergedTemplates = [...cleanedCloud, ...missing];
            templatesRef.current = mergedTemplates;
            setTemplates(mergedTemplates);
          }

          // Remember exact cloud baseline so we only write back when something actually changed
          lastCloudConfigSigRef.current = buildCloudConfigSignature(
            mappingsRef.current,
            businessProfileRef.current,
            templatesRef.current
          );

          // If local had active mappings that aren't in cloud yet, clear baseline so initial upload runs
          const cloudHasAny = Boolean(
            cloud.mappings &&
              (Object.keys(cloud.mappings) as SheetModuleKey[]).some(
                (k) => cloud.mappings?.[k]?.enabled && cloud.mappings?.[k]?.spreadsheetId
              )
          );
          if (!cloudHasAny && hasAnyMappedSheet(mappingsRef.current)) {
            lastCloudConfigSigRef.current = '';
          }
        } else {
          // No cloud doc yet — leave baseline empty so current local settings upload once
          lastCloudConfigSigRef.current = '';
        }
        cloudConfigLoadedUidRef.current = uid;
        setCloudHydrationTick((c) => c + 1);
      } catch {
        // Non-blocking: allow local mappings to continue if offline or rules deny
        cloudConfigLoadedUidRef.current = uid;
        setCloudHydrationTick((c) => c + 1);
      } finally {
        if (cloudHydratePromiseRef.current?.uid === uid) {
          cloudHydratePromiseRef.current = null;
        }
      }
      return hasAnyMappedSheet(mappingsRef.current);
    })();

    cloudHydratePromiseRef.current = { uid, promise };
    return promise;
  }, [buildCloudConfigSignature]);

  const syncAllMappedSheets = useCallback(async () => {
    // Hard concurrency guard: never run two full sync cycles at the same time
    if (isSyncingRef.current) return;

    const token = await ensureLiveSheetToken();
    if (!token) return;
    const activeModules = (Object.keys(mappingsRef.current) as SheetModuleKey[]).filter(
      (k) => mappingsRef.current[k].enabled && mappingsRef.current[k].spreadsheetId && mappingsRef.current[k].sheetName
    );
    if (activeModules.length === 0) return;

    isSyncingRef.current = true;
    setIsSyncing(true);
    let successCount = 0;
    let failCount = 0;
    let authExpired = false;

    try {
      for (let i = 0; i < activeModules.length; i++) {
        const mod = activeModules[i];
        // Gentle spacing between sheets avoids hitting Google Sheets per-second burst limits
        if (i > 0) {
          await new Promise((resolve) => setTimeout(resolve, 180));
        }

        try {
          await syncSingleModule(mod);
          successCount += 1;
        } catch (err) {
          if (err instanceof GoogleApiAuthError) {
            authExpired = true;
            failCount += 1;
            break;
          }
          const msg = err instanceof Error ? err.message : '';
          const isTransient = /429|quota|rate|500|502|503|504|timeout|network/i.test(msg);
          if (isTransient) {
            await new Promise((resolve) => setTimeout(resolve, 1600));
            try {
              await syncSingleModule(mod);
              successCount += 1;
              continue;
            } catch (retryErr) {
              if (retryErr instanceof GoogleApiAuthError) {
                authExpired = true;
                failCount += 1;
                break;
              }
            }
          }
          failCount += 1;
        }
      }
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }

    if (authExpired) {
      pushToast('error', 'Google session expired. Please reconnect to sync sheets.');
    } else if (successCount > 0 && failCount === 0) {
      pushToast('success', `Synced ${successCount} live Google Sheet${successCount > 1 ? 's' : ''}`);
    } else if (failCount > 0) {
      pushToast('error', `Synced ${successCount} sheet(s), ${failCount} failed. Check Sync Logs.`);
    }
  }, [ensureLiveSheetToken, syncSingleModule, pushToast]);

  // Keep latest callbacks in refs so the Firebase Auth listener mounts strictly ONCE
  const hydrateCloudConfigForUserRef = useRef(hydrateCloudConfigForUser);
  hydrateCloudConfigForUserRef.current = hydrateCloudConfigForUser;
  const syncAllMappedSheetsRef = useRef(syncAllMappedSheets);
  syncAllMappedSheetsRef.current = syncAllMappedSheets;

  // Firebase Auth listener — stays signed in across reloads & immediately hydrates cached CRM data + cloud sheet mappings
  useEffect(() => {
    const unsub = initAuth(
      async (signedUser, token) => {
        setUser(signedUser);
        setHasLiveSheetToken(Boolean(token));
        setIsAuthInitializing(false);

        if (cacheHydratedUidRef.current !== signedUser.uid) {
          cacheHydratedUidRef.current = signedUser.uid;
          const cached = await loadCachedCRMData(signedUser.uid);
          if (cached) {
            setMotorPolicies((prev) =>
              prev.length > 0 ? prev : refreshMotorDateMetrics(cached.motorPolicies || [])
            );
            setHealthPolicies((prev) =>
              prev.length > 0 ? prev : refreshHealthDateMetrics(cached.healthPolicies || [])
            );
            setLifePolicies((prev) =>
              prev.length > 0 ? prev : refreshLifeDateMetrics(cached.lifePolicies || [])
            );
            setTermPolicies((prev) =>
              prev.length > 0 ? prev : refreshGenericPolicyDateMetrics(cached.termPolicies || [])
            );
            setOtherPolicies((prev) =>
              prev.length > 0 ? prev : refreshGenericPolicyDateMetrics(cached.otherPolicies || [])
            );
            setLegacyClaims((prev) =>
              prev.length > 0 ? prev : refreshClaimDateMetrics(cached.claims || [])
            );
            setMotorClaims((prev) =>
              prev.length > 0 ? prev : refreshClaimDateMetrics(cached.motorClaims || [])
            );
            setHealthClaims((prev) =>
              prev.length > 0 ? prev : refreshClaimDateMetrics(cached.healthClaims || [])
            );
            setKycRecords((prev) => (prev.length > 0 ? prev : cached.kycRecords || []));
            setLeads((prev) => (prev.length > 0 ? prev : cached.leads || []));
            setSheetBirthdayRecords((prev) =>
              prev.length > 0 ? prev : refreshBirthdayDateMetrics(cached.sheetBirthdayRecords || [])
            );
            setCustomerSheetRows((prev) =>
              prev.length > 0 ? prev : cached.customerSheetRows || []
            );
            setLastGlobalSyncAt((prev) => prev || cached.lastGlobalSyncAt || cached.cachedAt);
          }
        }

        const hasMapped = await hydrateCloudConfigForUserRef.current(signedUser.uid);
        if (
          token &&
          hasMapped &&
          !isSigningInRef.current &&
          autoSyncedUidRef.current !== signedUser.uid
        ) {
          autoSyncedUidRef.current = signedUser.uid;
          syncAllMappedSheetsRef.current().catch(() => {});
        }
      },
      () => {
        setUser(null);
        setHasLiveSheetToken(false);
        setIsAuthInitializing(false);
        cacheHydratedUidRef.current = null;
        cloudConfigLoadedUidRef.current = null;
        cloudHydratePromiseRef.current = null;
        autoSyncedUidRef.current = null;
        lastCloudConfigSigRef.current = '';
      }
    );
    return () => unsub();
  }, []);

  // Debounced auto-save of per-user Sheet mappings, profile, and templates to Firestore ONLY when actual config changed
  useEffect(() => {
    if (!user?.uid || !user.emailVerified) return;
    if (cloudConfigLoadedUidRef.current !== user.uid) return;

    const nextSig = buildCloudConfigSignature(mappings, businessProfile, templates);
    if (nextSig === lastCloudConfigSigRef.current) return;

    const timer = window.setTimeout(() => {
      saveCloudUserConfig(user.uid, {
        mappings,
        businessProfile,
        templates,
      })
        .then((saved) => {
          if (saved) {
            lastCloudConfigSigRef.current = nextSig;
          }
        })
        .catch(() => {});
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [
    user?.uid,
    user?.emailVerified,
    mappings,
    businessProfile,
    templates,
    cloudHydrationTick,
    buildCloudConfigSignature,
  ]);

  // Validate Firestore connectivity once on boot
  useEffect(() => {
    testFirestoreConnection().catch(() => {});
  }, []);

  // Automatically detect midnight / new calendar day when app stays open or returns to foreground
  useEffect(() => {
    const checkDateRollover = () => {
      const nextKey = getLocalDateKey();
      setTodayKey((prev) => (prev === nextKey ? prev : nextKey));
    };
    const intervalId = window.setInterval(checkDateRollover, 60 * 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkDateRollover();
      }
    };
    window.addEventListener('focus', checkDateRollover);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', checkDateRollover);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Recalculate all policy expiry days, overdue flags, and birthday buckets whenever the date rolls over
  const prevTodayKeyRef = useRef(todayKey);
  useEffect(() => {
    if (prevTodayKeyRef.current === todayKey) return;
    prevTodayKeyRef.current = todayKey;
    setMotorPolicies((prev) => (prev.length ? refreshMotorDateMetrics(prev) : prev));
    setHealthPolicies((prev) => (prev.length ? refreshHealthDateMetrics(prev) : prev));
    setLifePolicies((prev) => (prev.length ? refreshLifeDateMetrics(prev) : prev));
    setTermPolicies((prev) => (prev.length ? refreshGenericPolicyDateMetrics(prev) : prev));
    setOtherPolicies((prev) => (prev.length ? refreshGenericPolicyDateMetrics(prev) : prev));
    setLegacyClaims((prev) => (prev.length ? refreshClaimDateMetrics(prev) : prev));
    setMotorClaims((prev) => (prev.length ? refreshClaimDateMetrics(prev) : prev));
    setHealthClaims((prev) => (prev.length ? refreshClaimDateMetrics(prev) : prev));
    setSheetBirthdayRecords((prev) => (prev.length ? refreshBirthdayDateMetrics(prev) : prev));
  }, [todayKey]);

  // Persist synced CRM snapshot to IndexedDB so user stays signed in with instant data on every reopen
  useEffect(() => {
    if (!user || !cacheWriteReadyRef.current) return;
    saveCachedCRMData({
      uid: user.uid,
      email: user.email || '',
      cachedAt: new Date().toISOString(),
      lastGlobalSyncAt,
      motorPolicies,
      healthPolicies,
      lifePolicies,
      termPolicies,
      otherPolicies,
      claims: legacyClaims,
      motorClaims,
      healthClaims,
      kycRecords,
      leads,
      sheetBirthdayRecords,
      customerSheetRows,
    }).catch(() => {});
  }, [
    user,
    lastGlobalSyncAt,
    motorPolicies,
    healthPolicies,
    lifePolicies,
    termPolicies,
    otherPolicies,
    legacyClaims,
    motorClaims,
    healthClaims,
    kycRecords,
    leads,
    sheetBirthdayRecords,
    customerSheetRows,
  ]);

  // Periodic + foreground/reconnect Auto Sync when signed in AND live OAuth token is active in memory
  const lastGlobalSyncAtRef = useRef<string | null>(lastGlobalSyncAt);
  lastGlobalSyncAtRef.current = lastGlobalSyncAt;
  useEffect(() => {
    if (!user || !hasLiveSheetToken) return;
    const mins = Math.max(1, businessProfile.autoSyncIntervalMinutes || 5);
    const intervalMs = mins * 60 * 1000;

    const triggerQuietSyncIfStale = () => {
      if (!getAccessToken()) return;
      const lastIso = lastGlobalSyncAtRef.current;
      const lastTs = lastIso ? Date.parse(lastIso) : 0;
      const isDifferentDay = lastIso
        ? new Date(lastIso).toDateString() !== new Date().toDateString()
        : true;
      if (isDifferentDay || !lastTs || Date.now() - lastTs >= intervalMs) {
        syncAllMappedSheets().catch(() => {});
      }
    };

    const id = window.setInterval(() => {
      if (getAccessToken()) {
        syncAllMappedSheets().catch(() => {});
      }
    }, intervalMs);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        triggerQuietSyncIfStale();
      }
    };

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', triggerQuietSyncIfStale);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', triggerQuietSyncIfStale);
    };
  }, [user, hasLiveSheetToken, businessProfile.autoSyncIntervalMinutes, syncAllMappedSheets]);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setIsSigningIn(true);
    isSigningInRef.current = true;
    setAuthError(null);
    try {
      const res = await googleSignIn();
      setUser(res.user);
      setHasLiveSheetToken(true);
      setIsAuthInitializing(false);
      pushToast('success', `Connected as ${res.user.email || res.user.displayName}`);
      // Load cloud sheet mappings (if any) + Drive listings in parallel, then auto-sync mapped sheets
      const [hasMappedFromCloud] = await Promise.all([
        hydrateCloudConfigForUser(res.user.uid),
        refreshDriveSpreadsheets(),
        refreshDriveFolders(),
      ]);
      const hasMapped =
        hasMappedFromCloud ||
        (Object.keys(mappingsRef.current) as SheetModuleKey[]).some(
          (k) => mappingsRef.current[k].enabled && mappingsRef.current[k].spreadsheetId
        );
      if (hasMapped) {
        autoSyncedUidRef.current = res.user.uid;
        await syncAllMappedSheets();
      }
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setAuthError(msg);
      pushToast('error', msg);
      return false;
    } finally {
      isSigningInRef.current = false;
      setIsSigningIn(false);
    }
  }, [
    hydrateCloudConfigForUser,
    pushToast,
    refreshDriveSpreadsheets,
    refreshDriveFolders,
    syncAllMappedSheets,
  ]);

  const signOutGoogle = useCallback(async () => {
    const uid = userRef.current?.uid;
    await logout();
    await clearCachedCRMData(uid);
    cacheHydratedUidRef.current = null;
    cacheWriteReadyRef.current = false;
    cloudConfigLoadedUidRef.current = null;
    cloudHydratePromiseRef.current = null;
    autoSyncedUidRef.current = null;
    lastCloudConfigSigRef.current = '';
    formulaScannedKeysRef.current.clear();
    try {
      localStorage.removeItem(STORAGE_KEYS.MAPPINGS);
    } catch {}
    const emptyMappings = createDefaultMappings();
    mappingsRef.current = emptyMappings;
    setMappings(emptyMappings);
    setUser(null);
    setHasLiveSheetToken(false);
    setSpreadsheets([]);
    setDriveFolders([]);
    setMotorPolicies([]);
    setHealthPolicies([]);
    setLifePolicies([]);
    setTermPolicies([]);
    setOtherPolicies([]);
    setLegacyClaims([]);
    setMotorClaims([]);
    setHealthClaims([]);
    setKycRecords([]);
    setLeads([]);
    setSheetBirthdayRecords([]);
    setCustomerSheetRows([]);
    setLastGlobalSyncAt(null);
    pushToast('info', 'Signed out cleanly and cleared local session cache.');
  }, [pushToast]);

  const saveModuleMapping = useCallback(
    (module: SheetModuleKey, config: SheetMappingConfig) => {
      const oldName = mappingsRef.current[module]?.sheetName || 'none';
      const scanKey = `${config.spreadsheetId}|${config.sheetName}|${config.headerRowIndex || 1}`;
      formulaScannedKeysRef.current.delete(scanKey);
      mappingsRef.current = { ...mappingsRef.current, [module]: config };
      setMappings((prev) => ({ ...prev, [module]: config }));
      addAuditLog({
        action: 'Updated Sheet Mapping',
        module,
        recordId: config.spreadsheetId || 'unmapped',
        oldValue: oldName,
        newValue: `${config.spreadsheetName} / ${config.sheetName}`,
      });
    },
    [addAuditLog]
  );

  const requestCreateLeadsSheet = useCallback(() => {
    if (!permissions.editCustomers) {
      pushToast('error', `Your current role (${activeRole}) cannot create the Leads Google Sheet.`);
      return;
    }

    setPendingMutation({
      title: 'Create New Lead Management Google Sheet',
      description:
        'This will automatically create a formatted "PolicyGuruji - Lead Management CRM" spreadsheet in your Google Drive and connect it to this app.',
      spreadsheetName: 'PolicyGuruji - Lead Management CRM',
      sheetName: 'Leads',
      recordLabel: 'New Google Sheet Setup (15 Columns)',
      changes: [
        { field: 'Spreadsheet Name', oldValue: '(not created)', newValue: 'PolicyGuruji - Lead Management CRM' },
        { field: 'Worksheet Tab', oldValue: '', newValue: 'Leads' },
        { field: 'Columns', oldValue: '', newValue: LEADS_DEFAULT_HEADERS.join(', ') },
      ],
      confirmLabel: 'Confirm & Create Google Sheet',
      onConfirm: async () => {
        const token = await ensureLiveSheetToken();
        if (!token) {
          throw new Error('Google Drive authorisation was cancelled. Please try again.');
        }

        const created = await createManagedSpreadsheet(
          token,
          'PolicyGuruji - Lead Management CRM',
          'Leads',
          LEADS_DEFAULT_HEADERS
        );

        const colMap: Record<string, string> = {};
        const defaults = createDefaultMappings().leads;
        Object.assign(colMap, defaults.columnMap);

        const nextConfig: SheetMappingConfig = {
          ...defaults,
          enabled: true,
          spreadsheetId: created.spreadsheetId,
          spreadsheetName: created.spreadsheetName,
          sheetName: created.sheetName,
          headerRowIndex: 1,
          detectedHeaders: created.headers,
          formulaColumns: [],
          columnMap: colMap,
          uniqueIdHeader: 'Lead ID',
          lastSyncedAt: new Date().toISOString(),
          rowCount: 0,
        };

        mappingsRef.current = { ...mappingsRef.current, leads: nextConfig };
        setMappings((prev) => ({ ...prev, leads: nextConfig }));
        addAuditLog({
          action: 'Created Lead Management Google Sheet',
          module: 'leads',
          recordId: created.spreadsheetId,
          oldValue: 'none',
          newValue: `${created.spreadsheetName} / ${created.sheetName}`,
        });
        await refreshDriveSpreadsheets();
        await syncSingleModule('leads');
        pushToast('success', `"${created.spreadsheetName}" तुमच्या Google Drive मध्ये तयार झाली!`);
      },
    });
  }, [permissions.editCustomers, activeRole, pushToast, addAuditLog, refreshDriveSpreadsheets, syncSingleModule]);

  // Two-Way Sheet Row Update (ALWAYS gated by Mandatory Confirmation Modal)
  const requestRowUpdate: CRMContextValue['requestRowUpdate'] = useCallback(
    ({ module, rowNumber, recordLabel, originalRow, updatesByExactHeader, title, description, confirmLabel }) => {
      const isClaimMod = module === 'claims' || module === 'motorClaims' || module === 'healthClaims';
      if (!permissions.updatePolicies && !isClaimMod && module !== 'kyc' && module !== 'birthdays' && module !== 'leads') {
        pushToast('error', `Your current role (${activeRole}) does not have permission to edit policy records.`);
        return;
      }
      if ((module === 'birthdays' || module === 'leads') && !permissions.editCustomers) {
        pushToast('error', `Your current role (${activeRole}) does not have permission to edit this record.`);
        return;
      }
      if (isClaimMod && !permissions.manageClaims) {
        pushToast('error', `Your current role (${activeRole}) cannot modify claim records.`);
        return;
      }

      const cfg = mappings[module];
      if (!cfg?.enabled || !cfg.spreadsheetId || !cfg.sheetName) {
        pushToast('error', `Connect a Google Sheet for ${module} in Sheet Mapping first.`);
        return;
      }

      const formulaSet = new Set(cfg.formulaColumns.map((f) => f.toLowerCase()));
      const filteredUpdates: Record<string, string> = {};
      const changes: Array<{ field: string; oldValue: string; newValue: string }> = [];

      Object.entries(updatesByExactHeader).forEach(([header, newVal]) => {
        if (formulaSet.has(header.toLowerCase())) return;
        const oldVal = (originalRow[header] ?? '').trim();
        const nextVal = String(newVal ?? '').trim();
        if (oldVal !== nextVal) {
          filteredUpdates[header] = nextVal;
          changes.push({ field: header, oldValue: oldVal, newValue: nextVal });
        }
      });

      if (changes.length === 0) {
        pushToast('info', 'No field changes detected.');
        return;
      }

      setPendingMutation({
        title: title || 'Confirm Google Sheet Update',
        description:
          description ||
          `You are about to update row #${rowNumber} in your live Google Sheet. Existing formulas and other columns will remain untouched.`,
        spreadsheetName: cfg.spreadsheetName,
        sheetName: cfg.sheetName,
        recordLabel,
        changes,
        confirmLabel: confirmLabel || 'Confirm & Update Sheet',
        onConfirm: async () => {
          const token = await ensureLiveSheetToken();
          if (!token) {
            throw new Error('Google Sheets authorisation was cancelled. Please try again.');
          }

          // Conflict check: fetch latest row values before writing
          const latest = await readWorksheetData(
            token,
            cfg.spreadsheetId,
            cfg.sheetName,
            cfg.headerRowIndex || 1
          );
          const remoteRow = latest.rows.find((r) => r.rowNumber === rowNumber);
          if (remoteRow) {
            const detectedConflicts: SyncConflictItem[] = [];
            changes.forEach((ch) => {
              const liveRemoteVal = (remoteRow.values[ch.field] ?? '').trim();
              if (liveRemoteVal !== ch.oldValue && liveRemoteVal !== ch.newValue) {
                detectedConflicts.push({
                  id: `conf_${Date.now()}_${ch.field}`,
                  module,
                  policyOrRecordId: recordLabel,
                  field: ch.field,
                  localValue: ch.newValue,
                  remoteValue: liveRemoteVal,
                  detectedAt: new Date().toISOString(),
                });
              }
            });
            if (detectedConflicts.length > 0) {
              setSyncConflicts((prev) => [...detectedConflicts, ...prev].slice(0, 30));
            }
          }

          const headersToUse = latest.headers.length ? latest.headers : cfg.detectedHeaders;
          await updateWorksheetRowCells(
            token,
            cfg.spreadsheetId,
            cfg.sheetName,
            rowNumber,
            headersToUse,
            filteredUpdates,
            latest.formulaColumns.length ? latest.formulaColumns : cfg.formulaColumns
          );

          changes.forEach((ch) => {
            addAuditLog({
              action: 'Updated Sheet Cell',
              module,
              recordId: `${recordLabel} (Row ${rowNumber})`,
              oldValue: `${ch.field}: ${ch.oldValue}`,
              newValue: `${ch.field}: ${ch.newValue}`,
            });
          });

          await syncSingleModule(module);
          pushToast('success', `Saved ${changes.length} change(s) to "${cfg.sheetName}".`);
        },
      });
    },
    [permissions, activeRole, mappings, pushToast, addAuditLog, syncSingleModule]
  );

  // Direct Two-Way Sheet Row Update (used by Policy Renewal Modal after inline review & confirmation)
  const executeRowUpdateDirect: CRMContextValue['executeRowUpdateDirect'] = useCallback(
    async ({ module, rowNumber, recordLabel, originalRow, updatesByExactHeader, auditAction }) => {
      if (!permissions.updatePolicies) {
        const msg = `Your current role (${activeRole}) does not have permission to update policy records.`;
        pushToast('error', msg);
        return { ok: false, error: msg };
      }

      const cfg = mappings[module];
      if (!cfg?.enabled || !cfg.spreadsheetId || !cfg.sheetName) {
        const msg = `Connect a Google Sheet for ${module.toUpperCase()} in Settings first.`;
        pushToast('error', msg);
        return { ok: false, error: msg };
      }

      const token = await ensureLiveSheetToken();
      if (!token) {
        const msg = 'Google Sheets authorisation was cancelled. Please try again.';
        pushToast('error', msg);
        return { ok: false, error: msg };
      }

      const formulaSet = new Set(cfg.formulaColumns.map((f) => f.toLowerCase()));
      const filteredUpdates: Record<string, string> = {};
      const changes: Array<{ field: string; oldValue: string; newValue: string }> = [];

      Object.entries(updatesByExactHeader).forEach(([header, newVal]) => {
        if (!header || formulaSet.has(header.toLowerCase())) return;
        const oldVal = (originalRow[header] ?? '').trim();
        const nextVal = String(newVal ?? '').trim();
        if (oldVal !== nextVal) {
          filteredUpdates[header] = nextVal;
          changes.push({ field: header, oldValue: oldVal, newValue: nextVal });
        }
      });

      if (changes.length === 0) {
        return { ok: false, error: 'No changes detected to update in Google Sheet.' };
      }

      try {
        const latest = await readWorksheetData(
          token,
          cfg.spreadsheetId,
          cfg.sheetName,
          cfg.headerRowIndex || 1
        );

        const remoteRow = latest.rows.find((r) => r.rowNumber === rowNumber);
        if (remoteRow) {
          const detectedConflicts: SyncConflictItem[] = [];
          changes.forEach((ch) => {
            const liveRemoteVal = (remoteRow.values[ch.field] ?? '').trim();
            if (liveRemoteVal !== ch.oldValue && liveRemoteVal !== ch.newValue) {
              detectedConflicts.push({
                id: `conf_${Date.now()}_${ch.field}`,
                module,
                policyOrRecordId: recordLabel,
                field: ch.field,
                localValue: ch.newValue,
                remoteValue: liveRemoteVal,
                detectedAt: new Date().toISOString(),
              });
            }
          });
          if (detectedConflicts.length > 0) {
            setSyncConflicts((prev) => [...detectedConflicts, ...prev].slice(0, 30));
          }
        }

        const headersToUse = latest.headers.length ? latest.headers : cfg.detectedHeaders;
        await updateWorksheetRowCells(
          token,
          cfg.spreadsheetId,
          cfg.sheetName,
          rowNumber,
          headersToUse,
          filteredUpdates,
          latest.formulaColumns.length ? latest.formulaColumns : cfg.formulaColumns
        );

        changes.forEach((ch) => {
          addAuditLog({
            action: auditAction || 'Policy Renewed & Updated Sheet',
            module,
            recordId: `${recordLabel} (Row ${rowNumber})`,
            oldValue: `${ch.field}: ${ch.oldValue}`,
            newValue: `${ch.field}: ${ch.newValue}`,
          });
        });

        await syncSingleModule(module);
        pushToast(
          'success',
          `पॉलिसी रिन्यू झाली! "${cfg.sheetName}" मध्ये ${changes.length} फील्ड्स ऑटो-अपडेट झाले.`
        );
        return { ok: true, updatedCount: changes.length, sheetName: cfg.sheetName };
      } catch (err) {
        if (err instanceof GoogleApiAuthError && err.status === 401) {
          clearAccessToken();
          setHasLiveSheetToken(false);
        }
        const message = err instanceof Error ? err.message : 'Failed to update Google Sheet.';
        pushToast('error', message);
        return { ok: false, error: message };
      }
    },
    [permissions.updatePolicies, activeRole, mappings, ensureLiveSheetToken, pushToast, addAuditLog, syncSingleModule]
  );

  // Two-Way Sheet Row Append with Duplicate Check & Mandatory Confirmation Modal
  const requestRowAppend: CRMContextValue['requestRowAppend'] = useCallback(
    ({ module, recordLabel, uniqueIdentifierValue, valuesByExactHeader, title, description }) => {
      const isClaimMod = module === 'claims' || module === 'motorClaims' || module === 'healthClaims';
      if (!permissions.updatePolicies && !isClaimMod && module !== 'kyc' && module !== 'birthdays' && module !== 'leads') {
        pushToast('error', `Your current role (${activeRole}) does not have permission to add records.`);
        return;
      }
      if (isClaimMod && !permissions.manageClaims) {
        pushToast('error', `Your current role (${activeRole}) does not have permission to register claims.`);
        return;
      }
      if ((module === 'birthdays' || module === 'leads') && !permissions.editCustomers) {
        pushToast('error', `Your current role (${activeRole}) does not have permission to add this record.`);
        return;
      }

      const cfg = mappings[module];
      if (!cfg?.enabled || !cfg.spreadsheetId || !cfg.sheetName) {
        pushToast('error', `Connect a Google Sheet for ${module} in Sheet Mapping first.`);
        return;
      }

      // Duplicate policy prevention check
      if (uniqueIdentifierValue?.trim()) {
        const needle = uniqueIdentifierValue.trim().toUpperCase();
        const exists =
          (module === 'motor' && motorPolicies.some((p) => p.policyNo.toUpperCase() === needle)) ||
          (module === 'health' && healthPolicies.some((p) => p.policyNo.toUpperCase() === needle)) ||
          (module === 'life' && lifePolicies.some((p) => p.policyNo.toUpperCase() === needle)) ||
          (module === 'term' && termPolicies.some((p) => p.policyNo.toUpperCase() === needle)) ||
          (isClaimMod && claims.some((c) => c.claimId.toUpperCase() === needle));
        if (exists) {
          pushToast(
            'error',
            `Duplicate prevented: Record "${uniqueIdentifierValue}" already exists in ${cfg.sheetName}. Edit the existing record instead.`
          );
          return;
        }
      }

      const changes = Object.entries(valuesByExactHeader)
        .filter(([, val]) => String(val ?? '').trim() !== '')
        .map(([field, val]) => ({ field, oldValue: '', newValue: String(val).trim() }));

      setPendingMutation({
        title: title || 'Confirm New Google Sheet Record',
        description:
          description ||
          `You are about to append a new row to "${cfg.sheetName}" strictly aligned to your existing Google Sheet headers.`,
        spreadsheetName: cfg.spreadsheetName,
        sheetName: cfg.sheetName,
        recordLabel,
        changes,
        confirmLabel: 'Confirm & Append Row',
        onConfirm: async () => {
          const token = await ensureLiveSheetToken();
          if (!token) {
            throw new Error('Google Sheets authorisation was cancelled. Please try again.');
          }
          const latest = await readWorksheetData(
            token,
            cfg.spreadsheetId,
            cfg.sheetName,
            cfg.headerRowIndex || 1
          );
          const headersToUse = latest.headers.length ? latest.headers : cfg.detectedHeaders;
          await appendWorksheetRow(
            token,
            cfg.spreadsheetId,
            cfg.sheetName,
            headersToUse,
            valuesByExactHeader,
            latest.formulaColumns.length ? latest.formulaColumns : cfg.formulaColumns
          );

          addAuditLog({
            action: 'Appended New Sheet Row',
            module,
            recordId: recordLabel,
            oldValue: '(new record)',
            newValue: changes.map((c) => `${c.field}=${c.newValue}`).join('; ').slice(0, 220),
          });

          await syncSingleModule(module);
          pushToast('success', `Added new record to "${cfg.sheetName}".`);
        },
      });
    },
    [
      permissions,
      activeRole,
      mappings,
      motorPolicies,
      healthPolicies,
      lifePolicies,
      termPolicies,
      claims,
      pushToast,
      addAuditLog,
      syncSingleModule,
    ]
  );

  // Create Lead (if Leads Google Sheet does not exist yet, auto-creates it in Google Drive + appends the first lead in 1 confirmed step!)
  const requestCreateLead: CRMContextValue['requestCreateLead'] = useCallback(
    ({ recordLabel, valuesByExactHeader }) => {
      if (!permissions.editCustomers) {
        pushToast('error', `Your current role (${activeRole}) does not have permission to add leads.`);
        return;
      }

      const cfg = mappingsRef.current.leads;
      if (cfg?.enabled && cfg.spreadsheetId && cfg.sheetName) {
        requestRowAppend({
          module: 'leads',
          recordLabel,
          valuesByExactHeader,
          title: 'Confirm New Lead Record',
          description: `Save lead "${recordLabel}" directly into "${cfg.spreadsheetName} / ${cfg.sheetName}".`,
        });
        return;
      }

      const changes = Object.entries(valuesByExactHeader)
        .filter(([, val]) => String(val ?? '').trim() !== '')
        .map(([field, val]) => ({ field, oldValue: '', newValue: String(val).trim() }));

      setPendingMutation({
        title: 'Create Lead Management Sheet & Save Lead',
        description:
          'No Leads Google Sheet is connected yet. Confirming will automatically create "PolicyGuruji - Lead Management CRM" in your Google Drive and save this lead as the first entry.',
        spreadsheetName: 'PolicyGuruji - Lead Management CRM (New)',
        sheetName: 'Leads',
        recordLabel,
        changes,
        confirmLabel: 'Create Sheet & Save Lead',
        onConfirm: async () => {
          const token = await ensureLiveSheetToken();
          if (!token) {
            throw new Error('Google Sheets authorisation was cancelled. Please try again.');
          }

          const created = await createManagedSpreadsheet(
            token,
            'PolicyGuruji - Lead Management CRM',
            'Leads',
            LEADS_DEFAULT_HEADERS
          );

          await appendWorksheetRow(
            token,
            created.spreadsheetId,
            created.sheetName,
            created.headers,
            valuesByExactHeader,
            []
          );

          const defaults = createDefaultMappings().leads;
          const nextConfig: SheetMappingConfig = {
            ...defaults,
            enabled: true,
            spreadsheetId: created.spreadsheetId,
            spreadsheetName: created.spreadsheetName,
            sheetName: created.sheetName,
            headerRowIndex: 1,
            detectedHeaders: created.headers,
            formulaColumns: [],
            columnMap: { ...defaults.columnMap },
            uniqueIdHeader: 'Lead ID',
            lastSyncedAt: new Date().toISOString(),
            rowCount: 1,
          };

          mappingsRef.current = { ...mappingsRef.current, leads: nextConfig };
          setMappings((prev) => ({ ...prev, leads: nextConfig }));

          addAuditLog({
            action: 'Auto-Created Leads Sheet & Saved Lead',
            module: 'leads',
            recordId: recordLabel,
            oldValue: 'none',
            newValue: `${created.spreadsheetName} / Row 2`,
          });

          await refreshDriveSpreadsheets();
          await syncSingleModule('leads');
          pushToast('success', `Google Sheet तयार झाली आणि "${recordLabel}" सेव्ह झाले!`);
        },
      });
    },
    [
      permissions.editCustomers,
      activeRole,
      requestRowAppend,
      pushToast,
      addAuditLog,
      refreshDriveSpreadsheets,
      syncSingleModule,
    ]
  );

  // Create Motor or Health Claim (auto-creates dedicated Motor Claims / Health Claims Google Sheet in Drive if not connected yet)
  const requestCreateClaim: CRMContextValue['requestCreateClaim'] = useCallback(
    ({ category, recordLabel, uniqueIdentifierValue, valuesByExactHeader }) => {
      if (!permissions.manageClaims) {
        pushToast('error', `Your current role (${activeRole}) does not have permission to register claims.`);
        return;
      }

      const targetModule: 'motorClaims' | 'healthClaims' =
        category === 'motor' ? 'motorClaims' : 'healthClaims';
      const cfg = mappingsRef.current[targetModule];
      if (cfg?.enabled && cfg.spreadsheetId && cfg.sheetName) {
        requestRowAppend({
          module: targetModule,
          recordLabel,
          uniqueIdentifierValue,
          valuesByExactHeader,
          title: `Confirm New ${category === 'motor' ? 'Motor' : 'Health'} Claim`,
          description: `Save ${category === 'motor' ? 'Motor' : 'Health'} claim "${recordLabel}" into "${cfg.spreadsheetName} / ${cfg.sheetName}".`,
        });
        return;
      }

      const spreadsheetTitle =
        category === 'motor' ? 'PolicyGuruji - Motor Claims' : 'PolicyGuruji - Health Claims';
      const sheetTabName = category === 'motor' ? 'Motor Claims' : 'Health Claims';
      const headers =
        category === 'motor' ? MOTOR_CLAIMS_DEFAULT_HEADERS : HEALTH_CLAIMS_DEFAULT_HEADERS;

      const changes = Object.entries(valuesByExactHeader)
        .filter(([, val]) => String(val ?? '').trim() !== '')
        .map(([field, val]) => ({ field, oldValue: '', newValue: String(val).trim() }));

      setPendingMutation({
        title: `Create ${sheetTabName} Sheet & Register Claim`,
        description: `No separate ${sheetTabName} Google Sheet is connected yet. Confirming will automatically create "${spreadsheetTitle}" in your Google Drive with dedicated headers and save this claim.`,
        spreadsheetName: `${spreadsheetTitle} (New)`,
        sheetName: sheetTabName,
        recordLabel,
        changes,
        confirmLabel: `Create Sheet & Save Claim`,
        onConfirm: async () => {
          const token = await ensureLiveSheetToken();
          if (!token) {
            throw new Error('Google Sheets authorisation was cancelled. Please try again.');
          }

          const created = await createManagedSpreadsheet(
            token,
            spreadsheetTitle,
            sheetTabName,
            headers
          );

          await appendWorksheetRow(
            token,
            created.spreadsheetId,
            created.sheetName,
            created.headers,
            valuesByExactHeader,
            []
          );

          const defaults = createDefaultMappings()[targetModule];
          const nextConfig: SheetMappingConfig = {
            ...defaults,
            enabled: true,
            spreadsheetId: created.spreadsheetId,
            spreadsheetName: created.spreadsheetName,
            sheetName: created.sheetName,
            headerRowIndex: 1,
            detectedHeaders: created.headers,
            formulaColumns: [],
            columnMap: { ...defaults.columnMap },
            uniqueIdHeader: 'Claim ID',
            lastSyncedAt: new Date().toISOString(),
            rowCount: 1,
          };

          mappingsRef.current = { ...mappingsRef.current, [targetModule]: nextConfig };
          setMappings((prev) => ({ ...prev, [targetModule]: nextConfig }));

          addAuditLog({
            action: `Auto-Created ${sheetTabName} Sheet & Saved Claim`,
            module: targetModule,
            recordId: recordLabel,
            oldValue: 'none',
            newValue: `${created.spreadsheetName} / Row 2`,
          });

          await refreshDriveSpreadsheets();
          await syncSingleModule(targetModule);
          pushToast('success', `${sheetTabName} Google Sheet तयार झाली आणि क्लेम सेव्ह झाला!`);
        },
      });
    },
    [
      permissions.manageClaims,
      activeRole,
      requestRowAppend,
      ensureLiveSheetToken,
      pushToast,
      addAuditLog,
      refreshDriveSpreadsheets,
      syncSingleModule,
    ]
  );

  // Restricted KYC Upload to Google Drive + Optional Sheet Link Update (with Mandatory Confirmation)
  const requestKycDriveUpload: CRMContextValue['requestKycDriveUpload'] = useCallback(
    ({ file, customerName, documentType, kycRowNumber, existingKycRow, targetExactHeader }) => {
      if (!permissions.viewKycDocs) {
        pushToast('error', `Your current role (${activeRole}) does not have KYC upload access.`);
        return;
      }

      const kycCfg = mappings.kyc;
      const folderDisplay = businessProfile.kycDriveFolderName || 'PolicyGuruji_KYC_Vault (auto-created)';

      setPendingMutation({
        title: 'Confirm Restricted KYC Document Upload',
        description: `Upload "${file.name}" to your private Google Drive folder (${folderDisplay}) with restricted access (never publicly shared)${
          kycRowNumber && kycCfg.enabled ? ` and save the link to "${kycCfg.sheetName}" row #${kycRowNumber}` : ''
        }.`,
        spreadsheetName: kycCfg.enabled ? kycCfg.spreadsheetName : 'Google Drive KYC Vault',
        sheetName: kycCfg.enabled ? kycCfg.sheetName : folderDisplay,
        recordLabel: `${customerName} — ${documentType}`,
        changes: [
          { field: 'File Name', oldValue: '', newValue: file.name },
          { field: 'Access Policy', oldValue: '', newValue: 'Restricted (Private Google Drive only)' },
          ...(targetExactHeader
            ? [{ field: `Sheet Column (${targetExactHeader})`, oldValue: existingKycRow?.[targetExactHeader] || '(empty)', newValue: 'Restricted Drive URL (generated on upload)' }]
            : []),
        ],
        confirmLabel: 'Upload Securely & Save Link',
        onConfirm: async () => {
          const token = await ensureLiveSheetToken();
          if (!token) {
            throw new Error('Google Drive authorisation was cancelled. Please try again.');
          }

          let folderId = businessProfile.kycDriveFolderId;
          if (!folderId) {
            const created = await createRestrictedKycFolder(token, 'PolicyGuruji_KYC_Vault');
            folderId = created.id;
            setBusinessProfile((prev) => ({
              ...prev,
              kycDriveFolderId: created.id,
              kycDriveFolderName: created.name,
            }));
          }

          const uploaded = await uploadKycDocumentToDrive(
            token,
            file,
            folderId,
            customerName,
            documentType
          );

          if (kycRowNumber && targetExactHeader && kycCfg.enabled && kycCfg.spreadsheetId && kycCfg.sheetName) {
            const headers = kycCfg.detectedHeaders;
            await updateWorksheetRowCells(
              token,
              kycCfg.spreadsheetId,
              kycCfg.sheetName,
              kycRowNumber,
              headers,
              { [targetExactHeader]: uploaded.webViewLink },
              kycCfg.formulaColumns
            );
            await syncSingleModule('kyc');
          }

          addAuditLog({
            action: 'Uploaded Restricted KYC Document',
            module: 'kyc',
            recordId: `${customerName} (${documentType})`,
            oldValue: existingKycRow?.[targetExactHeader || ''] || 'none',
            newValue: uploaded.webViewLink,
          });
          pushToast('success', `${documentType} uploaded securely to restricted Drive vault.`);
        },
      });
    },
    [permissions, activeRole, mappings.kyc, businessProfile, addAuditLog, syncSingleModule, pushToast]
  );

  // Keep public customer claim tracking snapshots updated in Firestore whenever claims sync or update
  useEffect(() => {
    if (!user?.emailVerified || claims.length === 0) return;
    syncAllClaimTracksToFirestore(claims, businessProfile).catch(() => {});
  }, [user?.uid, user?.emailVerified, claims, businessProfile.brandName, businessProfile.phone]);

  const customers360 = useMemo(
    () =>
      buildCustomers360({
        motor: motorPolicies,
        health: healthPolicies,
        life: lifePolicies,
        term: termPolicies,
        other: otherPolicies,
        claims,
        kyc: kycRecords,
        birthdays: sheetBirthdayRecords,
        customerRows: customerSheetRows,
        customerConfig: mappings.customers,
      }),
    [
      motorPolicies,
      healthPolicies,
      lifePolicies,
      termPolicies,
      otherPolicies,
      claims,
      kycRecords,
      sheetBirthdayRecords,
      customerSheetRows,
      mappings.customers,
    ]
  );

  // Merge dedicated Birthday Google Sheet records with any CRM customers who have a DOB
  // Always recompute birthday metrics against today's live date (todayKey) so daily birthdays update automatically
  const birthdayRecords = useMemo(() => {
    void todayKey;
    const seenKeys = new Set<string>();
    const combined: BirthdayRecord[] = [];

    for (const b of sheetBirthdayRecords) {
      const norm = normalizeIndianMobileNumber(b.mobileNumber || b.alternateMobile);
      const key = norm.valid
        ? `mob_${norm.digits10}`
        : `name_${b.customerName.trim().toLowerCase()}`;
      seenKeys.add(key);
      combined.push({
        ...b,
        ...computeBirthdayMetrics(b.dob),
      });
    }

    for (const c of customers360) {
      if (!c.dob?.trim()) continue;
      const key = c.normalizedMobile10
        ? `mob_${c.normalizedMobile10}`
        : `name_${c.name.trim().toLowerCase()}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      const metrics = computeBirthdayMetrics(c.dob);
      combined.push({
        id: `crm_bday_${c.customerId}`,
        sheetRowNumber: 0,
        rawRow: {},
        customerName: c.name,
        mobileNumber: c.mobile,
        alternateMobile: c.alternateMobile,
        dob: c.dob,
        email: c.email,
        city: c.city,
        remarks: `${c.totalPolicies} active CRM ${c.totalPolicies === 1 ? 'policy' : 'policies'}`,
        lastWished: '',
        ...metrics,
        source: 'crm',
      });
    }

    return combined.sort((a, b) => (a.daysUntilBirthday ?? 9999) - (b.daysUntilBirthday ?? 9999));
  }, [sheetBirthdayRecords, customers360, todayKey]);

  const todayBirthdaysCount = useMemo(
    () => birthdayRecords.filter((b) => b.isToday).length,
    [birthdayRecords]
  );

  const upcomingCallbacksCount = useMemo(() => {
    void todayKey;
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    const cutoff = endOfToday.getTime();
    return leads.filter(
      (l) =>
        l.stage !== 'Converted (Won)' &&
        l.stage !== 'Lost / Dropped' &&
        l.reminderStatus !== 'Completed' &&
        l.callbackTimestamp !== null &&
        l.callbackTimestamp <= cutoff
    ).length;
  }, [leads, todayKey]);

  const hasAnyConnectedSheet = useMemo(
    () =>
      (Object.keys(mappings) as SheetModuleKey[]).some(
        (k) => mappings[k].enabled && Boolean(mappings[k].spreadsheetId) && Boolean(mappings[k].sheetName)
      ),
    [mappings]
  );

  const openCustomerProfile = useCallback((customerId: string) => {
    setSelectedCustomerId(customerId);
    setActiveSection('customers');
  }, []);

  const closeCustomerProfile = useCallback(() => {
    setSelectedCustomerId(null);
  }, []);

  const updateTemplate = useCallback((tpl: WhatsAppTemplate) => {
    setTemplates((prev) => prev.map((t) => (t.id === tpl.id ? tpl : t)));
  }, []);

  const resetTemplates = useCallback(() => {
    setTemplates(DEFAULT_WHATSAPP_TEMPLATES);
    pushToast('info', 'Restored default Marathi, Hindi & English templates.');
  }, [pushToast]);

  const setActiveRole = useCallback(
    (role: UserRole) => {
      const old = activeRole;
      setActiveRoleState(role);
      addAuditLog({
        action: 'Switched Active Role Context',
        module: 'security',
        recordId: user?.email || 'session',
        oldValue: old,
        newValue: role,
      });
    },
    [activeRole, addAuditLog, user]
  );

  const addTeamMember = useCallback(
    (m: Omit<TeamMember, 'id' | 'addedAt'>) => {
      const next: TeamMember = {
        ...m,
        id: `tm_${Date.now()}`,
        addedAt: new Date().toISOString(),
      };
      setTeamMembers((prev) => [...prev, next]);
      addAuditLog({
        action: 'Added Team Member',
        module: 'users',
        recordId: m.email,
        oldValue: 'none',
        newValue: `${m.name} (${m.role})`,
      });
    },
    [addAuditLog]
  );

  const updateTeamMemberRole = useCallback(
    (id: string, role: UserRole) => {
      setTeamMembers((prev) =>
        prev.map((m) => {
          if (m.id === id) {
            addAuditLog({
              action: 'Updated User Role',
              module: 'users',
              recordId: m.email,
              oldValue: m.role,
              newValue: role,
            });
            return { ...m, role };
          }
          return m;
        })
      );
    },
    [addAuditLog]
  );

  const toggleTeamMemberActive = useCallback((id: string) => {
    setTeamMembers((prev) => prev.map((m) => (m.id === id ? { ...m, active: !m.active } : m)));
  }, []);

  const updateBusinessProfile = useCallback((patch: Partial<BusinessProfile>) => {
    setBusinessProfile((prev) => ({ ...prev, ...patch }));
  }, []);

  const value: CRMContextValue = {
    activeSection,
    setActiveSection,
    activePolicyTab,
    setActivePolicyTab,
    policyBucketFilter,
    setPolicyBucketFilter,
    renewalBucketFilter,
    setRenewalBucketFilter,
    selectedCustomerId,
    openCustomerProfile,
    closeCustomerProfile,
    globalSearch,
    setGlobalSearch,
    user,
    isAuthInitializing,
    isSignedIn: !!user,
    hasLiveSheetToken,
    needsAuth: !user,
    isSigningIn,
    authError,
    signInWithGoogle,
    ensureLiveSheetToken,
    signOutGoogle,
    spreadsheets,
    driveFolders,
    loadingDrive,
    refreshDriveSpreadsheets,
    refreshDriveFolders,
    mappings,
    saveModuleMapping,
    hasAnyConnectedSheet,
    isSyncing,
    lastGlobalSyncAt,
    syncAllMappedSheets,
    syncSingleModule,
    syncErrors,
    clearSyncErrors: () => setSyncErrors([]),
    duplicateWarnings,
    syncConflicts,
    motorPolicies,
    healthPolicies,
    lifePolicies,
    termPolicies,
    otherPolicies,
    claims,
    kycRecords,
    leads,
    upcomingCallbacksCount,
    birthdayRecords,
    todayBirthdaysCount,
    customers360,
    pendingMutation,
    closePendingMutation: () => setPendingMutation(null),
    requestCreateLeadsSheet,
    requestCreateLead,
    requestCreateClaim,
    requestRowUpdate,
    requestRowAppend,
    requestKycDriveUpload,
    executeRowUpdateDirect,
    renewalTarget,
    openPolicyRenewal: (target) => setRenewalTarget(target),
    closePolicyRenewal: () => setRenewalTarget(null),
    whatsappRequest,
    openWhatsAppComposer: (req) => setWhatsappRequest(req),
    closeWhatsAppComposer: () => setWhatsappRequest(null),
    templates,
    updateTemplate,
    resetTemplates,
    commLogs,
    logCommunication,
    activeRole,
    setActiveRole,
    permissions,
    teamMembers,
    addTeamMember,
    updateTeamMemberRole,
    toggleTeamMemberActive,
    auditLogs,
    addAuditLog,
    businessProfile,
    updateBusinessProfile,
    toasts,
    pushToast,
  };

  return <CRMContext.Provider value={value}>{children}</CRMContext.Provider>;
};

export function useCRM(): CRMContextValue {
  const ctx = useContext(CRMContext);
  if (!ctx) throw new Error('useCRM must be used within CRMProvider');
  return ctx;
}
