import { google, sheets_v4 } from 'googleapis';
import path from 'path';
import { env } from '@/common/utils/envConfig';

// ── Sheet ID map (20 spreadsheets) ──
export const SHEET_IDS: Record<string, string> = {
  // Master list & expense ledger
  List:     '1fVvvpxQSILog67shLPJr2zFR1kHQPEb8pTokk_yj2j0',
  Expenses: '1CO1IfX_VbPyYCQky-MsdJUQE3mDNA6RWn7biGtIBQis',

  // 18 site sheets
  A:        '1BoUS_1WZKdrsqa7-fnQKmr7f842I4cHt2LL3JzMp9LI',
  B:        '1oc3Bl29X3QJvZpgkom58mrJSO5IR-_hsE9vkXaOdtzk',
  C:        '176zyi8FMpxQvNEt5EgfARTQPSe15n2DIiAUMuoZiJZE',
  D:        '1H1XGDrVMcftQUraVb1-j2Q06Vt4rDsc4rXtw_Sahlmc',
  E:        '1OwzaxL7pBz8EABe2PT34na-a0k5HO0ri7PyelstGnvQ',
  F:        '1d3uOXSOaBFxeuhs99VoBhyGUX34aijqiaH6XaMIajsw',
  G:        '1b5EwiXTLeRHIN9ys9V26XoZaaBZbwkc5Bu2-hiKKIcU',
  H:        '1cOeDEf1tzJyfSErsYaw46NVX1k1Ib1UZF9RJTAC-qIk',
  J:        '1e1AHRnd5ugDcWwYU1DoOZ9eCXjhhFN1cTjghF3ZbBf4',
  K:        '1xTchnUdLAfc8P85LMyNVAm5W86ZIEJPX4Q7LZe7vbNA',
  L:        '1SM6V1NG8AnQCSzFCZeyBLbJ3o_cLnFsqBEJVs_me5ns',
  M:        '1FK-l73LZFcX8qdNyveHyzVmbbRCbMLGTY-84AJOgJSg',
  N:        '1of768PJRnuzkzQN8Ss1svDhHYETthp7hymx-W8vGYTA',
  P:        '1vNA_CD_MUK2ccyya-zWnns7aIVsy4Th34nAsVQigFs0',
  Q:        '1CDUFEUmoJVExFEmpawzPPPPGUyG9CLy3XJjEKKBbrEc',
  MB:       '14j9XDZecC-822FiAqquKBKp5NUkgK91wENvww4_0DFs',
  RS:       '1pcYF0Q1kNOoth8e2soXZw66ykXLG25UmvTgSHWJ1uKI',
  Hingazia: '1Ije8MSkdw7vvMvZcGwMc0JZCob5rFprK8DMP0hal1vE',
};

// All valid plot codes (the 18 site codes)
export const SITE_CODES = Object.keys(SHEET_IDS).filter(k => k !== 'List' && k !== 'Expenses');

// ── Google Sheets API client ──
let sheetsClient: sheets_v4.Sheets | null = null;

export async function getSheetsClient(): Promise<sheets_v4.Sheets> {
  if (sheetsClient) return sheetsClient;

  const keyFilePath = path.resolve(env.SERVICE_ACCOUNT_PATH);
  const auth = new google.auth.GoogleAuth({
    keyFile: keyFilePath,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });

  sheetsClient = google.sheets({ version: 'v4', auth });
  return sheetsClient;
}

// Helper: get the spreadsheet ID for a given plot code
export function getSheetId(plotCode: string): string | undefined {
  return SHEET_IDS[plotCode];
}
