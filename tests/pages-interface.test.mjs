import test from 'node:test';
import assert from 'node:assert/strict';
import {loadApp, VIEWS} from './fake-dom.mjs';

test('GitHub Pages boots and renders every view without a server or login', async () => {
  const app = await loadApp('dist/pages');
  assert.match(app.html('#status'), /On this device/);
  for (const view of VIEWS) {
    await app.click('go', {view});
    assert.ok(app.html('#content').length > 500, view);
    assert.doesNotMatch(app.html('#content'), /undefined|NaN/, view);
    assert.doesNotMatch(app.html('#content') + app.html('#status'), /sync-garmin/, 'Sync stays hidden until Garmin is connected');
  }
  assert.match(app.html('#content'), /id="backendform"/);
  assert.doesNotMatch(app.html('#content'), /id="personalform"/);
});
