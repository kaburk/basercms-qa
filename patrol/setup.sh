#!/bin/bash
# 使い捨ての検証環境を作り、試しのデータを入れて写し（sample）を取る。 setup.sh <mysql|pg|sqlite>
#   QA_HOME（作業場所）  TARGET_REPO・TARGET_REF（調べるソース）
set -euo pipefail
db=${1:?mysql / pg / sqlite}; cd "$(dirname "$0")"; P=$PWD; export QA_HOME=${QA_HOME:-$P/.work}; mkdir -p "$QA_HOME"
repo=${TARGET_REPO:-https://github.com/baserproject/basercms.git}; ref=${TARGET_REF:-5.4.x}; S=$QA_HOME/src-$db; c=pt-$db-php
case $db in mysql) port=56081; o="--datasource mysql --host pt-mysql-db --username root --password root" ;; pg) port=57081; o="--datasource postgres --host pt-pg-db --username root --password root" ;; sqlite) port=58081; o="--datasource sqlite" ;; *) exit 1 ;; esac
[ -e "$S" ] && { echo "もうあります: $S（作り直すなら、別の QA_HOME にする）"; exit 1; }
git init -q "$S"; git -C "$S" fetch -q --depth 1 "$repo" "$ref"; git -C "$S" checkout -q FETCH_HEAD; git -C "$S" log -1 --format='対象 %h %cs %s'
# ログインのパスワードは毎回作り、QA_HOME の中だけに置く
[ -f "$QA_HOME/ENV.md" ] || printf -- '- パスワード: Qa1-%s\n- 運営者のパスワード: Qa2-%s\n' "$(openssl rand -hex 8)" "$(openssl rand -hex 8)" > "$QA_HOME/ENV.md"
pw=$(sed -n 's/^- パスワード: *//p' "$QA_HOME/ENV.md"); op=$(sed -n 's/^- 運営者のパスワード: *//p' "$QA_HOME/ENV.md")
cp "$S/config/.env.example" "$S/config/.env"; cp -R plugins/QaEventCheck "$S/plugins/"
docker compose --profile "$db" up -d --quiet-pull
x() { docker exec -w /var/www/html "$@"; }
x $c composer install --no-interaction --no-progress -q
case $db in mysql) for i in $(seq 60); do docker exec -e MYSQL_PWD=root pt-mysql-db mysql -h127.0.0.1 -uroot basercms -e 'select 1' > /dev/null 2>&1 && break; sleep 2; done ;; pg) for i in $(seq 60); do docker exec pt-pg-db psql -h127.0.0.1 -U root basercms -c 'select 1' > /dev/null 2>&1 && break; sleep 2; done ;; esac
x $c bin/cake install "http://pt-$db.localhost:$port" admin@example.com "$pw" basercms $o --sitename "QA $db"
for s in sample sample2 extra extra2 users subsite; do docker exec -i -e QA_PASSWORD="$op" -w /var/www/html $c php -- $s < data/seed.php; done
x $c chmod -R a+rwX tmp logs webroot config db plugins
data/snapshot.sh save $db sample; curl -s -o /dev/null -w '公開側 %{http_code}\n' --resolve "pt-$db.localhost:$port:127.0.0.1" "http://pt-$db.localhost:$port/"
