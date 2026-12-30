import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { enterFullscreen, exitFullscreen, fullscreenLaunch } from '../src/ui/fullscreen.js';

function display(t, { mobile = true, installed = false } = {}) {
  const events = [];
  const root = {
    async requestFullscreen() {
      events.push('enter');
      document.fullscreenElement = root;
    },
  };
  globalThis.document = {
    documentElement: root,
    async exitFullscreen() {
      events.push('exit');
      document.fullscreenElement = null;
    },
  };
  globalThis.window = {
    matchMedia: query => ({ matches: query === '(pointer: coarse)' ? mobile : installed }),
  };
  globalThis.screen = {
    orientation: { lock: async mode => events.push(mode), unlock: () => events.push('unlock') },
  };
  t.after(() => {
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.screen;
  });
  return { root, events };
}

test('mobile requests fullscreen within the gesture and locks landscape after entry', async t => {
  const { events } = display(t);
  const entering = enterFullscreen();
  assert.deepEqual(events, ['enter']);
  assert.equal(await entering, true);
  assert.equal(await exitFullscreen(), true);
  assert.deepEqual(events, ['enter', 'landscape', 'exit', 'unlock']);
});

test('installed fullscreen launch needs no second fullscreen request', async t => {
  const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url)));
  assert.equal(manifest.display, 'fullscreen');
  assert.equal(manifest.orientation, 'landscape');
  const { events } = display(t, { installed: true });
  assert.equal(fullscreenLaunch(), true);
  assert.equal(await enterFullscreen(), true);
  assert.deepEqual(events, ['landscape']);
});

test('manual desktop fullscreen leaves the display orientation alone', async t => {
  const { events } = display(t, { mobile: false });
  await enterFullscreen();
  await exitFullscreen();
  assert.deepEqual(events, ['enter', 'exit']);
});

test('unsupported or denied fullscreen leaves rotation alone', async t => {
  const { root, events } = display(t);
  root.requestFullscreen = async () => { throw new Error('Denied'); };
  assert.equal(await enterFullscreen(), false);
  delete root.requestFullscreen;
  assert.equal(await enterFullscreen(), false);
  assert.deepEqual(events, []);
});

test('WebKit fullscreen works when the orientation lock is unavailable', async t => {
  const { root, events } = display(t);
  root.webkitRequestFullscreen = root.requestFullscreen;
  document.webkitExitFullscreen = document.exitFullscreen;
  delete root.requestFullscreen;
  delete document.exitFullscreen;
  screen.orientation.lock = async () => { throw new Error('Unsupported'); };
  assert.equal(await enterFullscreen(), true);
  assert.equal(await exitFullscreen(), true);
  assert.deepEqual(events, ['enter', 'exit', 'unlock']);
});
