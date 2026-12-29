import { AbstractMesh, GlowLayer, Mesh, MeshBuilder, Quaternion, TransformNode, Vector3 } from '@babylonjs/core';
import { ShieldMaterial, SHIELD_VISUAL_PRESETS, type ShieldVisualSettings, type ShieldVisualPreset } from './ShieldMaterial';
export type { ShieldVisualPreset } from './ShieldMaterial';
import { AssetManager } from '../core/AssetManager';
import { InputManager, normalizeFlightAxes, type FlightAxes } from '../core/InputManager';
import { CONFIG, type WeaponHardpointDefinition } from '../config';
import { PlayerHealth } from './PlayerHealth';
import { shipCatalogEntry } from './ShipCatalog';

export type PlayerShipVariant = 'lego' | 'classic' | 'joy' | 'fran';
export type ShieldDebugMode = 'normal' | 'solid';

export function progressiveSteering(value: number, deadzone = CONFIG.player.steeringDeadzone, exponent = CONFIG.player.steeringResponseExponent) {
  const magnitude = Math.abs(value);
  if (magnitude <= deadzone) return 0;
  const normalized = Math.min(1, (magnitude - deadzone) / (1 - deadzone));
  return Math.sign(value) * normalized ** exponent;
}

export function smoothSteering(current: number, target: number, dt: number, response: number) {
  const alpha = 1 - Math.exp(-Math.max(0, dt) * response);
  return current + (target - current) * alpha;
}

export class PlayerShip {
  root: TransformNode;
  visual: TransformNode;
  health = new PlayerHealth();
  velocity = Vector3.Zero();
  speed = CONFIG.player.cruiseSpeed;
  speedTrend = 0;
  throttle = CONFIG.player.cruiseSpeed;
  boost = 100;
  boosting = false;
  dodge = 0;
  dodgeCooldown = 0;
  shieldVisible = false;
  private dodgeSide = 1;
  private steeringYaw = 0;
  private steeringPitch = 0;
  private shield: Mesh;
  private shieldMaterial: ShieldMaterial;
  private shieldTime = 0;
  private thrusters: AbstractMesh[] = [];
  private muzzleFlashes: Mesh[] = [];
  private muzzleFlashTime = 0;
  private muzzleFlashStrength = 1;
  private shieldFlash = 0;
  private lastRoll = 0;
  private shieldVisualSettings: ShieldVisualSettings = { ...SHIELD_VISUAL_PRESETS.SHIELD_BALANCED };
  private shieldDebugMode: ShieldDebugMode = 'normal';
  private lastFlightAxes: FlightAxes = normalizeFlightAxes({}, false);
  constructor(assets: AssetManager, public readonly variant: PlayerShipVariant = 'lego') {
    this.root = new TransformNode('player physics', assets.scene);
    this.root.rotationQuaternion = Quaternion.Identity();
    const visualKey = shipCatalogEntry(variant).modelKey;
    this.visual = assets.ship(visualKey); this.visual.parent = this.root;
    this.thrusters = this.visual.getChildMeshes().filter(mesh => mesh.name === 'thruster');
    for (const hardpoint of CONFIG.player.hardpoints[variant]) {
      const flash = MeshBuilder.CreateSphere('player muzzle flash', { diameter: 1, segments: 8 }, assets.scene);
      flash.parent = this.visual; flash.position.set(hardpoint.localPosition[0], hardpoint.localPosition[1], hardpoint.localPosition[2]);
      flash.material = assets.material('player muzzle flash', '#f3ffff', 8); flash.isPickable = false; flash.setEnabled(false);
      this.muzzleFlashes.push(flash);
    }
    this.shield = MeshBuilder.CreateSphere('player shield bubble', { diameter: 7, segments: 24 }, assets.scene);
    this.shield.parent = this.root; this.shield.scaling.set(1.15, 0.8, 1.25);
    this.shieldMaterial = new ShieldMaterial(assets.scene);
    this.shield.material = this.shieldMaterial;
    this.shield.isPickable = false;
    this.shield.renderingGroupId = 1;
    // The field carries its own luminous gradient. Do not let glow repaint a full disk.
    const glowLayers = (assets.scene.effectLayers ?? []).filter(layer => layer instanceof GlowLayer) as GlowLayer[];
    for (const layer of glowLayers) layer.addExcludedMesh(this.shield);
    this.shield.onDisposeObservable.add(() => {
      for (const layer of glowLayers) layer.removeExcludedMesh(this.shield);
      this.shieldMaterial.dispose();
    });
    this.shield.setEnabled(false);
  }
  get position() { return this.root.position; }
  get forward() { return this.root.getDirection(Vector3.Forward()).normalize(); }
  get right() { return this.root.getDirection(Vector3.Right()).normalize(); }
  get up() { return this.root.getDirection(Vector3.Up()).normalize(); }
  copyRuntimeStateFrom(source: PlayerShip) {
    this.root.position.copyFrom(source.root.position);
    this.root.rotationQuaternion = source.root.rotationQuaternion?.clone() ?? Quaternion.Identity();
    this.visual.rotation.copyFrom(source.visual.rotation);
    this.velocity.copyFrom(source.velocity);
    this.speed = source.speed;
    this.speedTrend = source.speedTrend;
    this.throttle = source.throttle;
    this.boost = source.boost;
    this.boosting = source.boosting;
    this.dodge = source.dodge;
    this.dodgeCooldown = source.dodgeCooldown;
    this.dodgeSide = source.dodgeSide;
    this.steeringYaw = source.steeringYaw;
    this.steeringPitch = source.steeringPitch;
    this.health.hull = source.health.hull;
    this.health.shield = source.health.shield;
    this.health.sinceDamage = source.health.sinceDamage;
    this.health.damageReceived = source.health.damageReceived;
    this.health.repairedTotal = source.health.repairedTotal;
    this.shieldVisible = source.shieldVisible;
    this.shield.setEnabled(this.shieldVisible);
  }
  toggleShield() { this.shieldVisible = !this.shieldVisible; this.shield.setEnabled(this.shieldVisible); return this.shieldVisible; }
  setShieldDebugPreset(preset: ShieldVisualPreset) {
    this.shieldVisualSettings = { ...(SHIELD_VISUAL_PRESETS[preset] ?? SHIELD_VISUAL_PRESETS.SHIELD_BALANCED) };
    this.applyShieldVisualSettings();
    return this.shieldDebugSnapshot();
  }
  setShieldDebugParameters(parameters: Partial<ShieldVisualSettings>) {
    this.shieldVisualSettings = { ...this.shieldVisualSettings, ...parameters };
    this.applyShieldVisualSettings();
    return this.shieldDebugSnapshot();
  }
  setShieldDebugMode(mode: ShieldDebugMode) {
    this.shieldDebugMode = mode;
    this.shieldMaterial.diagnostic(mode === 'solid');
    return this.shieldDebugSnapshot();
  }
  shieldDebugSnapshot() {
    return {
      visible: this.shieldVisible,
      debugMode: this.shieldDebugMode,
      energy: this.health.shield,
      material: this.shieldMaterial.name,
      shader: 'ShieldMaterial / pearl Fresnel field',
      ready: this.shieldMaterial.isReady(this.shield),
      alpha: this.shieldMaterial.alpha,
      colorWriteDisabled: this.shieldMaterial.disableColorWrite,
      outlineEnabled: this.shield.renderOutline ?? false,
      alphaMode: this.shieldMaterial.alphaMode,
      transparencyMode: this.shieldMaterial.transparencyMode,
      ...this.shieldVisualSettings,
      impactFlash: this.shieldFlash,
      depthWrite: !this.shieldMaterial.disableDepthWrite,
      backFaceCulling: this.shieldMaterial.backFaceCulling,
      renderingGroupId: this.shield.renderingGroupId,
      // Retain the diagnostic key: it now describes the only existing 3D shell.
      shellEnabled: this.shield.isEnabled(),
      surfaceCount: 1,
      vertices: this.shield.getTotalVertices(),
    };
  }
  get weaponHardpoints(): readonly WeaponHardpointDefinition[] { return CONFIG.player.hardpoints[this.variant]; }
  worldHardpointPosition(hardpoint: WeaponHardpointDefinition) {
    return this.position.add(this.right.scale(hardpoint.localPosition[0])).add(this.up.scale(hardpoint.localPosition[1])).add(this.forward.scale(hardpoint.localPosition[2]));
  }
  shieldImpact() { this.shieldFlash = Math.max(this.shieldFlash, 0.28); }
  weaponFlash(strength = 1) { this.muzzleFlashTime = 0.1; this.muzzleFlashStrength = Math.max(this.muzzleFlashStrength, strength); }
  steeringSnapshot() {
    return {
      ...this.lastFlightAxes,
      pitchApplied: -this.steeringPitch,
      yawApplied: this.steeringYaw,
      rollApplied: this.lastRoll,
    };
  }
  update(dt: number, input: InputManager) {
    const axes = typeof input.flightAxes === 'function'
      ? input.flightAxes()
      : normalizeFlightAxes(input as unknown as Parameters<typeof normalizeFlightAxes>[0], false);
    this.lastFlightAxes = axes;
    const steeringX = axes.horizontal;
    const steeringY = axes.vertical;
    const mobileSteering = input.joystickActive === true || input.mobileModeActive === true;
    const yawSensitivity = mobileSteering ? CONFIG.player.mobileYawSensitivity : CONFIG.player.desktopYawSensitivity;
    const pitchSensitivity = mobileSteering ? CONFIG.player.mobilePitchSensitivity : CONFIG.player.desktopPitchSensitivity;
    const smoothing = mobileSteering ? CONFIG.player.mobileSteeringSmoothing : CONFIG.player.desktopSteeringSmoothing;
    const targetYaw = progressiveSteering(steeringX) * yawSensitivity;
    const targetPitch = progressiveSteering(steeringY) * pitchSensitivity;
    this.steeringYaw = smoothSteering(this.steeringYaw, targetYaw, dt, smoothing);
    this.steeringPitch = smoothSteering(this.steeringPitch, targetPitch, dt, smoothing);
    const roll = Number(input.down('KeyA')) - Number(input.down('KeyD'));
    this.lastRoll = roll;
    const turn = CONFIG.player.turnRate * (this.boosting ? 0.64 : 1);
    const yaw = this.steeringYaw;
    // Babylon's positive local pitch rotates the nose down in this flight
    // convention. The normalized semantic axis is intentionally +Y = up, so
    // this is the single coordinate-system conversion at the flight boundary.
    const pitch = -this.steeringPitch;
    const delta = Quaternion.RotationYawPitchRoll(yaw * turn * dt, pitch * turn * dt, roll * dt * 1.8);
    this.root.rotationQuaternion = this.root.rotationQuaternion!.multiply(delta).normalize();
    if (input.mobileModeActive) this.throttle = CONFIG.player.cruiseSpeed;
    else this.throttle = Math.max(CONFIG.player.minSpeed, Math.min(CONFIG.player.maxSpeed, this.throttle + (Number(input.down('KeyW')) - Number(input.down('KeyS'))) * dt * 65));
    this.boosting = input.down('ShiftLeft') && this.boost > 1;
    this.boost = Math.max(0, Math.min(100, this.boost + dt * (this.boosting ? -23 : 14)));
    const previousSpeed = this.speed;
    this.speed += ((this.boosting ? CONFIG.player.boostSpeed : this.throttle) - this.speed) * (1 - Math.exp(-dt * 2.4));
    this.speedTrend = (this.speed - previousSpeed) / Math.max(dt, 1 / 120);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (input.consume('Space') && this.dodgeCooldown === 0) { this.dodge = 0.65; this.dodgeCooldown = 3; this.dodgeSide = steeringX < 0 ? -1 : 1; }
    this.dodge = Math.max(0, this.dodge - dt);
    const strafe = Number(input.down('KeyE')) - Number(input.down('KeyQ'));
    const desired = this.forward.scale(this.speed).add(this.right.scale(strafe * 32 + (this.dodge > 0 ? this.dodgeSide * 105 : 0)));
    this.velocity = Vector3.Lerp(this.velocity, desired, 1 - Math.exp(-dt * 5));
    this.position.addInPlace(this.velocity.scale(dt));
    const bank = -yaw * 0.5 + roll * 0.32;
    this.visual.rotation.z += (bank - this.visual.rotation.z) * (1 - Math.exp(-dt * 6));
    const pitchCue = pitch * 0.14;
    this.visual.rotation.x += (pitchCue - this.visual.rotation.x) * (1 - Math.exp(-dt * 6));
    if (this.dodge > 0) this.visual.rotation.z = this.dodgeSide * (1 - this.dodge / 0.65) * Math.PI * 2;
    for (const mesh of this.thrusters) mesh.scaling.y = (this.boosting ? 2.7 : 0.7 + this.speed / 130) + Math.random() * 0.12;
    this.muzzleFlashTime = Math.max(0, this.muzzleFlashTime - dt);
    const flashProgress = this.muzzleFlashTime / 0.1;
    for (const flash of this.muzzleFlashes) {
      const active = this.muzzleFlashTime > 0;
      flash.setEnabled(active);
      if (active) {
        const pulse = (0.65 + flashProgress * 0.8) * this.muzzleFlashStrength;
        flash.scaling.set(pulse, pulse, (1.4 + flashProgress * 2) * this.muzzleFlashStrength);
      }
    }
    if (this.muzzleFlashTime === 0) this.muzzleFlashStrength = 1;
    this.shieldFlash = Math.max(0, this.shieldFlash - dt);
    this.shieldTime += dt;
    if (this.shieldVisible) this.shieldMaterial.animate(this.shieldTime, Math.min(1, this.shieldFlash / .28));
    this.health.update(dt, this.shieldVisible);
  }

  private applyShieldVisualSettings() {
    this.shieldMaterial.configure(this.shieldVisualSettings);
  }
}
