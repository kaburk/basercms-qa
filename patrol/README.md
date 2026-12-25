# 巡回テスト（patrol）

baserCMS 5.4系の結合テストのうち、画面・APIを巡回して確かめるスクリプト。使い捨ての環境をDockerで作り、流したあと、1周目（5.4.x@2a91a6c）の結果と比べる。

AIは使わない。NGが本当に不具合かは、人が結果を見て決める。

## 流し方

GitHub：Actionsの「Patrol」→「Run workflow」。`pick`にスクリプト名の一部（例：`it-046`）、`dbs`に`["mysql","pg","sqlite"]`のように書く。

手元：

```bash
export QA_HOME=$PWD/.work
./setup.sh mysql
./run.sh mysql it-046
```

Playwrightは`patrol/node_modules`のものを使う。別の場所にあるときは`PLAYWRIGHT_MJS`に`index.mjs`のパスを入れる。

## 結果の見方

`out/patrol-<DB>/summary.md`と、`evidence/<ケースNo>/`（画像とログ）。

- **同じ**：1周目と同じ。1周目でNGだったものは、いまもNG
- **新しいNG**：1周目に無かったNG。先に見る
- **NGが減った**：直ったか、途中で止まったか
- **確認の数が減った**：途中で止まった可能性がある

## 入れていないもの

- セキュリティに関わるケース（手元で流す）
- 旧バージョンからのアップデート、環境設定を変えるケース、サブフォルダ設置（手元で流す。あとで移す）

## 中身

| 場所 | 役割 |
|---|---|
| `setup.sh` | ソースを取り、インストールし、試しのデータを入れて写しを取る |
| `run.sh` | スクリプトごとに写しへ戻してから流し、最後に比べる |
| `e2e/` | 巡回のスクリプト（MySQL用） |
| `matrix.py` | PostgreSQL・SQLite用に書き換えた`gen-<DB>/`を作る |
| `baseline/` | 1周目の結果 |
| `summary.mjs` | 1周目との比較 |
