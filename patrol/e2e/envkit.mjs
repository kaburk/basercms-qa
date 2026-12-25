// .env やサーバの環境変数を変えて試すための部品。終わったら restore() で必ず戻す
import fs from 'fs'; import { execSync } from 'child_process';
export const Q = process.env.QA_HOME;
export class Kit {
  constructor(db) { this.db = db; this.src = `${Q}/src-${db}`; this.f = this.src + '/config/.env'; this.orig = fs.readFileSync(this.f, 'utf8'); this.ht = fs.readFileSync(this.src + '/webroot/.htaccess', 'utf8'); }
  env(o) { let s = this.orig; for (const [k, v] of Object.entries(o)) { s = s.replace(new RegExp(`^(export )?${k}=.*\n?`, 'm'), ''); if (v !== null) s = s.trimEnd() + `\nexport ${k}="${v}"\n`; } fs.writeFileSync(this.f, s); this.cache(); }
  server(o) { fs.writeFileSync(this.src + '/webroot/.htaccess', Object.entries(o).map(([k, v]) => `SetEnv ${k} "${v}"\n`).join('') + this.ht); this.cache(); }
  cache() { execSync(`find ${this.src}/tmp/cache -type f ! -name .gitkeep -delete`); }
  restore() { fs.writeFileSync(this.f, this.orig); fs.writeFileSync(this.src + '/webroot/.htaccess', this.ht); fs.rmSync(this.src + '/config/setting.php', { force: true }); this.cache(); }
  sql(q) { const c = { mysql: `docker exec -i -e MYSQL_PWD=root pt-mysql-db mysql --default-character-set=utf8mb4 -uroot basercms -N`, sub: `docker exec -i -e MYSQL_PWD=root pt-mysql-db mysql --default-character-set=utf8mb4 -uroot basercms_sub -N`, pg: `docker exec -i pt-pg-db psql -U root basercms -At`, sqlite: `sqlite3 ${this.src}/db/sqlite/basercms.db` }[this.db]; return execSync(c, { input: q }).toString().trim(); }
  sh(c) { try { return execSync(`docker exec -w /var/www/html pt-${this.db}-php sh -c ${JSON.stringify(c)}`, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim(); } catch (e) { return (e.stdout + '' + e.stderr).trim() + ' [終了コード ' + e.status + ']'; } }
  logs() { return fs.readdirSync(this.src + '/logs').filter(f => f !== '.gitkeep'); }
  clearLogs() { for (const f of this.logs()) if (fs.statSync(this.src + '/logs/' + f).isFile()) fs.writeFileSync(this.src + '/logs/' + f, ''); }
  log(f) { try { return fs.readFileSync(this.src + '/logs/' + f, 'utf8'); } catch { return ''; } }
}
export async function get(url, o = {}) { const r = await fetch(url, { redirect: 'manual', ...o }); const t = await r.text(); return { s: r.status, loc: r.headers.get('location') || '', t, title: (t.match(/<title>\s*([\s\S]*?)\s*<\/title>/) || [])[1] || '', h: r.headers }; }
/** 画面に、内部の情報（パス・SQL・スタックトレース）が出ているか */
export const leaks = t => ['/var/www/html', 'Stack Trace', 'SELECT ', 'CORE/src', 'ROOT/plugins'].filter(x => t.includes(x));
