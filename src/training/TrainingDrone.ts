import { TransformNode, Vector3 } from '@babylonjs/core';
import { AssetManager } from '../core/AssetManager';
import { PlayerShip } from '../player/PlayerShip';
import type { Target } from '../weapons/ProjectileManager';

/**
 * A presentation-only target used during the launch calibration window.
 * It deliberately stays outside EnemyManager and the mission target list.
 */
export class TrainingDrone implements Target {
  readonly id = -9001;
  readonly name = 'TRAINING DRONE';
  readonly radius = 5.5;
  health = 1;
  readonly root: TransformNode;
  private readonly anchor: Vector3;
  private time = 0;

  constructor(assets: AssetManager, player: PlayerShip) {
    this.root = assets.ship('scout');
    this.root.name = 'training-drone';
    this.root.scaling.setAll(0.82);
    this.anchor = player.position
      .add(player.forward.scale(270))
      .add(player.right.scale(34))
      .add(player.up.scale(12));
    this.root.position.copyFrom(this.anchor);
    this.root.rotationQuaternion = player.root.rotationQuaternion?.clone() ?? null;
  }

  get position() { return this.root.position; }

  hit(_damage: number) {
    this.health = 0;
  }

  update(dt: number) {
    this.time += dt;
    this.root.position.set(
      this.anchor.x,
      this.anchor.y + Math.sin(this.time * 2.2) * 5,
      this.anchor.z + Math.sin(this.time * 1.4) * 2,
    );
    this.root.rotation.y += dt * 0.55;
  }

  dispose() {
    this.root.dispose();
  }
}
