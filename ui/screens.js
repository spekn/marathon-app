// Today and Plan.
import {estimate, zones} from '../core.js';
import {store, plan, weekStats, adviceFor, bounds, currentWeek, daysToRace, actual, isSkipped, WEEKS} from './store.js';
import {esc, fmt, km, range, tag, phase, pageHead, stepLine, OPTION_NAMES} from './format.js';
import {weekCard} from './week.js';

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
