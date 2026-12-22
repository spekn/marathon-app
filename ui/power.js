// Stryd power, shown on the Progress screen and in matched workouts.
import {duration} from '../core.js';
import {store} from './store.js';
import {esc, fmt, km, watts} from './format.js';

export const strydMetrics = a => `<dl class="facts">
  <div><dt>Average</dt><dd>${watts(a.averagePower)}</dd></div><div><dt>Maximum</dt><dd>${watts(a.maxPower)}</dd></div>
  <div><dt>CP that day</dt><dd>${watts(a.criticalPower)}</dd></div><div><dt>Stress</dt><dd>${a.rss == null ? '—' : Math.round(a.rss) + ' RSS'}</dd></div></dl>`;

function powerRow(a) {
  const nearby = store.state.activities.filter(g => Math.abs(Date.parse(g.date) - Date.parse(a.date)) <= 86400000);
  const facts = [a.meters == null ? null : km(a.meters) + ' km', a.seconds == null ? null : duration(a.seconds),
    a.averagePower != null && a.criticalPower ? Math.round(a.averagePower / a.criticalPower * 100) + '% of CP' : null].filter(Boolean).join(' · ');
  return `<div class="activity"><div><strong>${esc(a.name)}</strong><p class="muted">${fmt(a.date)}${facts ? ' · ' + facts : ''}</p></div>
    ${strydMetrics(a)}
    <label><span class="sr">Matching Garmin activity</span><select data-strydlink="${esc(a.id)}"><option value="">No Garmin match</option>
      ${nearby.map(g => `<option value="${esc(g.id)}" ${store.state.strydLinks?.[a.id] === g.id ? 'selected' : ''}>${esc(fmt(g.date) + ' · ' + g.name + ' · ' + km(g.meters) + ' km')}</option>`).join('')}</select></label></div>`;
}

/** Hidden until there is something to show, so it takes no room without Stryd. */
export function powerSection() {
  const runs = (store.state.strydActivities || []).slice().sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  if (!runs.length && !store.connection.stryd) return '';
  const recent = runs.filter(a => a.averagePower != null).slice(0, 18).reverse(), max = Math.max(1, ...recent.map(a => a.averagePower));
  return `<section class="card pad"><div class="cardhead"><h2>Average power by run</h2>
      ${store.connection.stryd ? '<button class="btn" data-action="sync-stryd">Sync Stryd</button>' : ''}</div>
    ${recent.length ? `<div class="chart power">${recent.map(a => `<div class="col" tabindex="0" data-tip="${esc(fmt(a.date) + ' · ' + watts(a.averagePower))}"><i class="fill" style="height:${a.averagePower / max * 100}%"></i><span>${fmt(a.date, {day: 'numeric'})}</span></div>`).join('')}</div>` : '<p class="muted">No power data yet.</p>'}
    ${runs.map(powerRow).join('')}</section>`;
}
