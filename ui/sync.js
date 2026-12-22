// Importing Garmin runs and Stryd power. Buttons for these only appear once connected.
import {suggestMatch} from '../core.js';
import {suggestStrydMatch} from '../power.js';
import {store, api, change, toast, plan, planStart} from './store.js';

const merge = (old, fresh) => [...new Map([...(old || []), ...fresh].map(a => [a.id, a])).values()];

function matchStryd(next, candidates) {
  next.strydLinks = next.strydLinks || {};
  for (const a of candidates) {
    if (next.strydLinks[a.id]) continue;
    const match = suggestStrydMatch(a, next.activities, next.strydLinks);
    if (match) next.strydLinks[a.id] = match;
  }
}

async function whileBusy(button, run) {
  button.disabled = true;
  try { await run(); } finally { button.disabled = false; }
}

export const actions = {
  'sync-garmin': button => whileBusy(button, async () => {
    const {activities, truncated} = await api('/api/garmin/sync', {startDate: planStart()});
    await change(next => {
      next.activities = merge(next.activities, activities);
      for (const a of activities) {
        if (next.links[a.id]) continue;
        const match = suggestMatch(a, plan(), next.links);
        if (match) next.links[a.id] = match;
      }
      matchStryd(next, next.strydActivities || []);
      next.lastSync = new Date().toISOString();
    });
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
