# baserCMS 5 自動QA実験計画

作成: 2026-12-20 / 対象: kaburk/basercms（上流 baserproject/basercms）
目的: PHP 8.5 × CakePHP 5.2 × baserCMS 5.4.x の動作確認、バグ洗い出し、
一覧化、Issue作成、修正PRまでを自動化し、実績ができたら上流へ提案する。

## 現状（2026-12-20確認）

- 上流・フォークともデフォルトブランチは 5.4.x
- フォークの 5.4.x は上流より150コミット遅れ、独自コミット0（fast-forward可）
  → kaburk 本人が GitHub 画面で Sync fork する
- 既存CI（.github/workflows/test.yml）: push（*.x）/ PR 時に
  PHP 8.1〜8.5 マトリクスで Docker 経由ユニットテスト実行
- 定期実行（schedule）は上流ワークフローに無い
- composer.json: php >=8.1 / cakephp/cakephp ~5.2.0
- composer scripts: app-install / test（setup test + phpunit）/ cs-check / stan

## 方針

- フォーク（kaburk/basercms）: 上流追従と実際の修正ブランチのみ
- 自動化リポジトリ（kaburk/basercms-qa、公開）: 夜間ワークフロー、
  一覧生成、レポート。schedule はデフォルトブランチでしか動かないため、
  フォークの 5.4.x に実験ワークフローを混ぜない
- 上流への Issue / PR は当面すべて kaburk 承認後。自動起票は QA リポジトリ内のみ
- セキュリティ系の発見は公開 Issue にしない

## 段階

### Phase 0: ベースライン
- [x] Sync fork（2026-12-20完了、fork/upstream とも 874f57b4c で一致確認）
- [ ] フォークで既存CIを手動実行し結果・時間を記録
- [x] QAリポジトリ作成（kaburk/basercms-qa、公開）、nightly.yml 配置（2026-12-20）
- [ ] nightly.yml 初版を workflow_dispatch で実行し結果・時間を記録

### Phase 1: 夜間検出
- 毎日深夜、PHP 8.5 のみ（コスト抑制）で上流 5.4.x を checkout して
  既存CIと同じ Docker 手順で app-install → test
- ログ・JUnit XML・警告/非推奨を artifact 保存
- 失敗時は指紋（テスト名+エラーメッセージ正規化）で重複排除し、
  QAリポジトリに Issue を1件だけ作成/更新

### Phase 2: 一覧とトリアージ
- 週次レポート（新規/継続/解消、flaky候補）を自動生成
- マルが再現確認し、実バグ/環境要因/flaky に分類

### Phase 3: 修正ループ
- 実バグごとに: 再現テスト → フォークに 5.4.x-#<issue> ブランチ →
  修正 → 関連テスト → Draft PR（まずフォーク内）→ 承認後に上流PR

### Phase 4: 上流提案
- 指標（検出数、誤検出率、修正PRマージ率、実行時間/コスト）を添えて
  上流に Issue で提案。ワークフロー単体でも提案可能な形にしておく

## 追加検出（Phase 1 以降に検討）

- composer audit（依存の脆弱性）
- PHPStan（composer stan）/ phpcs（cs-check）の定期実行
- Deprecation / Warning ログの収集と差分
- インストール〜管理画面ログインのスモーク、主要画面巡回（E2E）
- PHP 8.5 以外のマトリクスは週次に落としてコスト調整

## ガードレール

- 1回の実行で起票は上限あり。既存Issue検索で重複防止
- 自動マージしない。上流提出は承認制
- AI生成であることを PR 本文に明記する（プロジェクトの慣習に合わせる）
