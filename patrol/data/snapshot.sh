#!/bin/bash
# 検証環境（patrol）のDBとアップロードファイルの写しを取る・戻す
#   snapshot.sh save    <環境> <写しの名前>
#   snapshot.sh restore <環境> <写しの名前>
# 環境: mysql / pg / sqlite / sub / p81 / subpg / subsqlite / up-mysql / up-pg / up-sqlite
# 戻すと、その環境の今のDBと webroot/files は消える
set -euo pipefail
cd "$QA_HOME"
cmd=${1:-}; env=${2:-}; name=${3:-}
[[ $name =~ ^[A-Za-z0-9._-]+$ ]] || { sed -n 2,7p "$0"; exit 1; }
root=/var/www/html; db=basercms; mydb=pt-mysql-db
case $env in
  mysql|pg|sqlite) type=$env; src=src-$env; php=pt-$env-php ;;
  sub) type=mysql; src=src-sub; php=pt-sub-php; db=basercms_sub; root=/var/www/html/sub ;;
  p81) type=mysql; src=src-p81; php=pt-p81-php; mydb=pt-mysql84-db ;;
  subpg|subsqlite) type=${env#sub}; src=src-$env; php=pt-$env-php; db=basercms_sub; root=/var/www/html/sub ;;
  up-mysql|up-pg|up-sqlite) type=${env#up-}; src=$env; php=pt-$env-php; db=basercms_up ;;
  *) echo "環境の名前が違います: $env"; exit 1 ;;
esac
dir=snapshots/$name/$env
my() { docker exec -i -e MYSQL_PWD=root $mydb "$@"; }
case $cmd in
  save)
    [ -e "$dir" ] && { echo "同じ名前の写しがあります: $dir"; exit 1; }
    mkdir -p "$dir"
    case $type in
      mysql) my mysqldump -uroot --single-transaction "$db" > "$dir/db.sql" ;;
      pg) docker exec pt-pg-db pg_dump -U root -d "$db" > "$dir/db.sql" ;;
      sqlite) sqlite3 "$src/db/sqlite/basercms.db" ".backup '$dir/db.sqlite'" ;;
    esac
    tar czf "$dir/files.tgz" -C "$src" webroot/files config/.env config/install.php config/app_local.php
    git -C "$src" rev-parse HEAD > "$dir/commit.txt" ;;
  restore)
    [ -d "$dir" ] || { echo "写しがありません: $dir"; exit 1; }
    [ "$(git -C "$src" rev-parse HEAD)" = "$(cat "$dir/commit.txt")" ] || echo "注意: 写しを取ったときとソースのコミットが違います"
    case $type in
      mysql) my mysql -uroot -e "drop database if exists $db; create database $db character set utf8mb4 collate utf8mb4_general_ci"
             my mysql -uroot "$db" < "$dir/db.sql" ;;
      pg) docker exec pt-pg-db dropdb -U root --force --if-exists "$db"; docker exec pt-pg-db createdb -U root -E UTF8 "$db"
          docker exec -i pt-pg-db psql -q -U root -d "$db" -v ON_ERROR_STOP=1 < "$dir/db.sql" > /dev/null ;;
      sqlite) cp "$dir/db.sqlite" "$src/db/sqlite/basercms.db" ;;
    esac
    rm -rf "$src/webroot/files"; tar xzf "$dir/files.tgz" -C "$src"
    docker exec -w "$root" "$php" bin/cake cache clear_all > /dev/null ;;
  *) sed -n 2,7p "$0"; exit 1 ;;
esac
echo "$cmd $env $name 終わり"
