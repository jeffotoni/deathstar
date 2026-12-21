import { AbstractMesh, Color3, Constants, FresnelParameters, GlowLayer, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { AssetManager } from '../core/AssetManager';
import { InputManager } from '../core/InputManager';
import { CONFIG } from '../config';
import { PlayerHealth } from './PlayerHealth';

export type PlayerShipVariant = 'lego' | 'classic';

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
  private shieldMaterial: StandardMaterial;
  private thrusters: AbstractMesh[] = [];
  private muzzleFlashes: Mesh[] = [];
  private muzzleFlashTime = 0;
  private muzzleFlashStrength = 1;
  private shieldAlpha = 0.008;
  private shieldFlash = 0;
  constructor(assets: AssetManager, public readonly variant: PlayerShipVariant = 'lego') {
    this.root = new TransformNode('player physics', assets.scene);
    this.root.rotationQuaternion = Quaternion.Identity();
    this.visual = assets.ship(variant === 'lego' ? 'player' : 'player-classic'); this.visual.parent = this.root;
    this.thrusters = this.visual.getChildMeshes().filter(mesh => mesh.name === 'thruster');
    const emitterX = variant === 'lego' ? 3.15 : 2.75;
    const emitterY = variant === 'lego' ? 0.08 : -0.1;
    const emitterZ = variant === 'lego' ? 2.68 : 2.15;
    for (const side of [-1, 1]) {
      const flash = MeshBuilder.CreateSphere('player muzzle flash', { diameter: 1, segments: 8 }, assets.scene);
      flash.parent = this.visual; flash.position.set(side * emitterX, emitterY, emitterZ);
      flash.material = assets.material('player muzzle flash', '#f3ffff', 8); flash.isPickable = false; flash.setEnabled(false);
      this.muzzleFlashes.push(flash);
    }
    this.shield = MeshBuilder.CreateSphere('player shield bubble', { diameter: 7, segments: 24 }, assets.scene);
    this.shield.parent = this.root; this.shield.scaling.set(1.15, 0.8, 1.25);
    const shieldMaterial = this.shieldMaterial = assets.material('player shield bubble', '#fff7dc', 4);
    this.shield.material = shieldMaterial;
    // Add light without darkening the ship. Fresnel follows the entire silhouette
    // from any viewing angle; the center remains almost completely transparent.
    shieldMaterial.disableLighting = true;
    shieldMaterial.diffuseColor = Color3.Black(); shieldMaterial.specularColor = Color3.Black();
    shieldMaterial.alphaMode = Constants.ALPHA_ADD;
    shieldMaterial.alpha = this.shieldAlpha; shieldMaterial.backFaceCulling = true; shieldMaterial.forceDepthWrite = false;
    shieldMaterial.opacityFresnelParameters = new FresnelParameters({
      leftColor: new Color3(1, 1, 1), rightColor: Color3.Black(), power: 0.18,
    });
    this.shield.isPickable = false;
    // Preserve the Fresnel silhouette in bloom instead of glowing as a solid disk.
    for (const layer of assets.scene.effectLayers ?? []) if (layer instanceof GlowLayer) {
      layer.referenceMeshToUseItsOwnMaterial(this.shield);
      this.shield.onDisposeObservable.addOnce(() => layer.unReferenceMeshFromUsingItsOwnMaterial(this.shield));
    }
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
    this.shieldVisible = source.shieldVisible;
    this.shield.setEnabled(this.shieldVisible);
  }
  toggleShield() { this.shieldVisible = !this.shieldVisible; this.shield.setEnabled(this.shieldVisible); return this.shieldVisible; }
  shieldImpact() { this.shieldFlash = Math.max(this.shieldFlash, 0.28); }
  weaponFlash(strength = 1) { this.muzzleFlashTime = 0.1; this.muzzleFlashStrength = Math.max(this.muzzleFlashStrength, strength); }
  update(dt: number, input: InputManager) {
    const steeringX = input.joystickActive ? input.touchX : input.mouseX;
    const steeringY = input.joystickActive ? input.touchY : input.mouseY;
    const mobileSteering = input.joystickActive === true || input.mobileModeActive === true;
    const yawSensitivity = mobileSteering ? CONFIG.player.mobileYawSensitivity : CONFIG.player.desktopYawSensitivity;
    const pitchSensitivity = mobileSteering ? CONFIG.player.mobilePitchSensitivity : CONFIG.player.desktopPitchSensitivity;
    const smoothing = mobileSteering ? CONFIG.player.mobileSteeringSmoothing : CONFIG.player.desktopSteeringSmoothing;
    const targetYaw = progressiveSteering(steeringX) * yawSensitivity;
    const targetPitch = progressiveSteering(steeringY) * pitchSensitivity;
    this.steeringYaw = smoothSteering(this.steeringYaw, targetYaw, dt, smoothing);
    this.steeringPitch = smoothSteering(this.steeringPitch, targetPitch, dt, smoothing);
    // Arrow directions are intentionally mapped to the visible direction of
    // travel: left turns left, right turns right, up pitches up, down pitches
    // down. The mouse keeps the original center-relative steering behavior.
    const keyboardYaw = Number(input.down('ArrowLeft')) - Number(input.down('ArrowRight'));
    const keyboardPitch = Number(input.down('ArrowUp')) - Number(input.down('ArrowDown'));
    const roll = Number(input.down('KeyA')) - Number(input.down('KeyD'));
    const turn = CONFIG.player.turnRate * (this.boosting ? 0.64 : 1);
    const yaw = this.steeringYaw + keyboardYaw;
    const pitch = this.steeringPitch + keyboardPitch;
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
    if (this.shieldVisible) this.shieldMaterial.alpha = this.shieldAlpha + this.shieldFlash * 0.24;
    this.health.update(dt, this.shieldVisible);
  }
}
