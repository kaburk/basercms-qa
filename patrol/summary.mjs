// 結果を1周目（baseline/<DB>.json）と比べて表にする。node summary.mjs <DB> <結果のフォルダ>
import fs from 'fs'; const [, , db, dir] = process.argv, bf = new URL(`baseline/${db}.json`, import.meta.url), B = fs.existsSync(bf) ? JSON.parse(fs.readFileSync(bf, 'utf8')) : { version: 'なし', cases: {} };
// 番号・日時・ホスト名など、毎回変わる部分をそろえてから比べる
const N = s => s.slice(0, 60).replace(/(qa|pt)-(mysql|pg|sqlite)/g, '$2').replace(/\d+/g, '#').trim(), rows = [], ev = dir + '/evidence';
for (const c of fs.existsSync(ev) ? fs.readdirSync(ev).sort() : []) { const f = `${ev}/${c}/${c}_${db}_log.txt`; if (!fs.existsSync(f)) continue; const L = fs.readFileSync(f, 'utf8').split('\n'), ng = L.filter(l => l.startsWith('NG ')).map(l => l.slice(3, 103)), ok = L.filter(l => l.startsWith('OK ')).length, b = B.cases[c];
  const bn = new Set((b?.ng || []).map(N)), nn = new Set(ng.map(N)), add = ng.filter(x => !bn.has(N(x))), gone = (b?.ng || []).filter(x => !nn.has(N(x)));
  rows.push({ c, ok, ng: ng.length, b, add, gone, r: !b ? '比べる結果なし' : add.length ? '新しいNG' : ok < b.ok && !gone.length ? '確認の数が減った' : gone.length ? 'NGが減った' : '同じ' }); }
const n = {}; for (const x of rows) n[x.r] = (n[x.r] || 0) + 1; const esc = s => s.replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ');
let o = `## 巡回の結果（${db}）\n\n1周目（${B.version}）との比較：${Object.entries(n).map(([k, v]) => `${k} ${v}件`).join('、') || '結果なし'}\n\n`; const d = rows.filter(x => x.r !== '同じ');
if (d.length) o += '| ケース | 判定 | OK（1周目） | NG（1周目） | 違うところ |\n|---|---|---|---|---|\n' + d.map(x => `| ${x.c} | ${x.r} | ${x.ok}（${x.b?.ok ?? '-'}） | ${x.ng}（${x.b?.ng.length ?? '-'}） | ${[...x.add.map(s => '増えた：' + s), ...x.gone.map(s => '消えた：' + s)].map(esc).join('<br>')} |`).join('\n') + '\n';
fs.writeFileSync(dir + '/summary.md', o); fs.writeFileSync(dir + '/results.json', JSON.stringify(rows.map(({ b, ...x }) => x), null, 1)); console.log(o);
