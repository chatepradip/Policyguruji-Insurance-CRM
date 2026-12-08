import { DriveFolderItem, DriveSpreadsheetItem } from '../types/crm';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink';

export class GoogleApiAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'GoogleApiAuthError';
    this.status = status;
  }
}

async function driveFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401) {
    throw new GoogleApiAuthError('Your Google session expired. Please reconnect with Google.', 401);
  }
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const msg = errBody?.error?.message || `Google Drive request failed (${res.status})`;
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

/**
 * Lists all accessible Google Spreadsheets from the user's Google Drive
 */
export async function listUserSpreadsheets(
  accessToken: string,
  searchQuery?: string
): Promise<DriveSpreadsheetItem[]> {
  let q = "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false";
  if (searchQuery?.trim()) {
    const safe = searchQuery.trim().replace(/'/g, "\\'");
    q += ` and name contains '${safe}'`;
  }
  const params = new URLSearchParams({
    q,
    fields: 'files(id,name,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '100',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });

  const data = await driveFetch<{ files?: DriveSpreadsheetItem[] }>(
    `${DRIVE_API}/files?${params.toString()}`,
    accessToken
  );
  return data.files ?? [];
}

/**
 * Lists Google Drive folders so staff can choose a restricted KYC vault folder
 */
export async function listUserFolders(accessToken: string): Promise<DriveFolderItem[]> {
  const params = new URLSearchParams({
    q: "mimeType='application/vnd.google-apps.folder' and trashed=false",
    fields: 'files(id,name,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '50',
  });
  const data = await driveFetch<{ files?: DriveFolderItem[] }>(
    `${DRIVE_API}/files?${params.toString()}`,
    accessToken
  );
  return data.files ?? [];
}

/**
 * Creates a dedicated restricted-access KYC folder in Google Drive (never publicly shared)
 */
export async function createRestrictedKycFolder(
  accessToken: string,
  folderName = 'PolicyGuruji_KYC_Vault'
): Promise<DriveFolderItem> {
  return driveFetch<DriveFolderItem>(`${DRIVE_API}/files?fields=id,name,webViewLink`, accessToken, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      description: 'Restricted KYC Documents Vault managed by PolicyGuruji Insurance CRM. Do not share publicly.',
    }),
  });
}

/**
 * Uploads a customer KYC document directly to the designated restricted Google Drive folder.
 * Strictly retains private/restricted permissions (never grants public anyone-with-link access).
 */
export async function uploadKycDocumentToDrive(
  accessToken: string,
  file: File,
  folderId: string,
  customerLabel: string,
  documentType: string
): Promise<{ id: string; name: string; webViewLink: string }> {
  const safeCustomer = customerLabel.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
  const safeType = documentType.replace(/[^a-zA-Z0-9_-]/g, '_');
  const ext = file.name.includes('.') ? file.name.slice(file.name.lastIndexOf('.')) : '';
  const finalName = `${safeCustomer}_${safeType}_${Date.now()}${ext}`;

  const metadata = {
    name: finalName,
    parents: folderId ? [folderId] : undefined,
    description: `PolicyGuruji Confidential KYC Document (${documentType}) for ${customerLabel}. Restricted access only.`,
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', file);

  const res = await fetch(DRIVE_UPLOAD_API, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: form,
  });

  if (res.status === 401) {
    throw new GoogleApiAuthError('Your Google session expired. Please reconnect with Google.', 401);
  }
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.error?.message || `Failed to upload KYC document (${res.status})`);
  }

  return (await res.json()) as { id: string; name: string; webViewLink: string };
}
