import test from 'node:test';
import assert from 'node:assert/strict';
import {loadApp, VIEWS} from './fake-dom.mjs';

test('server build renders every view, club option and all 126 workout dialogs', async () => {
  const app = await loadApp('dist/web', path => {
    assert.equal(path, '/api/state');
    return {state: null, revision: null, connection: {personal: false, training: false, storage: true}};
  });
  assert.match(app.html('#content'), /days to go/);
  for (const view of VIEWS) {
    await app.click('go', {view});
    assert.ok(app.html('#content').length > 500, view);
    assert.doesNotMatch(app.html('#content'), /undefined|NaN/, view);
  }
  assert.match(app.html('#content'), /id="personalform"/);
  assert.match(app.html('#content'), /id="strydform"/);
  for (let n = 0; n < 18; n++) {
    await app.click('open-club', {week: String(n)});
    assert.match(app.html('#dialog'), /Apply to this week/);
    assert.doesNotMatch(app.html('#dialog'), /undefined|NaN/);
    for (const option of ['original', 'mon-speed', 'tue-threshold']) {
      await app.click('choose-club', {option, week: String(n)});
      assert.doesNotMatch(app.html('#dialog'), /undefined|NaN/);
    }
  }
  for (let i = 0; i < 126; i++) {
    app.element('#dialog').innerHTML = '';
    await app.click('open-workout', {workout: 'p' + i});
    assert.match(app.html('#dialog'), /id="workoutform"/, 'p' + i);
    assert.doesNotMatch(app.html('#dialog'), /undefined|NaN/, 'p' + i);
  }
});
