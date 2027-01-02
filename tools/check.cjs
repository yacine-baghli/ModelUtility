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
    let automatic = false;
    // Capture drafts and copies here. Never launch a mail app or use the system clipboard.
    await page.addInitScript(() => {
      window.drafts = [];
      document.addEventListener('click', e => {
        const link = e.target.closest('a[href^="mailto:"]');
        if (link) { e.preventDefault(); window.drafts.push(link.href); }
      });
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async text => {
          if (window.denyCopy) throw new Error('Unavailable');
          window.copied = text;
        } },
      });
    });
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      if (req.method() === 'POST') {
        if (url.href !== site + '/test-send') {
          errors.push('Unexpected POST');
          return route.abort();
        }
        requests.push(Object.fromEntries(new URLSearchParams(req.postData())));
        const ok = requests.length > 1;
        return route.fulfill({ status: ok ? 200 : 503, json: { ok } });
      }
      if (req.method() !== 'GET') return route.abort();
      if (url.origin === site) {
        if (url.pathname === '/') {
          const html = require('node:fs').readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
          const body = html.replace(/ data-endpoint="[^"]*"/, '').replace('<form ', automatic ? '<form data-endpoint="/test-send" ' : '<form ');
          return route.fulfill({ contentType: 'text/html', body });
        }
        const file = url.pathname;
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
    const copy = page.getByRole('button', { name: 'Copy request' });
    const status = page.getByRole('status');
    const name = 'Renée A & B', company = 'Lab + Robotics #1', email = 'user+test@example.test';
    const more = 'Pick & place / 50%?\nTwo goals + one scene.';
    const fill = async () => {
      await page.fill('#f-name', name);
      await page.fill('#f-company', company);
      await page.fill('#f-email', email);
      await page.fill('#f-more', more);
    };
    await send.click();
    assert.deepEqual(await page.evaluate(() => window.drafts), []);
    await fill();
    await send.click();
    const draft = new URL(await page.evaluate(() => window.drafts[0]));
    assert.equal(draft.protocol, 'mailto:');
    assert.equal(draft.pathname, 'contact@modelutility.com');
    assert.equal(draft.searchParams.get('subject'), 'Pilot request — ' + company);
    const body = draft.searchParams.get('body');
    assert.equal(body, ['Name: ' + name, 'Lab or company: ' + company, 'Work email: ' + email, '', more].join('\n').replaceAll('\n', '\r\n'));
    assert.equal(await page.inputValue('#f-more'), more);
    assert.match(await status.innerText(), /Send the draft/);
    assert.deepEqual(await page.evaluate(checkLayout), [], 'after opening a draft');
    await copy.click();
    assert.equal(await page.evaluate(() => window.copied), body);
    await page.evaluate(() => { window.denyCopy = true; });
    await copy.click();
    const manual = page.getByLabel('Pilot request to copy');
    assert.equal(await manual.inputValue(), body.replaceAll('\r\n', '\n'));
    const long = 'A long request. '.repeat(200);
    await page.fill('#f-more', long);
    await send.click();
    assert.ok((await manual.inputValue()).endsWith(long.trim()));
    assert.equal(await page.evaluate(() => window.drafts.length), 1);
    assert.equal(requests.length, 0);

    // A configured sender must acknowledge the request before any fields are cleared.
    automatic = true;
    await page.reload();
    await fill();
    await send.click();
    await status.filter({ hasText: 'No confirmation' }).waitFor();
    assert.deepEqual(await page.evaluate(checkLayout), [], 'after a failed request');
    assert.equal(await page.inputValue('#f-email'), email);
    await send.click();
    assert.equal(await page.evaluate(() => window.drafts.length), 1);
    assert.equal(requests.length, 1);
    await page.reload();
    await fill();
    await send.click();
    await status.filter({ hasText: 'Thank you' }).waitFor();
    assert.equal(requests.length, 2);
    assert.deepEqual(requests[1], { _honey: '', name, company, email, more });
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
