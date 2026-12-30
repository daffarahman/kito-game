import test from 'node:test';
import assert from 'node:assert/strict';
import { clearGame } from '../src/saves.js';

const models = [
  { slug: 'car' },
  { slug: 'shuttle', storageKey: 'shuttle-carrier-kit-v2', previousStorageKey: 'shuttle-carrier-kit-v1' },
];

function storage(keys) {
  const items = new Map(keys.map(k => [k, 'saved']));
  return {
    get length() { return items.size; },
    key: i => [...items.keys()][i],
    getItem: k => items.get(k) ?? null,
    setItem: (k, v) => items.set(k, v),
    removeItem: k => items.delete(k),
  };
}

test('a confirmed fresh start deletes only Kito data, including placements and old save versions', () => {
  const saved = storage(['kito:workshop', 'kito:room-layout-v1', 'kito:room-layout-v3', 'kito:copy:one',
    'kito:kit:one:place', 'kito:paint-kits-v1', 'monzo:current-model', 'monzo:saved-colors', 'model-kit:car:v1',
    'model-kit:car:v1:place', 'shuttle-carrier-kit-v2', 'shuttle-carrier-kit-v1:place', 'other-app']);
  clearGame(models, saved);
  assert.equal(saved.length, 1);
  assert.equal(saved.getItem('other-app'), 'saved');
});

test('failure during a reset restores the previous data', () => {
  const saved = storage(['kito:workshop', 'kito:current-copy']);
  const remove = saved.removeItem;
  saved.removeItem = key => {
    if (key === 'kito:current-copy') throw new Error('Storage unavailable');
    remove(key);
  };
  assert.throws(() => clearGame(models, saved), /Storage unavailable/);
  assert.equal(saved.getItem('kito:workshop'), 'saved');
  assert.equal(saved.getItem('kito:current-copy'), 'saved');
});
