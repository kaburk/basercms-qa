// 管理APIの部品。const a = await Api.login(site) のあと a.call('GET', 'baser-core/plugins/index.json')
import { ADMIN } from './lib.mjs';
export class Api {
  constructor(site, tokens) { this.site = site; this.t = tokens; }
  static async raw(site, method, path, { token, body, form } = {}) {
    const h = { Accept: 'application/json' }; if (token) h.Authorization = token; if (body) h['Content-Type'] = 'application/json';
    const r = await fetch(`${site}/baser/api/admin/${path}`, { method, headers: h, body: form || (body ? JSON.stringify(body) : undefined), redirect: 'manual' });
    const buf = Buffer.from(await r.arrayBuffer()); let j = null; try { j = JSON.parse(buf.toString()); } catch {} return { s: r.status, j, buf, type: r.headers.get('content-type') || '', msg: j?.message || '' };
  }
  static async login(site, who = ADMIN) { const r = await Api.raw(site, 'POST', 'baser-core/users/login.json', { body: { email: who.mail, password: who.pw } }); const a = new Api(site, r.j || {}); a.res = r; return a; }
  call(method, path, o = {}) { return Api.raw(this.site, method, path, { token: this.t.access_token, ...o }); }
}
