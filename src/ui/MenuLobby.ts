/** Presentation-only prototype data. No presence service or player account. */
export const MENU_DEMO = Object.freeze({ onlineCount: 102, pilotName: 'Darian', simulated: true });

/** Only a deliberately configured Discord invitation can leave the game. */
export function discordInvite(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return undefined;
    const valid = url.hostname === 'discord.gg' ? /^\/[\w-]+\/?$/.test(url.pathname)
      : url.hostname === 'discord.com' && /^\/invite\/[\w-]+\/?$/.test(url.pathname);
    return valid && !url.search && !url.hash ? url.href : undefined;
  } catch { return undefined; }
}
