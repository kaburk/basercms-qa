# テスト計画書 自動実行（試作）

Google Sheets「テスト計画_baserCMS 5.4系」の結合テストを、ケースIDごとに
用意した実行コードで自動実行し、結果をシートへ書き戻す仕組みの試作。
対象はまず **IT-001〜IT-020** の20件。

考え方: シートは「台帳と結果表」。シートの文章を毎回AIに解釈させて
実行するのではなく、実行コードは決定的なものとしてリポジトリ側に置く。
新しいケースのコードは下書きをレビューしてから入れる。

## 構成

| ファイル | 役割 |
|---|---|
| `cases.mjs` | 20件のレジストリ（方式・DB対象・前提・実装状態・シート実施結果） |
| `runner.mjs` | ランナー。ケース実行、`results.json` と `evidence/<case>/<db>.log` 出力 |
| `sheet.mjs` | Sheets API 読み書き（サービスアカウントJWT、外部依存なし） |
| `ui.mjs` | 画面系ケースのPlaywright実装（IT-011, IT-016〜020。未インストールなら保留） |
| `testplan.yml` | GitHub Actions 草案（直下配置用。`.github/workflows/` への移動は手作業） |

## 実行方法

```bash
# 実行計画だけ表示（環境不要）
node runner.mjs --dry-run

# ケースを絞って実行（インストール済みサイト相手）
BASE_URL=https://localhost INSECURE_TLS=1 DB_KIND=mysql \
  node runner.mjs --cases IT-012,IT-014,IT-015

# コマンド系（APP_DIR は baserCMS ルート。Docker経由なら CAKE_CMD）
APP_DIR=/path/to/basercms node runner.mjs --cases IT-005
CAKE_CMD="docker exec bc-php bin/cake" node runner.mjs --cases IT-005

# シートへ書き戻す（後述のサービスアカウントが必要）
SHEET_ID=... GOOGLE_SERVICE_ACCOUNT_JSON='{...}' \
  BASE_URL=... node runner.mjs --write-sheet
```

環境変数の一覧は `runner.mjs` 冒頭のコメント参照。

判定の約束: **判定できないケースは「保留」。OKにしない。**
シート記載の実施結果（2026-12-22分）と食い違った場合は
「不一致（要確認）」として表示する。

## 実装状態（20件）

- 判定まで実装: IT-005（install check）、
  IT-016〜IT-020（BcBlog/BcMail/BcCustomContent/BcBurgerEditor/BcMcp の
  無効化→有効化。Playwright、スクリーンショット証跡付き。
  失敗時も可能な限り有効状態へ戻す。データ内容の確認は未判定）
- 一部判定（残りは未判定と明記）: IT-003 / IT-004（コマンド指定時のみ）、
  IT-011（データメンテナンス画面の表示・主要要素まで。削除・復元往復は未判定）、
  IT-012（バックアップ取得まで）、IT-014（ログイン〜JWKSまで）、
  IT-015（一覧・単一取得まで）
- スタブ（保留）: IT-001, IT-002, IT-006〜IT-010, IT-013。
  理由は `cases.mjs` の note 参照（未インストール環境・前の版のサイト・
  試しデータの用意が要るもの、破壊的なもの）

画面系ケースの実行には Playwright が要る（workflowでは自動インストール。
ローカルでは `npm i --no-save playwright@1.66.1 && npx playwright install chromium`。
未インストールなら該当ケースは保留になる）。

## サービスアカウント準備手順（シート書き戻し用）

Masaちゃんの手作業。マルは鍵を受け取らない。

1. Google Cloud Console でプロジェクトを作成（既存でも可）
2. 「APIとサービス」→ Sheets API を有効化
3. 「IAMと管理」→「サービスアカウント」→ 作成（ロールは不要）
4. 作成したサービスアカウントの「キー」→ JSONキーを作成してダウンロード
5. テスト計画書シートの共有設定に、サービスアカウントのメールアドレス
   （`xxx@yyy.iam.gserviceaccount.com`）を**編集者**で追加
6. GitHub リポジトリ `kaburk/basercms-qa` の Settings → Secrets and
   variables → Actions に登録:
   - `GOOGLE_SERVICE_ACCOUNT_JSON` … ダウンロードしたJSONの中身そのまま
   - `TESTPLAN_SHEET_ID` … シートURLの `/d/` と `/edit` の間の文字列

注意: 書き戻しは既存の手動実施結果（K〜M列など）を上書きする。
`--write-sheet` を明示したときだけ書き戻す設計にしてある。
試作の間は、シートをコピーした検証用シートで試すのが安全。

## シートに追加する列案

既存列はそのままに、右側（T列以降）へ追加を想定:

| 列 | 内容 |
|---|---|
| 自動化方式 | command / api / ui / manual |
| スクリプトID | 実行コードの識別子（当面はケースNoと同じでよい） |
| 自動実行対象 | ○ / ×（×は手動のまま。版タグの周だけのケース等） |
| 自動実行の最終結果 | 手動結果とは分けて記録する場合に |

手動実施結果と自動実行結果を同じ列で上書きし合うと履歴が追えなくなるため、
本格運用では列を分けるか、実施者列に「自動実行」と入れて区別する。

## 制約と未実装範囲（正直に）

- DBはまず MySQL のみ。PostgreSQL / SQLite は compose のサービス差し替えが要る
- 未インストール前提のケース（IT-001〜IT-006）は、空DB・未インストール状態を
  作る専用ジョブが要る。今の workflow 草案では保留になる
- 画面系セレクタは上流テンプレート（bc-admin-third）と tests/e2e の
  ログイン手順を根拠に書いたもので、実環境では未検証
- APIログインのペイロード形式（email / name）は実環境で未検証。
  runner は両方試すが、通らなければ要調整
- IT-012 の復元往復、IT-014 の鍵作り直し、IT-015 の画面突き合わせ・
  一括無効化は判定に含めていない（部分判定であることを結果に明記）
- 不具合一覧への自動起票は未実装。NGは結果表示と artifact まで
- 証跡はテキストログ＋画面系ケースのスクリーンショット（evidence/<case>/*.png）。trace は未対応

## 画面系ケースの将来拡張（保留4件の手順メモ）

- IT-001 / IT-002（インストーラ）: 空DB＋未インストール状態の専用ジョブを用意し、
  インストーラ Step1〜5（IT-002は Step3 のDB設定まで）を Playwright で通す。
  インストール完了後は公開トップと管理画面ログインで判定する。
- IT-008（コアアップデート）: 旧バージョンをインストールしたサイトと
  アップデート配布物を用意する専用ジョブが要る。外部通信（更新チェック）を
  どう扱うか（モックするか実通信を許すか）の方針決定も必要。
- IT-010（プラグインアップデート）: BcPluginSample 等のサンプルプラグインを
  旧VERSIONで有効化し、VERSION.txt を書き換えた新版を配置して、
  一覧の title="アップデート" リンクから更新画面を通す想定。
- IT-011 の残り: 試し記事を作成→バックアップ取得→記事削除→復元→記事の
  再表示確認、までを往復判定にする（IT-012 のAPI往復と共通化できる）。
