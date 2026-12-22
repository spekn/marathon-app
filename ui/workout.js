// The workout dialog: prescription, logging and plan edits.
import {estimate, groupSteps, steps} from '../core.js';
import {workoutLocked} from '../planner.js';
import {store, shell, $, api, change, toast, workout, actual, linkedStryd, planStart} from './store.js';
import {esc, fmt, km, rangeKm, stepSize, tag} from './format.js';
import {openDialog, closeDialog} from './dialog.js';
import {strydMetrics} from './power.js';

let selected = null;

const kmInput = meters => (meters / 1000).toFixed(3);

function stepRows(w, raceSeconds) {
  if (!w.meters) return '';
  if (w.double) return w.parts.map((m, i) => `<li><span>${i ? 'PM' : 'AM'} recovery run</span><span>${km(m)} km</span><span class="muted">By feel</span></li>`).join('');
  return groupSteps(steps(w, raceSeconds)).map(s => `<li><span>${esc(s.name)}${s.rest ? `<small>${stepSize(s.rest)} ${esc(s.rest.name.toLowerCase())} between</small>` : ''}</span>
    <span>${s.count > 1 ? s.count + ' × ' : ''}${stepSize(s)}</span><span class="muted">${rangeKm(s.target)}</span></li>`).join('');
}

export function openWorkout(id) {
  selected = id;
  const w = workout(id), log = store.state.logs[id] || {}, {training} = store.connection;
  const raceSeconds = actual(w) && log.raceSeconds ? log.raceSeconds : store.state.settings.raceSeconds;
  const status = log.status || 'planned', option = (value, label) => `<option value="${value}" ${status === value ? 'selected' : ''}>${label}</option>`;
  const power = store.state.activities.filter(a => store.state.links[a.id] === id).map(a => linkedStryd(a.id)).filter(Boolean);
  const estimated = !w.customSteps && (w.intervals || w.strides || w.type === 'lt');
  const size = w.meters ? ` · ${km(w.meters)} km · ≈ ${Math.round(estimate(w, raceSeconds) / 60)} min` : '';
  openDialog(esc(w.name), `${tag(w)} ${fmt(w.date, {weekday: 'short', day: 'numeric', month: 'short'})}${size}`, `
    ${w.meters ? `<ul class="steps">${stepRows(w, raceSeconds)}</ul>` : ''}
    ${power.length ? `<h3>Stryd power</h3>${power.map(strydMetrics).join('')}` : ''}
    <form id="workoutform">
      <div class="fields three">
        <label class="field">Status<select name="status">${option('planned', 'Planned')}${option('completed', 'Completed')}${option('skipped', 'Skipped')}</select></label>
        <label class="field">Distance run (km)<input type="number" min="0.1" max="150" step="0.01" name="actual" inputmode="decimal" value="${log.meters ? Number((log.meters / 1000).toFixed(2)) : ''}"></label>
        <label class="field">Time (minutes)<input type="number" min="1" max="1500" step="0.1" name="minutes" inputmode="decimal" value="${log.seconds ? Math.round(log.seconds / 6) / 10 : ''}"></label>
      </div>
      <label class="field">Notes<textarea name="notes" rows="2" maxlength="3000">${esc(log.notes || '')}</textarea></label>
      <details><summary>Edit planned workout</summary>
        <div class="fields three">
          <label class="field">Date<input type="date" name="date" value="${w.date}" required></label>
          <label class="field">Distance (km)<input type="number" name="distance" min="0" max="100" step="0.001" value="${kmInput(w.meters)}" ${w.double || w.customSteps ? 'readonly' : ''} required></label>
          ${w.qualityMeters ? `<label class="field">Quality part (km)<input type="number" name="quality" min="0.1" max="80" step="0.001" value="${kmInput(w.qualityMeters)}"></label>` : ''}
        </div>
        <p class="hint">Plan: ${esc(w.description)}${estimated ? ' Warm-up, cool-down and recovery splits are estimates.' : ''}</p>
        <button class="btn" type="button" data-action="reset-workout">Reset to original</button>
      </details>
      <div class="actions"><button class="btn primary" type="submit">Save</button>
        ${training && w.meters ? (w.double ? [['am', 'Send AM to Garmin'], ['pm', 'Send PM to Garmin']] : [['single', 'Send to Garmin']]).map(([part, label]) => `<button class="btn" type="button" data-action="send-workout" data-part="${part}">${label}</button>`).join('') : ''}
      </div>
      <p class="hint" id="sendstatus" role="status"></p>
    </form>`);
}

/** Plan fields the user really changed, or null. Logging a run must not turn the plan into an edit. */
export function plannedEdit(w, data) {
  const date = data.get('date'), distance = data.get('distance'), quality = data.get('quality');
  const distanceChanged = distance !== kmInput(w.meters), qualityChanged = quality !== null && quality !== kmInput(w.qualityMeters);
  if (date === w.date && !distanceChanged && !qualityChanged) return null;
  return {
    date,
    meters: distanceChanged ? Number(distance) * 1000 : w.meters,
    qualityMeters: qualityChanged ? Number(quality) * 1000 : w.qualityMeters || 0,
  };
}

async function saveWorkout(data) {
  const id = selected, w = workout(id), edit = plannedEdit(w, data), raceSeconds = store.state.settings.raceSeconds;
  const status = data.get('status'), meters = Number(data.get('actual')) * 1000, seconds = Number(data.get('minutes')) * 60, notes = data.get('notes');
  if (status === 'completed' && !(meters > 0)) throw Error('Enter the distance you ran.');
  if (edit) {
    steps({...w, ...edit}, raceSeconds);
    if (workoutLocked(store.state, w) && edit.date !== w.date) throw Error('Completed workouts and race day cannot be moved.');
    if (edit.date < planStart() || edit.date > store.state.settings.raceDate) throw Error('Keep the workout within the 18-week training block.');
  }
  const done = actual(w), old = store.state.logs[id];
  await change(next => {
    if (edit) next.edits[id] = {...next.edits[id], ...edit};
    if (status === 'planned' && !meters && !seconds && !notes && !done) delete next.logs[id];
    else next.logs[id] = {status, meters, seconds, notes, raceSeconds: done && old?.raceSeconds || raceSeconds};
  });
  closeDialog();
  toast('Saved.' + (edit && store.connection.training ? ' Send the workout again to update Garmin.' : ''));
}

export const actions = {
  'open-workout': b => openWorkout(b.dataset.workout),
  'reset-workout': async () => {
    await change(next => { delete next.edits[selected]; });
    openWorkout(selected);
    toast('Original workout restored.');
  },
  'send-workout': async b => {
    const status = $('#sendstatus');
    b.disabled = true;
    status.textContent = 'Sending to Garmin Connect…';
    try {
      const result = await api('/api/garmin/send', {workoutId: selected, part: b.dataset.part});
      status.textContent = result.message;
    } catch (e) {
      status.textContent = e.message;
    } finally { b.disabled = false; }
  },
};

export const forms = {workoutform: saveWorkout};
