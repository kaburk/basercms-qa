# basercms-qa / Quality Assurance（品質保証）

## baserCMS5の品質保証のための自動化置き場

baserCMS5本体の自動QA実験用リポジトリ。

- 対象: baserproject/basercms 5.4.x（PHP 8.5 / CakePHP 5.2）
- 目的: 夜間テスト実行、失敗の検出と一覧化、Issue化、修正PRまでの自動化実験
- 実績ができたら、上流 baserCMS への提案を検討する

## ワークフロー

- `.github/workflows/nightly.yml`
  - 毎日 03:17 JST に上流 5.4.x を PHP 8.5 でユニットテスト
  - ログ・警告を artifact 保存、失敗時はこのリポジトリに Issue を作成/更新
  - `workflow_dispatch` で対象リポジトリ/ブランチ/PHPバージョンを指定して手動実行可

## 運用ルール

- 上流への Issue / PR は kaburk の承認後に提出する
- セキュリティ系の発見は公開 Issue に書かない
- 自動マージはしない
