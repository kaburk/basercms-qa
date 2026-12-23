// Google Sheets 読み書き（サービスアカウントJWT認証、外部依存なし）
//
// 認証情報は環境変数 GOOGLE_SERVICE_ACCOUNT_JSON（サービスアカウント鍵JSONの文字列）。
// 無ければ読み書きをスキップして警告を返す（例外で落とさない）。
//
// シート「結合テスト」の列（1行目ヘッダ）:
//   A ケースNo / K テスト結果 MySQL / L PostgreSQL / M SQLite /
//   O baserCMSのバージョン / P 実施日 / R 証跡
import crypto from 'node:crypto';

const SHEET_TAB = '結合テスト';
const DB_COLUMN = { mysql: 'K', postgresql: 'L', sqlite: 'M' };

function b64url(buf) {
  return Buffer.from(buf).toString('base64url');
}

async function getAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/spreadsheets',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now, exp: now + 3600,
  }));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  const jwt = `${header}.${claim}.${signer.sign(sa.private_key, 'base64url')}`;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt,
    }),
  });
  if (!res.ok) throw new Error(`token取得失敗: HTTP ${res.status} ${await res.text()}`);
  return (await res.json()).access_token;
}

function loadServiceAccount() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  const sa = JSON.parse(raw);
  if (!sa.client_email || !sa.private_key) throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON に client_email / private_key が無い');
  return sa;
}

// シートからケース一覧を読む。認証情報や SHEET_ID が無ければ null。
export async function readCasesFromSheet() {
  const sheetId = process.env.SHEET_ID;
  const sa = loadServiceAccount();
  if (!sheetId || !sa) {
    console.warn('[sheet] SHEET_ID / GOOGLE_SERVICE_ACCOUNT_JSON が無いためシート読み込みをスキップ');
    return null;
  }
  const token = await getAccessToken(sa);
  const range = encodeURIComponent(`${SHEET_TAB}!A1:S1000`);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}`,
    { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`シート読み込み失敗: HTTP ${res.status} ${await res.text()}`);
  const values = (await res.json()).values ?? [];
  const [header, ...rows] = values;
  return rows.filter(r => r[0]).map((r, i) => ({
    row: i + 2, // シート上の行番号（書き戻し用）
    id: r[0], category: r[2], plugin: r[3], title: r[4],
    result: { mysql: r[10] ?? '', postgresql: r[11] ?? '', sqlite: r[12] ?? '' },
  }));
}

// 結果を書き戻す。results: [{id, db, result, version, date, evidence}]
// 認証情報が無ければスキップして false を返す。
// 注意: 既存の手動実施結果を上書きするので、呼び出し側で --write-sheet を明示したときだけ呼ぶこと。
export async function writeResultsToSheet(results) {
  const sheetId = process.env.SHEET_ID;
  const sa = loadServiceAccount();
  if (!sheetId || !sa) {
    console.warn('[sheet] 認証情報が無いため書き戻しをスキップ（results.json には保存済み）');
    return false;
  }
  const cases = await readCasesFromSheet();
  const rowById = Object.fromEntries(cases.map(c => [c.id, c.row]));
  const data = [];
  for (const r of results) {
    const row = rowById[r.id];
    if (!row) { console.warn(`[sheet] ${r.id} がシートに無いためスキップ`); continue; }
    data.push({ range: `${SHEET_TAB}!${DB_COLUMN[r.db]}${row}`, values: [[r.result]] });
    if (r.version) data.push({ range: `${SHEET_TAB}!O${row}`, values: [[r.version]] });
    if (r.date) data.push({ range: `${SHEET_TAB}!P${row}`, values: [[r.date]] });
    if (r.evidence) data.push({ range: `${SHEET_TAB}!R${row}`, values: [[r.evidence]] });
  }
  if (!data.length) return false;
  const token = await getAccessToken(sa);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchUpdate`,
    { method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ valueInputOption: 'RAW', data }) });
  if (!res.ok) throw new Error(`シート書き戻し失敗: HTTP ${res.status} ${await res.text()}`);
  return true;
}
