// Text and small HTML helpers shared by the screens.
import {pace, steps, groupSteps, zones} from '../core.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const fmt = (date, options = {day: 'numeric', month: 'short'}) => new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', options);
export const km = meters => (meters / 1000).toFixed(1);
export const watts = n => n == null ? '—' : Math.round(n) + ' W';

export function range(target) {
  if (!target) return 'By feel';
  const [fast, slow] = target.map(pace);
  return fast === slow ? fast : fast + '–' + slow;
}
export const rangeKm = target => range(target) + (target ? ' /km' : '');

const TYPES = {
  hill: 'Uphill threshold', hm: 'Half marathon', rest: 'Rest', ga: 'Aerobic', recovery: 'Recovery', long: 'Endurance',
  mp: 'Marathon pace', lt: 'Threshold', vo2: 'VO₂ max', race: 'Race', tuneup: 'Tune-up',
};
export const tag = w => `<span class="tag t-${w.type}">${TYPES[w.type]}</span>`;
export const phase = n => n < 6 ? 'Endurance' : n < 12 ? 'Lactate threshold' : n < 15 ? 'Race preparation' : 'Taper';

export const OPTION_NAMES = {
  original: 'Keep original Pfitz', 'mon-speed': 'Monday hills + Tuesday speed', 'tue-threshold': 'Tuesday hills + Thursday threshold',
};

const ICONS = {
  today: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M7 2v4m10-4v4M3 10h18"/>',
  plan: '<path d="M9 5h12M9 12h12M9 19h12M3 5h.01M3 12h.01M3 19h.01"/>',
  progress: '<path d="M3 3v18h18M7 16l4-5 4 2 6-8"/>',
  settings: '<path d="M4 7h2m6 0h8M4 17h9m6 0h1"/><circle cx="9" cy="7" r="3"/><circle cx="16" cy="17" r="3"/>',
};
export const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

export const pageHead = (title, meta, actions = '') =>
  `<div class="pagehead"><h1>${title}</h1><p>${meta}</p>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;

export function stepSize(s) {
  if (s.seconds) return Math.floor(s.seconds / 60) + (s.seconds % 60 ? ':' + String(s.seconds % 60).padStart(2, '0') : '') + ' min';
  return s.meters < 1000 ? Math.round(s.meters) + ' m' : km(s.meters) + ' km';
}

/** One-line prescription, such as "Easy running 11.0 km · 10 × 100 m stride". */
export function stepLine(w, raceSeconds) {
  if (!w.meters) return 'No running today';
  if (w.double) return `AM ${km(w.parts[0])} km · PM ${km(w.parts[1])} km`;
  return groupSteps(steps(w, raceSeconds)).map(s => s.count > 1 ? `${s.count} × ${stepSize(s)} ${s.name.toLowerCase().replace(/^(stride|rep)$/, '$1s')}` : `${s.name} ${stepSize(s)}`).join(' · ');
}

/** The key detail for a workout in the week board. */
export function shortDetail(w, raceSeconds) {
  if (w.double) return `AM ${km(w.parts[0])} + PM ${km(w.parts[1])}`;
  if (w.customSteps) return 'Structured';
  if (w.intervals) return `${w.intervals.count} × ${w.intervals.meters} m`;
  if (w.qualityMeters) return `${km(w.qualityMeters)} km ${w.type === 'lt' ? 'threshold' : 'at MP'}`;
  if (w.strides) return `${w.strides} × 100 m strides`;
  return w.meters ? rangeKm(zones(raceSeconds)[w.type]) : '';
}
