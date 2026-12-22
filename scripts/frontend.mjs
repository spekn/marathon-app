// Assembles the browser app. Both targets ship identical files, except for ui/runtime.js.
import fs from 'node:fs';
import path from 'node:path';

const ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><rect width="192" height="192" rx="40" fill="#131a16"/><path d="M45 140L105 48h43l-60 92z" fill="#c8ee72"/></svg>';
const MANIFEST = {
  name: 'Stride · Marathon training', short_name: 'Stride', start_url: './', scope: './', display: 'standalone',
  background_color: '#0c110e', theme_color: '#0c110e',
  icons: [{src: './icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any'}],
};

/** Writes the app to `out` and returns the served paths. `extra` lists more root files to copy. */
export function buildFrontend({out, runtime, extra = []}) {
  fs.rmSync(out, {recursive: true, force: true, maxRetries: 5, retryDelay: 100});
  const files = [];
  const write = (name, body) => {
    fs.mkdirSync(path.dirname(`${out}/${name}`), {recursive: true});
    fs.writeFileSync(`${out}/${name}`, body);
    files.push(name);
  };
  write('index.html', fs.readFileSync('app.html'));
  for (const name of ['app.js', 'styles.css', 'core.js', 'planner.js', 'power.js', ...extra]) write(name, fs.readFileSync(name));
  for (const name of fs.readdirSync('ui').sort()) write(`ui/${name}`, fs.readFileSync(`ui/${name}`));
  write('ui/runtime.js', fs.readFileSync(`runtime/${runtime}.js`));
  write('plan.json', fs.readFileSync('plan-source.json'));
  write('icon.svg', ICON);
  write('manifest.webmanifest', JSON.stringify(MANIFEST));
  return files;
}
