import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DEFAULTS, groupSteps, makePlan, steps} from '../core.js';
import {buildWeekOption} from '../planner.js';
import {plannedEdit} from '../ui/workout.js';
import {store, plan, weekStats} from '../ui/store.js';

const source = JSON.parse(fs.readFileSync('plan-source.json', 'utf8'));
const blank = () => ({settings: {...DEFAULTS}, edits: {}, logs: {}, activities: [], links: {}});

test('grouped steps keep every rep and all distance', () => {
  const total = list => list.reduce((s, x) => s + x.meters, 0);
  const club = buildWeekOption(source, blank(), 0, 'mon-speed').next;
  for (const w of [...makePlan(source), ...makePlan(source, club.settings, club.edits)].filter(w => w.meters && !w.double)) {
    const all = steps(w, 2160), grouped = groupSteps(all);
    assert.ok(Math.abs(total(all) - grouped.reduce((s, g) => s + g.count * g.meters + (g.count - 1) * (g.rest?.meters || 0), 0)) < 1, w.name);
    assert.ok(grouped.length <= 7, `${w.name}: ${grouped.length} rows`);
  }
  const strides = groupSteps(steps(makePlan(source).find(w => w.strides === 10), 2160));
  assert.deepEqual(strides.map(s => [s.count, s.name]), [[1, 'Easy running'], [10, 'Stride']]);
});

test('logging leaves the plan alone; real plan edits keep untouched values exact', () => {
  const form = values => new Map(Object.entries(values)), get = values => ({get: k => form(values).get(k) ?? null});
  for (const w of makePlan(source)) {
    const shown = {date: w.date, distance: (w.meters / 1000).toFixed(3), ...(w.qualityMeters ? {quality: (w.qualityMeters / 1000).toFixed(3)} : {})};
    assert.equal(plannedEdit(w, get(shown)), null, w.name);
  }
  const w = makePlan(source).find(w => w.qualityMeters);
  const edit = plannedEdit(w, get({date: w.date, distance: '20.000', quality: (w.qualityMeters / 1000).toFixed(3)}));
  assert.deepEqual(edit, {date: w.date, meters: 20000, qualityMeters: w.qualityMeters});
});

test('derived values are reused until the state is replaced', () => {
  store.source = source;
  store.state = blank();
  assert.equal(plan(), plan());
  assert.equal(weekStats(0), weekStats(0));
  const before = plan();
  store.state = {...blank(), logs: {p1: {status: 'completed', meters: 5000}}};
  assert.notEqual(plan(), before);
  assert.equal(weekStats(0).actual, 5000);
});
