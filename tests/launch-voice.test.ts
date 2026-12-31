import test from 'node:test';
import assert from 'node:assert/strict';
import { launchVoiceUrl } from '../src/audio/LaunchVoice';

test('launch voice defaults to the localized cyber transmission', () => {
  assert.equal(launchVoiceUrl('/', 'en-US', ''), '/audio/voice/launch-en-cyber.mp3');
  assert.equal(launchVoiceUrl('/deathstar/', 'pt-BR', '?voice=cyber'), '/deathstar/audio/voice/launch-pt-BR-cyber.mp3');
});

test('launch voice accepts only the explicit radio style override', () => {
  assert.equal(launchVoiceUrl('/', 'en-US', '?voice=radio'), '/audio/voice/launch-en-radio.mp3');
  assert.equal(launchVoiceUrl('/', 'pt-BR', '?voice=other'), '/audio/voice/launch-pt-BR-cyber.mp3');
});
