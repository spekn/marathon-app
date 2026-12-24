// Importing Garmin runs and Stryd power. Buttons for these only appear once connected.
import {isoAdd, normalizeActivity, runningActivity, suggestMatch} from '../core.js';
import {suggestStrydMatch} from '../power.js';
import {store, api, change, toast, plan, planStart} from './store.js';
import {fmt} from './format.js';

const merge = (old, fresh) => [...new Map([...(old || []), ...fresh].map(a => [a.id, a])).values()];

function matchStryd(next, candidates) {
  next.strydLinks = next.strydLinks || {};
  for (const a of candidates) {
    if (next.strydLinks[a.id]) continue;
    const match = suggestStrydMatch(a, next.activities, next.strydLinks);
    if (match) next.strydLinks[a.id] = match;
  }
}

/** Adds Garmin runs, and matches the new ones to the plan. Matches the user already changed are left alone. */
function addRuns(next, activities) {
  const known = new Set(next.activities.map(a => a.id)), fresh = activities.filter(a => !known.has(a.id));
  next.activities = merge(next.activities, activities);
  for (const a of fresh) {
    const match = suggestMatch(a, plan(), next.links);
    if (match) next.links[a.id] = match;
  }
  // A workout logged by hand is the same running as that day's import, so link them rather than count both.
  for (const w of plan()) {
    const log = next.logs[w.id], runs = fresh.filter(a => a.date === w.date && !next.links[a.id]);
    if (log?.status !== 'completed' || !log.meters || !runs.length || Object.values(next.links).includes(w.id)) continue;
    const near = meters => Math.abs(meters - log.meters) / log.meters < .15, one = runs.filter(a => near(a.meters));
    const same = one.length === 1 ? one : near(runs.reduce((s, a) => s + a.meters, 0)) ? runs : [];
    for (const a of same) next.links[a.id] = w.id;
  }
  matchStryd(next, next.strydActivities || []);
  next.lastSync = new Date().toISOString();
  return fresh.length;
}

/** Reads the runs.json made by the Garmin import script. Everything stays in this browser or your own backend. */
export async function importGarminFile(input) {
  const file = input.files[0];
  if (!file) return;
  try {
    if (file.size > 50000000) throw Error('That file is too large.');
    let list;
    try { list = JSON.parse(await file.text()); } catch { list = null; }
    if (!Array.isArray(list) || !list.every(a => a?.activityId)) throw Error('Choose the runs.json file from your Garmin import.');
    const from = isoAdd(planStart(), -28); // The first weeks need four earlier weeks for their load average.
    const runs = list.filter(runningActivity).map(normalizeActivity).filter(a => a.date >= from && a.date <= store.today);
    if (!runs.length) throw Error(`No runs since ${fmt(from)} in that file.`);
    let added = 0;
    await change(next => { added = addRuns(next, runs); });
    toast(`${added} new ${added === 1 ? 'run' : 'runs'} imported${runs.length > added ? `, ${runs.length - added} updated` : ''}. Latest: ${fmt(runs.reduce((d, a) => a.date > d ? a.date : d, from))}.`);
  } finally { input.value = ''; }
}

async function whileBusy(button, run) {
  button.disabled = true;
  try { await run(); } finally { button.disabled = false; }
}

export const actions = {
  'sync-garmin': button => whileBusy(button, async () => {
    const {activities, truncated} = await api('/api/garmin/sync', {startDate: planStart()});
    await change(next => { addRuns(next, activities); });
    toast(`${activities.length} runs imported${truncated ? ' (latest 500)' : ''}.`);
  }),
  'sync-stryd': button => whileBusy(button, async () => {
    const result = await api('/api/stryd/sync', {});
    await change(next => {
      next.strydActivities = merge(next.strydActivities, result.activities);
      matchStryd(next, result.activities);
      next.lastStrydSync = result.syncedAt;
    });
    toast(`${result.activities.length} Stryd runs imported${result.truncated ? ' (500-record limit reached)' : ''}${result.skipped ? ` · ${result.skipped} unsupported records skipped` : ''}.`);
  }),
};
