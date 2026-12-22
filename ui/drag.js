// Dragging workouts between days: native drag and drop for a mouse, pointer events on the handle for touch.
import {store} from './store.js';
import {moveTo} from './week.js';

let dragged = null, touch = null;

const dayAt = el => el?.closest('[data-drop-date]');
function highlight(day) {
  document.querySelectorAll('.drop-target').forEach(el => el.classList.remove('drop-target'));
  day?.classList.add('drop-target');
}
function endDrag() {
  dragged = null;
  highlight(null);
  document.querySelectorAll('.is-dragging').forEach(el => el.classList.remove('is-dragging'));
}

export const isDragging = () => !!(dragged || touch);

export function enableDragging() {
  document.addEventListener('dragstart', e => {
    const el = e.target.closest?.('[data-drag-workout]');
    if (!el || el.getAttribute('draggable') !== 'true') return;
    dragged = el.dataset.dragWorkout;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragged);
    el.classList.add('is-dragging');
  });
  document.addEventListener('dragover', e => {
    const day = dayAt(e.target);
    if (!day || !dragged) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    highlight(day);
  });
  document.addEventListener('drop', async e => {
    const day = dayAt(e.target), id = dragged;
    if (!day || !id) return;
    e.preventDefault();
    endDrag();
    await moveTo(id, day.dataset.dropDate, store.dropMode);
  });
  document.addEventListener('dragend', endDrag);

  document.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    const handle = e.target.closest('[data-drag-handle]');
    if (!handle) return;
    e.preventDefault();
    handle.setPointerCapture?.(e.pointerId);
    touch = {id: handle.dataset.dragHandle, x: e.clientX, y: e.clientY, moved: false, date: null};
  });
  document.addEventListener('pointermove', e => {
    if (!touch) return;
    e.preventDefault();
    if (Math.hypot(e.clientX - touch.x, e.clientY - touch.y) > 8) touch.moved = true;
    if (!touch.moved) return;
    if (e.clientY > window.innerHeight - 85) window.scrollBy(0, 12);
    else if (e.clientY < 85) window.scrollBy(0, -12);
    const day = dayAt(document.elementFromPoint(e.clientX, e.clientY));
    touch.date = day?.dataset.dropDate || null;
    highlight(day);
  });
  document.addEventListener('pointerup', async () => {
    if (!touch) return;
    const {id, date, moved} = touch;
    touch = null;
    highlight(null);
    // A plain tap also fires a click, which opens the day picker.
    if (moved && date) await moveTo(id, date, store.dropMode);
  });
  document.addEventListener('pointercancel', () => { touch = null; highlight(null); });
}
