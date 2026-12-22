// Settings: training paces, data, and connections.
import {duration, pace, zones} from '../core.js';
import {store, shell, $, api, change, save, toast, plan, actual, currentWeek} from './store.js';
import {esc, pageHead, range} from './format.js';

const link = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
const lastImport = date => date ? 'Last import ' + esc(new Date(date).toLocaleString('en-GB')) : 'Nothing imported yet';
const connection = (title, on, body) => `<details class="connection"><summary><span>${title}</span><span class="${on ? 'done' : 'muted'}">${on ? 'Connected' : 'Not connected'}</span></summary>${body}</details>`;

function pacesCard() {
  const {raceSeconds, raceGoal} = store.state.settings, z = zones(raceSeconds);
  const rows = [['Recovery', null], ['General aerobic', z.ga], ['Long run', z.long], ['Marathon pace', z.mp], ['Threshold', z.lt], ['VO₂ max', z.vo2], ['Strides', null]];
  return `<section class="card pad"><h2>Training paces <span class="muted">/km</span></h2>
    <table><tbody>${rows.map(([name, target]) => `<tr><th scope="row">${name}</th><td>${range(target)}</td></tr>`).join('')}</tbody></table>
    <form id="paceform"><div class="fields">
      <label class="field">Recent 10K (mm:ss)<input name="raceTime" value="${pace(raceSeconds)}" pattern="[0-9]{1,3}:[0-5][0-9]" required></label>
      <label class="field">Marathon goal (h:mm:ss)<input name="goal" value="${esc(raceGoal)}" placeholder="Optional" pattern="[0-9]:[0-5][0-9]:[0-5][0-9]"></label></div>
      <p class="hint">Your 10K suggests a ${duration(raceSeconds * 4.68)} marathon. Completed workouts keep the paces they were run at.</p>
      <button class="btn primary" type="submit">Update paces</button></form></section>`;
}

function dataCard() {
  const local = store.connection.mode === 'local';
  return `<section class="card pad"><h2>Your data</h2>
    <p>${local ? 'Saved in this browser only. Clearing browser data deletes it, so export a backup now and then.' : 'Saved on your server and shared between your devices.'}</p>
    ${store.connection.storage === false ? '<p class="error">Server storage is unavailable.</p>' : ''}
    <div class="actions"><button class="btn" data-action="export-backup">Export backup</button>
      <label class="btn">Restore backup<input type="file" id="restore" accept="application/json" class="sr"></label>
      ${store.state.activities.length ? '<button class="btn" data-action="delete-activities">Delete imported runs</button>' : ''}</div>
    <p class="hint">Plan: Pfitzinger 18-week, 55–70 miles, from ${link('https://www.expl.space/plan', 'EXPL.SPACE')}. Paces based on ${link('https://joeyp.github.io/Pfitz-Pace-Tool/', 'Pfitz Pace Tool')}.</p></section>`;
}

const backendForm = () => connection('Sync backend', store.runtime.hasBackend(), `
  <p>Garmin and Stryd sync need your own backend. ${link('https://github.com/spekn/marathon-app#standalone-backend', 'Setup guide')}. Export a backup first: connecting switches to the backend’s records.</p>
  <form id="backendform"><label class="field">Backend URL<input type="url" name="url" value="${esc(store.runtime.backendUrl())}" placeholder="https://stride-api.example.workers.dev" required></label>
    <label class="field">Access key<input type="password" name="access" autocomplete="off" minlength="32" required><small>Kept for this browser session only.</small></label>
    <div class="actions"><button class="btn primary" type="submit">Connect</button>${store.runtime.hasBackend() ? '<button class="btn" type="button" data-action="disconnect-backend">Return to local mode</button>' : ''}</div></form>`);

const garminImport = () => connection('Garmin: import runs', store.connection.personal, `
  <form id="personalform"><label class="field">Personal API key<input type="password" name="key" autocomplete="off" required><small>Not your Garmin password. ${link('https://developer.garmin.com/gc-developer-program/personal/personal-faq', 'How to get a key')}</small></label>
    <div class="actions"><button class="btn primary" type="submit">Connect</button>${store.connection.personal ? '<button class="btn" type="button" data-action="sync-garmin">Sync now</button><button class="btn" type="button" data-action="disconnect-personal">Remove key</button>' : ''}</div></form>
  <p class="hint">${lastImport(store.state.lastSync)}</p>`);

const garminPublish = () => connection('Garmin: send workouts', store.connection.training, `
  <p>Register this redirect URL in your Garmin developer app:<br><code>${esc(store.connection.backendUrl || location.origin)}/api/garmin/callback</code></p>
  <form id="trainingform"><label class="field">Client ID<input name="clientId" autocomplete="off" required></label><label class="field">Client secret<input type="password" name="clientSecret" autocomplete="off" required></label>
    <div class="actions"><button class="btn primary" type="submit">Save &amp; authorize</button>${store.connection.training ? '<button class="btn" type="button" data-action="disconnect-training">Disconnect</button>' : ''}</div></form>`);

const strydImport = () => connection('Stryd: import power', store.connection.stryd, `
  <form id="strydform"><label class="field">Bearer token<input type="password" name="token" required autocomplete="off"><small>Encrypted on the server. Replace it when your Stryd session expires.</small></label>
    <label class="field">Account ID (optional)<input name="userId" autocomplete="off"></label>
    <div class="actions"><button class="btn primary" type="submit">Connect</button>${store.connection.stryd ? '<button class="btn" type="button" data-action="sync-stryd">Sync now</button><button class="btn" type="button" data-action="disconnect-stryd">Remove token</button>' : ''}</div></form>
  <details><summary>Where to find these</summary><ol><li>Sign in to ${link('https://www.stryd.com/powercenter/', 'Stryd PowerCenter')} on a computer.</li><li>Open Developer Tools → Network, reload, and open Calendar.</li>
    <li>Select the <strong>calendar</strong> request to <strong>api.stryd.com</strong>.</li><li>The token follows <strong>Bearer</strong> in the Authorization header. The account ID sits between <strong>/users/</strong> and <strong>/calendar</strong> in the URL.</li></ol><p>Only use your own session, and never share the token.</p></details>
  <p class="hint">${lastImport(store.state.lastStrydSync)}. This uses an unofficial Stryd API that can change.</p>`);

export function settingsScreen() {
  const local = store.connection.mode === 'local';
  return pageHead('Settings', local ? 'Saved on this device' : 'Saved on your server')
    + `<div class="columns">${pacesCard()}<div class="stack">${dataCard()}<section class="card pad"><h2>Connections</h2>
      ${store.connection.mode ? backendForm() : ''}${local ? '' : garminImport() + garminPublish() + strydImport()}</section></div></div>`;
}

const disconnect = (path, body, key, message) => async () => {
  await api(path, body);
  store.connection[key] = false;
  shell.render();
  toast(message);
};

export const actions = {
  'export-backup': () => download('stride-backup.json', JSON.stringify({version: 1, state: store.state}, null, 2)),
  'delete-activities': async () => {
    if (!confirm('Delete all imported runs from Stride? Your Garmin data stays as it is.')) return;
    await change(next => { next.activities = []; next.links = {}; next.lastSync = null; });
    toast('Imported runs deleted from Stride.');
  },
  'disconnect-backend': () => { store.runtime.disconnect(); location.reload(); },
  'disconnect-personal': disconnect('/api/garmin/disconnect', {kind: 'personal'}, 'personal', 'Key removed. Imported runs were kept.'),
  'disconnect-training': disconnect('/api/garmin/disconnect', {kind: 'training'}, 'training', 'Garmin workout sending disconnected.'),
  'disconnect-stryd': disconnect('/api/stryd/disconnect', {}, 'stryd', 'Token removed. Imported power data was kept.'),
};

export const forms = {
  async paceform(data) {
    const [minutes, rest] = data.get('raceTime').split(':').map(Number), seconds = minutes * 60 + rest;
    if (seconds < 600 || seconds > 7200) throw Error('Enter a 10K time between 10:00 and 120:00.');
    await change(next => {
      for (const w of plan()) if (actual(w) && !next.logs[w.id]?.raceSeconds) next.logs[w.id] = {...next.logs[w.id], raceSeconds: next.settings.raceSeconds};
      next.settings.raceSeconds = seconds;
      next.settings.raceGoal = data.get('goal');
    });
    toast('Paces updated.' + (store.connection.training ? ' Re-send workouts to update Garmin.' : ''));
  },
  async backendform(data) { await store.runtime.connect(data.get('url'), data.get('access')); location.reload(); },
  async personalform(data) {
    await api('/api/garmin/connect', {key: data.get('key')});
    store.connection.personal = true;
    shell.render();
    toast('Garmin connected. Sync to import runs.');
  },
  async trainingform(data) { location.assign((await api('/api/garmin/authorize', {clientId: data.get('clientId'), clientSecret: data.get('clientSecret')})).url); },
  async strydform(data) {
    await api('/api/stryd/connect', {token: data.get('token'), userId: data.get('userId')});
    store.connection.stryd = true;
    shell.render();
    toast('Stryd connected. Sync to import power data.');
  },
};

export async function restoreBackup(input) {
  const file = input.files[0];
  if (!file) return;
  try {
    if (file.size > 2000000) throw Error('That backup is too large.');
    const backup = JSON.parse(await file.text());
    if (backup.version !== 1 || !backup.state?.settings || !Array.isArray(backup.state.activities)) throw Error('Choose a Stride backup file.');
    if (!confirm('Replace your current training records with this backup?')) return;
    await save(backup.state);
    store.week = currentWeek();
    shell.render();
    toast('Backup restored.');
  } finally { input.value = ''; }
}

export function download(name, data, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([data], {type})), a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
