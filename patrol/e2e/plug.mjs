// プラグイン一覧の操作の部品
export const PL = '/baser/admin/baser-core/plugins';
export const msg = async p => (await p.locator('#MessageBox').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim().slice(0, 160);
const wait = async (p, f) => { await Promise.all([p.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 60000 }), f()]); await p.waitForLoadState('domcontentloaded'); };
export const row = (p, n) => p.locator('tr', { has: p.locator('td', { hasText: new RegExp(`^\\s*(アップデートを完了させてください|新しいバージョンにアップデートしてください)?\\s*${n}(（|\\s*$)`) }) }).first();
export async function detach(p, site, n) { await p.goto(site + PL + '/index'); await wait(p, () => row(p, n).locator('[data-bca-btn-type=unpublish]').click()); return msg(p); }
export async function uninstall(p, site, n) { await p.goto(site + PL + '/index'); await wait(p, () => row(p, n).locator('[data-bca-btn-type=delete]').click()); return msg(p); }
export async function install(p, site, n, perm = '1') { await p.goto(site + PL + '/install/' + n); const id = await p.locator(`input[name=permission][value="${perm}"]`).getAttribute('id'); await p.locator(`label[for="${id}"]`).click(); if (!await p.locator('#' + id).isChecked()) throw new Error('利用の範囲を選べない'); await wait(p, () => p.click('#BtnSave')); return msg(p); }
export async function resetDb(p, site, n) { await p.goto(site + PL + '/install/' + n); await wait(p, () => p.click('#BtnReset')); return msg(p); }
