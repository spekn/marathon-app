// Entry point: loads the plan and saved state, then routes events to the screens.
import {DEFAULTS} from './core.js';
import {createRuntime, offline} from './ui/runtime.js';
import {store, shell, $, api, change, toast, todayISO, currentWeek, plan} from './ui/store.js';
import {esc, icon, km} from './ui/format.js';
import {todayScreen, planScreen} from './ui/screens.js';
import {enableDragging, isDragging} from './ui/drag.js';
import * as dialog from './ui/dialog.js';
import * as week from './ui/week.js';
import * as workoutDialog from './ui/workout.js';
import * as progress from './ui/progress.js';
import * as settings from './ui/settings.js';
import * as sync from './ui/sync.js';

const SCREENS = {today: ['Today', todayScreen], plan: ['Plan', planScreen], progress: ['Progress', progress.progressScreen], settings: ['Settings', settings.settingsScreen]};

function connectionLabel() {
  const {mode, personal, training} = store.connection;
  return mode === 'local' ? 'On this device' : personal && training ? 'Garmin connected' : personal || training ? 'Garmin partly connected' : 'Garmin not connected';
}

shell.render = () => {
  $('#nav').innerHTML = Object.entries(SCREENS).map(([id, [name]]) => `<button data-action="go" data-view="${id}" ${store.view === id ? 'aria-current="page"' : ''}>${icon(id)}${name}</button>`).join('');
  $('#status').innerHTML = (store.connection.personal ? '<button class="btn" data-action="sync-garmin">Sync Garmin</button>' : '')
    + `<button class="statuslink" data-action="go" data-view="settings">${connectionLabel()}</button>`;
  $('#content').innerHTML = SCREENS[store.view][1]();
};
shell.navigate = view => { store.view = view; shell.render(); window.scrollTo(0, 0); };

function exportCalendar() {
  const text = s => s.replace(/([\\,;])/g, '\\$1'), stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const events = plan().flatMap(w => ['BEGIN:VEVENT', `UID:${w.id}@stride-marathon-2027`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${w.date.replaceAll('-', '')}`,
    `SUMMARY:${text(w.name)}${w.meters ? ` ${km(w.meters)} km` : ''}`, `DESCRIPTION:${text(w.description)}`, 'END:VEVENT']);
  settings.download('stride-marathon.ics', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Stride//Marathon//EN', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR', ''].join('\r\n'), 'text/calendar');
}

const actions = {
  ...dialog.actions, ...week.actions, ...workoutDialog.actions, ...progress.actions, ...settings.actions, ...sync.actions,
  go: b => shell.navigate(b.dataset.view),
  'select-week': b => { store.week = Number(b.dataset.week); shell.navigate('plan'); },
  'export-calendar': exportCalendar,
};
const forms = {...week.forms, ...workoutDialog.forms, ...settings.forms};

document.addEventListener('click', async e => {
  const button = e.target.closest('[data-action]');
  if (!button) return;
  try { await actions[button.dataset.action]?.(button); } catch (error) { toast(error.message); }
});

document.addEventListener('submit', async e => {
  const form = e.target, submit = form.querySelector('[type=submit]');
  e.preventDefault();
  submit.disabled = true;
  try { await forms[form.id]?.(new FormData(form), form); } catch (error) { toast(error.message); } finally { submit.disabled = false; }
});

// A hidden invalid field would block saving without any message, so reveal it.
document.addEventListener('invalid', e => { const details = e.target.closest('details'); if (details) details.open = true; }, true);

document.addEventListener('change', async e => {
  const {id, dataset, value} = e.target;
  try {
    if (id === 'dropmode') store.dropMode = value;
    if (id === 'restore') await settings.restoreBackup(e.target);
    if (id === 'garminfile') await sync.importGarminFile(e.target);
    if (dataset.link) await change(next => { if (value) next.links[dataset.link] = value; else delete next.links[dataset.link]; });
    if (dataset.strydlink) await change(next => {
      const links = next.strydLinks = next.strydLinks || {};
      for (const [key, linked] of Object.entries(links)) if (linked === value) delete links[key];
      if (value) links[dataset.strydlink] = value; else delete links[dataset.strydlink];
    });
  } catch (error) { toast(error.message); }
});

// Entering a distance means the run was done; without this it would save as still planned.
document.addEventListener('input', e => {
  const status = e.target.name === 'actual' && e.target.form.elements.status;
  if (status && e.target.value && status.value === 'planned') status.value = 'completed';
});

$('#dialog').addEventListener('click', e => {
  if (e.target !== $('#dialog')) return;
  const r = e.target.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close();
});

/** Moves to the new day when the app is left open past midnight, without disturbing work in progress. */
function refreshToday() {
  const now = todayISO();
  if (now === store.today || $('#dialog').open || isDragging()) return;
  const following = store.week === currentWeek();
  store.today = now;
  if (following) store.week = currentWeek();
  if (store.view !== 'settings') shell.render();
}

try {
  store.source = await (await fetch('./plan.json')).json();
  store.runtime = createRuntime(store.source);
  const data = await api('/api/state');
  store.state = {...store.state, ...data.state, settings: {...DEFAULTS, ...data.state?.settings}};
  store.revision = data.revision;
  store.connection = data.connection;
  store.week = currentWeek();
  const garmin = new URL(location.href).searchParams.get('garmin');
  if (garmin) {
    store.view = 'settings';
    toast(garmin === 'connected' ? 'Garmin workout sending authorized.' : 'Garmin authorization failed. Please try again.');
    history.replaceState(null, '', location.pathname);
  }
  shell.render();
  enableDragging();
  document.addEventListener('visibilitychange', refreshToday);
  $('#dialog').addEventListener('close', refreshToday);
  setInterval(refreshToday, 30000);
} catch (error) {
  $('#content').innerHTML = `<div class="card pad"><h2>Couldn’t load your training</h2><p>${esc(error.message)}</p><button class="btn" data-action="reload">Try again</button></div>`;
  actions.reload = () => location.reload();
}

if (offline && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
