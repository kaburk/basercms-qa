#!/usr/bin/env python3
"""MySQL・ルート設置だけで流すケースを、ほかのDBやサブフォルダ設置でも流すための写しを作る。
  python3 matrix.py pg|sqlite|sub|mysql（そのまま）|webkit（Safari相当で、MySQL）|p81（PHP 8.1 × MySQL 8.4）|subpg|subsqlite（サブフォルダ × 各DB）   → tools/gen-<名前>/ に、e2e/ のスクリプトを書き換えた写しを作る（元は変えない）
pg・sqlite は「MySQLのときだけ流す」条件を外す。sub は、スクリプトからは mysql に見せたまま、相手を src-sub（/sub/、basercms_sub）に替える。"""
import sys, re, glob, os, shutil
full = sys.argv[1]; t = {'p81': 'p81', 'subpg': 'pg', 'subsqlite': 'sqlite'}.get(full, full); here = os.path.dirname(os.path.abspath(__file__)); out = f'{here}/gen-{full}'
os.makedirs(out, exist_ok=True)
site = {'p81': 'http://pt-p81.localhost:60081', 'mysql': 'http://pt-mysql.localhost:56081', 'webkit': 'http://pt-mysql.localhost:56081', 'pg': 'http://pt-pg.localhost:57081', 'sqlite': 'http://pt-sqlite.localhost:58081', 'sub': 'http://pt-sub.localhost:59081/sub'}[t]
for f in sorted(glob.glob(here + '/e2e/*')):
    s = open(f).read(); n = os.path.basename(f)
    if n == 'lib.mjs': s = s.replace("this.db = db; this.n", "this.db = process.env.QA_LABEL || db; this.n")
    if t == 'webkit' and n == 'lib.mjs': s = s.replace('import { chromium }', 'import { webkit as chromium }')
    if t in ('mysql', 'webkit'): pass
    elif t not in ('sub', 'p81'):
        s = re.sub(r"if \((?:db === 'mysql'|M|my)\) (await|\{)", r"if (true) \1", s)
        s = s.replace("if (only && db !== 'mysql') return;", "").replace("!M) return", "false) return").replace("!my) return", "false) return")
        s = s.replace("only = n => db === 'mysql'", "only = n => true").replace("db === 'mysql' ? 'IT-042'", "true ? 'IT-042'").replace("const db = 'mysql'", f"const db = '{t}'")
        s = s.replace(r"see = () => C(15, 'site_id,parent_id,author_id,url').replace(/\t/g, ' ')", r"see = () => C(15, 'site_id,parent_id,author_id,url').replace(/[\t|]/g, ' ')")
        s = re.sub(r"(?<!Date\.)\bnow\(\)", 'current_timestamp', s).replace(r"x.split('\t')", r"x.split(/[\t|]/)")
        s = s.replace("sql('show columns from seo_metas')", "sql(db === 'sqlite' ? \"select name from pragma_table_info('seo_metas')\" : \"select column_name from information_schema.columns where table_name='seo_metas'\")")
        s = s.replace("{ 1: '公', 0: '非',", "{ 1: '公', 0: '非', t: '公', f: '非',")
        if n == 'it-336-340.mjs': s = s.replace('=> on ? Z.run', '=> true ? Z.run')
        if t == 'pg':
            if n == 'it-162-173-custom.mjs': s = s.replace(", any: ['BcCcFile']", ", anyf: ['BcCcFile']").replace("'any'", "'anyf'")  # any は PostgreSQL の予約語（不具合として記録）
            s = s.replace('psql -U root basercms -At', 'psql -v ON_ERROR_STOP=1 -U root basercms -At')
            # 整数を真偽値の列に入れるSQL（MySQLの書き方）を、その接続の中だけで通す。型の変換の設定は、同じトランザクションの中で元に戻す
            s = s.replace('return execSync(c, { input: q })', "if (this.db === 'pg' && /^\\s*(insert|update)\\s/i.test(q)) { const m = v => `update pg_cast set castcontext='${v}' where castsource='int4'::regtype and casttarget='bool'::regtype;`; return execSync(c + ' -q', { input: `begin;${m('a')}${q};${m('e')}commit;` }).toString().trim(); } return execSync(c, { input: q })")
            s = s.replace("'${u}',${auth ? 1 : 0},'${m}',1)", "'${u}',${auth ? 'true' : 'false'},'${m}',true)")
            s = s.replace("(${m},9999,'QA禁止',2,3,'${u}',0,'*',1)", "(${m},9999,'QA禁止',2,3,'${u}',false,'*',true)")
        if n != 'lib.mjs': s = s.replace('pt-mysql-php', f'pt-{t}-php').replace('http://pt-mysql.localhost:56081', site)
        if full != t:  # サブフォルダ設置 × pg・sqlite
            new = f"http://pt-{full}.localhost:{ {'pg': 59181, 'sqlite': 59281}[t]}/sub"
            s = re.sub(r"qa-(\$\{(this\.)?(db|env)\}|pg|sqlite)-php", f'pt-{full}-php', s).replace('/var/www/html', '/var/www/html/sub').replace('snapshot.sh', f'snapshot-{full}.sh')
            s = s.replace('.cookies(site)', ".cookies(site + '/')").replace('src-${db}', f'src-{full}').replace(f'src-{t}/', f'src-{full}/').replace('src-${this.db}', f'src-{full}').replace('-U root basercms -At', '-U root basercms_sub -At').replace("fetch('/", "fetch('/sub/").replace(site, new)
    elif t == 'p81':
        s = re.sub(r"qa-(\$\{(this\.)?(db|env)\}|mysql)-php", 'pt-p81-php', s).replace('pt-mysql-db', 'pt-mysql84-db').replace('snapshot.sh', 'snapshot-p81.sh').replace('src-${db}', 'src-p81').replace('src-${this.db}', 'src-p81').replace('src-mysql', 'src-p81').replace('http://pt-mysql.localhost:56081', site)
    else:
        if n == 'lib.mjs': s = s.replace("mysql: 'http://pt-mysql.localhost:56081'", f"mysql: '{site}'")
        s = re.sub(r"qa-(\$\{(this\.)?(db|env)\}|mysql)-php", 'pt-sub-php', s).replace('/var/www/html', '/var/www/html/sub').replace('snapshot.sh', 'snapshot-sub.sh')
        if n != 'lib.mjs': s = s.replace('_${db}_log.txt', '_sub_log.txt')
        s = s.replace('.cookies(site)', ".cookies(site + '/')")
        s = s.replace('src-${db}', 'src-sub').replace('-uroot basercms -N', '-uroot basercms_sub -N').replace("fetch('/", "fetch('/sub/").replace('src-mysql', 'src-sub')
        s = s.replace('http://pt-mysql.localhost:56081', site)
    if full in ('sub', 'subpg', 'subsqlite'):
        if n != 'web.mjs': s = re.sub(r"\bsite \+ ([uh])\b(?!\.)", r"site + \1.replace(/^\\/sub(?=\\/)/, '')", s)  # /sub の二重を防ぐ
        if n == 'it-201-216-sites.mjs':  # 転送先と本文のリンクは /sub/ つきが正しい
            s = s.replace("q.loc.replace(site, '')", "q.loc.replace(site, '').replace(/^\\/sub(?=\\/)/, '')")
            a = s.index("await run('IT-212'"); b = s.index("await run('IT-213'"); m = s[a:b]
            m = m.replace('href="/', 'href="/sub/').replace('src="/files', 'src="/sub/files').replace("has('/", "has('/sub/").replace('href="\\/s\\/service', 'href="\\/sub\\/s\\/service')
            s = s[:a] + m + s[b:]
    if t == 'webkit': s = s.replace('await g.waitForLoadState();', 'await g.waitForLoadState(); await g.waitForTimeout(3000);'); s = re.sub(r'(grantPermissions\([^)]*\))', r'\1.catch(() => {})', s)
    s = s.replace('/tmp/qa-', f'/tmp/{full}-qa-').replace('setDefaultTimeout(15000)', 'setDefaultTimeout(30000)').replace('timeout: 15000', 'timeout: 30000')  # 同時に流しても混ざらない・待ち切れない
    open(f'{out}/{n}', 'w').write(s); shutil.copymode(f, f'{out}/{n}')
