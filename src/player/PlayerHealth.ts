import { CONFIG } from '../config';
export class PlayerHealth {
  hull = CONFIG.player.hull;
  shield = CONFIG.player.shield;
  sinceDamage = 10;
  damageReceived = 0;
  repairedTotal = 0;
  hit(amount: number, shieldActive = true) {
    this.sinceDamage = 0;
    this.damageReceived += Math.max(0, amount);
    const absorbed = shieldActive ? Math.min(this.shield, amount) : 0;
    this.shield -= absorbed;
    this.hull = Math.max(0, this.hull - (amount - absorbed));
  }
  repair(amount: number) {
    if (this.hull <= 0 || amount <= 0) return 0;
    const restored = Math.min(amount, CONFIG.player.hull - this.hull);
    this.hull += restored;
    this.repairedTotal += restored;
    return restored;
  }
  update(dt: number, shieldActive = true) {
    this.sinceDamage += dt;
    if (shieldActive && this.sinceDamage > CONFIG.player.shieldDelay) this.shield = Math.min(CONFIG.player.shield, this.shield + dt * CONFIG.player.shieldRegen);
  }
}
