import fs from 'node:fs';
import path from 'node:path';
import {buildFrontend} from './frontend.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json',
};
const assets = {};
for (const file of buildFrontend({out: 'dist/web', runtime: 'server'})) {
  assets['/' + file] = {body: fs.readFileSync('dist/web/' + file, 'utf8'), type: TYPES[path.extname(file)]};
}

// The Worker is a single script, so shared modules are inlined without their import/export syntax.
const inline = file => fs.readFileSync(file, 'utf8').replace(/^import .*;\r?$/mg, '').replaceAll('export ', '');
const plan = fs.readFileSync('plan-source.json', 'utf8');
fs.mkdirSync('dist/server', {recursive: true});
fs.mkdirSync('dist/.openai', {recursive: true});
fs.writeFileSync('dist/.openai/hosting.json', JSON.stringify(JSON.parse(fs.readFileSync('.openai/hosting.json', 'utf8'))));
fs.writeFileSync('dist/server/index.js', [
  `const ASSETS=${JSON.stringify(assets)};`, `const PLAN=${plan};`,
  inline('core.js'), inline('power.js'), inline('planner.js'),
  fs.readFileSync('worker/stryd.js', 'utf8'), fs.readFileSync('worker/server.js', 'utf8'),
].join('\n'));
console.log('Built Worker with ' + Object.keys(assets).length + ' embedded assets.');
