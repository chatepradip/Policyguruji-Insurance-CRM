import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.file',
] as const;

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

// Persist Firebase Auth session across reloads, browser restarts & mobile PWA sessions until explicit logout
const persistenceReady = setPersistence(auth, browserLocalPersistence).catch(() => {
  // Fallback cleanly if storage is restricted
});

function buildGoogleProvider(loginHint?: string): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  WORKSPACE_SCOPES.forEach((scope) => provider.addScope(scope));
  if (loginHint) {
    // When refreshing the in-memory Google Sheets token for an already signed-in account,
    // skip the repetitive account picker using login_hint
    provider.setCustomParameters({
      login_hint: loginHint,
    });
  } else {
    provider.setCustomParameters({
      prompt: 'select_account',
    });
  }
  return provider;
}

// Strictly in-memory OAuth access token cache (never stored in localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;
let tokenObtainedAt = 0;

// Google OAuth access tokens typically last 60 minutes; treat as stale after 55 minutes
const TOKEN_TTL_MS = 55 * 60 * 1000;

export const initAuth = (
  onUserSession?: (user: User, token: string | null) => void,
  onSignedOut?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      onUserSession?.(user, getAccessToken());
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      tokenObtainedAt = 0;
      onSignedOut?.();
    }
  });
};

export const googleSignIn = async (loginHint?: string): Promise<{
  user: User;
  accessToken: string;
}> => {
  await persistenceReady;
  try {
    isSigningIn = true;
    const provider = buildGoogleProvider(loginHint || auth.currentUser?.email || undefined);
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Google access token was not returned. Please grant Sheets & Drive access and try again.'
      );
    }
    cachedAccessToken = credential.accessToken;
    tokenObtainedAt = Date.now();
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => {
  if (!cachedAccessToken) return null;
  if (tokenObtainedAt > 0 && Date.now() - tokenObtainedAt > TOKEN_TTL_MS) {
    cachedAccessToken = null;
    tokenObtainedAt = 0;
    return null;
  }
  return cachedAccessToken;
};

export const clearAccessToken = (): void => {
  cachedAccessToken = null;
  tokenObtainedAt = 0;
};

export const logout = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
  tokenObtainedAt = 0;
};

export const getCurrentUser = (): User | null => {
  return auth.currentUser;
};

export const getFirebaseIdToken = async (): Promise<string | null> => {
  if (!auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken();
  } catch {
    return null;
  }
};
