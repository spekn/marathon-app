// Just enough DOM to load the built app in Node and click through it.
import fs from 'node:fs';

export async function loadApp(folder, respond = () => { throw Error('Unexpected request'); }) {
  const elements = new Map(), listeners = {}, stored = new Map();
  const element = selector => {
    if (!elements.has(selector)) elements.set(selector, {
      innerHTML: '', textContent: '', hidden: false, open: false, dataset: {}, addEventListener() {},
      showModal() { this.open = true; }, close() { this.open = false; },
    });
    return elements.get(selector);
  };
  const storage = {getItem: k => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, String(v)), removeItem: k => stored.delete(k)};
  const globals = {
    document: {querySelector: element, querySelectorAll: () => [], addEventListener(type, fn) { (listeners[type] ||= []).push(fn); }},
    window: {scrollTo() {}}, navigator: {}, localStorage: storage, sessionStorage: storage, history: {replaceState() {}},
    location: {origin: 'https://stride.test', href: 'https://stride.test/', pathname: '/'}, setInterval() {},
    fetch: async path => ({ok: true, json: async () => path === './plan.json' ? JSON.parse(fs.readFileSync(folder + '/plan.json', 'utf8')) : respond(path)}),
  };
  for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, {value, configurable: true, writable: true});
  await import(new URL(`../${folder}/app.js`, import.meta.url));
  const click = async (action, dataset = {}) => {
    const button = {dataset: {action, ...dataset}};
    for (const fn of listeners.click) await fn({target: {closest: () => button}});
  };
  return {element, click, html: selector => element(selector).innerHTML};
}

export const VIEWS = ['today', 'plan', 'progress', 'settings'];
