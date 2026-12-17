import {
  BirthdayRecord,
  ClaimRecord,
  GenericPolicy,
  HealthPolicy,
  KycRecord,
  LeadRecord,
  LifePolicy,
  MotorPolicy,
} from '../types/crm';

export interface CachedCRMSnapshot {
  uid: string;
  email: string;
  cachedAt: string;
  lastGlobalSyncAt: string | null;
  motorPolicies: MotorPolicy[];
  healthPolicies: HealthPolicy[];
  lifePolicies: LifePolicy[];
  termPolicies: GenericPolicy[];
  otherPolicies: GenericPolicy[];
  claims: ClaimRecord[];
  motorClaims?: ClaimRecord[];
  healthClaims?: ClaimRecord[];
  kycRecords: KycRecord[];
  leads: LeadRecord[];
  sheetBirthdayRecords: BirthdayRecord[];
  customerSheetRows: Array<{ rowNumber: number; values: Record<string, string> }>;
}

const DB_NAME = 'policyguruji_crm_offline_v1';
const STORE_NAME = 'crm_snapshots';
const DB_VERSION = 1;

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'uid' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveCachedCRMData(snapshot: CachedCRMSnapshot): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(snapshot);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadCachedCRMData(uid: string): Promise<CachedCRMSnapshot | null> {
  if (!uid) return null;
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(uid);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as CachedCRMSnapshot | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function clearCachedCRMData(uid?: string): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      if (uid) {
        store.delete(uid);
      } else {
        store.clear();
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
