#!/usr/bin/env node
// テスト計画書 自動実行ランナー（試作: IT-001〜IT-020）
//
// 使い方:
//   node runner.mjs --dry-run                 実行計画だけ表示
//   node runner.mjs --cases IT-005,IT-015     ケースを絞って実行
//   node runner.mjs --write-sheet             結果をシートへ書き戻す（要サービスアカウント）
//
// 環境変数:
//   BASE_URL        対象サイト（例 https://localhost）
//   ADMIN_USER / ADMIN_PASSWORD  管理者（app-install の既定: foo@example.com / baserCMS1234）
//   DB_KIND         mysql | postgresql | sqlite（既定 mysql）
//   APP_DIR         baserCMS のルート（bin/cake のある場所。コマンド系に必要）
//   INSTALL_CMD     IT-003 用インストールコマンド（未指定なら保留）
//   INSTALL_CMD_PORTCHECK  IT-004 用（待ち受けていないポートを指定した install）
//   VERSION_LABEL   結果に記録するバージョン表記（例 5.4.x@abc1234）
//   SHEET_ID / GOOGLE_SERVICE_ACCOUNT_JSON  シート書き戻し用（任意）
//   GH_TOKEN / GITHUB_REPOSITORY  結果ログIssueへのコメント用（任意、Actions上のみ）
//   INSECURE_TLS=1  自己署名証明書を許容（ローカルDocker用）
//
// 判定できないケースは「保留」。OK にしない。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASES, byId } from './cases.mjs';
import { writeResultsToSheet } from './sheet.mjs';
import { runUiCase } from './ui.mjs';

if (process.env.INSECURE_TLS === '1') process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = {
  baseUrl: (process.env.BASE_URL ?? '').replace(/\/$/, ''),
  user: process.env.ADMIN_USER ?? 'foo@example.com',
  password: process.env.ADMIN_PASSWORD ?? 'baserCMS1234',
  db: process.env.DB_KIND ?? 'mysql',
  appDir: process.env.APP_DIR ?? '',
  version: process.env.VERSION_LABEL ?? '',
};
const API = '/baser/api/admin/baser-core';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const writeSheet = args.includes('--write-sheet');
const casesArg = args.find(a => a.startsWith('--cases='))?.slice(8)
  ?? (args.includes('--cases') ? args[args.indexOf('--cases') + 1] : null);
const selected = casesArg
  ? casesArg.split(',').map(s => s.trim()).filter(Boolean).map(id => {
      if (!byId[id]) throw new Error(`不明なケース: ${id}`);
      return byId[id];
    })
  : CASES;

// ---------- 共通ヘルパー ----------
function runCommand(cmd, cwd) {
  return new Promise(resolve => {
    const child = spawn(cmd, { shell: true, cwd: cwd || undefined });
    let out = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { out += d; });
    child.on('error', e => resolve({ code: -1, out: `${out}\n${e.message}` }));
    child.on('close', code => resolve({ code, out }));
  });
}

async function apiLogin(log) {
  // ログインのペイロード形式は未検証のため email / name の両方を試す
  let lastStatus = '-', lastBody = '';
  for (const body of [
    { email: env.user, password: env.password },
    { name: env.user, password: env.password },
  ]) {
    const res = await fetch(`${env.baseUrl}${API}/users/login.json`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    lastStatus = res.status; lastBody = text.replace(/\s+/g, ' ').slice(0, 200);
    log(`POST users/login.json (${Object.keys(body)[0]}) -> HTTP ${res.status}: ${text.replace(/\s+/g, ' ').slice(0, 200)}`);
    if (res.ok) {
      const json = JSON.parse(text);
      const token = json.access_token ?? json.data?.access_token;
      const refresh = json.refresh_token ?? json.data?.refresh_token;
      if (token) return { token, refresh };
    }
  }
  throw new Error(`APIログインに失敗（最終応答 HTTP ${lastStatus} / 冒頭「${lastBody}」）`);
}

async function apiGet(pathname, token, log) {
  const res = await fetch(`${env.baseUrl}${API}${pathname}`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  const buf = Buffer.from(await res.arrayBuffer());
  log(`GET ${pathname} -> HTTP ${res.status} (${buf.length} bytes, ${res.headers.get('content-type') ?? ''})`);
  return { status: res.status, buf, type: res.headers.get('content-type') ?? '' };
}

const hold = reason => ({ result: '保留', detail: reason });
const ok = detail => ({ result: 'OK', detail });
const ng = detail => ({ result: 'NG', detail });

// ---------- ケース実装 ----------
const impl = {
  'IT-003': async log => {
    if (!process.env.INSTALL_CMD) return hold('INSTALL_CMD 未指定（未インストール環境での実行が前提）');
    const { code, out } = await runCommand(process.env.INSTALL_CMD, env.appDir);
    log(out);
    if (code !== 0) return ng(`install コマンドが終了コード ${code}`);
    const res = await fetch(`${env.baseUrl}/`);
    log(`GET / -> HTTP ${res.status}`);
    return res.ok ? ok('install 成功・公開トップ表示') : ng(`公開トップが HTTP ${res.status}`);
  },
  'IT-004': async log => {
    if (!process.env.INSTALL_CMD_PORTCHECK) return hold('INSTALL_CMD_PORTCHECK 未指定');
    const { code, out } = await runCommand(process.env.INSTALL_CMD_PORTCHECK, env.appDir);
    log(out);
    return code !== 0
      ? ok(`接続できないポートでエラー終了（コード ${code}）`)
      : ng('待ち受けていないポート指定でもインストールが成功してしまった（--port が効いていない疑い）');
  },
  'IT-005': async log => {
    if (!env.appDir && !process.env.CAKE_CMD) return hold('APP_DIR / CAKE_CMD 未指定');
    const cake = process.env.CAKE_CMD ?? 'bin/cake';
    const { code, out } = await runCommand(`${cake} install check`, env.appDir);
    log(out);
    return code === 0 ? ok('install check 終了コード0') : ng(`install check 終了コード ${code}`);
  },
  'IT-012': async log => {
    const { token } = await apiLogin(log);
    const r = await apiGet('/utilities/download_backup.json', token, log);
    const isZip = r.buf.length > 4 && r.buf[0] === 0x50 && r.buf[1] === 0x4b; // PK
    if (r.status === 200 && isZip) return ok('download_backup が zip を返した（復元往復は未判定）');
    return ng(`download_backup が HTTP ${r.status}${r.status === 200 ? ' だが zip でない' : ''}`);
  },
  'IT-014': async log => {
    const { token, refresh } = await apiLogin(log);
    const list = await apiGet('/plugins/index.json', token, log);
    if (list.status !== 200) return ng(`plugins/index.json が HTTP ${list.status}`);
    if (!refresh) return hold('リフレッシュトークンが返らなかった');
    const r = await apiGet(`/users/refresh_token.json?token=${encodeURIComponent(refresh)}`, null, log);
    if (r.status !== 200 || !r.buf.toString().includes('access_token')) {
      return ng(`refresh_token が HTTP ${r.status}`);
    }
    const jwks = await fetch(`${env.baseUrl}/baser/baser-core/.well-known/jwks`);
    log(`GET /.well-known/jwks -> HTTP ${jwks.status}`);
    if (!jwks.ok) return ng(`JWKS が HTTP ${jwks.status}`);
    const text = await jwks.text();
    if (/PRIVATE|private/.test(text)) return ng('JWKS に秘密鍵らしき内容が含まれる');
    return ok('ログイン・一覧・リフレッシュ・JWKS取得まで成功（鍵の作り直しは未判定）');
  },
  'IT-015': async log => {
    const { token } = await apiLogin(log);
    const list = await apiGet('/plugins/index.json', token, log);
    if (list.status !== 200) return ng(`plugins/index.json が HTTP ${list.status}`);
    let json;
    try { json = JSON.parse(list.buf.toString()); } catch { return ng('plugins/index.json がJSONでない'); }
    const items = json.plugins ?? json.data ?? json;
    if (!Array.isArray(items) || !items.length) return ng('プラグイン一覧が空、または想定と違う形');
    log(`プラグイン ${items.length} 件`);
    const firstId = items[0].id ?? items[0].plugin?.id;
    if (firstId != null) {
      const view = await apiGet(`/plugins/view/${firstId}.json`, token, log);
      if (view.status !== 200) return ng(`plugins/view/${firstId}.json が HTTP ${view.status}`);
    }
    return ok('一覧・単一取得まで成功（画面との突き合わせ・一括無効化は未判定）');
  },
  // 画面系は ui.mjs（Playwright）へ委譲。前提環境が無いものは ui.mjs が保留理由を返す
  ...Object.fromEntries(
    ['IT-001', 'IT-002', 'IT-008', 'IT-010', 'IT-011',
     'IT-016', 'IT-017', 'IT-018', 'IT-019', 'IT-020']
      .map(id => [id, (log, ctx) => runUiCase(byId[id], ctx, log)])),
};

// ---------- 実行 ----------
// 結果表をQAリポジトリの結果ログIssueへコメントする。
// GH_TOKEN（workflowの github.token）と GITHUB_REPOSITORY があるときだけ動く。
// 失敗してもテスト結果自体は落とさない（ログに残すだけ）。
const RESULT_LOG_TITLE = 'Test Plan 結果ログ';
async function postResultsToIssue(body) {
  const token = process.env.GH_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!token || !repo) return;
  const api = `https://api.github.com/repos/${repo}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };
  try {
    const list = await fetch(`${api}/issues?state=open&per_page=100`, { headers });
    if (!list.ok) throw new Error(`Issue一覧取得 ${list.status}`);
    const issues = await list.json();
    let issue = issues.find(i => !i.pull_request && i.title === RESULT_LOG_TITLE);
    if (!issue) {
      const created = await fetch(`${api}/issues`, {
        method: 'POST', headers,
        body: JSON.stringify({
          title: RESULT_LOG_TITLE,
          body: 'Test Plan (pilot) のケース別結果を、実行のたびにコメントで残す場所です。',
        }),
      });
      if (!created.ok) throw new Error(`Issue作成 ${created.status}`);
      issue = await created.json();
    }
    const comment = await fetch(`${api}/issues/${issue.number}/comments`, {
      method: 'POST', headers, body: JSON.stringify({ body }),
    });
    if (!comment.ok) throw new Error(`コメント投稿 ${comment.status}`);
    console.log(`結果表をIssue #${issue.number}「${RESULT_LOG_TITLE}」へコメントした`);
  } catch (e) {
    console.log(`結果ログIssueへの投稿は失敗（結果自体には影響なし）: ${e.message}`);
  }
}

async function main() {
  console.log(`対象DB: ${env.db} / BASE_URL: ${env.baseUrl || '(未設定)'} / ケース: ${selected.length}件`);
  const plan = selected.map(c => {
    const inDb = c.dbs.includes(env.db);
    const runnable = inDb && !!impl[c.id];
    return { c, inDb, runnable };
  });
  for (const { c, inDb, runnable } of plan) {
    console.log(`${c.id} [${c.method}/${c.status}] ${c.title} — ` +
      (!inDb ? `対象外（${env.db}）` : runnable ? (c.status === 'stub' ? '保留（理由を返す）' : '実行') : `保留: ${c.note}`));
  }
  if (dryRun) { console.log('--dry-run のためここまで'); return; }

  const date = new Date().toISOString().slice(0, 10);
  const results = [];
  for (const { c, inDb, runnable } of plan) {
    const dir = path.join(here, 'evidence', c.id);
    fs.mkdirSync(dir, { recursive: true });
    const lines = [];
    const log = s => lines.push(String(s));
    let outcome;
    if (!inDb) outcome = { result: '対象外', detail: `${env.db} は対象外` };
    else if (!runnable) outcome = hold(c.note);
    else {
      try { outcome = await impl[c.id](log, { ...env, evidenceDir: dir }); }
      catch (e) { outcome = ng(`実行エラー: ${e.message}`); }
    }
    fs.writeFileSync(path.join(dir, `${env.db}.log`),
      [`${c.id} ${c.title}`, `DB: ${env.db} / 日時: ${new Date().toISOString()}`,
       `結果: ${outcome.result} — ${outcome.detail}`, '', ...lines].join('\n'));
    const sheetExpected = c.sheetResult[env.db];
    const match = sheetExpected === outcome.result ? 'シートと一致'
      : `シート記載「${sheetExpected}」と不一致（要確認）`;
    console.log(`${c.id}: ${outcome.result} — ${outcome.detail}（${match}）`);
    results.push({ id: c.id, db: env.db, result: outcome.result, detail: outcome.detail,
      version: env.version, date, evidence: `evidence/${c.id}`,
      sheetResult: sheetExpected, match: sheetExpected === outcome.result });
  }
  fs.writeFileSync(path.join(here, 'results.json'),
    JSON.stringify({ db: env.db, date, version: env.version, results }, null, 2));
  console.log(`results.json と evidence/ に保存した（${results.length}件）`);
  // 結果表を作る。実行ページのサマリー（ログインした人向け）と、
  // QAリポジトリの結果ログIssueへのコメント（マルが読める場所）の両方に出す。
  // サマリー表は未ログインでは表示されず、artifactも認証が要るため、
  // Issueコメントが無いとマルはケース別内訳を確認できない（2026-12-24に確認）。
  const counts = {};
  for (const r of results) counts[r.result] = (counts[r.result] ?? 0) + 1;
  const esc = t => String(t).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const runUrl = process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY && process.env.GITHUB_RUN_ID
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
    : '';
  const lines = [
    `## Test Plan 結果（${env.db}${env.version ? ' / ' + env.version : ''}）`,
    '',
    Object.entries(counts).map(([k, v]) => `**${k}: ${v}件**`).join(' / '),
    ...(runUrl ? ['', `実行: ${runUrl}`] : []),
    '',
    '| ケース | 結果 | シート記載 | 詳細 |',
    '|---|---|---|---|',
    ...results.map(r => `| ${r.id} | ${r.result} | ${r.sheetResult ?? ''}${r.match ? '' : ' ⚠不一致'} | ${esc(r.detail)} |`),
    '',
  ];
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n'));
  }
  await postResultsToIssue(lines.join('\n'));


  if (writeSheet) {
    const done = await writeResultsToSheet(results.filter(r => r.result !== '対象外'));
    console.log(done ? 'シートへ書き戻した' : 'シート書き戻しはスキップされた');
  }
}

main().catch(e => { console.error(e); process.exit(1); });
