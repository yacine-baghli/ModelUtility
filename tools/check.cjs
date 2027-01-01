// Optional browser checks. Serve the working files in memory and never send a pilot request.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const site = 'https://modelutility.test';
const sizes = [
  '320x568', '360x640', '360x740', '360x800', '375x667', '375x812', '390x844', '393x852',
  '412x915', '414x736', '428x926', '430x932', '480x800', '540x720', '600x900', '660x900',
  '740x900', '744x1024', '768x1024', '820x1180', '900x1080', '901x740', '960x720',
  '1024x768', '1024x600', '1100x720', '1120x730', '1180x820', '1280x720', '1280x800',
  '1366x768', '1440x900', '1512x982', '1536x864', '1728x1117', '1920x1080', '2560x1440',
  '568x320', '667x375', '844x390', '915x412', '1024x480',
];

function checkLayout() {
  const box = selector => document.querySelector(selector).getBoundingClientRect();
  const bar = box('.bar').height;
  const issues = [];
  for (const selector of ['main', '#contact']) {
    if (Math.abs(box(selector).height + bar - innerHeight) > 1) issues.push(selector);
  }
  if (document.documentElement.scrollWidth > innerWidth) issues.push('horizontal overflow');
  if (box('.intro p:last-child').bottom > box('main').bottom) issues.push('intro clipped');
  if (box('.foot-note').bottom > box('#contact').bottom) issues.push('footnote clipped');
  return issues;
}

async function check(engine) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce', serviceWorkers: 'block' });
    const errors = [], requests = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      if (req.method() === 'POST' && url.href === 'https://formsubmit.co/ajax/contact@modelutility.com') {
        requests.push(req.postDataJSON());
        const success = requests.length > 1;
        return route.fulfill({ status: success ? 200 : 503, json: { success }, headers: { 'Access-Control-Allow-Origin': site } });
      }
      if (req.method() !== 'GET') return route.abort();
      if (url.origin === site) {
        const file = url.pathname === '/' ? 'index.html' : url.pathname;
        return route.fulfill({ path: path.join(__dirname, '..', file) });
      }
      if (['fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)) return route.continue();
      return route.abort();
    });
    await page.goto(site);
    await page.evaluate(() => document.fonts.ready);
    // A resize can hide a stretched logo on the initial page load.
    const logo = page.locator('.hero-art.rendered .mu-field-still');
    assert.ok(await logo.evaluate(canvas => {
      const scale = Math.min(devicePixelRatio, 2);
      return canvas.width === Math.round(canvas.clientWidth * scale)
        && canvas.height === Math.round(canvas.clientHeight * scale);
    }), engine.name() + ' initial logo size');
    for (const size of sizes) {
      const [width, height] = size.split('x').map(Number);
      await page.setViewportSize({ width, height });
      assert.deepEqual(await page.evaluate(checkLayout), [], engine.name() + ' ' + size);
    }

    await page.setViewportSize({ width: 320, height: 568 });
    await page.locator('.hero .btn').click();
    await page.waitForURL(site + '/#contact');
    assert.ok(await page.evaluate(() => Math.abs(document.querySelector('#contact').getBoundingClientRect().top
      - document.querySelector('.bar').getBoundingClientRect().bottom) <= 1));

    const send = page.locator('button[type=submit]');
    await send.click();
    assert.equal(requests.length, 0);
    await page.fill('#f-name', 'Example');
    await page.fill('#f-company', 'Test');
    await page.fill('#f-email', 'test@example.test');
    await send.click();
    await page.getByRole('status').filter({ hasText: 'Try again' }).waitFor();
    assert.equal(await page.inputValue('#f-email'), 'test@example.test');
    assert.deepEqual(await page.evaluate(checkLayout), [], 'after a failed request');
    await send.click();
    await page.getByRole('status').filter({ hasText: 'Thank you' }).waitFor();
    assert.equal(requests.length, 2);
    assert.equal(requests[1]._replyto, 'test@example.test');
    assert.equal(await page.inputValue('#f-email'), '');
    assert.deepEqual(await page.evaluate(checkLayout), [], 'after a successful request');
    await page.locator('.foot .mark').click();
    await page.waitForFunction(() => scrollY <= 1);
    assert.deepEqual(errors, []);
    console.log(engine.name(), sizes.length, 'layouts, navigation and pilot form passed');
  } finally {
    await browser.close();
  }
}

(async () => {
  for (const engine of [chromium, webkit]) await check(engine);
})().catch(error => { console.error(error); process.exitCode = 1; });
