import type { Locale } from '../localization/i18n';

export type LaunchVoiceStyle = 'cyber' | 'radio';

let preparedLaunchSoundtrack: { url: string; bytes: Promise<ArrayBuffer> } | undefined;

/** Resolves the single launch voice asset requested for the current session. */
export function launchVoiceUrl(baseUrl: string, locale: Locale, search: string): string {
  const style: LaunchVoiceStyle = new URLSearchParams(search).get('voice') === 'radio' ? 'radio' : 'cyber';
  const language = locale === 'pt-BR' ? 'pt-BR' : 'en';
  return `${baseUrl}audio/voice/launch-${language}-${style}.mp3`;
}

export function launchSoundtrackUrl(baseUrl: string): string {
  return `${baseUrl}audio/music/mission-launch.mp3`;
}

/** Fetches the launch soundtrack during boot without creating an AudioContext. */
export function preloadLaunchSoundtrack(url: string): Promise<ArrayBuffer> {
  if (preparedLaunchSoundtrack?.url === url) return preparedLaunchSoundtrack.bytes;
  const bytes = fetch(url).then(response => {
    if (!response.ok) throw new Error(`Mission launch soundtrack HTTP ${response.status}`);
    return response.arrayBuffer();
  });
  preparedLaunchSoundtrack = { url, bytes };
  void bytes.catch(() => { if (preparedLaunchSoundtrack?.bytes === bytes) preparedLaunchSoundtrack = undefined; });
  return bytes;
}
