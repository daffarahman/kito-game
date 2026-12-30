import assert from 'node:assert/strict';
import test from 'node:test';
import { preferences, profiles, profileName, renderDpr } from '../src/render/quality.js';

test('new players start with adaptive rendering and invalid preferences are ignored', () => {
  assert.equal(profileName(preferences()), 'Balanced');
  assert.equal(profileName(preferences({ graphicsVersion: 3, resolution: 'auto', shadows: 8192 })), 'Balanced');
  assert.equal(preferences({ sensitivity: 'bad' }).sensitivity, 1);
});

test('existing settings retain explicit resolutions, sound and look speed on upgrade', () => {
  const settings = { graphicsVersion: 3, resolution: 360, muted: true, sensitivity: 1.5 };
  assert.deepEqual(preferences(settings), { ...settings, shadows: 2048 });
  assert.equal(preferences(settings, true).shadows, 1024);
  assert.equal(profileName(preferences(settings)), 'Custom');
});

test('all graphics presets round-trip, with lower pixel and shadow costs on Eco', () => {
  for (const [name, profile] of Object.entries(profiles)) {
    assert.equal(profileName(preferences({ graphicsVersion: 3, ...profile })), name);
  }
  const height = profile => 900 * renderDpr(1440, 900, 2, 0, profile.resolution);
  assert.equal(height(profiles.Eco), 480);
  assert.ok(height(profiles.Eco) < height(profiles.Balanced));
  assert.ok(height(profiles.Balanced) < height(profiles.High));
  assert.equal(profiles.Eco.shadows, 0);
});
