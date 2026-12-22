// App state, persistence and values derived from the plan.
import {DEFAULTS, isoAdd, makePlan} from '../core.js';
import {weekAdvice} from '../planner.js';

export const todayISO = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());

export const store = {
  source: null, runtime: null, revision: null, connection: {},
  state: {
    settings: {...DEFAULTS}, edits: {}, logs: {}, activities: [], links: {}, lastSync: null,
    strydActivities: [], strydLinks: {}, lastStrydSync: null, weekChoices: {},
  },
  view: 'today', week: 0, today: todayISO(), dropMode: 'swap', lastMove: null, busy: false,
};

// app.js fills these in, so screens can ask for a redraw without importing the shell.
export const shell = {render() {}, navigate() {}};

export const $ = selector => document.querySelector(selector);

export function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, 6500);
}

export const api = (path, body, method) => store.runtime.request(path, body, method);

export async function save(next) {
  if (store.busy) throw Error('Please wait for the current save.');
  store.busy = true;
  try {
    const result = await api('/api/state', {state: next, revision: store.revision}, 'PUT');
    store.state = next;
    store.revision = result.revision;
    store.lastMove = null;
  } finally {
    store.busy = false;
  }
}

/** Edits a copy of the state, saves it, then redraws. State objects are never changed in place. */
export async function change(edit) {
  const next = structuredClone(store.state);
  edit(next);
  await save(next);
  shell.render();
}

// Derived values are cached until the state object is replaced.
let cachedFor = null, cache = new Map();
function derived(key, compute) {
  if (cachedFor !== store.state) { cachedFor = store.state; cache = new Map(); }
  if (!cache.has(key)) cache.set(key, compute());
  return cache.get(key);
}

export const plan = () => derived('plan', () => Object.freeze(makePlan(store.source, store.state.settings, store.state.edits)));
export const workout = id => plan().find(w => w.id === id);
export const adviceFor = n => derived('advice' + n, () => weekAdvice(store.source, store.state, n));

export const planStart = () => isoAdd(store.state.settings.raceDate, -125);
export const bounds = n => [isoAdd(planStart(), n * 7), isoAdd(planStart(), n * 7 + 6)];
export const currentWeek = () => Math.max(0, Math.min(17, Math.floor((Date.parse(store.today) - Date.parse(planStart())) / 604800000)));
export const daysToRace = () => Math.max(0, Math.ceil((Date.parse(store.state.settings.raceDate) - Date.parse(store.today)) / 86400000));

/** What was actually run for a workout: matched activities first, then a manual log. */
export function actual(w) {
  const {activities, links, logs} = store.state;
  const linked = activities.filter(a => links[a.id] === w.id);
  if (linked.length) return {meters: linked.reduce((s, a) => s + a.meters, 0), seconds: linked.reduce((s, a) => s + a.seconds, 0)};
  return logs[w.id]?.status === 'completed' ? logs[w.id] : null;
}

export const isSkipped = w => store.state.logs[w.id]?.status === 'skipped' && !actual(w);

export const weekStats = n => derived('stats' + n, () => {
  const {activities, links, logs} = store.state, [start, end] = bounds(n);
  const workouts = plan().filter(w => w.week === n), linked = new Set(Object.values(links));
  const imported = activities.filter(a => a.date >= start && a.date <= end).reduce((s, a) => s + a.meters, 0);
  const logged = workouts.filter(w => !linked.has(w.id) && logs[w.id]?.status === 'completed').reduce((s, w) => s + logs[w.id].meters, 0);
  return {
    planned: workouts.reduce((s, w) => s + w.meters, 0),
    actual: imported + logged,
    complete: workouts.filter(w => actual(w)).length,
    sessions: workouts.filter(w => w.meters).length,
  };
});

export const linkedStryd = id => (store.state.strydActivities || []).find(a => store.state.strydLinks?.[a.id] === id);
