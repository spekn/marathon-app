// Today, Plan and Progress.
import {duration, estimate, pace, zones} from '../core.js';
import {store, plan, weekStats, adviceFor, bounds, currentWeek, daysToRace, actual, isSkipped, linkedStryd} from './store.js';
import {esc, fmt, km, range, tag, phase, pageHead, stepLine, watts, OPTION_NAMES} from './format.js';
import {weekCard} from './week.js';
import {powerSection} from './power.js';

const WEEKS = Array.from({length: 18}, (_, n) => n);

function nextRun() {
  const runs = plan().filter(w => w.meters).sort((a, b) => a.date.localeCompare(b.date));
  return runs.find(w => w.date >= store.today && !actual(w) && !isSkipped(w)) || runs.at(-1);
}

export function todayScreen() {
  const week = currentWeek(), run = nextRun(), raceSeconds = store.state.settings.raceSeconds, isToday = run.date === store.today;
  const target = zones(raceSeconds)[run.type];
  return pageHead(fmt(store.today, {weekday: 'long', day: 'numeric', month: 'long'}),
    `Week ${week + 1}/18 · ${phase(week)} · ${km(weekStats(week).planned)} km · <strong>${daysToRace()} days to go</strong>`)
    + `<section class="card nextrun t-${run.type}">
      <div class="nextrun-main"><span class="label">${isToday ? 'Today' : 'Next · ' + fmt(run.date, {weekday: 'short', day: 'numeric', month: 'short'})}</span>
        <h2>${esc(run.name)}</h2><p class="muted">${esc(stepLine(run, raceSeconds))}</p></div>
      <dl class="facts"><div><dt>Distance</dt><dd>${km(run.meters)} km</dd></div><div><dt>Pace /km</dt><dd>${range(target)}</dd></div><div><dt>Time</dt><dd>≈ ${Math.round(estimate(run, raceSeconds) / 60)} min</dd></div></dl>
      <button class="btn primary" data-action="open-workout" data-workout="${run.id}">Open &amp; log</button>
    </section>` + weekCard(store.week);
}

function weekRow(n) {
  const s = weekStats(n), choice = store.state.weekChoices?.[n], most = Math.max(...WEEKS.map(i => weekStats(i).planned));
  return `<button class="weekrow" data-action="select-week" data-week="${n}" aria-pressed="${n === store.week}">
    <strong>${n + 1}</strong><span class="muted">${fmt(bounds(n)[0])}${n === currentWeek() ? ' <em>now</em>' : ''}</span>
    <span>${esc(choice ? OPTION_NAMES[choice.option] : adviceFor(n).focus)}</span><span class="muted wide">${phase(n)}</span>
    <span class="volume-bar" aria-hidden="true"><i style="width:${s.planned / most * 100}%"><b style="width:${s.planned ? Math.min(100, s.actual / s.planned * 100) : 0}%"></b></i></span>
    <span class="num">${s.actual ? km(s.actual) + ' / ' : ''}${km(s.planned)} km</span></button>`;
}

export const planScreen = () => pageHead('Plan', `18 weeks · ${fmt(bounds(0)[0])} – ${fmt(store.state.settings.raceDate, {day: 'numeric', month: 'short', year: 'numeric'})}`, '<button class="btn" data-action="export-calendar">Export calendar</button>')
  + weekCard(store.week) + `<section class="card weeklist" aria-label="All weeks">${WEEKS.map(weekRow).join('')}</section>`;

function distanceChart() {
  const max = Math.max(...WEEKS.flatMap(n => [weekStats(n).planned, weekStats(n).actual]));
  return `<section class="card pad"><div class="cardhead"><h2>Weekly distance</h2><span class="legend"><i class="planned"></i>Planned <i class="fill"></i>Completed</span></div>
    <div class="chart">${WEEKS.map(n => {
      const s = weekStats(n);
      return `<div class="col${n === currentWeek() ? ' now' : ''}" tabindex="0" data-tip="Week ${n + 1}: ${km(s.actual)} of ${km(s.planned)} km">
        <i class="planned" style="height:${s.planned / max * 100}%"></i><i class="fill" style="height:${s.actual / max * 100}%"></i><span>${n + 1}</span></div>`;
    }).join('')}</div></section>`;
}

function activityRow(a) {
  const power = linkedStryd(a.id)?.averagePower, near = plan().filter(w => w.meters && Math.abs(Date.parse(w.date) - Date.parse(a.date)) <= 7 * 86400000);
  const facts = [fmt(a.date), duration(a.seconds), a.meters ? pace(a.seconds / (a.meters / 1000)) + ' /km' : null, a.hr ? a.hr + ' bpm' : null, power != null ? watts(power) : null];
  return `<div class="activity"><div><strong>${esc(a.name)}</strong><p class="muted">${facts.filter(Boolean).join(' · ')}</p></div><span class="num">${km(a.meters)} km</span>
    <label><span class="sr">Planned workout</span><select data-link="${esc(a.id)}"><option value="">Unplanned run</option>
      ${near.map(w => `<option value="${w.id}" ${store.state.links[a.id] === w.id ? 'selected' : ''}>${fmt(w.date)} · ${esc(w.name)} · ${km(w.meters)} km</option>`).join('')}</select></label></div>`;
}

function loggedRow(w) {
  const log = store.state.logs[w.id];
  return `<button class="activity" data-action="open-workout" data-workout="${w.id}"><div><strong>${esc(w.name)}</strong><p class="muted">${fmt(w.date)}${log.seconds ? ` · ${duration(log.seconds)} · ${pace(log.seconds / (log.meters / 1000))} /km` : ''} · Logged by hand</p></div>
    <span class="num">${km(log.meters)} km</span>${tag(w)}</button>`;
}

export function progressScreen() {
  const {activities, logs, links} = store.state, linked = new Set(Object.values(links));
  const logged = plan().filter(w => logs[w.id]?.status === 'completed' && !linked.has(w.id));
  const rows = [...activities.map(a => ({date: a.date, html: activityRow(a)})), ...logged.map(w => ({date: w.date, html: loggedRow(w)}))].sort((a, b) => b.date.localeCompare(a.date));
  const total = WEEKS.reduce((s, n) => s + weekStats(n).actual, 0), longest = Math.max(0, ...activities.map(a => a.meters), ...logged.map(w => logs[w.id].meters));
  return pageHead('Progress', `<strong>${km(total)} km</strong> run · <strong>${plan().filter(w => actual(w)).length}</strong> planned workouts done · longest <strong>${km(longest)} km</strong>`)
    + distanceChart()
    + `<section class="card pad"><h2>Runs</h2>${rows.map(r => r.html).join('') || '<p class="muted">No runs yet. Open a workout to log one.</p>'}</section>`
    + powerSection();
}
