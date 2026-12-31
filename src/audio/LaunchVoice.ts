import type { Locale } from '../localization/i18n';

export type LaunchVoiceStyle = 'cyber' | 'radio';

/** Resolves the single launch voice asset requested for the current session. */
export function launchVoiceUrl(baseUrl: string, locale: Locale, search: string): string {
  const style: LaunchVoiceStyle = new URLSearchParams(search).get('voice') === 'radio' ? 'radio' : 'cyber';
  const language = locale === 'pt-BR' ? 'pt-BR' : 'en';
  return `${baseUrl}audio/voice/launch-${language}-${style}.mp3`;
}
