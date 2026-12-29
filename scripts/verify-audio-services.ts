import assert from 'node:assert/strict';
import { clampRate, clampVolume, mediaUri } from '../src/services/audio/types.ts';

let passed = 0;
function test(name: string, run: () => void): void {
  run();
  passed++;
  console.log('ok - ' + name);
}

test('playback rate is clamped to supported bounds', () => {
  assert.equal(clampRate(0.1), 0.5);
  assert.equal(clampRate(3), 1.5);
  assert.equal(clampRate(1.2), 1.2);
});

test('volume is clamped to the 0..1 range', () => {
  assert.equal(clampVolume(-1), 0);
  assert.equal(clampVolume(2), 1);
  assert.equal(clampVolume(0.4), 0.4);
});

test('media references resolve without altering their URL', () => {
  assert.equal(mediaUri('/media/audio/hello.mp3'), '/media/audio/hello.mp3');
  assert.equal(mediaUri({ type: 'bundled', value: '/media/audio/hello.mp3' }), '/media/audio/hello.mp3');
  assert.equal(mediaUri({ type: 'emoji', value: '🔊' }), undefined);
  assert.equal(mediaUri(undefined), undefined);
});

console.log(passed + ' audio service checks passed');
