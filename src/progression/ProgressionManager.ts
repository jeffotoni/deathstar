import { STAGES } from '../config';

/**
 * Short, bounded heavy-weapon cadence used by normal gameplay.
 * A positive interval is intentional: held Plasma fire must not emit once
 * per frame, while Energy Rupture still needs a useful test cadence.
 */
export const WEAPON_COOLDOWNS = { plasma: 0.35, burst: 1 } as const;

/** Kept as a compatibility alias for the diagnostic weapon-test path. */
export const WEAPON_TEST_COOLDOWNS = WEAPON_COOLDOWNS;

/** Independent unlock timers; encounter stage timing remains unchanged. */
export const WEAPON_UNLOCK_TIMES = { plasma: 10, burst: 20 } as const;

export class ProgressionManager {
  elapsed = 0;
  stage = 0;
  kills = 0;
  score = 0;
  nextSpawn = 7;
  fast = false;
  onStage: (stage: number) => void = () => {};
  constructor(readonly weaponTestMode = false) {}
  get weaponLevel() {
    if (this.weaponTestMode) return 3;
    if (this.elapsed >= WEAPON_UNLOCK_TIMES.burst) return 3;
    if (this.elapsed >= WEAPON_UNLOCK_TIMES.plasma) return 2;
    return 1;
  }
  weaponUnlockRemaining(level: 2 | 3) {
    if (this.weaponTestMode || this.weaponLevel >= level) return 0;
    const unlockAt = level === 2 ? WEAPON_UNLOCK_TIMES.plasma : WEAPON_UNLOCK_TIMES.burst;
    return Math.max(0, unlockAt - this.elapsed);
  }
  update(dt: number) {
    this.elapsed += dt * (this.fast ? 4 : 1);
    const stage = STAGES.reduce((value, s, i) => this.elapsed >= s.at ? i : value, 0);
    if (stage !== this.stage) { this.stage = stage; this.onStage(stage); }
    this.nextSpawn -= dt;
  }
  recordKill(kind: string) { this.kills++; this.score += kind === 'elite' ? 300 : kind === 'assault' ? 200 : 100; }
}
