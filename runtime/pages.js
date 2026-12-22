// Runtime for GitHub Pages: local browser storage, or a standalone backend once connected.
// The build copies this file to ui/runtime.js.
import {createPagesRuntime} from '../pages-runtime.js';

export const offline = true;

export function createRuntime(source) {
  return createPagesRuntime({source, storage: localStorage, session: sessionStorage});
}
