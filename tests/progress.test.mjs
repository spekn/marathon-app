import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {normalizeActivity, validTraining} from '../core.js';
import {store, weekTraining, earlierLoad, bounds} from '../ui/store.js';

store.source = JSON.parse(fs.readFileSync('plan-source.json', 'utf8'));
const use = (activities, more = {}) => { store.state = {...store.state, logs: {}, links: {}, ...more, activities}; };
const run = (id, date, load, zones = [600, 600, 0, 0, 0]) => ({id, date, meters: 10000, seconds: 3000, load, zones});

test('Garmin zones and load are kept separately, and missing values stay missing', () => {
  const garmin = {activityId: 1, startTimeLocal: '2026-12-21 18:00:00', distance: 10000, duration: 3000, averageHR: 150, activityTrainingLoad: 96.5,
    hrTimeInZone_1: 10.4, hrTimeInZone_2: 20, hrTimeInZone_3: 30, hrTimeInZone_4: 40, hrTimeInZone_5: 50.6};
  assert.deepEqual(normalizeActivity(garmin).zones, [10, 20, 30, 40, 51]);
  assert.equal(normalizeActivity(garmin).load, 96.5);
  const bare = normalizeActivity({activityId: 2, startTimeLocal: '2026-12-21 18:00:00', distance: 10000, duration: 3000});
  assert.equal(bare.zones, null);
  assert.equal(bare.load, null);
});

test('stored zones and load are checked, and older runs without them stay valid', () => {
  assert.ok(validTraining({}));
  assert.ok(validTraining({load: 0, zones: [0, 0, 0, 0, 1]}));
  for (const bad of [{load: '9'}, {load: -1}, {zones: [1, 2, 3, 4]}, {zones: [1, 2, 3, 4, '<b>']}, {zones: 'x'}]) assert.ok(!validTraining(bad), JSON.stringify(bad));
});

test('a week adds up its runs and counts those without heart rate', () => {
  assert.deepEqual(bounds(5), ['2026-12-21', '2026-12-27']);
  use([run('a', '2026-12-21', 100, [1, 2, 3, 4, 5]), run('b', '2026-12-27', 50, [10, 0, 0, 0, 0]), run('c', '2026-12-22', null, null), run('other', '2026-12-28', 999)]);
  const week = weekTraining(5);
  assert.deepEqual(week.zones, [11, 2, 3, 4, 5]);
  assert.deepEqual([week.load, week.seconds, week.longest, week.withoutZones], [150, 9000, 10000, 1]);
  assert.deepEqual([weekTraining(9).load, weekTraining(9).zones], [null, null]);
});

test('a hand-logged workout counts once when its Garmin run is linked', () => {
  const log = {p36: {status: 'completed', meters: 10000, seconds: 3000}};
  use([], {logs: log});
  assert.equal(weekTraining(5).seconds, 3000);
  use([run('a', '2026-12-22', 80)], {logs: log, links: {a: 'p36'}});
  assert.equal(weekTraining(5).seconds, 3000);
});

test('the load average uses the four weeks before, and only when they were imported', () => {
  use([run('a', '2026-10-20', 400), run('b', '2026-10-27', 200), run('d', '2026-11-10', 200), run('e', '2026-11-17', 1000)]);
  assert.equal(earlierLoad(0), 200, 'a rest week counts as zero; this week is left out');
  assert.equal(earlierLoad(-1), null);
});
