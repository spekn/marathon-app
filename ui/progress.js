// Progress: a week summary, charts for all 18 weeks, then the runs of the selected week.
import {duration, pace} from '../core.js';
import {store, shell, $, plan, weekStats, weekTraining, earlierLoad, bounds, currentWeek, actual, linkedStryd, WEEKS} from './store.js';
import {esc, fmt, km, tag, pageHead, watts} from './format.js';
import {powerSection} from './power.js';

const ZONES = [1, 2, 3, 4, 5];
const time = seconds => `${Math.floor(Math.round(seconds / 60) / 60)}:${String(Math.round(seconds / 60) % 60).padStart(2, '0')}`;
const selected = () => store.progressWeek ?? currentWeek();
const total = zones => zones.reduce((sum, seconds) => sum + seconds, 0);

function share(seconds, all) {
  const percent = seconds / all * 100;
  return percent > 0 && percent < 1 ? '<1%' : Math.round(percent) + '%';
}

/** One tappable column per week. `draw` returns {bars, tip} for a week. */
function weekChart(name, title, legend, draw) {
  return `<section class="card pad"><div class="cardhead"><h2>${title}</h2><span class="legend">${legend}</span></div>
    <div class="chart">${WEEKS.map(n => {
      const {bars, tip} = draw(n), text = `Week ${n + 1}: ${tip}`;
      return `<button class="col${n === currentWeek() ? ' now' : ''}" data-action="progress-week" data-chart="${name}" data-week="${n}" aria-pressed="${n === selected()}" aria-label="${text}" data-tip="${text}">${bars}<span>${n + 1}</span></button>`;
    }).join('')}</div></section>`;
}

function distanceChart() {
  const max = Math.max(...WEEKS.flatMap(n => [weekStats(n).planned, weekStats(n).actual]));
  return weekChart('distance', 'Distance', '<i class="planned"></i>Planned <i class="fill"></i>Run', n => {
    const s = weekStats(n);
    return {tip: `${km(s.actual)} of ${km(s.planned)} km`,
      bars: `<i class="planned" style="height:${s.planned / max * 100}%"></i><i class="fill" style="height:${s.actual / max * 100}%"></i>`};
  });
}

function zoneChart() {
  return weekChart('zones', 'Heart rate zones', ZONES.map(z => `<i class="z${z}"></i>Z${z}`).join(' '), n => {
    const {zones} = weekTraining(n), all = zones && total(zones);
    if (!all) return {tip: 'no heart rate data', bars: ''};
    return {tip: zones.map((s, i) => `Z${i + 1} ${share(s, all)}`).join(' · '),
      bars: `<b class="stack-bar">${ZONES.map(z => zones[z - 1] ? `<b class="z${z}" style="flex-grow:${zones[z - 1] / all}"></b>` : '').join('')}</b>`};
  });
}

function loadChart() {
  const max = Math.max(1, ...WEEKS.flatMap(n => [weekTraining(n).load || 0, earlierLoad(n) || 0]));
  return weekChart('load', 'Load', '<i class="fill"></i>Week <i class="average"></i>Average of 4 weeks before', n => {
    const {load} = weekTraining(n), average = n <= currentWeek() ? earlierLoad(n) : null;
    return {tip: load == null ? 'no load data' : Math.round(load) + (average == null ? '' : ` · average before ${Math.round(average)}`),
      bars: `<i class="fill" style="height:${(load || 0) / max * 100}%"></i>${average == null ? '' : `<i class="average" style="bottom:${average / max * 100}%"></i>`}`};
  });
}

function zoneTable({zones, withoutZones}) {
  const all = zones && total(zones);
  if (!all) return '<p class="muted">No heart rate data for this week.</p>';
  return `<div class="zones">${ZONES.map(z => `<div><span>Z${z}</span><span class="zonebar"><i class="z${z}" style="width:${zones[z - 1] / all * 100}%"></i></span><strong class="num">${share(zones[z - 1], all)}</strong><span class="num muted">${time(zones[z - 1])}</span></div>`).join('')}</div>
    ${withoutZones ? `<p class="hint">${withoutZones} ${withoutZones === 1 ? 'run has' : 'runs have'} no heart rate data.</p>` : ''}`;
}

function activityRow(a) {
  const power = linkedStryd(a.id)?.averagePower, near = plan().filter(w => w.meters && Math.abs(Date.parse(w.date) - Date.parse(a.date)) <= 7 * 86400000);
  const facts = [fmt(a.date, {weekday: 'short', day: 'numeric', month: 'short'}), duration(a.seconds), a.meters ? pace(a.seconds / (a.meters / 1000)) + ' /km' : null, a.hr ? a.hr + ' bpm' : null,
    a.load != null ? 'load ' + Math.round(a.load) : null, power != null ? watts(power) : null];
  return `<div class="activity"><div><strong>${esc(a.name)}</strong><p class="muted">${facts.filter(Boolean).join(' · ')}</p></div><span class="num">${km(a.meters)} km</span>
    <label><span class="sr">Planned workout</span><select data-link="${esc(a.id)}"><option value="">Unplanned run</option>
      ${near.map(w => `<option value="${w.id}" ${store.state.links[a.id] === w.id ? 'selected' : ''}>${fmt(w.date)} · ${esc(w.name)} · ${km(w.meters)} km</option>`).join('')}</select></label></div>`;
}

function loggedRow(w) {
  const log = store.state.logs[w.id];
  return `<button class="activity" data-action="open-workout" data-workout="${w.id}"><div><strong>${esc(w.name)}</strong><p class="muted">${fmt(w.date, {weekday: 'short', day: 'numeric', month: 'short'})}${log.seconds ? ` · ${duration(log.seconds)}${log.meters ? ` · ${pace(log.seconds / (log.meters / 1000))} /km` : ''}` : ''} · Logged by hand</p></div>
    <span class="num">${km(log.meters)} km</span>${tag(w)}</button>`;
}

function weekRuns() {
  const n = selected(), t = weekTraining(n);
  const rows = [...t.activities.map(a => ({date: a.date, at: a.startedAt || '', html: activityRow(a)})), ...t.logged.map(w => ({date: w.date, at: '', html: loggedRow(w)}))]
    .sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));
  return `<section class="card pad"><h2>Runs in week ${n + 1}</h2>${rows.map(r => r.html).join('') || '<p class="muted">No runs in this week.</p>'}</section>`;
}

function weekDetail() {
  const n = selected(), s = weekStats(n), t = weekTraining(n), average = earlierLoad(n), [start, end] = bounds(n), runs = t.activities.length + t.logged.length;
  const facts = [
    ['Distance', `${km(s.actual)} km`, `of ${km(s.planned)} planned`],
    ['Time', time(t.seconds), `${runs} ${runs === 1 ? 'run' : 'runs'}`],
    ['Load', t.load == null ? '—' : Math.round(t.load), average == null || n > currentWeek() ? '' : `${Math.round(average)} average before`],
    ['Longest', `${km(t.longest)} km`, ''],
  ];
  return `<section class="card pad weekdetail"><div class="cardhead"><h2>Week ${n + 1} <span class="muted">${fmt(start)} – ${fmt(end)}${n === currentWeek() ? ' · so far' : ''}</span></h2>
      <div class="weeknav"><button class="btn square" data-action="progress-week" data-week="${n - 1}" aria-label="Previous week" ${n ? '' : 'disabled'}>‹</button>
        <button class="btn square" data-action="progress-week" data-week="${n + 1}" aria-label="Next week" ${n < 17 ? '' : 'disabled'}>›</button></div></div>
    <div class="weekdetail-body"><dl class="facts">${facts.map(([name, value, note]) => `<div><dt>${name}</dt><dd>${value}</dd>${note ? `<dd class="note">${note}</dd>` : ''}</div>`).join('')}</dl>
      <div><h3>Time in heart rate zones</h3>${zoneTable(t)}</div></div></section>`;
}

export function progressScreen() {
  const weeks = WEEKS.map(weekTraining), distance = WEEKS.reduce((sum, n) => sum + weekStats(n).actual, 0), {lastSync} = store.state;
  return pageHead('Progress', `<strong>${km(distance)} km</strong> run · <strong>${plan().filter(w => actual(w)).length}</strong> planned workouts done · longest <strong>${km(Math.max(...weeks.map(w => w.longest)))} km</strong>`,
    `${lastSync ? `<span class="hint">Imported ${esc(new Date(lastSync).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}))}</span>` : ''}
     <label class="btn">Import Garmin runs<input type="file" id="garminfile" accept=".json,application/json" class="sr"></label>`)
    + weekDetail()
    + `<div class="charts">${distanceChart()}${zoneChart()}${loadChart()}</div>`
    + weekRuns()
    + powerSection();
}

export const actions = {
  'progress-week': button => {
    const {chart, week} = button.dataset;
    store.progressWeek = Number(week) === currentWeek() ? null : Number(week);
    shell.render();
    if (!chart) return;
    // Redrawing replaces the button, so put the keyboard back where it was and show the details.
    $(`[data-chart="${chart}"][data-week="${week}"]`)?.focus({preventScroll: true});
    $('.weekdetail .cardhead')?.scrollIntoView({block: 'nearest'});
  },
};
