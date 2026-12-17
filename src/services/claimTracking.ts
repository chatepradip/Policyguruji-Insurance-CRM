import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { BusinessProfile, ClaimRecord } from '../types/crm';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId
  ? getFirestore(app, (firebaseConfig as { firestoreDatabaseId: string }).firestoreDatabaseId)
  : getFirestore(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionChecked = false;
export async function testFirestoreConnection(): Promise<void> {
  if (connectionChecked) return;
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export interface PublicClaimTrackRecord {
  claimId: string;
  claimCategory: 'motor' | 'health' | 'general';
  customerFirstName: string;
  policyMasked: string;
  vehicleOrHospital: string;
  insuranceCompany: string;
  claimType: string;
  claimStatus: string;
  claimRegistrationDate: string;
  dateOfIncident: string;
  claimAmount: string;
  settlementAmount: string;
  pendingDocuments: string;
  nextFollowUpDate: string;
  claimRemarks: string;
  advisorName: string;
  advisorPhone: string;
  ownerUid: string;
  updatedAt?: Timestamp | unknown;
  updatedAtIso?: string;
}

export function normalizeClaimIdForTrack(claimId: string): string {
  return claimId
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function extractMobileLast4(mobile: string): string {
  const digits = String(mobile || '').replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(-4) : '';
}

export function buildClaimTrackDocId(claimId: string, mobileOrLast4: string): string | null {
  const cleanClaim = normalizeClaimIdForTrack(claimId);
  const last4 = extractMobileLast4(mobileOrLast4);
  if (!cleanClaim || !last4) return null;
  const combined = `${cleanClaim}_${last4}`;
  if (combined.length < 3 || combined.length > 128) return null;
  if (!/^[a-zA-Z0-9_-]+$/.test(combined)) return null;
  return combined;
}

export function buildCustomerTrackingUrl(claimId: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://crm.policyguruji.com';
  return `${origin}/?track=${encodeURIComponent(claimId.trim())}`;
}

function maskCustomerDisplayName(fullName: string): string {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Valued Customer';
  if (parts.length === 1) return parts[0].slice(0, 40);
  return `${parts[0]} ${parts[parts.length - 1][0]}.`.slice(0, 60);
}

function maskPolicyNumber(policyNo: string): string {
  const clean = String(policyNo || '').trim();
  if (!clean) return '—';
  if (clean.length <= 4) return clean;
  return `••••${clean.slice(-4)}`;
}

export function toPublicClaimTrackPayload(
  claim: ClaimRecord,
  profile: BusinessProfile,
  ownerUid: string
): Omit<PublicClaimTrackRecord, 'updatedAt' | 'updatedAtIso'> {
  const category: 'motor' | 'health' | 'general' =
    claim.claimCategory === 'motor' || claim.claimCategory === 'health'
      ? claim.claimCategory
      : /motor|car|bike|vehicle|own damage|tp/i.test(claim.claimType)
      ? 'motor'
      : /health|medi|cashless|hospital/i.test(claim.claimType)
      ? 'health'
      : 'general';

  const vehicleOrHospital =
    category === 'motor'
      ? [claim.vehicleNumber, claim.garageOrHospitalName].filter(Boolean).join(' · ')
      : [claim.patientName, claim.garageOrHospitalName].filter(Boolean).join(' · ');

  return {
    claimId: claim.claimId.trim().slice(0, 64),
    claimCategory: category,
    customerFirstName: maskCustomerDisplayName(claim.customerName),
    policyMasked: maskPolicyNumber(claim.policyNumber),
    vehicleOrHospital: vehicleOrHospital.slice(0, 120),
    insuranceCompany: String(claim.insuranceCompany || '').trim().slice(0, 100),
    claimType: String(claim.claimType || '').trim().slice(0, 100),
    claimStatus: String(claim.claimStatus || 'New Claim').trim().slice(0, 60),
    claimRegistrationDate: String(claim.claimRegistrationDate || '').trim().slice(0, 40),
    dateOfIncident: String(claim.dateOfIncident || '').trim().slice(0, 40),
    claimAmount: String(claim.claimAmount || '').trim().slice(0, 40),
    settlementAmount: String(claim.settlementAmount || '').trim().slice(0, 40),
    pendingDocuments: String(claim.pendingDocuments || '').trim().slice(0, 400),
    nextFollowUpDate: String(claim.nextFollowUpDate || '').trim().slice(0, 40),
    claimRemarks: String(claim.claimRemarks || '').trim().slice(0, 600),
    advisorName: String(profile.brandName || 'PolicyGuruji Insurance').trim().slice(0, 100),
    advisorPhone: String(profile.phone || '+91 7588191875').trim().slice(0, 30),
    ownerUid,
  };
}

/**
 * Publishes or updates a single Claim's live customer tracking snapshot in Firestore.
 * Safe no-op when user is not signed in with a verified Google account.
 */
export async function publishSingleClaimTrack(
  claim: ClaimRecord,
  profile: BusinessProfile
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const docId = buildClaimTrackDocId(claim.claimId, claim.mobileNumber);
  if (!docId) return false;

  const path = `claimTracks/${docId}`;
  try {
    const payload = toPublicClaimTrackPayload(claim, profile, user.uid);
    await setDoc(doc(db, 'claimTracks', docId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Syncs all synced claims into Firestore claimTracks (bounded & deduplicated).
 * Never stores sensitive PII like full mobile, email, Aadhaar, or full policy numbers.
 */
export async function syncAllClaimTracksToFirestore(
  claims: ClaimRecord[],
  profile: BusinessProfile
): Promise<number> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || claims.length === 0) return 0;

  let synced = 0;
  // Cap single sync pass to 150 active/recent claims to protect quota
  const batch = claims.slice(0, 150);
  for (const claim of batch) {
    const docId = buildClaimTrackDocId(claim.claimId, claim.mobileNumber);
    if (!docId) continue;
    try {
      const payload = toPublicClaimTrackPayload(claim, profile, user.uid);
      await setDoc(doc(db, 'claimTracks', docId), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      synced += 1;
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, `claimTracks/${docId}`);
      } catch {
        // Logged via handleFirestoreError; continue syncing remaining claims
      }
    }
  }
  return synced;
}

/**
 * Public customer lookup: requires exact Claim ID AND last 4 digits of registered mobile.
 */
export async function fetchPublicClaimTrack(
  claimId: string,
  mobileOrLast4: string
): Promise<PublicClaimTrackRecord | null> {
  const docId = buildClaimTrackDocId(claimId, mobileOrLast4);
  if (!docId) return null;

  const path = `claimTracks/${docId}`;
  try {
    const snap = await getDoc(doc(db, 'claimTracks', docId));
    if (!snap.exists()) return null;
    const data = snap.data() as PublicClaimTrackRecord;
    let updatedAtIso = '';
    if (data.updatedAt && typeof (data.updatedAt as Timestamp).toDate === 'function') {
      updatedAtIso = (data.updatedAt as Timestamp).toDate().toISOString();
    }
    return {
      ...data,
      updatedAtIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}
