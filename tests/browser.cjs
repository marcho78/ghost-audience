// npm test tests the self-contained replay. GHOST_TEST_LIVE=1 also exercises ./ghost run.
'use strict';
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { test, before, after } = require('node:test');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

let browser;
const localURL = 'http://127.0.0.1:' + (process.env.GHOST_PORT || 4766);
const replayURL = pathToFileURL(resolve(__dirname, '../web/index.html')).href;
const packedURL = pathToFileURL(resolve(__dirname, '../dist/ghost-audience.html')).href;
const live = process.env.GHOST_TEST_LIVE === '1';
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
});
after(async () => { await browser?.close(); });

async function open(t, address = replayURL, width = 1440, height = 900, fixtureOrigins = []) {
  const page = await browser.newPage({ viewport: {width,height} });
  const errors = [];
  const foreign = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
  page.on('request', r => {
    const url = new URL(r.url());
    if (!['file:', 'data:', 'blob:'].includes(url.protocol) && url.origin !== localURL &&
        !fixtureOrigins.includes(url.origin)) foreign.push(r.url());
  });
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
    assert.deepEqual(foreign, []);
  });
  await page.goto(address);
  await page.waitForFunction(() => document.querySelectorAll('.reply').length === 16);
  return page;
}

test('offline mode, all sixteen seats, filters, keyboard and help', async t => {
  const p = await open(t);
  assert.equal(await p.innerText('#model'), 'Recorded preview');
  assert.equal(await p.locator('.seat').count(), 16);
  assert.equal(await p.locator('.reply .reaction').count(), 16);
  assert.deepEqual(await p.locator('.reply .reaction').allTextContents(),
    await p.evaluate(() => GHOST_REPLAY.scenes[0].reactions.map(r => GhostStage.reactions[r.mood])));
  assert.equal(await p.locator('#post').evaluate(e => e.readOnly), true);
  const totals = await p.locator('.reactions strong').allTextContents();
  assert.equal(totals.map(Number).reduce((a,b)=>a+b), 16);
  await p.locator('.seat').nth(15).click();
  assert.equal(await p.innerText('#speech strong'), 'Spook');
  assert.equal(await p.innerText('#speech span'), await p.locator('.reply .quote').last().innerText());
  await p.keyboard.press('Escape');
  assert.ok(await p.isHidden('#speech'));
  await p.locator('#counts button').first().click();
  assert.equal(await p.locator('.reply').count(), Number(totals[0]));
  await p.click('#clear-filter');
  assert.equal(await p.locator('.reply').count(), 16);
  await p.locator('.reply').first().click();
  assert.equal(await p.getAttribute('.seat', 'aria-pressed'), 'true');
  await p.click('#about');
  assert.ok(await p.isVisible('#details'));
  await p.keyboard.press('Escape');
  assert.ok(await p.isHidden('#details'));
  await p.click('#example');
  await p.waitForSelector('.reply');
  assert.match(await p.inputValue('#post'), /RAM/);
  await p.click('#send');
  await p.waitForSelector('.reply');
  assert.equal(await p.locator('.reply').count(), 16);
});

test('viewport sweep preserves usable seats and controls', async t => {
  const p = await open(t, packedURL);
  for (const [width, height] of [[320,640],[390,844],[540,960],[680,880],[768,1024],
      [940,725],[981,900],[1024,768],[1152,864],[1280,720],[1440,900],[1920,1080]]) {
    await p.setViewportSize({width, height});
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const problems = await p.evaluate(() => {
      const found = [];
      const stage = document.querySelector('#stage').getBoundingClientRect();
      const editor = document.querySelector('#composer').getBoundingClientRect();
      if (document.documentElement.scrollWidth > innerWidth) found.push('page overflow');
      for (const el of document.querySelectorAll('button, #composer, textarea, .topbar, .reactions')) {
        if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2)
          found.push(el.id || el.className);
      }
      for (const seat of document.querySelectorAll('.seat')) {
        const rect = seat.getBoundingClientRect();
        if (rect.width < 44 || rect.height < 44 || rect.top < editor.bottom ||
            rect.left < stage.left-1 || rect.right > stage.right+1) found.push(seat.getAttribute('aria-label'));
      }
      return found;
    });
    assert.deepEqual(problems, [], width + 'px');
  }
});

test('stop while typing restores a complete example', async t => {
  const p = await open(t, replayURL, 390, 844);
  const original = await p.inputValue('#post');
  await p.click('#demo');
  await p.waitForFunction(post => document.querySelector('#post').value !== post, original);
  await p.click('#demo');
  assert.equal(await p.inputValue('#post'), original);
  assert.equal(await p.locator('.reply').count(),16);
  assert.equal(await p.innerText('#demo-text'),'Play demo');
});

test('real GPU, new post, fast edits and Unicode limit', { skip: !live }, async t => {
  const p = await open(t, localURL);
  const posts = [];
  p.on('request', r => { if (r.method() === 'POST') posts.push(r.postDataJSON().post); });
  assert.match(await p.innerText('#model'),/Local/);
  const second = 'A library open around the clock, with free snacks. 🍕';
  await p.fill('#post','My draft is about to change.');
  await p.press('#post','Enter');
  await p.waitForSelector('.busy');
  await p.fill('#post', second);
  await p.waitForFunction(() => document.querySelector('#stats').textContent.includes('tokens') &&
    document.querySelectorAll('.reply').length === 16);
  assert.equal(await p.inputValue('#post'),second);
  assert.equal(posts.at(-1),second);
  assert.equal(posts.length, 2);
  assert.equal(await p.innerText('#counter'), Array.from(second).length + ' / 280');
  await p.fill('#post', '👻'.repeat(281));
  assert.equal(await p.isEnabled('#send'),false);
  await p.fill('#post','');
  assert.equal(await p.locator('.reply').count(),0);
  await p.fill('#post', 'A chef, a dog and an airplane walk into a library.');
  await p.click('#send');
  await p.waitForSelector('.reply');
  assert.equal(await p.locator('.reply').count(),16);
  assert.equal(await p.isVisible('#notice'),false);
});

test('portable replay saves the chosen ghost without an API', async t => {
  const p = await open(t, packedURL, 390, 844);
  const html = await readFile(resolve(__dirname, '../dist/ghost-audience.html'), 'utf8');
  for (const notice of ['LICENSE', 'web/fonts/jersey-10-OFL.txt', 'web/fonts/space-grotesk-OFL.txt']) {
    assert.ok(html.includes((await readFile(resolve(__dirname, '..', notice), 'utf8')).trim()), notice);
  }
  assert.ok(await p.isHidden('#sources'));
  const last = await p.locator('.reply .quote').last().innerText();
  await p.locator('.seat').last().click();
  await p.click('#save');
  assert.equal(await p.inputValue('#speaker'), '15');
  assert.equal(await p.innerText('#feature-text'), last);
  await p.selectOption('#speaker', '2');
  assert.equal(await p.innerText('#feature-text'), await p.locator('.reply .quote').nth(2).innerText());
  const download = p.waitForEvent('download');
  await p.click('#save-photo');
  const file = await download;
  const png = await readFile(await file.path());
  assert.equal(file.suggestedFilename(),'ghost-audience-bowie.png');
  assert.equal(png.readUInt32BE(16),1080);
  assert.equal(png.readUInt32BE(20),1920);
  assert.equal(await p.locator('#export .save-layout button').count(), 1);
  await p.keyboard.press('Escape');
  assert.ok(await p.isHidden('#export'));
  assert.equal(await p.innerText('#speech span'),last);
});

test('public X link preview, attribution and detaching edited text', { skip: !live }, async t => {
  const p = await open(t,localURL,390,844,['https://publish.x.com']);
  let requests = 0;
  const posts = [];
  p.on('request', r => { if (r.method() === 'POST') posts.push(r.postDataJSON()); });
  await p.route('https://publish.x.com/**', async route => {
    requests++;
    const url = new URL(route.request().url());
    assert.equal(url.pathname, '/oembed');
    assert.equal(url.searchParams.get('url'), 'https://x.com/i/status/12345');
    assert.equal(url.searchParams.get('omit_script'), '1');
    assert.equal(url.searchParams.get('dnt'), 'true');
    assert.ok(!url.href.includes('tracking'));
    assert.ok(!route.request().headers().cookie);
    await route.fulfill({
      headers:{'Access-Control-Allow-Origin':localURL},
      json:{author_url:'https://x.com/Example', html:'<blockquote><p lang="en">Ice cream &amp; robots. <a href="https://example.com/">Read more</a></p>Example (@Example) <a href="#">May 1, 2026</a></blockquote><script>window.executed=true</script>'}
    });
  });
  await p.click('#sources');
  await p.click('[data-source=x]');
  await p.fill('#x-url','https://x.com.example.org/a/status/12345');
  await p.click('#x-form button');
  await p.waitForFunction(()=>document.querySelector('#source-status').textContent.includes('Use a public'));
  assert.equal(requests,0);
  await p.fill('#x-url','https://x.com/example/status/12345?s=tracking');
  await p.click('#x-form button');
  await p.waitForSelector('#source-apply');
  assert.equal(await p.inputValue('#headline'), 'Ice cream & robots. Read more');
  assert.equal(await p.innerText('#source-date'),'X · @Example · May 1, 2026');
  assert.equal(await p.getAttribute('#source-link','href'),'https://x.com/Example/status/12345');
  assert.equal(await p.evaluate(()=>window.executed), undefined);
  assert.equal(posts.length,0);
  await p.click('#source-apply');
  await p.waitForSelector('.reply');
  assert.deepEqual(posts,[{post:'Ice cream & robots. Read more',context:''}]);
  assert.ok(await p.isVisible('#source-review'));
  await p.fill('#post','Draft with my own words.');
  assert.ok(await p.isHidden('#source-review'));
  assert.ok(await p.isDisabled('#save'));
  await p.press('#post','Enter');
  await p.waitForSelector('.reply');
  assert.deepEqual(posts[1],{post:'Draft with my own words.'});
  assert.equal(requests,1);
});

test('a bare X link waits for approval and long captions reach the model once', {skip:!live}, async t => {
  const p = await open(t,localURL,1280,800,['https://publish.x.com']);
  const caption = '@Example showed the inside of the telescope. ' +
    'Its segmented mirrors fold up during launch and open once the telescope is in orbit. '.repeat(3) +
    '🔭 The alignment check took a week.';
  const url = 'https://x.com/Example/status/54321?share=private';
  const posts = [];
  let loads = 0;
  p.on('request', r => { if (r.method() === 'POST') posts.push(r.postDataJSON()); });
  await p.route('https://publish.x.com/**', async route => {
    ++loads;
    assert.equal(new URL(route.request().url()).searchParams.get('url'), 'https://x.com/i/status/54321');
    const payload = loads === 1 ? caption + ' @Editor @Camera pic.twitter.com/ABC123' : 'pic.twitter.com/ABC123';
    await route.fulfill({
      headers:{'Access-Control-Allow-Origin':localURL},
      json:{author_url:'https://x.com/Example', html:'<blockquote><p>' + payload + '</p></blockquote>'}
    });
  });
  await p.fill('#post',url);
  await p.waitForTimeout(1150);
  assert.equal(loads,0);
  assert.equal(posts.length,0);
  assert.equal(await p.innerText('#send-label'),'Load X post');
  await p.press('#post','Enter');
  await p.waitForSelector('#source-apply');
  const post = await p.inputValue('#headline'), context = await p.inputValue('#context');
  assert.ok(post.endsWith('…') && [...post].length <= 280);
  assert.equal(post.slice(0,-1) + ' ' + context, caption);
  assert.match(await p.innerText('#source-preview'), /@Editor @Camera/);
  assert.equal(posts.length,0);
  await p.click('#source-apply');
  await p.waitForSelector('.reply');
  assert.deepEqual(posts,[{post,context}]);
  for (const width of [320, 390, 540, 680, 768]) {
    await p.setViewportSize({width, height:844});
    await p.waitForFunction(() => {
      const field = document.querySelector('#post');
      return field.clientHeight > 0 && field.scrollHeight <= field.clientHeight + 3;
    });
    const fits = await p.evaluate(() => {
      const stage = document.querySelector('#stage').getBoundingClientRect();
      const board = document.querySelector('#composer').getBoundingClientRect();
      return [...document.querySelectorAll('.seat')].every(seat => {
        const rect = seat.getBoundingClientRect();
        return rect.top >= board.bottom && rect.bottom <= stage.bottom + 2 &&
          rect.width >= 44 && rect.height >= 44;
      });
    });
    assert.ok(fits, 'seats below the long caption at ' + width + 'px');
  }
  await p.click('#sources');
  await p.fill('#headline',url);
  await p.click('#source-apply');
  await p.waitForFunction(()=>document.querySelector('#source-status').textContent.includes('No public caption'));
  assert.equal(loads,2);
  assert.equal(posts.length,1);
});

test('pasted context stays local, rerolls are fresh and all seats remain accessible', {skip:!live}, async t => {
  const p = await open(t,localURL);
  const sent = [];
  p.on('request', r => {if (r.method() === 'POST') sent.push(r.postDataJSON());});
  await p.click('#sources');
  await p.fill('#headline','A bakery just opened.');
  await p.fill('#context','x'.repeat(1201));
  assert.ok(await p.isDisabled('#source-apply'));
  const context = 'All leftover bread goes to the shelter across the street.';
  await p.fill('#context',context);
  await p.click('#source-apply');
  await p.waitForSelector('.reply');
  const first = await p.textContent('#round-info');
  await p.click('#send');
  await p.waitForSelector('.reply');
  assert.notEqual(await p.textContent('#round-info'),first);
  assert.deepEqual(sent,Array(2).fill({post:'A bakery just opened.',context}));
  assert.equal(await p.locator('.reply').count(),16);
  await p.click('#source-review');
  assert.equal(await p.inputValue('#context'),context);
});
