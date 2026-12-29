import { STAGES } from '../config';

/** Faster, bounded cooldowns for the opt-in weapon inspection mode. */
export const WEAPON_TEST_COOLDOWNS = { plasma: 0.35, burst: 1 } as const;

export class ProgressionManager {
  elapsed = 0;
  stage = 0;
  kills = 0;
  score = 0;
  nextSpawn = 7;
  fast = false;
  onStage: (stage: number) => void = () => {};
  constructor(readonly weaponTestMode = false) {}
  get weaponLevel() { return this.weaponTestMode ? 3 : this.stage >= 3 ? 3 : this.stage >= 2 ? 2 : 1; }
  weaponUnlockRemaining(level: 2 | 3) {
    if (this.weaponTestMode || this.weaponLevel >= level) return 0;
    const unlockStage = STAGES[level];
    return Math.max(0, unlockStage.at - this.elapsed);
  }
  update(dt: number) {
    this.elapsed += dt * (this.fast ? 4 : 1);
    const stage = STAGES.reduce((value, s, i) => this.elapsed >= s.at ? i : value, 0);
    if (stage !== this.stage) { this.stage = stage; this.onStage(stage); }
    this.nextSpawn -= dt;
  }
  recordKill(kind: string) { this.kills++; this.score += kind === 'elite' ? 300 : kind === 'assault' ? 200 : 100; }
}
