// 画面系（ui）ケースの Playwright 実装（IT-001,002,008,010,011,016〜020）
//
// playwright ライブラリ（@playwright/test ではない）を動的 import する。
// 未インストール環境では例外にせず「保留」理由を返す。
// workflow 側で `npm i --no-save playwright@1.66.1` +
// `npx playwright install --with-deps chromium` 済みが前提
// （バージョンは上流 tests/e2e/package.json の @playwright/test に合わせた）。
//
// セレクタ根拠（上流クローンで確認、実環境未検証）:
// - ログイン: tests/e2e/support/auth.setup.ts
//   /baser/admin/baser-core/users/login、input[name=email/password]、Enter送信
// - プラグイン一覧: plugins/bc-admin-third/templates/Admin/Plugins/index.php
//   および element/Plugins/index_row.php
//   - 行は <tr>、名前セルは「BcBlog（タイトル）」形式
//   - 無効状態は tr.disablerow（status が偽のとき class 付与）
//   - 無効化は title="無効" の postLink（confirm ダイアログ付き、detach アクション）
//   - 有効化は title="インストール" リンク → install 画面
// - install 画面: templates/Admin/Plugins/install.php の submit#BtnSave
// - データメンテナンス: templates/Admin/Utilities/maintenance.php
//   見出し「データメンテナンス」「データのバックアップ」「データの復元」、
//   #BtnDownload / #BtnUpload
import fs from 'node:fs';
import path from 'node:path';

const hold = reason => ({ result: '保留', detail: reason });
const ok = detail => ({ result: 'OK', detail });
const ng = detail => ({ result: 'NG', detail });

// cases.mjs の plugin スラッグ → 一覧の名前セル表記
const PLUGIN_NAMES = {
  'bc-blog': 'BcBlog',
  'bc-mail': 'BcMail',
  'bc-custom-content': 'BcCustomContent',
  'bc-burger-editor': 'BcBurgerEditor',
  'bc-mcp': 'BcMcp',
};

// 前提環境が現 workflow に無いケース。無理にOKにせず、具体的な保留理由を返す。
// 将来の手順メモは README「画面系ケースの将来拡張」参照。
const HOLD_REASONS = {
  'IT-001': '未インストール環境（空DB＋未設定状態）が現workflowに無いため保留。専用ジョブでインストーラ Step1〜5 を通す実装が要る',
  'IT-002': '未インストール環境が現workflowに無いため保留。Step3（DB設定）まで進めた状態の専用ジョブが要る',
  'IT-008': '旧バージョンのサイト＋アップデート配布物が前提で、現workflow（最新5.4.xを新規インストール）では再現できないため保留',
  'IT-010': 'アップデート対象プラグインのサンプル（VERSION.txt書き換え等）が前提で、現workflowに用意が無いため保留',
};

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    return null;
  }
}

async function login(page, ctx, log) {
  const diag = [];
  page.on('console', m => { if (m.type() === 'error') diag.push(`console: ${m.text().slice(0, 150)}`); });
  page.on('pageerror', e => diag.push(`pageerror: ${String(e).slice(0, 150)}`));
  page.on('requestfailed', r => diag.push(`reqfail: ${r.url().slice(0, 100)} ${r.failure()?.errorText || ''}`));
  const res = await page.goto(`${ctx.baseUrl}/baser/admin/baser-core/users/login`,
    { waitUntil: 'domcontentloaded' }).catch(e => { throw new Error(`ログイン画面へ到達できない: ${e.message}`); });
  log(`ログイン画面: HTTP ${res?.status()} ${page.url()}`);
  try {
    await page.locator('input[name="email"]').fill(ctx.user, { timeout: 15000 });
  } catch (e) {
    const title = await page.title().catch(() => '');
    const body = await page.locator('body').innerText().catch(() => '');
    const html = await page.content().catch(() => '');
    let probe = '';
    for (const p of ['/', '/baser/admin/baser-core/users/login']) {
      try {
        const r = await page.request.get(`${ctx.baseUrl}${p}`);
        const t = await r.text();
        probe += ` [${p} HTTP ${r.status()} ${t.length}bytes ct=${r.headers()['content-type'] || ''} 冒頭「${t.replace(/\s+/g, ' ').slice(0, 120)}」]`;
      } catch (e2) { probe += ` [${p} 取得失敗 ${e2.message.slice(0, 80)}]`; }
    }
    await shot(page, ctx, 'login-failed', log);
    throw new Error(`email入力欄が無い（HTTP ${res?.status()} / URL ${page.url()} / title「${title}」/ 本文冒頭「${body.replace(/\s+/g, ' ').slice(0, 200)}」/ 生HTML ${html.length}bytes「${html.replace(/\s+/g, ' ').slice(0, 150)}」/ ブラウザ診断「${diag.slice(0, 5).join(' ; ') || 'なし'}」/ 直接取得${probe}）`);
  }
  await page.locator('input[name="password"]').fill(ctx.password);
  await page.locator('input[name="password"]').press('Enter');
  await page.waitForURL(url => !url.pathname.endsWith('/users/login'),
    { timeout: 30000 });
  log(`ログイン成功: ${page.url()}`);
}

async function shot(page, ctx, name, log) {
  if (!ctx.evidenceDir) return;
  fs.mkdirSync(ctx.evidenceDir, { recursive: true });
  const file = path.join(ctx.evidenceDir, `${name}.png`);
  try {
    await page.screenshot({ path: file, fullPage: true });
    log(`スクリーンショット: ${name}.png`);
  } catch (e) {
    log(`スクリーンショット失敗 (${name}): ${e.message}`);
  }
}

function pluginRow(page, name) {
  // 名前セルは「BcBlog」または「BcBlog（タイトル）」。説明文への誤マッチを避ける
  return page.locator('tr').filter({
    has: page.locator(`td:text-matches("^${name}(（|$)")`),
  }).first();
}

async function gotoPluginList(page, ctx) {
  await page.goto(`${ctx.baseUrl}/baser/admin/baser-core/plugins`,
    { waitUntil: 'domcontentloaded' });
}

async function isDisabled(row) {
  const cls = (await row.getAttribute('class')) ?? '';
  return cls.split(/\s+/).includes('disablerow');
}

async function disablePlugin(page, ctx, name, log) {
  await gotoPluginList(page, ctx);
  const row = pluginRow(page, name);
  if (await row.count() === 0) throw new Error(`プラグイン一覧に ${name} の行が無い`);
  if (await isDisabled(row)) { log(`${name} は既に無効状態`); return; }
  // postLink の confirm ダイアログを承諾する
  page.once('dialog', d => { log(`confirm: ${d.message().split('\n')[0]}`); d.accept(); });
  await row.locator('a[title="無効"]').click();
  await page.waitForLoadState('domcontentloaded');
  await gotoPluginList(page, ctx);
  const after = pluginRow(page, name);
  if (await after.count() === 0) throw new Error(`無効化後、一覧に ${name} の行が無い`);
  if (!await isDisabled(after)) throw new Error(`無効化後も ${name} の行が disablerow になっていない`);
  log(`${name} 無効化を確認（tr.disablerow）`);
}

async function enablePlugin(page, ctx, name, log) {
  await gotoPluginList(page, ctx);
  const row = pluginRow(page, name);
  if (await row.count() === 0) throw new Error(`プラグイン一覧に ${name} の行が無い`);
  if (!await isDisabled(row)) { log(`${name} は既に有効状態`); return; }
  await row.locator('a[title="インストール"]').click();
  await page.waitForLoadState('domcontentloaded');
  const save = page.locator('#BtnSave');
  await save.waitFor({ state: 'visible', timeout: 30000 });
  await save.click();
  await page.waitForLoadState('domcontentloaded');
  await gotoPluginList(page, ctx);
  const after = pluginRow(page, name);
  if (await after.count() === 0) throw new Error(`有効化後、一覧に ${name} の行が無い`);
  if (await isDisabled(after)) throw new Error(`有効化後も ${name} の行が disablerow のまま`);
  if (await after.locator('a[title="無効"]').count() === 0) {
    throw new Error(`有効化後、${name} の行に title="無効" リンクが無い`);
  }
  log(`${name} 有効化を確認（disablerow解除＋無効リンク表示）`);
}

async function pluginToggleCase(c, page, ctx, log) {
  const name = PLUGIN_NAMES[c.plugin];
  if (!name) return hold(`プラグイン名の対応表に ${c.plugin} が無い`);
  await login(page, ctx, log);
  await gotoPluginList(page, ctx);
  const row = pluginRow(page, name);
  if (await row.count() === 0) return ng(`プラグイン一覧に ${name} の行が無い`);
  await shot(page, ctx, '01-list-before', log);
  const initiallyDisabled = await isDisabled(row);
  log(`${name} 初期状態: ${initiallyDisabled ? '無効' : '有効'}`);
  let outcome;
  try {
    // 初期状態によらず「無効化→有効化」の往復を判定する
    if (initiallyDisabled) await enablePlugin(page, ctx, name, log);
    await disablePlugin(page, ctx, name, log);
    await shot(page, ctx, '02-disabled', log);
    await enablePlugin(page, ctx, name, log);
    await shot(page, ctx, '03-enabled', log);
    outcome = ok(`${name} の無効化（disablerow確認）→有効化（install画面#BtnSave、disablerow解除確認）が成功。データ内容の確認は未判定`);
  } catch (e) {
    await shot(page, ctx, 'error', log);
    outcome = ng(`${name} 無効化・有効化の途中で失敗: ${e.message}`);
  } finally {
    // 後続ケースに影響しないよう、可能な限り有効状態へ戻す
    try {
      await enablePlugin(page, ctx, name, log);
    } catch (e) {
      log(`警告: ${name} を有効状態へ戻せなかった: ${e.message}`);
      if (outcome?.result === 'OK') {
        outcome = ng(`${name} の往復は成功したが、後始末の有効化確認に失敗: ${e.message}`);
      }
    }
  }
  return outcome;
}

async function maintenanceCase(page, ctx, log) {
  await login(page, ctx, log);
  const res = await page.goto(
    `${ctx.baseUrl}/baser/admin/baser-core/utilities/maintenance`,
    { waitUntil: 'domcontentloaded' });
  log(`GET utilities/maintenance -> HTTP ${res?.status()}`);
  if (!res?.ok()) return ng(`データメンテナンス画面が HTTP ${res?.status()}`);
  await shot(page, ctx, '01-maintenance', log);
  const checks = [
    ['見出し「データメンテナンス」', page.getByText('データメンテナンス').first()],
    ['「データのバックアップ」', page.getByText('データのバックアップ').first()],
    ['「データの復元」', page.getByText('データの復元').first()],
    ['#BtnDownload', page.locator('#BtnDownload')],
    ['#BtnUpload', page.locator('#BtnUpload')],
  ];
  const missing = [];
  for (const [label, loc] of checks) {
    const found = await loc.count() > 0;
    log(`${label}: ${found ? 'あり' : 'なし'}`);
    if (!found) missing.push(label);
  }
  if (missing.length) return ng(`主要要素が見つからない: ${missing.join(', ')}`);
  return ok('データメンテナンス画面が開き、バックアップ／復元の主要要素を確認（記事削除・復元の往復は未判定）');
}

// runner から呼ばれる入口。ctx: { baseUrl, user, password, evidenceDir }
export async function runUiCase(c, ctx, log) {
  if (HOLD_REASONS[c.id]) return hold(HOLD_REASONS[c.id]);
  if (!ctx.baseUrl) return hold('BASE_URL 未設定');
  const pw = await loadPlaywright();
  if (!pw) {
    return hold('playwright が未インストール（workflowで npm i playwright + install chromium が必要）');
  }
  const browser = await pw.chromium.launch();
  try {
    const context = await browser.newContext({
      ignoreHTTPSErrors: process.env.INSECURE_TLS === '1',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    if (c.id === 'IT-011') return await maintenanceCase(page, ctx, log);
    if (PLUGIN_NAMES[c.plugin]) return await pluginToggleCase(c, page, ctx, log);
    return hold(`${c.id} の画面操作は未実装`);
  } finally {
    await browser.close().catch(() => {});
  }
}
