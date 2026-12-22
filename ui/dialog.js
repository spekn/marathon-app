import {$} from './store.js';

/** Fills and opens the shared dialog. `title`, `meta` and `body` are HTML. */
export function openDialog(title, meta, body) {
  const dialog = $('#dialog');
  dialog.innerHTML = `<div class="dialoghead"><div><h2>${title}</h2><p class="muted">${meta}</p></div>
    <button class="btn square" data-action="close-dialog" aria-label="Close">×</button></div><div class="dialogbody">${body}</div>`;
  if (!dialog.open) dialog.showModal();
}

export const closeDialog = () => $('#dialog').close();

export const actions = {'close-dialog': closeDialog};
