#!/bin/bash
# 巡回を流す。 run.sh <mysql|pg|sqlite> [スクリプト名の一部 ...]（無ければ全部）
set -uo pipefail
db=${1:?mysql / pg / sqlite}; shift; cd "$(dirname "$0")"; P=$PWD; export QA_HOME=${QA_HOME:-$P/.work}; export QA_RUN=${QA_RUN:-patrol-$db}; export QA_OUT=${QA_OUT:-$P/out}
[ "$(uname)" = Linux ] && export PATH="$P/bin:$PATH"
dir=e2e; [ $db = mysql ] || { python3 matrix.py $db; dir=gen-$db; }
L=$QA_OUT/$QA_RUN/logs; mkdir -p "$L"
for f in $dir/it-*.mjs $dir/st-*.mjs; do s=$(basename $f .mjs)
  if [ $# -gt 0 ]; then hit=; for w in "$@"; do [[ $s == *$w* ]] && hit=1; done; [ -n "$hit" ] || continue; fi
  a=$(date +%s); data/snapshot.sh restore $db sample > /dev/null || exit 1
  (cd $dir && perl -e 'alarm shift; exec @ARGV' ${QA_TIMEOUT:-1500} node $s.mjs $db) > "$L/$s.log" 2>&1; e=$?
  echo "$(date +%T) $s 終了$e $(( $(date +%s) - a ))秒 OK$(grep -c ': OK ' "$L/$s.log") NG$(grep -c ': NG ' "$L/$s.log")" | tee -a "$L/_進み.txt"
done
node summary.mjs $db "$QA_OUT/$QA_RUN"
