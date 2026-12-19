import { GoogleApiAuthError } from './googleDrive';

const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';

export interface SheetTabInfo {
  sheetId: number;
  title: string;
  rowCount: number;
  columnCount: number;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  sheets: SheetTabInfo[];
}

export interface SheetReadResult {
  headers: string[];
  formulaColumns: string[];
  rows: Array<{
    rowNumber: number; // 1-based sheet row number
    values: Record<string, string>;
  }>;
}

/**
 * Helper with automatic retry on transient 429 / 5xx Google API errors
 */
async function sheetsFetch<T>(
  url: string,
  accessToken: string,
  init?: RequestInit,
  retries = 3
): Promise<T> {
  let attempt = 0;
  while (true) {
    const res = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });

    if (res.status === 401) {
      throw new GoogleApiAuthError('Google session expired. Please sign in again to sync live sheets.', 401);
    }

    if (res.ok) {
      return (await res.json()) as T;
    }

    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      attempt += 1;
      const retryAfterSec = Number(res.headers.get('Retry-After') || '0');
      const jitter = Math.floor(Math.random() * 350);
      const waitMs =
        retryAfterSec > 0
          ? Math.min(retryAfterSec * 1000, 10000)
          : 1200 * attempt * attempt + jitter;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      continue;
    }

    const errBody = await res.json().catch(() => ({}));
    const msg = errBody?.error?.message || `Google Sheets API error (${res.status})`;
    throw new Error(msg);
  }
}

export function columnIndexToLetter(index: number): string {
  let letter = '';
  let n = index;
  while (n >= 0) {
    letter = String.fromCharCode((n % 26) + 65) + letter;
    n = Math.floor(n / 26) - 1;
  }
  return letter;
}

function escapeSheetName(sheetName: string): string {
  const escaped = sheetName.replace(/'/g, "''");
  return `'${escaped}'`;
}

/**
 * Fetches spreadsheet title and exact tab names (never hardcodes "Sheet1")
 */
export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const url = `${SHEETS_API}/${encodeURIComponent(
    spreadsheetId
  )}?fields=spreadsheetId,properties.title,sheets.properties(sheetId,title,gridProperties)`;
  const data = await sheetsFetch<{
    spreadsheetId: string;
    properties?: { title?: string };
    sheets?: Array<{
      properties: {
        sheetId: number;
        title: string;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
  }>(url, accessToken);

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Untitled Spreadsheet',
    sheets: (data.sheets ?? []).map((s) => ({
      sheetId: s.properties.sheetId,
      title: s.properties.title,
      rowCount: s.properties.gridProperties?.rowCount ?? 0,
      columnCount: s.properties.gridProperties?.columnCount ?? 0,
    })),
  };
}

/**
 * Reads exact headers, detects formula columns (so CRM never overwrites formulas like DAYS),
 * and returns formatted cell values keyed by exact Google Sheet header strings.
 */
export async function readWorksheetData(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  headerRowIndex = 1,
  options?: { skipFormulaScan?: boolean; knownFormulaColumns?: string[] }
): Promise<SheetReadResult> {
  const range = `${escapeSheetName(sheetName)}!A${headerRowIndex}:AZ`;

  const formattedPromise = sheetsFetch<{ values?: string[][] }>(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      range
    )}?valueRenderOption=FORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING`,
    accessToken
  );

  const formulaPromise = options?.skipFormulaScan
    ? Promise.resolve(null)
    : // Sample first 12 data rows with FORMULA render option to detect formula columns automatically
      sheetsFetch<{ values?: string[][] }>(
        `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
          `${escapeSheetName(sheetName)}!A${headerRowIndex + 1}:AZ${headerRowIndex + 12}`
        )}?valueRenderOption=FORMULA`,
        accessToken
      ).catch(() => ({ values: [] }));

  const [formattedData, formulaSampleData] = await Promise.all([
    formattedPromise,
    formulaPromise,
  ]);

  const rawRows = formattedData.values ?? [];
  if (rawRows.length === 0) {
    return {
      headers: [],
      formulaColumns: options?.knownFormulaColumns ?? [],
      rows: [],
    };
  }

  // Preserve exact header strings as they exist in Google Sheets (trimmed only for empty detection, exact key preserved!)
  const headers = rawRows[0].map((h) => String(h ?? ''));
  const formulaColsSet = new Set<string>(options?.skipFormulaScan ? options?.knownFormulaColumns ?? [] : []);

  if (formulaSampleData?.values) {
    for (const sampleRow of formulaSampleData.values) {
      sampleRow.forEach((cell, idx) => {
        if (typeof cell === 'string' && cell.trim().startsWith('=') && headers[idx]) {
          formulaColsSet.add(headers[idx]);
        }
      });
    }
  }

  const rows: SheetReadResult['rows'] = [];
  for (let i = 1; i < rawRows.length; i++) {
    const rowArr = rawRows[i];
    // Skip completely empty rows
    const hasAnyValue = rowArr.some((c) => c !== undefined && c !== null && String(c).trim() !== '');
    if (!hasAnyValue) continue;

    const record: Record<string, string> = {};
    headers.forEach((header, colIdx) => {
      if (!header) return;
      record[header] = rowArr[colIdx] !== undefined && rowArr[colIdx] !== null ? String(rowArr[colIdx]) : '';
    });

    rows.push({
      rowNumber: headerRowIndex + i,
      values: record,
    });
  }

  return {
    headers: headers.filter((h) => h.trim() !== ''),
    formulaColumns: Array.from(formulaColsSet),
    rows,
  };
}

/**
 * Safely updates ONLY modified, non-formula cells in an existing Google Sheet row.
 * Uses values:batchUpdate on exact individual cell coordinates so formulas (e.g. DAYS),
 * hyperlinks, formatting, and untouched columns remain 100% intact.
 */
export async function updateWorksheetRowCells(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  rowNumber: number,
  allSheetHeaders: string[],
  updatesByExactHeader: Record<string, string>,
  protectedFormulaHeaders: string[] = []
): Promise<{ updatedCells: number }> {
  const protectedSet = new Set(protectedFormulaHeaders.map((h) => h.toLowerCase()));
  const data: Array<{ range: string; values: string[][] }> = [];

  for (const [header, newValue] of Object.entries(updatesByExactHeader)) {
    if (protectedSet.has(header.toLowerCase())) continue;
    const colIndex = allSheetHeaders.findIndex((h) => h === header);
    if (colIndex === -1) continue;
    const colLetter = columnIndexToLetter(colIndex);
    data.push({
      range: `${escapeSheetName(sheetName)}!${colLetter}${rowNumber}`,
      values: [[newValue]],
    });
  }

  if (data.length === 0) {
    return { updatedCells: 0 };
  }

  const url = `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`;
  const res = await sheetsFetch<{ totalUpdatedCells?: number }>(url, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data,
    }),
  });

  return { updatedCells: res.totalUpdatedCells ?? data.length };
}

/**
 * Appends a new record to the bottom of the worksheet strictly following the existing
 * column order and skipping formula columns so spreadsheet formulas are never broken.
 */
export async function appendWorksheetRow(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  allSheetHeaders: string[],
  valuesByExactHeader: Record<string, string>,
  protectedFormulaHeaders: string[] = []
): Promise<{ updatedRange: string }> {
  const protectedSet = new Set(protectedFormulaHeaders.map((h) => h.toLowerCase()));
  const orderedRow = allSheetHeaders.map((header) => {
    if (protectedSet.has(header.toLowerCase())) return '';
    return valuesByExactHeader[header] ?? '';
  });

  const range = `${escapeSheetName(sheetName)}!A1`;
  const url = `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
    range
  )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const res = await sheetsFetch<{ updates?: { updatedRange?: string } }>(url, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      values: [orderedRow],
    }),
  });

  return { updatedRange: res.updates?.updatedRange || '' };
}

/**
 * Creates a brand new managed Google Spreadsheet in the user's Google Drive with
 * a frozen, styled header row (used for auto-creating the Lead Management Google Sheet).
 */
export async function createManagedSpreadsheet(
  accessToken: string,
  title: string,
  sheetTabName: string,
  headers: string[]
): Promise<{
  spreadsheetId: string;
  spreadsheetName: string;
  sheetName: string;
  spreadsheetUrl: string;
  headers: string[];
}> {
  const createRes = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>(SHEETS_API, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title },
      sheets: [
        {
          properties: {
            title: sheetTabName,
            gridProperties: {
              frozenRowCount: 1,
              columnCount: Math.max(headers.length + 2, 16),
              rowCount: 1000,
            },
          },
          data: [
            {
              startRow: 0,
              startColumn: 0,
              rowData: [
                {
                  values: headers.map((h) => ({
                    userEnteredValue: { stringValue: h },
                    userEnteredFormat: {
                      backgroundColor: { red: 0.024, green: 0.306, blue: 0.231 },
                      textFormat: {
                        foregroundColor: { red: 1, green: 1, blue: 1 },
                        bold: true,
                        fontSize: 10,
                      },
                    },
                  })),
                },
              ],
            },
          ],
        },
      ],
    }),
  });

  return {
    spreadsheetId: createRes.spreadsheetId,
    spreadsheetName: createRes.properties?.title || title,
    sheetName: createRes.sheets?.[0]?.properties?.title || sheetTabName,
    spreadsheetUrl:
      createRes.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${createRes.spreadsheetId}/edit`,
    headers,
  };
}

