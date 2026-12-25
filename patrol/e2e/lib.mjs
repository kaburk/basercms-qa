// 検証環境（patrol）の共通の部品
import { chromium } from './pw.mjs';
import fs from 'fs';
export const RUN = process.env.QA_RUN || '5.4.x@2a91a6c_2026-12-22';
export const ROOT = `${process.env.QA_OUT || process.env.QA_HOME + '/runs'}/${RUN}`;
const env = fs.readFileSync(process.env.QA_HOME + '/ENV.md', 'utf8');
export const ADMIN = { mail: 'admin@example.com', pw: env.match(/^- パスワード: *(.+)$/m)[1].trim() };
export const OPERATOR = { mail: 'operator1@example.com', pw: env.match(/^- 運営者のパスワード: *(.+)$/m)[1].trim() };
export const SITES = {
  mysql: 'http://pt-mysql.localhost:56081', pg: 'http://pt-pg.localhost:57081', sqlite: 'http://pt-sqlite.localhost:58081',
  sub: 'http://pt-sub.localhost:59081/sub', 'up-mysql': 'http://pt-up-mysql.localhost:56181', 'up-pg': 'http://pt-up-pg.localhost:57181', 'up-sqlite': 'http://pt-up-sqlite.localhost:58181',
};
export const launch = () => chromium.launch();
/** ケースとDBごとの記録。画面の画像と同じ名前の .txt に、URL・日時・DB・バージョンを書く */
export class Rec {
  constructor(caseNo, db) { this.c = caseNo; this.db = db; this.n = 0; this.dir = `${ROOT}/evidence/${caseNo}`; this.lines = []; fs.mkdirSync(this.dir, { recursive: true }); }
  log(...a) { const s = a.join(' ').replaceAll(ADMIN.pw, '***').replaceAll(OPERATOR.pw, '***'); this.lines.push(s); console.log(`${this.c} ${this.db}: ${s}`); }
  ok(cond, label) { this.log(`${cond ? 'OK' : 'NG'} ${label}`); return !!cond; }
  async shot(page, name) {
    const f = `${this.dir}/${this.c}_${this.db}_${String(++this.n).padStart(2, '0')}_${name}`;
    await page.screenshot({ path: f + '.png', fullPage: true });
    fs.writeFileSync(f + '.txt', `URL: ${page.url()}\n日時: ${new Date().toLocaleString('ja-JP')}\nDB: ${this.db}\nバージョン: ${RUN.split('_')[0]}\n`);
  }
  save() { fs.writeFileSync(`${this.dir}/${this.c}_${this.db}_log.txt`, this.lines.join('\n') + '\n'); }
}
export async function login(page, site, who = ADMIN) {
  await page.goto(site + '/baser/admin/baser-core/users/login');
  await page.fill('input[name=email]', who.mail); await page.fill('input[name=password]', who.pw);
  await Promise.all([page.waitForURL(u => !u.href.includes('/login')), page.click('#BtnLogin')]);
}
export const mails = async () => (await (await fetch('http://127.0.0.1:56080/messages')).json());
export const mailBody = async id => (await (await fetch(`http://127.0.0.1:56080/messages/${id}.plain`)).text());
