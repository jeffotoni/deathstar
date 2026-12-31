import test from 'node:test';
import assert from 'node:assert/strict';
import { launchSoundtrackUrl, launchVoiceUrl, preloadLaunchSoundtrack } from '../src/audio/LaunchVoice';

test('launch voice defaults to the localized cyber transmission', () => {
  assert.equal(launchVoiceUrl('/', 'en-US', ''), '/audio/voice/launch-en-cyber.mp3');
  assert.equal(launchVoiceUrl('/deathstar/', 'pt-BR', '?voice=cyber'), '/deathstar/audio/voice/launch-pt-BR-cyber.mp3');
});

test('launch voice accepts only the explicit radio style override', () => {
  assert.equal(launchVoiceUrl('/', 'en-US', '?voice=radio'), '/audio/voice/launch-en-radio.mp3');
  assert.equal(launchVoiceUrl('/', 'pt-BR', '?voice=other'), '/audio/voice/launch-pt-BR-cyber.mp3');
});

test('launch soundtrack respects the configured Vite base URL', () => {
  assert.equal(launchSoundtrackUrl('/'), '/audio/music/mission-launch.mp3');
  assert.equal(launchSoundtrackUrl('/deathstar/'), '/deathstar/audio/music/mission-launch.mp3');
});

test('launch soundtrack preload reuses the selected asset request', async () => {
  const originalFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    return new Response(new Uint8Array([1, 2, 3]));
  };
  try {
    const url = '/test-launch-soundtrack.mp3';
    const first = await preloadLaunchSoundtrack(url);
    const second = await preloadLaunchSoundtrack(url);
    assert.equal(requests, 1);
    assert.equal(first, second);
  } finally { globalThis.fetch = originalFetch; }
});
