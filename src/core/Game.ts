import { AbstractEngine, AbstractMesh, Color3, DirectionalLight, FreeCamera, GlowLayer, HemisphericLight, Matrix, Mesh, Quaternion, Scene, StandardMaterial, Vector3, VertexBuffer } from '@babylonjs/core';
import { BUILD_ID, CONFIG, STAGES } from '../config';
import { AssetManager } from './AssetManager';
import { InputManager } from './InputManager';
import { PlayerShip, type PlayerShipVariant, type ShieldDebugMode, type ShieldVisualPreset } from '../player/PlayerShip';
import { PLAYER_SHIP_VARIANTS } from '../player/ShipCatalog';
import { SpaceEnvironment, type PlanetLabMode, type SpaceRegionId } from '../world/SpaceEnvironment';
import { ProjectileManager, Target, WeaponKind } from '../weapons/ProjectileManager';
import { deterministicDropRoll, PickupManager, rollRepairDrop, type RepairPickupKind } from '../gameplay/pickups/RepairPickup';
import { EnemyManager } from '../enemies/EnemyManager';
import { Effects } from '../effects/Effects';
import { AudioManager } from '../audio/AudioManager';
import { ProgressionManager, WEAPON_COOLDOWNS } from '../progression/ProgressionManager';
import { CapitalShip } from '../boss/CapitalShip';
import { HUD, Screen } from '../ui/HUD';
import { getLocale, stageTitle, t } from '../localization/i18n';
import { TrainingDrone } from '../training/TrainingDrone';
import { AdaptiveRenderQuality, resizeEngine } from './Engine';
import { FullscreenManager, type FullscreenFailure } from '../ui/FullscreenManager';
import { PerformanceDiagnostics, readPerformanceTestOptions } from './PerformanceDiagnostics';
import { resolveGraphicsQuality } from './GraphicsQuality';
import { menuRotationEnvelope, menuPreviewDepth } from '../ui/MenuPreviewFit';
import { launchSoundtrackUrl, launchVoiceUrl } from '../audio/LaunchVoice';

export class Game {
  private scene: Scene;
  private camera: FreeCamera;
  private assets: AssetManager;
  private input: InputManager;
  private player: PlayerShip;
  private menuPreviewFits = new WeakMap<object, { points: Vector3[]; key: string; depth: number }>();
  private world: SpaceEnvironment;
  private projectiles: ProjectileManager;
  private enemies: EnemyManager;
  private effects: Effects;
  private repairPickups: PickupManager;
  private audio = new AudioManager();
  private progression: ProgressionManager;
  private readonly weaponTestMode: boolean;
  private hud: HUD;
  private boss?: CapitalShip;
  private state: Screen = 'menu';
  private selected?: Target;
  private laserCooldown = 0;
  private plasmaCooldown = 0;
  private burstCooldown = 0;
  private collisionCooldown = 0;
  private solarDamageCooldown = 0;
  private introTime = 0;
  private menuTime = 0;
  private debugTimer = 0;
  private muted = this.audio.isMuted();
  private visualTime = 0;
  private actualTime = 0;
  private solarDamageEvents = 0;
  private solarDamageTotal = 0;
  private menuShipTransition = 0;
  private selectedShip: PlayerShipVariant = 'lego';
  private training?: TrainingDrone;
  private helpReturnState?: 'menu' | 'playing' | 'pause';
  private fullscreen: FullscreenManager;
  private glowLayer: GlowLayer;
  private adaptiveRenderQuality: AdaptiveRenderQuality;
  private debugSelectedMesh?: AbstractMesh;
  private debugCategoryStates = new Map<string, Map<AbstractMesh, boolean>>();
  private readonly targetBuffer: Target[] = [];
  private lastSpaceRegion: SpaceRegionId = 'limiar';
  private announcedSpaceRegions = new Set<SpaceRegionId>(['limiar']);
  private repairDropSequence = 0;
  private laserSalvos = 0;
  private laserShotsExpected = 0;
  private laserShotsEmitted = 0;
  private laserShotsDropped = 0;
  private readonly performanceOptions = readPerformanceTestOptions(location.search);
  private graphicsQuality!: ReturnType<typeof resolveGraphicsQuality>;
  private readonly diagnostics?: PerformanceDiagnostics;
  private diagnosticsDrawCalls?: () => number;
  private firstFrameMarked = false;
  private gameplayMarked = false;
  private restartInProgress = false;
  private runtimeFault = false;
  private rendererLost = false;
  private sessionGeneration = 0;
  private launchDeadline = 0;
  private lastFrameAt = performance.now();
  private frameIndex = 0;
  private checkpoint = 'construction';

  constructor(private engine: AbstractEngine, private canvas: HTMLCanvasElement, private readonly backend: string) {
    this.graphicsQuality = resolveGraphicsQuality(location.search, engine);
    this.weaponTestMode = new URLSearchParams(location.search).get('weaponTest') === '1';
    this.progression = new ProgressionManager(this.weaponTestMode);
    this.scene = new Scene(engine);
    if (this.performanceOptions.enabled) {
      this.diagnostics = new PerformanceDiagnostics(engine, this.scene, this.performanceOptions);
      this.diagnostics.runtime = () => ({ state: this.state, rendererLost: this.rendererLost,
        fault: this.runtimeFault, restartInProgress: this.restartInProgress, checkpoint: this.checkpoint,
        frameIndex: this.frameIndex, sessionGeneration: this.sessionGeneration, lastFrameAt: this.lastFrameAt });
      this.diagnostics.mark('sceneCreated');
      (window as Window & { __STELLAR_PERF_DIAGNOSTICS__?: unknown }).__STELLAR_PERF_DIAGNOSTICS__ = {
        snapshot: () => this.diagnostics?.snapshot(),
        exportJson: () => this.diagnostics?.exportJson(),
        download: () => this.diagnostics?.download(),
        startMeasurement: () => this.diagnostics?.startMeasurement(),
        recoverLast: () => this.diagnostics?.recoverLast(),
        recoverSession: () => this.diagnostics?.recoverSession(),
        recoverFailure: () => this.diagnostics?.recoverFailure(),
      };
      void import('@babylonjs/core/Instrumentation/sceneInstrumentation').then(({ SceneInstrumentation }) => {
        const instrumentation = new SceneInstrumentation(this.scene);
        this.scene.onDisposeObservable.addOnce(() => instrumentation.dispose());
        this.diagnosticsDrawCalls = () => instrumentation.drawCallsCounter.current;
        this.diagnostics?.mark('drawCallInstrumentationReady');
      }).catch(error => window.__STELLAR_PERF_ERRORS__?.push(`draw-call instrumentation: ${String(error)}`));
    }
    // Keep the original cinematic palette while reserving highlight headroom
    // for thrusters, weapons and the solar landmark.
    this.scene.imageProcessingConfiguration.exposure = 1.02;
    this.scene.imageProcessingConfiguration.contrast = 1.06;
    this.scene.skipPointerMovePicking = true;
    this.camera = new FreeCamera('chase camera', new Vector3(0, 7, -25), this.scene);
    this.camera.minZ = 0.4; this.camera.maxZ = 24000; this.camera.fov = 0.92;
    this.camera.inputs.clear();
    const ambient = new HemisphericLight('starlight', new Vector3(0.2, 1, -0.3), this.scene);
    ambient.intensity = 0.56; ambient.diffuse = new Color3(0.66, 0.8, 0.96); ambient.groundColor = new Color3(0.10, 0.14, 0.22);
    const sun = new DirectionalLight('Náris sun', new Vector3(-0.8, -0.35, 0.6), this.scene); sun.intensity = 1.65; sun.diffuse = new Color3(1, 0.84, 0.7);
    this.glowLayer = new GlowLayer('energy bloom', this.scene, { mainTextureRatio: this.graphicsQuality.glowRatio, blurKernelSize: this.graphicsQuality.glowKernel }); this.glowLayer.intensity = this.graphicsQuality.glowIntensity;
    if (!this.performanceOptions.glow) this.glowLayer.isEnabled = false;
    this.adaptiveRenderQuality = new AdaptiveRenderQuality(engine);
    this.assets = new AssetManager(this.scene, this.graphicsQuality);
    this.player = new PlayerShip(this.assets, this.selectedShip);
    this.world = new SpaceEnvironment(this.scene, this.assets);
    this.world.setMenuPresentation(true, this.camera);
    this.projectiles = new ProjectileManager(this.assets);
    this.enemies = new EnemyManager(this.assets, this.projectiles);
    this.effects = new Effects(this.assets);
    this.effects.setDiagnosticParticleScale(this.performanceOptions.enabled ? this.performanceOptions.particleScale : this.graphicsQuality.particleScale);
    this.repairPickups = new PickupManager(this.assets);
    this.input = new InputManager(canvas);
    this.hud = new HUD(backend);
    const requestedRenderer = new URLSearchParams(location.search).get('renderer') ?? 'auto';
    this.hud.rendererDiagnostics(backend, this.engine.getClassName(), this.world.menuBackgroundMode, requestedRenderer);
    Object.assign(window, { __STELLAR_ABYSS_RENDER_DIAGNOSTICS__: { build: BUILD_ID, backend, engineClass: this.engine.getClassName(), requestedRenderer, menuBackground: this.world.menuBackgroundMode } });
    if (CONFIG.debug) {
      Object.assign(window, {
        __STELLAR_ABYSS_VISUAL_DIAGNOSTICS__: () => this.visualArtifactDiagnostics(),
        __STELLAR_ABYSS_RENDER_LAB__: {
          freeze: () => { if (this.state === 'playing') this.pause(false); return this.renderLabSnapshot(); },
          resume: () => { if (this.state === 'pause') this.resume(); return this.renderLabSnapshot(); },
          snapshot: () => this.renderLabSnapshot(),
          menuPreview: () => ({ time: this.menuTime, state: this.state,
            ship: this.player.variant, preview: this.hud.menuPreviewElement?.getBoundingClientRect().toJSON(),
            bounds: this.player.visual.getChildMeshes().filter(mesh => mesh.isEnabled() && mesh.isVisible && mesh.visibility > 0).flatMap(mesh => {
              mesh.computeWorldMatrix(true);
              return mesh.getBoundingInfo().boundingBox.vectorsWorld.map(p => {
                const projected = Vector3.Project(p, Matrix.Identity(), this.scene.getTransformMatrix(),
                  this.camera.viewport.toGlobal(this.engine.getRenderWidth(), this.engine.getRenderHeight()));
                return [projected.x / this.engine.getRenderWidth() * this.canvas.clientWidth,
                  projected.y / this.engine.getRenderHeight() * this.canvas.clientHeight];
              });
            }) }),
          exportJson: () => JSON.stringify(this.renderLabSnapshot(), null, 2),
          setCategory: (category: string, enabled: boolean) => this.setRenderLabCategory(category, enabled),
          select: (x: number, y: number) => this.selectRenderLabAt(x, y),
          capture: () => this.canvas.toDataURL('image/png'),
          asteroidLab: (active: boolean, wireframe = false) => {
            if (active && this.state === 'playing') this.pause(false);
            return this.world.debugAsteroidLab(active, this.player.position.clone(), wireframe);
          },
          rotateAsteroidLab: (yaw: number, pitch: number) => this.world.debugAsteroidLabRotate(yaw, pitch),
          scaleAsteroidLab: (scale: number) => this.world.debugAsteroidLabScale(scale),
          hardpointSnapshot: () => this.hardpointSnapshot(),
          shieldSnapshot: () => ({ ...this.player.shieldDebugSnapshot(), glowIntensity: this.glowLayer.intensity }),
          setShieldPreset: (preset: ShieldVisualPreset) => this.player.setShieldDebugPreset(preset),
          setShieldParameters: (parameters: { centerAlpha?: number; edgeIntensity?: number; fresnelPower?: number; fresnelBias?: number; emissiveIntensity?: number }) => this.player.setShieldDebugParameters(parameters),
          setShieldDebugMode: (mode: ShieldDebugMode) => this.player.setShieldDebugMode(mode),
          setShieldVisible: (visible: boolean) => {
            if (this.player.shieldVisible !== visible) this.hud.shieldVisibility(this.player.toggleShield());
            return this.player.shieldDebugSnapshot();
          },
          previewShieldImpact: () => {
            this.player.shieldImpact();
            this.effects.shieldImpact(this.player.position.add(this.player.up.scale(2.6)), this.player.up);
            return this.player.shieldDebugSnapshot();
          },
          setShieldGlowIntensity: (intensity: number) => { this.glowLayer.intensity = Math.max(0, Math.min(2, intensity)); return this.glowLayer.intensity; },
          spawnRepairPickup: (kind: RepairPickupKind, position?: [number, number, number]) => {
            const origin = position ? Vector3.FromArray(position) : this.player.position.add(this.player.forward.scale(18));
            return this.repairPickups.spawn(kind, origin);
          },
          setIntegrity: (value: number) => { this.player.health.hull = Math.max(0, Math.min(CONFIG.player.hull, value)); return this.player.health.hull; },
          planetLab: (active: boolean, mode: PlanetLabMode = 'intermediate', atmosphere = true, wireframe = false) => {
            if (active && this.state === 'playing') this.pause(false);
            return this.world.debugPlanetLab(active, this.player.position.clone(), this.player.forward.clone(), mode, atmosphere, wireframe);
          },
          setPlanetLabDistance: (distance: number) => this.world.debugPlanetLabDistance(distance),
          rotatePlanetLab: (yaw: number, pitch: number) => this.world.debugPlanetLabRotate(yaw, pitch),
          setPlanetLabAtmosphere: (enabled: boolean) => this.world.debugPlanetLabAtmosphere(enabled),
          setPlanetLabClouds: (enabled: boolean) => this.world.debugPlanetLabClouds(enabled),
          celestialLab: (active: boolean, name = 'Náris', mode: PlanetLabMode = 'intermediate', atmosphere = true, clouds = true, rings = true, wireframe = false) => {
            if (active && this.state === 'playing') this.pause(false);
            return this.world.debugCelestialLab(active, this.player.position.clone(), this.player.forward.clone(), name, mode, atmosphere, clouds, rings, wireframe);
          },
          setCelestialLabDistance: (distance: number) => this.world.debugCelestialLabDistance(distance),
          setCelestialLabAtmosphere: (enabled: boolean) => this.world.debugCelestialLabAtmosphere(enabled),
          setCelestialLabClouds: (enabled: boolean) => this.world.debugCelestialLabClouds(enabled),
          setCelestialLabRings: (enabled: boolean) => this.world.debugCelestialLabRings(enabled),
          celestialLabSnapshot: () => this.world.debugCelestialLabSnapshot(),
          stationLab: (active: boolean, distance = 2200, wireframe = false) => {
            if (active && this.state === 'playing') this.pause(false);
            return this.world.debugStationLab(active, this.player.position.clone(), this.player.forward.clone(), distance, wireframe);
          },
          setStationLabDistance: (distance: number) => this.world.debugStationLabDistance(distance),
          rotateStationLab: (yaw: number, pitch: number) => this.world.debugStationLabRotate(yaw, pitch),
          setStationLabAnimation: (enabled: boolean) => this.world.debugStationLabAnimation(enabled),
          setStationLabWireframe: (enabled: boolean) => this.world.debugStationLabWireframe(enabled),
          stationLabSnapshot: () => this.world.debugStationLabSnapshot(),
          orbitalLab: (active: boolean, distance = 5200, atmosphere = true, wireframe = false) => {
            if (active && this.state === 'playing') this.pause(false);
            return this.world.debugOrbitalLab(active, this.player.position.clone(), this.player.forward.clone(), distance, atmosphere, wireframe);
          },
          setOrbitalLabDistance: (distance: number) => this.world.debugOrbitalLabDistance(distance),
          setOrbitalLabAtmosphere: (enabled: boolean) => this.world.debugOrbitalLabAtmosphere(enabled),
          orbitalLabSnapshot: () => ({ navigation: this.world.getOrbitalNavigation(this.player.position), lab: this.world.debugOrbitalLabSnapshot(this.player.position) }),
          universeLab: () => this.world.debugRegionSnapshot(this.player.position),
          universeLabSnapshot: () => this.world.debugRegionSnapshot(this.player.position),
        },
      });
    }
    this.fullscreen = new FullscreenManager();
    // Apply the menu's persisted choices before the first mission starts.
    // New players retain the existing defaults exposed by HUD (lego/original).
    this.selectedShip = this.hud.selectedShipVariant;
    if (this.selectedShip !== 'lego') {
      this.player.root.dispose();
      this.player = new PlayerShip(this.assets, this.selectedShip);
    }
    this.input.setTouchYAxisInverted(this.hud.invertYAxisEnabled);
    this.bindTouchControls();
    this.hud.onTouchControlsChanged = () => this.bindTouchControls();
    this.hud.onInvertYAxisChanged = enabled => this.input.setTouchYAxisInverted(enabled);
    this.hud.onStart = (fast) => this.start(fast);
    this.hud.onShipSelect = variant => this.selectShip(variant);
    this.hud.onResume = () => this.resume();
    this.hud.onPause = () => { if (this.state === 'playing') this.pause(); else if (this.state === 'pause') this.resume(); };
    this.hud.onCustomize = () => this.openCustomization();
    this.hud.onRestart = () => this.start(this.progression.fast);
    this.hud.onHelp = () => this.toggleHelp();
    this.hud.onVolume = (bus, volume) => this.audio.setVolume(bus, volume);
    this.hud.onAudioToggle = () => this.toggleAudio();
    this.hud.onAudioGesture = () => {
      if (this.state === 'menu') this.audio.activateMenu(`${import.meta.env.BASE_URL}audio/stellar-menu.mp3`);
      else if (this.state === 'intro' || this.state === 'playing' || this.state === 'pause') this.audio.activate();
    };
    this.hud.onFullscreen = () => { void this.fullscreen.toggle(); };
    this.fullscreen.onChange = active => {
      this.input.clear();
      resizeEngine(this.engine, canvas);
      this.hud.setFullscreenState(active);
    };
    this.fullscreen.onFailure = reason => this.showFullscreenFallback(reason);
    this.hud.setFullscreenState(this.fullscreen.active);
    this.input.onPause = () => {
      if (this.hud.controlsHelpOpen) this.toggleHelp();
      else if (this.state === 'playing') this.pause();
      else if (this.state === 'pause') this.resume();
    };
    this.enemies.onDestroyed = (enemy) => {
      this.effects.explosion(enemy.position, enemy.kind === 'assault' ? 2 : 1.2);
      this.audio.explosion(enemy.position, enemy.kind === 'assault' ? 2 : 1.2); this.hud.hit(true); this.progression.recordKill(enemy.kind);
      const drop = rollRepairDrop(enemy.kind, deterministicDropRoll(++this.repairDropSequence));
      if (drop) this.repairPickups.spawn(drop, enemy.position.clone());
      // A small shield reward keeps sustained combat viable without regenerating hull.
      this.player.health.shield = Math.min(CONFIG.player.shield, this.player.health.shield + 7);
    };
    this.enemies.onTelegraph = enemy => { this.audio.enemyCharge(enemy.position, enemy.kind); this.hud.threat(); };
    this.enemies.onFire = enemy => this.audio.enemyFire(enemy.position, enemy.kind);
    this.projectiles.onHit = (_target, position, kind) => {
      if (kind === 'plasma' || kind === 'burst') this.runtimeEvent(`${kind} impact`);
      const asteroid = _target.name === 'ASTEROID';
      const destroyedAsteroid = asteroid && _target.health <= 0;
      const heavy = kind !== 'laser' || destroyedAsteroid;
      this.hud.hit(heavy);
      if (destroyedAsteroid) this.audio.asteroidExplosion(position, kind === 'plasma' ? 1.5 : 1);
      else this.audio.hit(position, heavy);
      if (kind === 'plasma' || kind === 'burst') {
        this.effects.cosmicDetonation(position, kind, kind === 'plasma' ? CONFIG.weapons.plasmaRadius : CONFIG.weapons.burstRadius);
      } else this.effects.explosion(position, destroyedAsteroid ? 1.35 : 0.25);
      this.effects.impact(position, position.subtract(_target.position), kind === 'laser' ? .75 : 1.35);
      this.effects.shake = Math.max(this.effects.shake, heavy ? 0.16 : 0.055);
      if (this.training === _target) this.completeTraining();
    };
    this.projectiles.onPlayerHit = (damage, position, normal) => this.damage(damage, position, normal);
    this.hud.show('menu');
    // Try autoplay as soon as the menu is ready. Browsers that block it keep
    // the decoded source pending; the stable HUD gesture listener retries the
    // same AudioContext/source on the first valid interaction.
    this.audio.activateMenu(`${import.meta.env.BASE_URL}audio/stellar-menu.mp3`);
    this.diagnostics?.mark('menuInteractive');
    this.diagnostics?.mark('sceneConstructionComplete');
    void new Promise<void>(resolve => this.scene.executeWhenReady(resolve)).then(() => this.diagnostics?.mark('sceneReadyTexturesShaders'));
    const contextLostObserver = engine.onContextLostObservable.add(() => {
      this.rendererLost = true;
      this.runtimeEvent('context lost');
      this.runtimeFailure(new Error('Graphics context lost'));
    });
    const contextRestoredObserver = engine.onContextRestoredObservable.add(() => {
      this.rendererLost = false;
      this.runtimeEvent('context restored');
    });
    const renderFrame = () => {
      if (this.runtimeFault || this.rendererLost) return;
      try { this.lastFrameAt = performance.now(); this.frameIndex++; this.checkpoint = 'update'; this.frame(); this.checkpoint = 'complete'; }
      catch (error) { this.runtimeFailure(error); }
    };
    engine.runRenderLoop(renderFrame);
    // An HTML timer remains useful when the renderer stops scheduling frames.
    // It never advances simulation or starts another render loop.
    const watchdog = window.setInterval(() => {
      if (document.hidden || this.runtimeFault) return;
      const now = performance.now();
      if ((this.state === 'intro' && this.launchDeadline > 0 && now > this.launchDeadline) ||
          (this.state === 'playing' && now - this.lastFrameAt > 15000)) {
        this.runtimeFailure(new Error(`Frame watchdog: ${this.checkpoint}`));
      }
    }, 2000);
    this.scene.onDisposeObservable.addOnce(() => {
      engine.stopRenderLoop(renderFrame);
      window.clearInterval(watchdog);
      engine.onContextLostObservable.remove(contextLostObserver);
      engine.onContextRestoredObservable.remove(contextRestoredObserver);
      this.diagnostics?.dispose();
    });
    // Mobile browsers can settle the visual viewport a few frames after the
    // engine is created. The first resize used to happen before that change,
    // leaving the CSS canvas and the internal render buffer with different
    // aspect ratios until a manual reload or orientation change.
    let resizeFrame = 0;
    const resize = () => {
      if (resizeFrame) return;
      resizeFrame = window.requestAnimationFrame(() => {
        resizeFrame = 0;
        resizeEngine(engine, canvas);
      });
    };
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    window.visualViewport?.addEventListener('resize', resize);
    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : undefined;
    resizeObserver?.observe(canvas);
    // A delayed pass covers iOS address-bar/viewport settling when no resize
    // event is emitted after the initial layout.
    const resizeTimer = window.setTimeout(resize, 120);
    this.scene.onDisposeObservable.addOnce(() => {
      window.clearTimeout(resizeTimer);
      if (resizeFrame) window.cancelAnimationFrame(resizeFrame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      window.visualViewport?.removeEventListener('resize', resize);
      resizeObserver?.disconnect();
    });
  }
  private showFullscreenFallback(reason: FullscreenFailure) {
    if (this.fullscreen.standalone) return;
    const message = reason === 'unsupported' && this.input.supportsTouch
      ? t('hud.fullscreen-install')
      : reason === 'iframe'
        ? t('hud.fullscreen-frame')
        : t('hud.fullscreen-denied');
    this.hud.fullscreenHint(message);
  }
  private selectShip(variant: PlayerShipVariant) {
    if (variant === this.selectedShip) return;
    this.selectedShip = variant;
    this.replacePlayerShip(variant);
  }
  private replacePlayerShip(variant: PlayerShipVariant) {
    const previous = this.player;
    const replacement = new PlayerShip(this.assets, variant);
    replacement.copyRuntimeStateFrom(previous);
    previous.root.dispose();
    this.player = replacement;
    if (this.state === 'menu') {
      replacement.visual.scaling.setAll(0.84);
      this.menuShipTransition = 0.28;
    }
    this.hud.shieldVisibility(replacement.shieldVisible);
  }
  private cycleShip() {
    const variants = PLAYER_SHIP_VARIANTS;
    const next = variants[(variants.indexOf(this.selectedShip) + 1) % variants.length];
    this.selectedShip = next;
    this.hud.setShipSelection(next);
    this.replacePlayerShip(next);
  }
  private positionMenuShipInPreview() {
    const preview = this.hud.menuPreviewElement;
    const canvasRect = this.canvas.getBoundingClientRect();
    if (!preview || canvasRect.width <= 0 || canvasRect.height <= 0) {
      this.player.position.set(0, 0, 0);
      return;
    }
    const previewRect = preview.getBoundingClientRect();
    const centerX = previewRect.left + previewRect.width * 0.5;
    const centerY = previewRect.top + previewRect.height * 0.5;
    const ndcX = ((centerX - canvasRect.left) / canvasRect.width) * 2 - 1;
    const ndcY = 1 - ((centerY - canvasRect.top) / canvasRect.height) * 2;
    const forward = this.camera.getDirection(Vector3.Forward()).normalize();
    const right = this.camera.getDirection(Vector3.Right()).normalize();
    const up = this.camera.getDirection(Vector3.Up()).normalize();
    const renderWidth = this.engine.getRenderWidth();
    const renderHeight = this.engine.getRenderHeight();
    const desktopCinematic = renderWidth >= 1101;
    const compactLandscape = renderWidth >= 701 && renderWidth < 1101 && renderHeight < 600 && renderWidth / Math.max(1, renderHeight) > 1.15;
    let depth = desktopCinematic || compactLandscape ? 14 : 24;
    if (previewRect.width > 0 && previewRect.height > 0) {
      let fit = this.menuPreviewFits.get(this.player.visual);
      if (!fit) {
        this.player.root.computeWorldMatrix(true);
        this.player.visual.computeWorldMatrix(true);
        const inverse = this.player.root.getWorldMatrix().clone().invert();
        const points: Vector3[] = [];
        for (const mesh of this.player.visual.getChildMeshes()) {
          if (!mesh.isEnabled() || !mesh.isVisible || mesh.visibility <= 0) continue;
          mesh.computeWorldMatrix(true);
          const local = mesh.getWorldMatrix().multiply(inverse);
          for (const corner of mesh.getBoundingInfo().boundingBox.vectors) {
            points.push(Vector3.TransformCoordinates(corner, local).scaleInPlace(1 / Math.max(0.01, this.player.visual.scaling.x)));
          }
        }
        fit = { points: menuRotationEnvelope(points), key: '', depth: 14 };
        this.menuPreviewFits.set(this.player.visual, fit);
      }
      const occupancy = !this.input.supportsTouch && canvasRect.width >= 1101 ? 0.98 : 0.90;
      const tangent = Math.tan(this.camera.fov * 0.5);
      const aspect = canvasRect.width / canvasRect.height;
      const key = `${canvasRect.width},${canvasRect.height},${previewRect.x},${previewRect.y},${previewRect.width},${previewRect.height},${tangent}`;
      if (fit.key !== key) {
        fit.depth = menuPreviewDepth(fit.points, right, up, forward, ndcX * tangent * aspect, ndcY * tangent,
          Math.max(1, previewRect.width * occupancy) / canvasRect.width * tangent * aspect,
          Math.max(1, previewRect.height * occupancy) / canvasRect.height * tangent);
        fit.key = key;
      }
      depth = fit.depth;
    }
    const halfHeight = depth * Math.tan(this.camera.fov * 0.5);
    const halfWidth = halfHeight * (canvasRect.width / Math.max(1, canvasRect.height));
    const focus = this.camera.position.add(forward.scale(depth));
    this.player.position.copyFrom(focus.add(right.scale(ndcX * halfWidth)).add(up.scale(ndcY * halfHeight)));
  }
  private openCustomization() {
    if (this.state === 'playing') this.pause();
    if (this.state === 'pause') this.hud.setCustomizationOpen(true);
  }
  private bindTouchControls() {
    // HUD locale changes rebuild its inner DOM. Rebinding here is idempotent:
    // InputManager removes the old element listeners before attaching these.
    this.input.attachTouchControls(this.hud.touchJoystickElement, this.hud.touchJoystickKnobElement, this.hud.touchFireElement, {
      boost: this.hud.touchBoostElement,
      dodge: this.hud.touchDodgeElement,
      shield: this.hud.touchShieldElement,
      plasma: this.hud.touchPlasmaElement,
      burst: this.hud.touchBurstElement,
      rollLeft: this.hud.touchRollLeftElement,
      rollRight: this.hud.touchRollRightElement,
      target: this.hud.touchTargetElement,
    });
    this.hud.setTouchControlsEnabled(this.input.supportsTouch);
  }
  private start(fast: boolean) {
    if (this.restartInProgress) return;
    if (this.state === 'intro' && !this.runtimeFault) return;
    if (this.rendererLost) { this.runtimeFailure(new Error('Renderer context unavailable')); return; }
    this.restartInProgress = true;
    // A failed recovery attempt must report its own error, not be suppressed
    // by the fault flag belonging to the previous session.
    this.runtimeFault = false;
    if (this.state !== 'menu') this.diagnostics?.archiveSession();
    this.runtimeEvent('restart requested');
    try {
    this.input.setEnabled(false);
    this.effects.clear(); this.audio.resetSession(); this.hud.resetSession();
    this.targetBuffer.length = 0;
    this.runtimeEvent('teardown started');
    this.world.setMenuPresentation(false, this.camera);
    this.scene.imageProcessingConfiguration.exposure = 1.02;
    this.glowLayer.intensity = 0.55;
    this.helpReturnState = undefined;
    this.bindTouchControls();
    this.hud.closeControlsHelp();
    this.hud.setPauseOverlay(false);
    this.hud.setCustomizationOpen(false);
    this.clearTraining();
    this.enemies.clear(); this.projectiles.clear(); this.boss?.dispose(); this.boss = undefined; this.selected = undefined;
    this.player.root.dispose(); this.player = new PlayerShip(this.assets, this.selectedShip);
    this.runtimeEvent('teardown completed');
    this.repairPickups.clear(this.player.position);
    this.progression = new ProgressionManager(this.weaponTestMode); this.progression.fast = fast;
    this.progression.onStage = stage => this.enterStage(stage);
    this.laserCooldown = this.plasmaCooldown = this.burstCooldown = this.collisionCooldown = this.solarDamageCooldown = 0;
    this.solarDamageEvents = 0; this.solarDamageTotal = 0;
    this.repairDropSequence = 0; this.laserSalvos = 0; this.laserShotsExpected = 0; this.laserShotsEmitted = 0; this.laserShotsDropped = 0;
    this.audio.leaveMenu();
    this.actualTime = 0; this.introTime = 0; this.lastSpaceRegion = 'limiar'; this.announcedSpaceRegions = new Set<SpaceRegionId>(['limiar']); this.state = 'intro'; this.hud.shieldVisibility(this.player.shieldVisible); this.hud.show('intro'); this.input.setEnabled(false); this.audio.start();
    this.audio.playLaunchVoice(launchVoiceUrl(import.meta.env.BASE_URL, getLocale()));
    this.audio.playLaunchSoundtrack(launchSoundtrackUrl(import.meta.env.BASE_URL));
    this.camera.position.set(0, 7, -25); this.camera.upVector = Vector3.Up(); this.camera.setTarget(new Vector3(0, 0, 100));
    this.sessionGeneration++;
    this.launchDeadline = performance.now() + 30000;
    this.runtimeFault = false;
    document.getElementById('runtime-recovery')?.remove();
    this.runtimeEvent('launch started');
    } catch (error) { this.runtimeFailure(error); }
    finally { this.restartInProgress = false; }
  }
  private launch() {
    this.audio.stopLaunchSoundtrack();
    this.launchDeadline = 0;
    this.state = 'playing'; this.hud.show('playing'); this.input.setEnabled(true);
    this.runtimeEvent('playing entered');
    if (!this.gameplayMarked) { this.gameplayMarked = true; this.diagnostics?.mark('gameplayPlayable'); }
    this.training = new TrainingDrone(this.assets, this.player);
    this.hud.trainingHint(true);
    this.hud.toast(t(this.input.supportsTouch ? 'toast.launch-touch' : 'toast.launch'));
  }
  private pause(showPauseScreen = true) {
    this.runtimeEvent('pause');
    this.state = 'pause'; this.input.setEnabled(false);
    if (showPauseScreen) {
      this.hud.show('playing');
      this.hud.setPauseOverlay(true);
    }
    this.audio.pause();
  }
  private resume() { if (this.runtimeFault || this.rendererLost) return; this.runtimeEvent('resume'); this.bindTouchControls(); this.hud.setCustomizationOpen(false); this.state = 'playing'; this.hud.setPauseOverlay(false); this.hud.show('playing'); this.input.setEnabled(true); this.audio.start(); }
  private toggleHelp() {
    if (this.hud.controlsHelpOpen) {
      const returnState = this.helpReturnState;
      this.helpReturnState = undefined;
      this.hud.closeControlsHelp();
      if (returnState === 'playing') this.resume();
      return;
    }
    if (this.state !== 'playing' && this.state !== 'pause' && this.state !== 'menu') return;
    this.helpReturnState = this.state;
    if (this.state === 'playing') this.pause(false);
    this.hud.openControlsHelp();
  }
  private toggleAudio() {
    this.muted = !this.muted;
    this.audio.setMuted(this.muted);
    this.hud.audioMutedState(this.muted);
    if (!this.muted) {
      if (this.state === 'menu') this.audio.activateMenu(`${import.meta.env.BASE_URL}audio/stellar-menu.mp3`);
      else this.audio.activate();
    }
  }
  private finish(won: boolean) {
    this.helpReturnState = undefined;
    this.hud.closeControlsHelp();
    this.hud.setPauseOverlay(false);
    this.clearTraining();
    this.state = won ? 'victory' : 'defeat'; this.input.setEnabled(false); this.audio.pause(); this.hud.result(won, this.progression);
  }
  private completeTraining() {
    if (!this.training) return;
    this.training.dispose(); this.training = undefined;
    this.hud.trainingComplete();
  }
  private clearTraining() {
    this.training?.dispose(); this.training = undefined;
    this.hud.trainingHint(false);
  }
  private enterStage(stage: number) {
    this.runtimeEvent(`stage ${stage}`);
    this.audio.alert();
    if (stage === 2) this.hud.toast(t('toast.plasma'));
    else if (stage === 3) this.hud.toast(t('toast.burst'));
    else if (stage === 4) { this.hud.toast(t('toast.veil')); }
    else if (stage === 5) {
      this.boss = new CapitalShip(this.assets, this.player);
      this.audio.bossArrival(this.boss.root.position);
      this.boss.onSubsystemDestroyed = (position, phase) => this.audio.bossSubsystem(position, phase);
      this.boss.onFinale = (position, intensity, final) => this.audio.bossFinale(position, intensity, final);
      this.boss.onPhase = message => { this.hud.toast(message); this.audio.alert(); this.audio.bossPhase(this.boss!.root.position, this.boss!.phase); this.selected = this.boss?.targets[0]; };
      this.selected = this.boss.targets[0];
      this.hud.toast(t('toast.obelisk'));
    } else this.hud.toast(stageTitle(stage).toUpperCase());
  }
  private damage(amount: number, impactPosition = this.player.position, impactNormal = this.player.forward.scale(-1)) {
    if (this.player.dodge > 0 || this.state !== 'playing') return;
    const shieldActive = this.player.shieldVisible;
    this.player.health.hit(amount, shieldActive);
    if (shieldActive) { this.player.shieldImpact(); this.effects.shieldImpact(impactPosition, impactNormal); }
    this.hud.damage(); this.audio.damage(this.player.position); this.effects.shake = 0.5;
    if (this.player.health.hull <= 0) { this.effects.explosion(this.player.position, 4); this.audio.explosion(this.player.position, 4); this.finish(false); }
  }
  private get targets(): Target[] {
    this.targetBuffer.length = 0;
    for (const enemy of this.enemies.enemies) if (enemy.health > 0) this.targetBuffer.push(enemy);
    if (this.boss) this.targetBuffer.push(...this.boss.targets);
    return this.targetBuffer;
  }
  private chooseTarget(cycle: boolean) {
    const targets = this.targets;
    if (!targets.length) { this.selected = undefined; return; }
    if (cycle && this.selected) this.selected = targets[(targets.findIndex(t => t.id === this.selected?.id) + 1) % targets.length];
    else this.selected = targets.sort((a, b) => Vector3.Dot(b.position.subtract(this.player.position).normalize(), this.player.forward) - Vector3.Dot(a.position.subtract(this.player.position).normalize(), this.player.forward))[0];
    this.audio.lock();
  }
  private fire(kind: Exclude<WeaponKind, 'enemy'>) {
    if (kind !== 'laser') this.runtimeEvent(`${kind} fire`);
    const forward = this.player.forward;
    const speed = kind === 'laser' ? CONFIG.weapons.laserSpeed : kind === 'plasma' ? CONFIG.weapons.plasmaSpeed : 430;
    const damage = kind === 'laser' ? CONFIG.weapons.laserDamage : kind === 'plasma' ? CONFIG.weapons.plasmaDamage : CONFIG.weapons.burstDamage;
    // Weapons follow the player's reticle axis. Target selection remains a
    // visual/navigation aid, but it must never turn the projectile into a
    // homing shot or pull it away from where the pilot is aiming.
    const aim = this.player.position.add(forward.scale(900));
    if (kind === 'laser') {
      let expected = 0;
      let emitted = 0;
      for (const hardpoint of this.player.weaponHardpoints) {
        if (!hardpoint.enabled || hardpoint.weaponKind !== 'laser') continue;
        expected++;
        const origin = this.player.worldHardpointPosition(hardpoint);
        // Every hardpoint uses the same reticle axis. Lateral and rear
        // origins change only the launch position; they never fan out or
        // converge independently.
        if (this.projectiles.fire(origin, forward, kind, damage, speed + this.player.speed * 0.3)) emitted++;
      }
      this.laserSalvos++; this.laserShotsExpected += expected; this.laserShotsEmitted += emitted; this.laserShotsDropped += expected - emitted;
    } else {
      const origin = this.player.position.add(forward.scale(3));
      this.projectiles.fire(origin, aim.subtract(origin).normalize(), kind, damage, speed + this.player.speed * 0.3);
    }
    // Rupture's energy release belongs at detonation; keep its launch cue compact.
    this.player.weaponFlash(kind === 'laser' ? 1 : kind === 'plasma' ? 1.5 : 1);
    if (kind === 'laser') { this.laserCooldown = CONFIG.weapons.laserInterval; this.audio.laser(this.player.position); this.effects.shake = Math.max(this.effects.shake, 0.025); }
    if (kind === 'plasma') { this.plasmaCooldown = WEAPON_COOLDOWNS.plasma; this.audio.plasma(this.player.position); this.effects.shake = 0.13; }
    if (kind === 'burst') { this.burstCooldown = WEAPON_COOLDOWNS.burst; this.audio.burst(this.player.position); this.effects.shake = 0.25; }
  }
  private chaseCamera(dt: number) {
    const desired = this.player.position.subtract(this.player.forward.scale(this.player.boosting ? 30 : 24)).add(this.player.up.scale(7));
    this.camera.position = Vector3.Lerp(this.camera.position, desired, 1 - Math.exp(-dt * 7));
    if (this.effects.shake > 0.01) this.camera.position.addInPlace(new Vector3(Math.random() - 0.5, Math.random() - 0.5, 0).scale(this.effects.shake));
    this.camera.upVector = Vector3.Lerp(this.camera.upVector, this.player.up, 1 - Math.exp(-dt * 4)).normalize();
    // The reticle center and projectile direction share the player's forward
    // axis. The chase offset is still preserved, but aiming from the player
    // position introduced a small vertical offset between the camera ray and
    // the actual projectile trajectory.
    this.camera.setTarget(this.camera.position.add(this.player.forward.scale(140)));
    this.camera.fov += ((this.player.boosting ? 1.13 : 0.92) - this.camera.fov) * (1 - Math.exp(-dt * 3));
  }
  private update(dt: number) {
    this.actualTime += dt;
    if (this.input.consume('KeyN')) this.cycleShip();
    this.player.update(dt, this.input);
    // Náris is an environmental body in V6.1. Keep the arcade flight model
    // untouched while preventing the player from crossing its visual surface.
    this.world.enforceSafeApproach(this.player.position);
    this.progression.update(dt);
    if (this.input.consume('KeyF')) this.chooseTarget(false);
    if (this.input.consume('Tab')) this.chooseTarget(true);
    if (this.input.consume('KeyV')) this.hud.shieldVisibility(this.player.toggleShield());
    if (this.input.consume('F3')) { this.hud.debug = !this.hud.debug; this.hud.debugModeChanged(); }
    if (this.input.consume('KeyM')) this.toggleAudio();
    this.training?.update(dt);
    const targets = this.targets;
    if (this.selected && !targets.includes(this.selected)) this.selected = undefined;
    this.laserCooldown -= dt; this.plasmaCooldown -= dt; this.burstCooldown -= dt; this.collisionCooldown -= dt;
    if (this.input.fire && this.laserCooldown <= 0) this.fire('laser');
    if (this.input.secondary && this.plasmaCooldown <= 0 && this.progression.weaponLevel >= 2) this.fire('plasma');
    if (this.input.consume('KeyR') && this.burstCooldown <= 0 && this.progression.weaponLevel >= 3) this.fire('burst');
    if (this.progression.nextSpawn <= 0 && (this.boss?.phase ?? 0) < 4) {
      this.clearTraining();
      const stage = STAGES[this.progression.stage];
      this.enemies.spawn(stage.count, this.progression.stage, this.player);
      this.progression.nextSpawn = stage.interval;
      if (!this.selected) this.chooseTarget(false);
    }
    this.enemies.update(dt, this.player);
    this.checkpoint = 'boss.update';
    this.boss?.update(dt, this.player, this.projectiles, this.effects);
    this.checkpoint = 'projectiles.update';
    this.projectiles.update(dt, targets, this.player.position, this.world.targets, this.training);
    this.repairPickups.update(dt, this.player.position, (_kind, amount, position) => {
      const restored = this.player.health.repair(amount);
      if (restored > 0) {
        this.hud.repair(restored);
        this.audio.repair(position);
      }
      return restored;
    }, this.player.health.hull > 0 && this.player.health.hull < CONFIG.player.hull);
    const solarHeat = this.world.solarHeat(this.player.position);
    const solarZone = this.world.solarZone(this.player.position);
    this.solarDamageCooldown -= dt;
    if ((solarZone === 'THERMAL_DAMAGE' || solarZone === 'CRITICAL') && this.solarDamageCooldown <= 0) {
      const interval = .25;
      const damage = this.world.solarDamagePerSecond(this.player.position) * interval;
      this.damage(damage, this.player.position, this.player.position.subtract(this.world.solarPosition).normalize());
      this.solarDamageEvents++; this.solarDamageTotal += damage;
      this.solarDamageCooldown = interval;
    }
    const rockNormal = this.world.collide(this.player.position);
    const bossCollision = this.boss?.collides(this.player.position);
    if ((rockNormal || bossCollision) && this.collisionCooldown <= 0) {
      this.damage(18 + this.player.speed * 0.1, this.player.position, rockNormal ?? this.player.forward.scale(-1)); this.collisionCooldown = 1.5;
      this.player.position.addInPlace((rockNormal ?? this.player.forward.scale(-1)).scale(20));
      this.player.throttle = CONFIG.player.minSpeed; this.player.velocity.scaleInPlace(-0.25);
    }
    this.checkpoint = 'world.update';
    this.world.update(dt, this.player.position);
    this.checkpoint = 'effects.update';
    this.effects.update(dt); this.chaseCamera(dt);
    const spaceRegion = this.world.getSpaceRegion(this.player.position);
    if (spaceRegion.id !== this.lastSpaceRegion && !this.announcedSpaceRegions.has(spaceRegion.id)) {
      this.lastSpaceRegion = spaceRegion.id;
      this.announcedSpaceRegions.add(spaceRegion.id);
      this.hud.toast(t('hud.region-discovered', { region: t(`hud.region.${spaceRegion.id}`) }));
    } else this.lastSpaceRegion = spaceRegion.id;
    this.audio.update(dt, this.player.speed, this.progression.stage, {
      position: this.player.position, forward: this.player.forward, up: this.player.up, boosting: this.player.boosting,
    }, targets.length, this.selected?.position);
    this.hud.aim(this.input.mouseX, this.input.mouseY);
    this.hud.solarWarning(solarHeat);
    this.hud.navigationStatus(this.world.getOrbitalNavigation(this.player.position, this.player.forward, this.player.right, this.player.up));
    const repairLocator = this.repairPickups.nearestValid(this.player.position, this.player.health.hull, CONFIG.player.hull);
    let repairDirection = '';
    if (repairLocator) {
      const relative = Vector3.FromArray(repairLocator.position).subtract(this.player.position);
      const side = Vector3.Dot(relative, this.player.right);
      const vertical = Vector3.Dot(relative, this.player.up);
      repairDirection = Math.abs(side) >= Math.abs(vertical) ? (side >= 0 ? '→' : '←') : (vertical >= 0 ? '↑' : '↓');
    }
    this.hud.repairLocator(repairLocator, this.player.health.hull, CONFIG.player.hull, repairDirection);
    this.hud.update(dt, this.player, this.progression, targets, this.selected, this.scene, this.laserCooldown, this.plasmaCooldown, this.burstCooldown, this.boss?.objective);
    this.checkpoint = 'hud.complete';
    this.debugTimer -= dt;
    if (this.debugTimer < 0) {
      this.debugTimer = 0.3;
      const p = this.player.position;
      const artifactCandidates = this.visualArtifactDiagnostics();
      const region = this.world.getSpaceRegion(p);
      const projectileDiagnostics = this.projectiles.diagnostics;
      const axes = this.input.flightAxes();
      const steering = this.player.steeringSnapshot();
      this.hud.debugInfo(`BUILD ${BUILD_ID}\nBACKEND ${this.backend} | ENGINE ${this.engine.getClassName()}\nFPS ${Math.round(this.engine.getFps())} | FRAME ${this.engine.getDeltaTime().toFixed(1)}ms | RES ${this.engine.getRenderWidth()}×${this.engine.getRenderHeight()} | SCALE ${this.engine.getHardwareScalingLevel().toFixed(2)}\n${this.audio.diagnostics()}\nPOS ${p.x.toFixed(0)}, ${p.y.toFixed(0)}, ${p.z.toFixed(0)}\nSPEED ${this.player.speed.toFixed(0)} m/s\nREGION ${region.id} | VISITED ${region.visitedRegions.join(',')}\nINPUT ${axes.device} RAW(${axes.rawHorizontal.toFixed(2)},${axes.rawVertical.toFixed(2)}) FINAL(${axes.horizontal.toFixed(2)},${axes.vertical.toFixed(2)}) INVERT_Y=${axes.invertY} PITCH=${steering.pitchApplied.toFixed(2)} YAW=${steering.yawApplied.toFixed(2)} ROLL=${steering.rollApplied.toFixed(2)}\nENEMIES ${this.enemies.enemies.length} | SHOTS ${this.projectiles.count}\nPROJECTILES ${JSON.stringify(projectileDiagnostics.activeByKind)} | DROPPED ${JSON.stringify(projectileDiagnostics.droppedByKind)}\nLASER SALVOS ${this.laserSalvos} | EXPECTED ${this.laserShotsExpected} | EMITTED ${this.laserShotsEmitted} | DROPPED ${this.laserShotsDropped}\nREPAIRS ${JSON.stringify(this.repairPickups.diagnostics)}\nSOLAR ${solarZone} | SURFACE ${this.world.solarDistanceFromSurface(p).toFixed(0)} | DPS ${this.world.solarDamagePerSecond(p).toFixed(1)} | EVENTS ${this.solarDamageEvents}\n${this.enemies.diagnostics(this.player)}\nMESHES ${this.scene.getActiveMeshes().length}\nARTIFACTS ${artifactCandidates.length ? artifactCandidates.map(item => `${item.category}:${item.name}`).join(', ') : 'none'}\nSTAGE ${this.progression.stage + 1} | REAL TIME ${this.actualTime.toFixed(0)}s`);
    }
    if (this.boss?.complete) this.finish(true);
  }
  private hardpointSnapshot() {
    const viewport = this.camera.viewport.toGlobal(this.engine.getRenderWidth(), this.engine.getRenderHeight());
    return this.player.weaponHardpoints.map(point => {
      const world = this.player.worldHardpointPosition(point);
      const projected = Vector3.Project(world, Matrix.Identity(), this.scene.getTransformMatrix(), viewport);
      return { id: point.id, group: point.id.startsWith('upper') ? 'upper' : 'primary', local: [...point.localPosition], world: world.asArray(), screen: [projected.x, projected.y], direction: this.player.forward.asArray() };
    });
  }
  private visualArtifactDiagnostics() {
    const category = (name: string) => {
      const value = name.toLowerCase();
      if (value.includes('asteroid') || value.includes('meteorite')) return 'asteroid';
      if (value.includes('fragment') || value.includes('shockwave') || value.includes('spark')) return 'effect';
      if (value.includes('planet') || value.includes('moon') || value.includes('ring') || value.includes('atmosphere')) return 'planetary';
      if (value.includes('station') || value.includes('relay')) return 'orbital';
      if (value.includes('ship') || value.includes('player') || value.includes('enemy')) return 'combat';
      return 'other';
    };
    return this.scene.meshes.filter(mesh => {
      if (!mesh.isEnabled()) return false;
      const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
      const material = mesh.material;
      const invalidGeometry = !positions || positions.length < 12 || positions.some(value => !Number.isFinite(value));
      const invalidMaterial = !material;
      const blackStandard = material instanceof StandardMaterial
        && material.alpha > .95
        && (material.diffuseColor.r ** 2 + material.diffuseColor.g ** 2 + material.diffuseColor.b ** 2) < .001
        && (material.emissiveColor.r ** 2 + material.emissiveColor.g ** 2 + material.emissiveColor.b ** 2) < .001;
      return invalidGeometry || invalidMaterial || blackStandard;
    }).map(mesh => ({
      name: mesh.name,
      category: category(mesh.name),
      material: mesh.material?.name ?? 'none',
      vertices: (mesh.getVerticesData(VertexBuffer.PositionKind)?.length ?? 0) / 3,
      renderingGroupId: mesh.renderingGroupId,
    }));
  }
  private setRenderLabCategory(category: string, enabled: boolean) {
    if (category === 'asteroids') this.world.setDebugCategoryEnabled('asteroids', enabled);
    else if (category === 'sparks' || category === 'shield' || category === 'shockwaves' || category === 'fragments') this.effects.setDebugCategoryEnabled(category, enabled);
    else if (category === 'planetary' || category === 'orbital' || category === 'combat' || category === 'effect' || category === 'deep' || category === 'transparent') {
      if (!enabled) {
        const states = new Map<AbstractMesh, boolean>();
        for (const mesh of this.scene.meshes) {
          const material = mesh.material;
          const transparent = material instanceof StandardMaterial && material.alpha < .999 || Boolean(material?.transparencyMode !== undefined && material.transparencyMode !== null);
          const matches = category === 'transparent' ? transparent : this.renderLabCategory(mesh.name) === category;
          if (matches) { states.set(mesh, mesh.isEnabled()); mesh.setEnabled(false); }
        }
        this.debugCategoryStates.set(category, states);
      } else {
        for (const mesh of this.debugCategoryStates.get(category)?.keys() ?? []) mesh.setEnabled(this.debugCategoryStates.get(category)?.get(mesh) ?? true);
        this.debugCategoryStates.delete(category);
      }
    } else throw new Error(`Unknown render lab category: ${category}`);
    return this.renderLabSnapshot();
  }
  private selectRenderLabAt(x: number, y: number) {
    const pickableStates = this.scene.meshes.map(mesh => [mesh, mesh.isPickable] as const);
    for (const mesh of this.scene.meshes) mesh.isPickable = mesh.isEnabled() && !mesh.isDisposed();
    const picked = this.scene.pick(x, y, mesh => mesh.isEnabled());
    for (const [mesh, pickable] of pickableStates) mesh.isPickable = pickable;
    if (this.debugSelectedMesh && !this.debugSelectedMesh.isDisposed()) this.debugSelectedMesh.showBoundingBox = false;
    this.debugSelectedMesh = picked?.pickedMesh ?? undefined;
    if (this.debugSelectedMesh) this.debugSelectedMesh.showBoundingBox = true;
    if (!this.debugSelectedMesh) return null;
    const mesh = this.debugSelectedMesh;
    const positions = mesh instanceof Mesh ? mesh.getVerticesData(VertexBuffer.PositionKind) : undefined;
    return {
      name: mesh.name,
      category: this.renderLabCategory(mesh.name),
      material: mesh.material?.name ?? 'none',
      vertices: (positions?.length ?? 0) / 3,
      position: mesh.getAbsolutePosition().asArray(),
      scaling: mesh.scaling.asArray(),
      renderingGroupId: mesh.renderingGroupId,
      pickX: x,
      pickY: y,
    };
  }
  private renderLabCategory(name: string) {
    const value = name.toLowerCase();
    if (value.includes('panorama') || value.includes('sky') || value.includes('starfield') || value.includes('nebula')) return 'deep';
    if (value.includes('asteroid') || value.includes('meteorite')) return 'asteroid';
    if (value.includes('fragment') || value.includes('shockwave') || value.includes('spark')) return 'effect';
    if (value.includes('planet') || value.includes('moon') || value.includes('ring') || value.includes('atmosphere')) return 'planetary';
    if (value.includes('station') || value.includes('relay')) return 'orbital';
    if (value.includes('ship') || value.includes('player') || value.includes('enemy')) return 'combat';
    return 'other';
  }
  private renderLabSnapshot() {
    const cameraPosition = this.camera.position.asArray();
    const cameraRotation = this.camera.rotation.asArray();
    return {
      build: BUILD_ID,
      backend: this.backend,
      state: this.state,
      camera: { position: cameraPosition, rotation: cameraRotation, fov: this.camera.fov },
      player: { position: this.player.position.asArray(), speed: this.player.speed, health: { hull: this.player.health.hull, shield: this.player.health.shield } },
      hardpoints: this.hardpointSnapshot(),
      shield: { ...this.player.shieldDebugSnapshot(), glowIntensity: this.glowLayer.intensity },
      laserDiagnostics: { salvos: this.laserSalvos, expected: this.laserShotsExpected, emitted: this.laserShotsEmitted, dropped: this.laserShotsDropped },
      repairs: this.repairPickups.diagnostics,
      input: { ...this.input.flightAxes(), steering: this.player.steeringSnapshot() },
      effects: this.effects.debugSnapshot(),
      asteroids: this.world.debugAsteroidSnapshot(),
      planet: this.world.debugPlanetLabSnapshot(),
      celestial: this.world.debugCelestialSnapshot(),
      universe: this.world.debugRegionSnapshot(this.player.position),
      artifacts: this.visualArtifactDiagnostics(),
      nearbyMeshes: this.scene.meshes.filter(mesh => mesh.isEnabled()).map(mesh => {
        const material = mesh.material;
        const positions = mesh instanceof Mesh ? mesh.getVerticesData(VertexBuffer.PositionKind) : undefined;
        return {
          name: mesh.name, category: this.renderLabCategory(mesh.name), material: material?.name ?? 'none',
          position: mesh.getAbsolutePosition().asArray(), distance: Vector3.Distance(mesh.getAbsolutePosition(), this.camera.position),
          vertices: (positions?.length ?? 0) / 3, renderingGroupId: mesh.renderingGroupId,
          transparent: material instanceof StandardMaterial ? material.alpha < .999 : false,
        };
      }).sort((a, b) => a.distance - b.distance).slice(0, 120),
      selected: this.debugSelectedMesh && !this.debugSelectedMesh.isDisposed() ? { name: this.debugSelectedMesh.name, material: this.debugSelectedMesh.material?.name ?? 'none', position: this.debugSelectedMesh.getAbsolutePosition().asArray() } : null,
      activeMeshes: this.scene.getActiveMeshes().length,
    };
  }
  private frame() {
    // Fixed simulation steps preserve collision/AI behavior when a frame stalls.
    const dt = Math.min(this.engine.getDeltaTime() / 1000, 0.1);
    if (!Number.isFinite(dt) || dt < 0) throw new Error('Invalid engine delta time');
    this.adaptiveRenderQuality.update(dt, this.engine.getFps());
    this.visualTime += dt;
    if (this.state === 'menu') {
      const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.menuTime += dt * (reducedMotion ? 0.18 : 1);
      if (this.menuShipTransition > 0) {
        this.menuShipTransition = Math.max(0, this.menuShipTransition - dt);
        const progress = 1 - this.menuShipTransition / 0.28;
        const eased = 1 - Math.pow(1 - progress, 3);
        this.player.visual.scaling.setAll(0.88 + eased * 0.12);
      } else this.player.visual.scaling.setAll(1);
      const previewYaw = -0.35 + this.menuTime * (Math.PI * 2 / 15);
      this.player.root.rotationQuaternion = Quaternion.RotationYawPitchRoll(previewYaw, 0.07 + Math.sin(this.menuTime * 0.7) * 0.025, -0.15 + Math.sin(this.menuTime * 0.45) * 0.02);
      this.player.visual.rotation.z = Math.sin(this.menuTime * 0.5) * 0.025;
      // Keep the menu presentation cinematic without washing out the ship's
      // engine materials. Gameplay restores its original exposure and bloom.
      this.scene.imageProcessingConfiguration.exposure = 0.88;
      this.glowLayer.intensity = 0.28;
      const menuAspect = this.engine.getRenderWidth() / Math.max(1, this.engine.getRenderHeight());
      // The launch layout becomes narrow before the aspect ratio reaches the
      // old portrait threshold. Use the compact framing for those viewports
      // too, otherwise the right side of the ship preview can be cropped.
      if (menuAspect < 1.15 || this.engine.getRenderWidth() < 800) {
        // Menu-only framing: bring the ship forward on narrow screens without
        // changing the chase camera used by the playable mission.
        // Keep the narrow preview centered on both ship silhouettes instead
        // of aiming left/up and letting the model sink toward the selector.
        this.camera.position.set(-6, 5.5, -24.5); this.camera.setTarget(new Vector3(0, 0.4, 0));
      } else {
        // Menu-only framing keeps the 3D ship readable while leaving more
        // negative space around the title and launch controls.
        this.camera.position.set(7, 4.7, 20); this.camera.setTarget(new Vector3(0, 0.2, 0));
      }
      this.camera.upVector = Vector3.Up();
      this.positionMenuShipInPreview();
      this.world.update(dt, Vector3.Zero());
    } else if (this.state === 'intro') {
      this.introTime += dt;
      // Keep the full transmission interval, but make the countdown visible
      // from its first frame. Holding 3 during the briefing avoids an empty
      // launch screen while preserving the approved total launch duration.
      const countdownStart = 3;
      const countdownStep = 0.85;
      const countdownEnd = countdownStart + countdownStep * 3;
      const launchHold = 1.5;
      const countdown = this.introTime < countdownStart
        ? '3'
        : this.introTime < countdownEnd
          ? `${Math.ceil((countdownEnd - this.introTime) / countdownStep)}`
          : t('intro.launch');
      this.hud.countdown(countdown, (this.introTime - countdownStart) / (countdownEnd - countdownStart));
      this.chaseCamera(dt);
      if (this.introTime > countdownEnd + launchHold) this.launch();
    } else if (this.state === 'playing') {
      let remaining = dt;
      while (remaining > 0 && this.state === 'playing') { const step = Math.min(remaining, 1 / 60); this.update(step); remaining -= step; }
    } else if (this.state === 'victory' || this.state === 'defeat') this.effects.update(dt);
    this.checkpoint = 'scene.render';
    this.scene.render();
    if (!this.firstFrameMarked) { this.firstFrameMarked = true; this.diagnostics?.mark('firstFrame'); }
    this.diagnostics?.frame(performance.now(), dt, () => ({
      backend: this.backend,
      renderPolicyRevision: 'mobile-lite-25d-r2', representation: this.graphicsQuality.representation,
      qualityProfile: this.performanceOptions.enabled ? `${this.graphicsQuality.profile}-diagnostic-fixed` : this.graphicsQuality.profile,
      particlesActive: this.effects.activeVisualEffects,
      effects: this.effects.diagnostics, audioSources: this.audio.activeSessionSources,
      gpuPolicy: { creation: { antialias: this.engine.getCreationOptions().antialias },
        glowEnabled: this.glowLayer.isEnabled, glowRatio: this.graphicsQuality.glowRatio,
        glowKernel: this.graphicsQuality.glowKernel },
      transformNodes: this.scene.transformNodes.length, geometries: this.scene.geometries.length,
      regions: this.world.runtimeResources,
      hull: this.player.health.hull, shield: this.player.health.shield,
      projectilesActive: this.projectiles.count,
      projectilePools: this.projectiles.diagnostics,
      drawCalls: this.diagnosticsDrawCalls?.() ?? null,
      enemiesActive: this.enemies.enemies.length,
      state: this.state,
      sessionGeneration: this.sessionGeneration, frameIndex: this.frameIndex,
      missionSeconds: this.progression.elapsed, simulationSeconds: this.actualTime,
      checkpoint: this.checkpoint, rendererLost: this.rendererLost, weaponTest: this.weaponTestMode,
    }));
  }
  private runtimeEvent(name: string) {
    this.diagnostics?.event(name, { session: this.sessionGeneration, frame: this.frameIndex,
      missionSeconds: this.progression.elapsed, simulationSeconds: this.actualTime, checkpoint: this.checkpoint });
  }
  private runtimeFailure(error: unknown) {
    if (this.runtimeFault) return;
    this.runtimeFault = true;
    this.input?.setEnabled(false); this.audio.pause();
    this.hud.show('playing'); this.hud.setPauseOverlay(true); this.state = 'pause';
    console.error('Stellar runtime failure', error);
    this.runtimeEvent(`runtime error: ${String(error)}`);
    this.diagnostics?.archiveFailure();
    document.getElementById('runtime-recovery')?.remove();
    const panel = document.createElement('aside');
    panel.id = 'runtime-recovery'; panel.className = 'runtime-recovery';
    panel.setAttribute('role', 'alert');
    const message = document.createElement('p'); message.textContent = t('runtime.failure');
    const retry = document.createElement('button');
    retry.className = 'stellar-command-recovery-action stellar-command-recovery-action--primary';
    const retryIcon = document.createElement('span');
    retryIcon.className = 'stellar-command-recovery-icon';
    retryIcon.setAttribute('aria-hidden', 'true');
    retryIcon.textContent = '↻';
    retry.append(retryIcon, document.createTextNode(t('runtime.retry')));
    retry.onclick = () => { if (!this.rendererLost) this.start(this.progression.fast); };
    const reload = document.createElement('button');
    reload.className = 'stellar-command-recovery-action stellar-command-recovery-action--secondary';
    const reloadIcon = document.createElement('span');
    reloadIcon.className = 'stellar-command-recovery-icon';
    reloadIcon.setAttribute('aria-hidden', 'true');
    reloadIcon.textContent = '⟳';
    reload.append(reloadIcon, document.createTextNode(t('runtime.reload')));
    reload.onclick = () => location.reload();
    panel.append(message, retry, reload); document.body.append(panel);
  }
}
