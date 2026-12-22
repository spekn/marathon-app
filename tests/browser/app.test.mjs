// Runs the built GitHub Pages app in an installed Chrome (or set BROWSER_CHANNEL=msedge).
import {describe, test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {serve} from '../../scripts/serve.mjs';

const KEY = 'stride-marathon-pages-v1', VIEWS = ['Today', 'Plan', 'Progress', 'Settings'];
let server, browser, url;

before(async () => {
  server = await serve('dist/pages');
  url = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || 'chrome'});
});
after(async () => { await browser?.close(); server?.close(); });

/** Opens the app on Tuesday 22 December 2026, in week 6. */
async function open(t, {width = 1440, height = 900, time = '2026-12-22T10:00:00+01:00', state, ...options} = {}) {
  const context = await browser.newContext({viewport: {width, height}, timezoneId: 'Europe/Amsterdam', ...options});
  context.setDefaultTimeout(8000);
  t.after(() => context.close());
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.clock.install({time: new Date(time)});
  if (state) await context.addInitScript(([key, value]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, [KEY, JSON.stringify({revision: 'seed', state})]);
  await page.goto(url);
  await page.locator('.board').waitFor();
  return page;
}
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key))?.state, KEY);
const go = (page, name) => page.locator('#nav').getByRole('button', {name}).click();
const day = (page, date) => page.locator(`[data-drop-date="${date}"]`);
const blank = {settings: {raceDate: '2027-03-21', raceSeconds: 2160, raceGoal: '', longRunDay: 0}, edits: {}, logs: {}, activities: [], links: {}, strydActivities: [], strydLinks: {}, weekChoices: {}};

describe('app in a real browser', {concurrency: 4}, () => {
test('dragging swaps two days, survives a reload, and can be undone', async t => {
  const page = await open(t);
  await day(page, '2026-12-22').locator('.run').dragTo(day(page, '2026-12-23'));
  await day(page, '2026-12-23').getByText('General aerobic').waitFor();
  await day(page, '2026-12-22').getByText('Medium-long run').waitFor();
  await page.getByRole('button', {name: 'Undo move'}).click();
  await day(page, '2026-12-22').getByText('General aerobic').waitFor();
  await day(page, '2026-12-22').locator('.run').dragTo(day(page, '2026-12-23'));
  await day(page, '2026-12-23').getByText('General aerobic').waitFor();
  await page.reload();
  await day(page, '2026-12-23').getByText('General aerobic').waitFor();
});

test('the move handle works by touch on a phone', async t => {
  const page = await open(t, {width: 375, height: 812, hasTouch: true, isMobile: true});
  await day(page, '2026-12-22').locator('.drag-handle').tap();
  await page.locator('#dialog [data-date="2026-12-24"]').tap();
  await day(page, '2026-12-24').getByText('General aerobic').waitFor();
  await day(page, '2026-12-22').getByText('Recovery run').waitFor();
});

test('dragging the handle works by touch on a phone', async t => {
  const page = await open(t, {width: 375, height: 812, hasTouch: true, isMobile: true});
  const middle = async locator => { const b = await locator.boundingBox(); return {x: b.x + b.width / 2, y: b.y + b.height / 2}; };
  const from = await middle(day(page, '2026-12-22').locator('.drag-handle')), to = await middle(day(page, '2026-12-23'));
  const cdp = await page.context().newCDPSession(page), touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints});
  await touch('touchStart', [from]);
  for (let i = 1; i <= 5; i++) await touch('touchMove', [{x: from.x + (to.x - from.x) * i / 5, y: from.y + (to.y - from.y) * i / 5}]);
  await touch('touchEnd', []);
  await day(page, '2026-12-23').getByText('General aerobic').waitFor();
  assert.equal(await page.locator('#dialog').isVisible(), false);
});

test('logging a run is saved without turning the plan into an edit', async t => {
  const page = await open(t);
  await page.getByRole('button', {name: 'Open & log'}).click();
  await page.getByLabel('Distance run (km)').fill('13.1');
  assert.equal(await page.getByLabel('Status').inputValue(), 'completed');
  await page.getByLabel('Time (minutes)').fill('62');
  await page.getByRole('button', {name: 'Save'}).click();
  await day(page, '2026-12-22').getByText('✓ 13.1 km').waitFor();
  const state = await saved(page);
  assert.deepEqual(state.edits, {});
  assert.equal(Object.values(state.logs)[0].meters, 13100);
  await page.reload();
  await day(page, '2026-12-22').getByText('✓ 13.1 km').waitFor();
});

test('editing the planned distance changes the plan and nothing else', async t => {
  const page = await open(t);
  await page.getByRole('button', {name: 'Open & log'}).click();
  await page.getByText('Edit planned workout').click();
  await page.getByLabel('Distance (km)', {exact: true}).fill('10');
  await page.getByRole('button', {name: 'Save'}).click();
  await day(page, '2026-12-22').getByText('10.0 km').waitFor();
  const state = await saved(page);
  assert.equal(Object.values(state.edits)[0].meters, 10000);
  assert.deepEqual(state.logs, {});
});

test('the day and week roll over when the app stays open past midnight', async t => {
  const page = await open(t, {time: '2026-12-27T23:58:00+01:00'});
  await page.getByRole('heading', {name: 'Sunday 27 December'}).waitFor();
  await page.clock.runFor(180000);
  await page.getByRole('heading', {name: 'Monday 28 December'}).waitFor();
  await page.getByRole('heading', {name: /^Week 7/}).waitFor();
});

test('run-club adjustments apply and undo', async t => {
  const page = await open(t);
  await page.getByRole('button', {name: 'Run club'}).click();
  await page.getByRole('button', {name: /Tuesday hills/}).click();
  await page.getByRole('button', {name: 'Apply to this week'}).click();
  await day(page, '2026-12-24').getByText('Club threshold').waitFor();
  await page.getByRole('button', {name: 'Run club'}).click();
  await page.getByRole('button', {name: 'Undo last adjustment'}).click();
  await day(page, '2026-12-22').getByText('General aerobic').waitFor();
});

test('a backup made before the redesign restores, and exports again', async t => {
  const page = await open(t);
  const old = {...blank, edits: {p36: {date: '2026-12-22', meters: 12875, qualityMeters: 0}}, logs: {p36: {status: 'completed', meters: 12900, seconds: 3600, notes: 'Easy', raceSeconds: 2160}},
    activities: [{id: 'g1', name: 'Morning <b>run</b>', date: '2026-12-21', meters: 8000, seconds: 2400, hr: 140}]};
  page.on('dialog', d => d.accept());
  await go(page, 'Settings');
  await page.locator('#restore').setInputFiles({name: 'stride-backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({version: 1, state: old}))});
  await page.getByText('Backup restored.').waitFor();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', {name: 'Export backup'}).click()]);
  const exported = JSON.parse(await fs.readFile(await file.path(), 'utf8'));
  assert.deepEqual(exported.state.logs, old.logs);
  assert.deepEqual(exported.state.activities, old.activities);
  await go(page, 'Progress');
  await page.getByText('Morning <b>run</b>').waitFor();
});

test('opens offline after the first visit', async t => {
  const page = await open(t);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.context().setOffline(true);
  await page.reload();
  await page.locator('.board').waitFor();
});

test('Today fits one desktop screen', async t => {
  const page = await open(t);
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight));
});

for (const width of [360, 390, 768, 1024, 1440]) {
  test(`text is readable and nothing overflows at ${width} px`, async t => {
    const activities = [{id: 'g1', name: 'A long activity name '.repeat(6), date: '2026-12-21', meters: 8000, seconds: 2400, hr: 140}];
    const strydActivities = [{id: 's1', name: 'Power run', date: '2026-12-21', startedAt: '2026-12-21T08:00:00Z', meters: 8000, seconds: 2400, averagePower: 250, maxPower: 320, criticalPower: 290, rss: 60}];
    const page = await open(t, {width, state: {...blank, activities, strydActivities}});
    const check = label => page.evaluate(label => {
      const parse = s => (s.match(/[\d.]+/g) || []).map(Number);
      const lum = c => c.slice(0, 3).map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4).reduce((s, x, i) => s + x * [.2126, .7152, .0722][i], 0);
      const background = el => { for (; el; el = el.parentElement) { const c = parse(getComputedStyle(el).backgroundColor); if (c.length === 3) return c; } return [0, 0, 0]; };
      const problems = [], root = document.querySelector('dialog[open]') || document.body;
      if (document.documentElement.scrollWidth > document.documentElement.clientWidth) problems.push(label + ': page scrolls sideways');
      if (root.scrollWidth > root.clientWidth) problems.push(label + ': content overflows');
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = walker.currentNode.textContent.trim(), el = walker.currentNode.parentElement;
        if (!text || !el.checkVisibility() || el.closest('.sr, option, script, dialog:not([open]), :disabled')) continue;
        const style = getComputedStyle(el), a = lum(parse(style.color)), b = lum(background(el));
        if (parseFloat(style.fontSize) < 12) problems.push(`${label}: ${style.fontSize} "${text}"`);
        if ((Math.max(a, b) + .05) / (Math.min(a, b) + .05) < 4.5) problems.push(`${label}: low contrast "${text}"`);
      }
      return problems;
    }, label);
    for (const view of VIEWS) {
      await go(page, view);
      assert.deepEqual(await check(view), []);
    }
    await go(page, 'Today');
    await page.getByRole('button', {name: 'Open & log'}).click();
    assert.deepEqual(await check('Workout'), []);
    await page.getByRole('button', {name: 'Close'}).click();
    await page.getByRole('button', {name: 'Run club'}).click();
    assert.deepEqual(await check('Run club'), []);
  });
}
});
