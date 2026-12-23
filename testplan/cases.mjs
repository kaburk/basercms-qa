// テスト計画書「テスト計画_baserCMS 5.4系」結合テスト IT-001〜IT-020 のレジストリ（試作）
//
// シートは台帳・結果表として使い、実行コードはケースIDごとにここへ登録する。
// sheetResult は 2026-12-22 実施分（シート記載値）の写しで、自動実行結果との突き合わせ用。
// 自動実行の結果が sheetResult と食い違ったら、どちらが正しいか人が確認する。
//
// method: 'command' | 'api' | 'ui' | 'manual'
// status: 'implemented'（判定まで実装） | 'partial'（一部のみ判定、残りは保留理由に明記）
//         | 'stub'（未実装。結果は必ず「保留」になり、OKにはならない）
// precondition: 'uninstalled' | 'installed' | 'installed-with-data' | 'previous-version' | 'backup-file' | 'plugin-sample'
// dbs: 自動実行の対象DB。シートで「対象外」のDBは含めない。

export const CASES = [
  { id: 'IT-001', category: 'インストール', plugin: 'bc-installer', title: 'インストーラ（Step1〜5）',
    method: 'ui', status: 'stub', precondition: 'uninstalled', dbs: ['mysql', 'postgresql', 'sqlite'],
    sheetResult: { mysql: 'NG', postgresql: 'NG', sqlite: 'NG' },
    note: 'インストーラ通しは未インストール環境の用意と画面遷移の実装が要る。試作では保留。' },
  { id: 'IT-002', category: 'インストール', plugin: 'bc-installer', title: 'インストーラ（Step3）',
    method: 'ui', status: 'stub', precondition: 'uninstalled', dbs: ['mysql', 'postgresql'],
    sheetResult: { mysql: 'OK', postgresql: 'OK', sqlite: '対象外' },
    note: '未インストール環境が前提。試作では保留。' },
  { id: 'IT-003', category: 'インストール', plugin: 'bc-installer', title: 'bin/cake install',
    method: 'command', status: 'partial', precondition: 'uninstalled', dbs: ['mysql', 'postgresql', 'sqlite'],
    sheetResult: { mysql: 'OK', postgresql: 'OK', sqlite: 'OK' },
    note: 'INSTALL_CMD 環境変数でインストールコマンドを渡したときだけ実行し、終了コードと公開トップのHTTP応答で判定。未指定なら保留。' },
  { id: 'IT-004', category: 'インストール', plugin: 'bc-installer', title: 'bin/cake install --port',
    method: 'command', status: 'partial', precondition: 'uninstalled', dbs: ['mysql', 'postgresql'],
    sheetResult: { mysql: 'NG', postgresql: 'NG', sqlite: '対象外' },
    note: 'INSTALL_CMD_PORTCHECK（待ち受けていないポートを指定した install コマンド）を渡したとき、非ゼロ終了で止まることを判定。既定ポートで成功してしまったらNG（DF-003の回帰検出）。' },
  { id: 'IT-005', category: 'インストール', plugin: 'bc-installer', title: 'bin/cake install check',
    method: 'command', status: 'implemented', precondition: 'uninstalled', dbs: ['mysql'],
    sheetResult: { mysql: 'OK', postgresql: '対象外', sqlite: '対象外' },
    note: 'APP_DIR で bin/cake install check を実行し、終了コード0で判定。' },
  { id: 'IT-006', category: 'コマンド', plugin: 'baser-core', title: 'bin/cake setup install',
    method: 'command', status: 'stub', precondition: 'uninstalled', dbs: ['mysql', 'postgresql', 'sqlite'],
    sheetResult: { mysql: 'OK', postgresql: 'OK', sqlite: 'OK' },
    note: '破壊的（config/install.php や db/sqlite を消す）ため、使い捨て環境の用意ができるまで保留。' },
  { id: 'IT-007', category: 'アップデート', plugin: 'baser-core', title: 'bin/cake update',
    method: 'command', status: 'stub', precondition: 'previous-version', dbs: ['mysql', 'postgresql', 'sqlite'],
    sheetResult: { mysql: 'NG', postgresql: 'NG', sqlite: 'NG' },
    note: '前の版のサイト＋試しデータの用意が前提。試作では保留。' },
  { id: 'IT-008', category: 'アップデート', plugin: 'baser-core', title: 'コアのアップデート（管理画面）',
    method: 'ui', status: 'stub', precondition: 'previous-version', dbs: ['mysql', 'postgresql', 'sqlite'],
    sheetResult: { mysql: '対象外', postgresql: '対象外', sqlite: '対象外' },
    note: '版タグの周だけ実施・外部通信あり。自動実行対象外として保留。' },
  { id: 'IT-009', category: 'アップデート', plugin: 'baser-core', title: '新しい版の通知',
    method: 'api', status: 'stub', precondition: 'previous-version', dbs: ['mysql', 'postgresql', 'sqlite'],
    sheetResult: { mysql: '対象外', postgresql: '対象外', sqlite: '対象外' },
    note: '版タグの周だけ実施・外部通信あり。自動実行対象外として保留。' },
  { id: 'IT-010', category: 'アップデート', plugin: 'baser-core', title: 'プラグインアップデート',
    method: 'ui', status: 'stub', precondition: 'plugin-sample', dbs: ['mysql', 'postgresql', 'sqlite'],
    sheetResult: { mysql: 'OK', postgresql: 'OK', sqlite: 'OK' },
    note: 'VERSION.txt の書き換えと画面操作が要る。試作では保留。' },
  { id: 'IT-011', category: 'バックアップ', plugin: 'baser-core', title: 'データメンテナンス',
    method: 'ui', status: 'stub', precondition: 'installed-with-data', dbs: ['mysql', 'postgresql', 'sqlite'],
    sheetResult: { mysql: 'OK', postgresql: 'OK', sqlite: 'OK' },
    note: '記事の削除・復元を伴う。試しデータの用意と画面操作の実装が要るため保留。' },
  { id: 'IT-012', category: 'バックアップ', plugin: 'baser-core', title: 'ユーティリティAPI',
    method: 'api', status: 'partial', precondition: 'installed-with-data', dbs: ['mysql', 'postgresql', 'sqlite'],
    sheetResult: { mysql: 'NG', postgresql: 'NG', sqlite: 'NG' },
    note: 'ログイン→download_backup が zip を返すところまで判定（シート実施時は500でNG）。記事削除→restore_db の往復は未実装で、そこは判定に含めない。' },
  { id: 'IT-013', category: 'コマンド', plugin: 'baser-core', title: 'bin/cake bc_utility restore_db',
    method: 'command', status: 'stub', precondition: 'backup-file', dbs: ['mysql', 'postgresql', 'sqlite'],
    sheetResult: { mysql: 'OK', postgresql: 'OK', sqlite: 'OK' },
    note: 'バックアップファイルと記事削除が前提。試作では保留。' },
  { id: 'IT-014', category: 'コマンド', plugin: 'baser-core', title: 'bin/cake create jwt',
    method: 'api', status: 'partial', precondition: 'installed', dbs: ['mysql', 'postgresql', 'sqlite'],
    sheetResult: { mysql: 'OK', postgresql: 'OK', sqlite: 'OK' },
    note: '鍵の作り直し（create jwt）は破壊的なので実行せず、ログイン→トークン→plugins/index→リフレッシュ→JWKS取得までを判定。' },
  { id: 'IT-015', category: '管理画面とAPI', plugin: 'baser-core', title: 'プラグイン一覧',
    method: 'api', status: 'partial', precondition: 'installed', dbs: ['mysql', 'postgresql', 'sqlite'],
    sheetResult: { mysql: 'NG', postgresql: 'NG', sqlite: 'NG' },
    note: 'plugins/index.json と view/{id}.json の取得と形の確認まで判定。画面との突き合わせ・一括無効化は未実装。' },
  ...['BcBlog|bc-blog', 'BcMail|bc-mail', 'BcCustomContent|bc-custom-content',
      'BcBurgerEditor|bc-burger-editor', 'BcMcp|bc-mcp'].map((s, i) => {
    const [name, plugin] = s.split('|');
    return { id: `IT-${String(16 + i).padStart(3, '0')}`, category: '有効化と無効化', plugin,
      title: `プラグイン一覧（${name}の無効化・有効化）`,
      method: 'ui', status: 'stub', precondition: 'installed-with-data', dbs: ['mysql'],
      sheetResult: { mysql: 'OK', postgresql: '対象外', sqlite: '対象外' },
      note: '無効化・有効化の画面操作とデータ確認が要る。試作では保留（HTTP到達確認だけではOKにしない）。' };
  }),
];

export const byId = Object.fromEntries(CASES.map(c => [c.id, c]));
