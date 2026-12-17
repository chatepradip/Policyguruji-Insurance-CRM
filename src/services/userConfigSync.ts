import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  doc,
  getDoc,
  getFirestore,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  BusinessProfile,
  SheetMappingConfig,
  SheetModuleKey,
  WhatsAppTemplate,
} from '../types/crm';
import { handleFirestoreError, OperationType } from './claimTracking';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId
  ? getFirestore(app, (firebaseConfig as { firestoreDatabaseId: string }).firestoreDatabaseId)
  : getFirestore(app);

export interface CloudUserConfig {
  ownerUid: string;
  mappings: Partial<Record<SheetModuleKey, SheetMappingConfig>>;
  businessProfile?: Partial<BusinessProfile>;
  templates?: WhatsAppTemplate[];
  updatedAt?: Timestamp | unknown;
}

function stripUndefined<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (val !== null && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return val;
}

export async function loadCloudUserConfig(uid: string): Promise<CloudUserConfig | null> {
  const user = auth.currentUser;
  if (!uid || !user || user.uid !== uid || !user.emailVerified) return null;

  const path = `userConfigs/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'userConfigs', uid));
    if (!snap.exists()) return null;
    return snap.data() as CloudUserConfig;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudUserConfig(
  uid: string,
  config: {
    mappings: Record<SheetModuleKey, SheetMappingConfig>;
    businessProfile: BusinessProfile;
    templates: WhatsAppTemplate[];
  }
): Promise<boolean> {
  const user = auth.currentUser;
  if (!uid || !user || user.uid !== uid || !user.emailVerified) return false;

  const path = `userConfigs/${uid}`;
  try {
    const cleanPayload = stripUndefined({
      ownerUid: uid,
      mappings: config.mappings,
      businessProfile: config.businessProfile,
      templates: config.templates.slice(0, 40),
    });
    await setDoc(doc(db, 'userConfigs', uid), {
      ...cleanPayload,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function mergeCloudAndLocalMappings(
  defaults: Record<SheetModuleKey, SheetMappingConfig>,
  localMappings: Record<SheetModuleKey, SheetMappingConfig>,
  cloudMappings?: Partial<Record<SheetModuleKey, SheetMappingConfig>> | null
): Record<SheetModuleKey, SheetMappingConfig> {
  if (!cloudMappings) return localMappings;
  const merged = { ...defaults };

  (Object.keys(defaults) as SheetModuleKey[]).forEach((k) => {
    const localCfg = localMappings[k];
    const cloudCfg = cloudMappings[k];

    const localActive = Boolean(localCfg?.enabled && localCfg?.spreadsheetId && localCfg?.sheetName);
    const cloudActive = Boolean(cloudCfg?.enabled && cloudCfg?.spreadsheetId && cloudCfg?.sheetName);

    if (!localActive && cloudActive && cloudCfg) {
      merged[k] = {
        ...defaults[k],
        ...cloudCfg,
        columnMap: { ...defaults[k].columnMap, ...(cloudCfg.columnMap ?? {}) },
      };
    } else if (localActive && cloudActive && cloudCfg && localCfg) {
      const localTs = localCfg.lastSyncedAt ? Date.parse(localCfg.lastSyncedAt) || 0 : 0;
      const cloudTs = cloudCfg.lastSyncedAt ? Date.parse(cloudCfg.lastSyncedAt) || 0 : 0;
      const chosen = cloudTs >= localTs ? cloudCfg : localCfg;
      merged[k] = {
        ...defaults[k],
        ...chosen,
        columnMap: { ...defaults[k].columnMap, ...(chosen.columnMap ?? {}) },
      };
    } else if (localCfg) {
      merged[k] = {
        ...defaults[k],
        ...localCfg,
        columnMap: { ...defaults[k].columnMap, ...(localCfg.columnMap ?? {}) },
      };
    }
  });

  return merged;
}
