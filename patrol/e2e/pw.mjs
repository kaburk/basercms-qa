// Playwright の場所。PLAYWRIGHT_MJS があればそれを、無ければ patrol/node_modules を使う
const m = await import(process.env.PLAYWRIGHT_MJS || 'playwright');
export const { chromium, webkit, devices } = m;
