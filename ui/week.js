// The week board, moving workouts, and the run-club adjustment dialog.
import {isoAdd} from '../core.js';
import {WEEK_OPTIONS, defaultClubConfig, buildWeekOption, scheduleWarnings, workoutLocked} from '../planner.js';
import {store, shell, $, api, save, toast, plan, workout, adviceFor, bounds, weekStats, actual, isSkipped} from './store.js';
import {esc, fmt, km, shortDetail, OPTION_NAMES} from './format.js';
import {openDialog, closeDialog} from './dialog.js';

const weekDates = n => Array.from({length: 7}, (_, d) => isoAdd(bounds(n)[0], d));

function boardWorkout(w) {
  const locked = workoutLocked(store.state, w), done = actual(w), detail = shortDetail(w, store.state.settings.raceSeconds);
  const status = done ? `<span class="done">✓ ${km(done.meters)} km</span>` : isSkipped(w) ? '<span class="muted">Skipped</span>' : '';
  return `<article class="run t-${w.type}${isSkipped(w) ? ' skipped' : ''}" data-drag-workout="${w.id}" draggable="${!locked}">
    <button type="button" class="run-open" data-action="open-workout" data-workout="${w.id}">
      <strong>${esc(w.name)}</strong>
      <span class="run-km">${w.meters ? km(w.meters) + ' km' : 'Rest'}</span>
      ${detail ? `<span class="run-detail">${esc(detail)}</span>` : ''}${status}${w.adaptation ? '<span class="run-detail">Adjusted</span>' : ''}
    </button>
    ${locked ? '' : `<button type="button" class="drag-handle" data-action="open-move" data-drag-handle="${w.id}" aria-label="Move ${esc(w.name)}" title="Drag to another day, or click to choose one">⠿</button>`}
  </article>`;
}

function boardDay(date, workouts) {
  const today = date === store.today;
  return `<section class="day${today ? ' is-today' : ''}" data-drop-date="${date}">
    <header><strong>${fmt(date, {weekday: 'short'})}</strong><span>${fmt(date, {day: 'numeric'})}</span>${today ? '<span class="sr">Today</span>' : ''}</header>
    <div class="day-runs">${workouts.map(boardWorkout).join('') || '<span class="muted">Free</span>'}</div>
  </section>`;
}

export function weekCard(n) {
  const s = weekStats(n), choice = store.state.weekChoices?.[n], warnings = scheduleWarnings(store.source, store.state, n);
  const workouts = plan().filter(w => w.week === n);
  const percent = s.planned ? Math.min(100, s.actual / s.planned * 100) : 0;
  return `<section class="card week">
    <div class="weekhead">
      <div class="weeknav">
        <button class="btn square" data-action="step-week" data-step="-1" aria-label="Previous week" ${n === 0 ? 'disabled' : ''}>‹</button>
        <h2>Week ${n + 1} <span class="muted">${fmt(bounds(n)[0])} – ${fmt(bounds(n)[1])}</span></h2>
        <button class="btn square" data-action="step-week" data-step="1" aria-label="Next week" ${n === 17 ? 'disabled' : ''}>›</button>
      </div>
      <div class="weekprogress">
        <span><strong>${km(s.actual)}</strong> / ${km(s.planned)} km</span>
        <span class="bar" aria-hidden="true"><i style="width:${percent}%"></i></span>
        <span>${s.complete}/${s.sessions} runs</span>
        <span class="muted">${esc(choice ? OPTION_NAMES[choice.option] : adviceFor(n).focus)}</span>
      </div>
      <div class="actions">
        ${store.lastMove ? '<button class="btn" data-action="undo-move">Undo move</button>' : ''}
        <label class="inline">On drop <select id="dropmode" title="Swap exchanges two days. Move leaves the other workout in place.">
          <option value="swap" ${store.dropMode === 'swap' ? 'selected' : ''}>Swap</option><option value="move" ${store.dropMode === 'move' ? 'selected' : ''}>Move</option>
        </select></label>
        <button class="btn" data-action="open-club" data-week="${n}">Run club</button>
      </div>
    </div>
    <div class="board">${weekDates(n).map(date => boardDay(date, workouts.filter(w => w.date === date).sort((a, b) => a.index - b.index))).join('')}</div>
    ${warnings.length ? `<details class="warnings"><summary>${warnings.length} scheduling ${warnings.length === 1 ? 'note' : 'notes'}</summary><ul>${warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul></details>` : ''}
  </section>`;
}

/* Moving workouts */

async function plannerAction(name, data) {
  const result = await api('/api/planner/' + name, {...data, revision: store.revision});
  store.state = {...store.state, ...result.state};
  store.revision = result.revision;
  store.lastMove = null;
  shell.render();
}

const resendHint = () => store.connection.training ? ' Re-send it to update Garmin.' : '';

export async function moveTo(id, date, mode) {
  const before = store.state;
  if (workout(id)?.date === date) return;
  try {
    await plannerAction('move', {workoutId: id, date, mode});
    store.lastMove = before;
    shell.render();
    toast((mode === 'swap' ? 'Days swapped.' : 'Workout moved.') + resendHint());
  } catch (e) { toast(e.message); }
}

export function openMoveDialog(id) {
  const w = workout(id);
  if (!w || workoutLocked(store.state, w)) return toast('Completed workouts and race day cannot be moved.');
  openDialog(`Move ${esc(w.name)}`, `Week ${w.week + 1}`, `
    <label class="field">Action<select id="dialogmovemode"><option value="swap">Swap with that day’s workout</option><option value="move">Move only</option></select></label>
    <div class="move-days">${weekDates(w.week).map(date => `<button class="btn" data-action="move-workout" data-workout="${w.id}" data-date="${date}" ${date === w.date ? 'disabled' : ''}>
      <strong>${fmt(date, {weekday: 'short'})}</strong><span>${plan().filter(a => a.date === date).map(a => esc(a.name)).join(' + ') || 'Free'}</span></button>`).join('')}</div>`);
}

/* Run-club adjustments */

let proposal = null, proposalRevision = null;

function clubFields(option, config) {
  if (option === 'original') return '';
  const field = (label, name, min, max, step = 1) => `<label class="field">${label}<input type="number" name="${name}" value="${config[name]}" min="${min}" max="${max}" step="${step}" required></label>`;
  const club = option === 'mon-speed'
    ? field('Club warm-up (km)', 'speedWarmupKm', 1, 10, .1) + field('Cool-down minimum (km)', 'cooldownKm', .5, 10, .1) + field('Reps in total (2 sets)', 'speedReps', 2, 20, 2)
      + field('Rep distance (m)', 'speedMeters', 100, 1600, 100) + field('Jog distance (m)', 'recoveryMeters', 50, 800, 50) + field('Between sets (seconds)', 'setRestSeconds', 0, 600, 30)
    : field('Warm-up: 2 park laps (km)', 'thresholdWarmupKm', 1, 12, .1) + field('Cool-down minimum (km)', 'cooldownKm', .5, 10, .1) + field('Marathon tempo (km)', 'mtKm', 0, 10, .1)
      + field('Half-marathon tempo (km)', 'hmKm', 0, 8, .1) + field('Threshold (km)', 'ltKm', .1, 8, .1);
  return `<details><summary>Edit club session and hills</summary>
    <div class="fields">${field('Hill reps (0 = none)', 'hillReps', 0, 6)}${field('Minutes per hill rep', 'hillMinutes', 1, 10)}${field('Incline (%)', 'hillGrade', 0, 10, .5)}${field('Hill speed (km/h)', 'hillSpeedKmh', 5, 25, .5)}${club}</div>
    <p class="hint">Hill speed only estimates distance; the target is threshold effort. The club session is a template, so match it to this week’s real one.</p>
    <button class="btn" type="submit">Update preview</button></details>`;
}

const optionHint = (option, recommended) => option === recommended ? 'Recommended this week'
  : option === 'original' ? 'Keep the source schedule' : option === 'mon-speed' ? 'Hard days back to back' : 'One easy day between hard days';

export function openClubDialog(n, option = null, config = null) {
  const advice = adviceFor(n);
  option = option || advice.recommended;
  const settings = {...defaultClubConfig(store.source, store.state, n), ...(config || {})};
  let error = '';
  proposal = null;
  proposalRevision = store.revision;
  try { proposal = buildWeekOption(store.source, store.state, n, option, settings); } catch (e) { error = e.message; }
  const side = w => `<div><span class="muted">${fmt(w.date, {weekday: 'short'})} · ${km(w.meters)} km</span><br>${esc(w.name)}</div>`;
  const preview = error ? `<p class="error">${esc(error)}</p>` : `
    <p class="volume">${km(proposal.beforeMeters)} km <span class="muted">→</span> <strong>${km(proposal.afterMeters)} km</strong></p>
    ${proposal.changes.map(c => `<div class="preview-change">${side(c.before)}<span class="muted">→</span>${side(c.after)}</div>`).join('') || '<p class="muted">No changes to the current week.</p>'}
    ${proposal.warnings.length ? `<details open><summary>Training notes</summary><ul>${proposal.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul></details>` : ''}`;
  openDialog('Fit in run club', `Week ${n + 1} · ${esc(advice.focus)}`, `
    <div class="options">${WEEK_OPTIONS.map(o => `<button type="button" class="option" data-action="choose-club" data-option="${o}" data-week="${n}" aria-pressed="${o === option}">
      <strong>${esc(OPTION_NAMES[o])}</strong><span>${optionHint(o, advice.recommended)}</span></button>`).join('')}</div>
    <form id="clubform" data-option="${option}" data-week="${n}">${clubFields(option, settings)}</form>
    ${preview}
    <div class="actions">
      <button class="btn primary" data-action="apply-club" ${proposal?.changes.length ? '' : 'disabled'}>Apply to this week</button>
      ${store.state.weekChoices?.[n] ? `<button class="btn" data-action="undo-club" data-week="${n}">Undo last adjustment</button>` : ''}
    </div>`);
}

export const actions = {
  'step-week': b => { store.week = Math.max(0, Math.min(17, store.week + Number(b.dataset.step))); shell.render(); },
  'open-move': b => openMoveDialog(b.dataset.dragHandle),
  'move-workout': async b => { await moveTo(b.dataset.workout, b.dataset.date, $('#dialogmovemode').value); closeDialog(); },
  'undo-move': async () => {
    if (!store.lastMove) return;
    await save(store.lastMove);
    shell.render();
    toast('Move undone.');
  },
  'open-club': b => openClubDialog(Number(b.dataset.week)),
  'choose-club': b => openClubDialog(Number(b.dataset.week), b.dataset.option),
  'apply-club': async b => {
    if (!proposal) return;
    if (store.revision !== proposalRevision) throw Error('Your plan changed. Reopen the weekly preview.');
    b.disabled = true;
    try {
      await plannerAction('apply', {week: proposal.week, option: proposal.option, config: proposal.config});
      closeDialog();
      toast('Week adjusted.' + (store.connection.training ? ' Re-send changed workouts to update Garmin.' : ''));
    } finally { b.disabled = false; }
  },
  'undo-club': async b => {
    await plannerAction('undo', {week: Number(b.dataset.week)});
    closeDialog();
    toast('Previous week restored.');
  },
};

export const forms = {
  clubform: (data, form) => openClubDialog(Number(form.dataset.week), form.dataset.option, Object.fromEntries([...data.entries()].map(([k, v]) => [k, Number(v)]))),
};
