import { Matrix, Scene, Vector3 } from '@babylonjs/core';
import { CONFIG, STAGES } from '../config';
import { WEAPON_UNLOCK_TIMES } from '../progression/ProgressionManager';
import { PlayerShip, type PlayerShipVariant } from '../player/PlayerShip';
import { ProgressionManager } from '../progression/ProgressionManager';
import { Target } from '../weapons/ProjectileManager';
import { getAudioPreferences } from '../audio/AudioManager';
import { formatScore, getLocale, setLocale, stageObjective, stageTitle, t, type Locale } from '../localization/i18n';
import type { OrbitalNavigationSnapshot } from '../world/SpaceEnvironment';
import { PLAYER_SHIP_VARIANTS, SHIP_CATALOG, shipCatalogEntry } from '../player/ShipCatalog';
import { mountSessionDiagnostics } from './SessionDiagnostics';
import { MENU_DEMO, discordInvite } from './MenuLobby';

export type Screen = 'menu' | 'intro' | 'playing' | 'pause' | 'victory' | 'defeat';
type MarkerView = { root: HTMLDivElement; label: HTMLSpanElement };
const MENU_STORAGE_KEY = 'veu-menu-settings';
const CINEMATIC_ICONS = {
  audio: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4H4Z"/><path d="M16 9a5 5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>',
  muted: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4H4Z"/><path d="m17 9 5 6m0-6-5 6"/></svg>',
  fullscreen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>',
  fullscreenExit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4m11-5v5h5m-5 11v-5h5M9 20v-5H4"/></svg>',
  settings: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Z"/><path d="m19.4 13.5 1.2 1-.9 2-1.6-.2a7.8 7.8 0 0 1-1.5 1l-.3 1.6h-2.2l-.7-1.5a7 7 0 0 1-1.8 0l-.8 1.5h-2.2l-.2-1.6a7.8 7.8 0 0 1-1.5-1l-1.6.2-.9-2 1.2-1a7.4 7.4 0 0 1 0-1.8l-1.2-1 .9-2 1.6.2a7.8 7.8 0 0 1 1.5-1l.2-1.6h2.2l.8 1.5a7 7 0 0 1 1.8 0l.7-1.5h2.2l.3 1.6a7.8 7.8 0 0 1 1.5 1l1.6-.2.9 2-1.2 1a7.4 7.4 0 0 1 0 1.8Z"/></svg>',
  controls: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5.5c3.4-.9 6.4-.4 9 1.5 2.6-1.9 5.6-2.4 9-1.5v13c-3.4-.9-6.4-.4-9 1.5-2.6-1.9-5.6-2.4-9-1.5v-13Z"/><path d="M12 7v13"/></svg>',
  cube: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4 7.5 8 4.7 8-4.7M12 12.2V21"/></svg>',
  pen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 4.5 5 5L8 21l-5 1 1-5L14.5 4.5Z"/><path d="m12.5 6.5 5 5M4 17l3 3"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
  rotate: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v5h5"/></svg>',
} as const;

function loadMenuSettings(): { ship?: PlayerShipVariant; invertYAxis?: boolean } {
  try {
    const raw = localStorage.getItem(MENU_STORAGE_KEY);
    if (!raw) return {};
    const stored = JSON.parse(raw) as { ship?: PlayerShipVariant; visualStyle?: string; invertYAxis?: boolean };
    const settings = {
      ship: ['lego', 'classic', 'joy', 'fran'].includes(stored.ship ?? '') ? stored.ship : undefined,
      invertYAxis: stored.invertYAxis === true,
    };
    // V6.1.4.10 has one active 3D presentation. Rewrite legacy Paper
    // records immediately so no second visual-style preference survives.
    if (stored.visualStyle !== undefined) localStorage.setItem(MENU_STORAGE_KEY, JSON.stringify({ version: 3, ...settings }));
    return settings;
  } catch { return {}; }
}

function saveMenuSettings(ship: PlayerShipVariant, invertYAxis: boolean) {
  try { localStorage.setItem(MENU_STORAGE_KEY, JSON.stringify({ version: 2, ship, invertYAxis })); } catch { /* Storage can be unavailable in privacy mode. */ }
}

export class HUD {
  onStart: (fast: boolean) => void = () => {};
  onResume = () => {};
  onPause = () => {};
  onRestart = () => {};
  onHelp = () => {};
  onCustomize = () => {};
  onTouchControlsChanged = () => {};
  onInvertYAxisChanged: (enabled: boolean) => void = () => {};
  onShipSelect: (variant: PlayerShipVariant) => void = () => {};
  onVolume: (bus: 'master' | 'music' | 'sfx', value: number) => void = () => {};
  onAudioToggle: () => void = () => {};
  onAudioGesture: (event: Event) => void = () => {};
  onFullscreen = () => {};
  private elements: Record<string, HTMLElement> = {};
  private radar!: CanvasRenderingContext2D;
  private toastTime = 0;
  private toastMessage = '';
  private hitTime = 0;
  private impactTime = 0;
  private threatTime = 0;
  private damageTime = 0;
  private repairTime = 0;
  private criticalHullAnnounced = false;
  private countdownValue = '3';
  private currentScreen: Screen = 'menu';
  private resultData?: { won: boolean; progression: ProgressionManager };
  private root: HTMLElement;
  private stageElements: HTMLElement[] = [];
  private markerViews: MarkerView[] = [];
  private shieldVisible = false;
  private audioMuted = false;
  private menuSettings = loadMenuSettings();
  private selectedShip: PlayerShipVariant = this.menuSettings.ship ?? 'lego';
  private invertYAxis = this.menuSettings.invertYAxis ?? false;
  private trainingVisible = false;
  private touchControlsEnabled = false;
  private pauseOverlayVisible = false;
  private customizationOpen = false;
  private audioSettingsOpen = false;
  private orientationHintRemaining = 0;
  private weaponProgressValues = new Map<string, number>();
  private helpKeyHandler = (event: KeyboardEvent) => {
    if (!['playing', 'pause'].includes(this.currentScreen) || event.repeat || event.target instanceof HTMLInputElement) return;
    if (event.code === 'KeyH') {
      event.preventDefault();
      this.onHelp();
    }
  };
  debug = CONFIG.debug;

  constructor(_backend: string) {
    this.root = document.querySelector('#ui')!;
    this.render();
    window.addEventListener('keydown', this.helpKeyHandler);
    // iOS WebKit may only unlock Web Audio from the end of a real gesture.
    // Keep this listener on the stable root so locale re-renders do not leave
    // stale handlers attached to discarded controls.
    const audioGesture = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('#menu, #start, #resume, #restart, #restart-pause, #audio-toggle, #touch-controls, #pause-toggle, #customize-toggle, #controls-help-toggle')) {
        this.onAudioGesture(event);
      }
    };
    // Start the unlock at the beginning of the gesture. Some iOS versions
    // reject AudioContext.resume() when it is deferred until a later click or
    // pointerup, while pointerup/touchend remain useful fallbacks elsewhere.
    this.root.addEventListener('click', audioGesture, true);
    this.root.addEventListener('pointerdown', audioGesture, true);
    this.root.addEventListener('touchstart', audioGesture, true);
    this.root.addEventListener('pointerup', audioGesture, true);
    this.root.addEventListener('touchend', audioGesture, true);
    window.addEventListener('keydown', event => {
      if (this.currentScreen === 'menu' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) this.onAudioGesture(event);
    }, true);
    window.addEventListener('orientationchange', () => this.dismissOrientationHint());
    window.visualViewport?.addEventListener('resize', () => {
      if (!this.isPortraitTouch()) this.dismissOrientationHint();
    });
  }

  private render() {
    const audioValues = new Map<string, string>();
    this.root.querySelectorAll<HTMLInputElement>('[data-audio]').forEach(input => audioValues.set(input.dataset.audio!, input.value));
    const audioPreferences = getAudioPreferences();
    this.audioMuted = audioPreferences.muted;
    if (typeof document !== 'undefined') document.title = t('brand.name');
    const commandEnergy = `<svg class="stellar-command-energy" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path class="stellar-command-energy__base" pathLength="1000" d="M 3.2 0 H 94 L 100 18 V 82 L 94 100 H 3.2 L 0 82 V 18 Z"></path><path class="stellar-command-energy__tail" pathLength="1000" d="M 3.2 0 H 94 L 100 18 V 82 L 94 100 H 3.2 L 0 82 V 18 Z"></path><path class="stellar-command-energy__core" pathLength="1000" d="M 3.2 0 H 94 L 100 18 V 82 L 94 100 H 3.2 L 0 82 V 18 Z"></path></svg>`;
    this.root.innerHTML = `
      <div class="vignette"></div><div id="impact-flash"></div><div id="threat-flash"></div><div id="damage-flash"></div>
      <section id="menu" class="screen cinematic-menu" aria-label="${t('brand.start')}">
        <nav class="cinematic-menu__top-controls" aria-label="${t('menu.lobby')}">
          <div class="menu-lobby-left">
            <button id="menu-discord" class="menu-lobby-control" type="button" title="Discord" aria-label="Discord"><img src="${this.assetUrl('images/ui/discord-symbol.svg')}" alt=""><span class="lobby-secondary-label">Discord</span></button>
            <span class="menu-lobby-control menu-online" tabindex="0" title="${t('menu.demo-online', { count: MENU_DEMO.onlineCount })}" aria-label="${t('menu.demo-online', { count: MENU_DEMO.onlineCount })}"><i aria-hidden="true"></i><span>${MENU_DEMO.onlineCount} online</span><small>${t('menu.demo')}</small></span>
            <span class="menu-lobby-control menu-profile" tabindex="0" title="${t('menu.demo-profile')}" aria-label="${t('menu.demo-profile')}"><img src="${this.assetUrl('images/ui/darian-avatar.svg')}" alt=""><span>${MENU_DEMO.pilotName}</span></span>
            <button id="menu-offline" class="menu-lobby-control" type="button" title="${t('menu.offline')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M5 17v4h14v-4"/></svg><span>${t('menu.offline')}</span></button>
          </div>
          <div class="menu-lobby-right"><div class="locale-toggle" aria-label="${t('locale.select')}">${this.localeButtons()}</div><button id="menu-audio-toggle" class="cinematic-menu__icon-button" type="button" aria-pressed="${this.audioMuted}" aria-label="${t(this.audioMuted ? 'hud.audio-unmute' : 'hud.audio-mute')}">${this.audioMuted ? CINEMATIC_ICONS.muted : CINEMATIC_ICONS.audio}</button><button id="menu-fullscreen" class="cinematic-menu__icon-button" type="button" aria-label="${t('hud.fullscreen-enter')}"><span class="fullscreen-glyph" aria-hidden="true">${CINEMATIC_ICONS.fullscreen}</span></button></div>
        </nav>
        <div class="cinematic-menu__grid">
          <section class="cinematic-menu__hero-left">
            <img class="cinematic-menu__brand-logo" src="${this.assetUrl(`images/menu/${getLocale() === 'pt-BR' ? 'stellar-logo-ptbr' : 'stellar-logo-en'}.png`)}" alt="${t('brand.logo-alt')}" fetchpriority="high">
            <div class="cinematic-menu__mission-actions">
              <button id="start" class="cinematic-menu__start stellar-command-action stellar-command-action--primary" type="button"><span>${t('menu.start')}</span><b class="action-glyph" aria-hidden="true">${CINEMATIC_ICONS.arrow}</b>${commandEnergy}</button>
              <details class="cinematic-menu__settings"><summary class="stellar-command-action stellar-command-action--secondary stellar-command-action--settings"><span class="cinematic-menu__button-icon">${CINEMATIC_ICONS.settings}</span><span class="cinematic-menu__button-label">${t('menu.configure')}</span>${commandEnergy}</summary><div class="cinematic-menu__settings-body"><label class="test-option"><input id="fast" type="checkbox"><span><b>${t('menu.test-flight')}</b><small>${t('menu.test-flight-description')}</small></span></label><label class="test-option invert-y-option"><input data-invert-y type="checkbox" ${this.invertYAxis ? 'checked' : ''}><span><b>${t('menu.invert-y')}</b><small>${t('menu.invert-y-description')}</small></span></label></div></details>
              <button id="menu-help" class="cinematic-menu__help stellar-command-action stellar-command-action--secondary" type="button"><span class="cinematic-menu__button-icon">${CINEMATIC_ICONS.controls}</span><span class="cinematic-menu__button-label">${t('hud.controls')}</span>${commandEnergy}</button>
            </div>
          </section>
          <section class="cinematic-menu__hero-right">
            <div class="cinematic-menu__ship-preview-region" aria-label="${t('menu.preview')}"><span id="selected-ship-name" class="cinematic-menu__selected-name">${t(this.shipNameKey(this.selectedShip))}</span><span id="selected-ship-role" class="cinematic-menu__selected-role">${t(this.shipRoleKey(this.selectedShip))}</span></div>
            <div class="cinematic-menu__ship-selector">${this.shipOptionsMarkup()}</div>
          </section>
        </div>
      </section>
      <section id="intro" class="screen centered hidden"><div class="launch-briefing"><div class="eyebrow">${t('intro.recovered')}</div><h2>${t('intro.title')}</h2><p>${t('intro.text')}</p><div id="countdown">${this.countdownValue}</div><span class="tiny-label">${t('intro.launch-sequence')}</span></div></section>
      <section id="hud" class="hidden">
        <div class="mission-block"><div class="eyebrow"><span class="mission-label">${t('hud.operation')}</span><span id="mission-time">00:00</span></div><h3 id="stage-title">${stageTitle(0)}</h3><p id="objective">${stageObjective(0)}</p><div class="stage-track">${STAGES.map((_, i) => `<i data-stage="${i}"></i>`).join('')}</div></div>
        <div id="mobile-readouts" class="mobile-readouts" aria-label="${t('hud.mobile-readouts')}"><span class="mobile-readout mobile-readout-shield"><i aria-hidden="true">◈</i><b id="mobile-shield-value">120</b></span><span class="mobile-readout mobile-readout-hull"><i aria-hidden="true">◇</i><b id="mobile-hull-value">100</b></span><span class="mobile-readout mobile-readout-speed"><i aria-hidden="true">»</i><b id="mobile-speed-value">42</b><small>m/s</small></span></div>
        <div class="combat-stats"><span class="tiny-label">${t('hud.kills')}</span><strong id="kills">00</strong><span class="tiny-label">${t('hud.score')} <b id="score">00000</b></span></div>
        <div id="boss-info" class="hidden"><span class="eyebrow">${t('hud.capital-ship')}</span><strong id="boss-objective"></strong></div>
        <div id="crosshair"><span></span><i></i><b></b></div><div id="aim-cursor"></div><div id="hitmarker">×</div><div id="training-hint" class="training-hint ${this.trainingVisible ? '' : 'hidden'}" role="status" aria-live="polite">${t('training.hint')}</div><div id="threat-warning"><span>${t('hud.incoming')}</span></div><div id="solar-warning"><span>${t('hud.solar-hazard')}</span><i></i></div><div id="navigation-status" class="navigation-status" aria-live="polite"><span id="navigation-region"></span><strong id="navigation-destination"></strong><small id="navigation-sector"></small><small id="navigation-neighbor"></small><small><span id="navigation-surface-label"></span> <b id="navigation-surface"></b><span id="navigation-altitude-label"></span> <b id="navigation-altitude"></b></small></div><div id="repair-locator" class="repair-locator hidden" aria-live="polite"><span id="repair-locator-kind"></span><b id="repair-locator-distance"></b></div><div id="markers"></div><div id="target-arrow" class="hidden">△<span>${t('hud.target')}</span></div>
        <div id="toast"><span class="tiny-label">${t('hud.communication')}</span><p id="toast-text"></p></div>
        <div class="bottom-hud">
          <div class="ship-status"><div class="panel-heading"><span class="ship-symbol">⋀</span><div><strong id="hud-ship-name">${t(this.shipNameKey(this.selectedShip))}</strong><span>${t('hud.ship-status')}</span></div></div><div class="meter-row"><label>${t('hud.shield')}</label><div class="meter"><i id="shield-bar"></i></div><b id="shield-value">120</b></div><div id="hull-row" class="meter-row hull"><label>${t('hud.hull')}</label><div class="meter"><i id="hull-bar"></i></div><b id="hull-value">100</b></div><div class="shield-toggle"><kbd>V</kbd><span id="shield-visibility">${t(this.shieldVisible ? 'hud.shield-visible' : 'hud.shield-hidden')}</span></div></div>
          <div class="flight-status"><div><span class="tiny-label">${t('hud.speed')}</span><strong id="speed">062</strong><span class="unit">m/s</span></div><div id="speed-scale" class="boost-track" aria-hidden="true">${Array.from({ length: 14 }, () => '<i></i>').join('')}</div><div class="flight-caption"><span>${t('hud.boost')}</span><span id="dodge-status">${t('hud.dodge-ready')}</span></div></div>
          <div class="radar-panel"><canvas id="radar" width="140" height="140" aria-label="${t('hud.contacts')}"></canvas><span id="contacts">${t('hud.contacts', { count: 0 })}</span></div>
        </div>
        <div class="weapons" aria-label="${t('hud.weapons')}">
          <div class="weapon-panel-heading"><span class="tiny-label">${t('hud.weapons')}</span><span id="weapon-test-badge" class="weapon-test-badge hidden" aria-label="${t('hud.weapon-test-mode')}">${t('hud.weapon-test-mode-short')}</span></div>
          <div id="laser-weapon" class="weapon active" role="group" aria-label="${t('hud.laser')}"><div class="weapon-line"><kbd>LMB / Z</kbd><span class="weapon-name">${t('hud.laser')}</span><span id="laser-status" class="weapon-status" role="status" aria-live="polite"></span><span id="laser-countdown" class="weapon-countdown" aria-hidden="true"></span></div><div class="weapon-progress" aria-hidden="true"><i id="laser-progress"></i></div></div>
          <div id="plasma-weapon" class="weapon locked" role="group" aria-label="${t('hud.plasma')}"><div class="weapon-line"><kbd>RMB / X</kbd><span class="weapon-name">${t('hud.plasma')}</span><span id="plasma-lock" class="weapon-lock" aria-label="${t('hud.weapon-locked')}">${CINEMATIC_ICONS.lock}</span><span id="plasma-status" class="weapon-status" role="status" aria-live="polite"></span><span id="plasma-countdown" class="weapon-countdown" aria-hidden="true"></span></div><div class="weapon-progress" aria-hidden="true"><i id="plasma-progress"></i></div></div>
          <div id="burst-weapon" class="weapon locked" role="group" aria-label="${t('hud.burst')}"><div class="weapon-line"><kbd>R</kbd><span class="weapon-name">${t('hud.burst')}</span><span class="weapon-lock" id="burst-lock" aria-label="${t('hud.weapon-locked')}">${CINEMATIC_ICONS.lock}</span><span id="burst-status" class="weapon-status" role="status" aria-live="polite"></span><span id="burst-countdown" class="weapon-countdown" aria-hidden="true"></span></div><div class="weapon-progress" aria-hidden="true"><i id="burst-progress"></i></div></div>
        </div>
        <div class="control-strip"><span><kbd>${t('hud.key.mouse')}</kbd> ${t('hud.direction')}</span><span><kbd>${t('hud.key.arrows')}</kbd> ${t('hud.turn-pitch')}</span><span><kbd>${t('hud.key.ws')}</kbd> ${t('hud.throttle')}</span><span><kbd>${t('hud.key.ad')}</kbd> ${t('hud.roll')}</span><span><kbd>${t('hud.key.qe')}</kbd> ${t('hud.lateral')}</span><span><kbd>${t('hud.key.space')}</kbd> ${t('hud.dodge')}</span><span><kbd>${t('hud.key.lock')}</kbd> ${t('hud.lock-target')}</span><span><kbd>${t('hud.key.esc')}</kbd> ${t('hud.pause')}</span></div>
        <button id="audio-toggle" class="audio-toggle" type="button" aria-pressed="${this.audioMuted}" aria-label="${t(this.audioMuted ? 'hud.audio-unmute' : 'hud.audio-mute')}" title="${t(this.audioMuted ? 'hud.audio-unmute' : 'hud.audio-mute')}">${this.audioMuted ? CINEMATIC_ICONS.muted : CINEMATIC_ICONS.audio}</button>
        <button id="controls-help-toggle" class="controls-help-toggle" type="button" aria-expanded="false" aria-controls="controls-help" aria-label="${t('hud.controls')}" title="${t('hud.controls')}">?</button>
        <button id="pause-toggle" class="pause-toggle" type="button" aria-label="${t('hud.pause')}" title="${t('hud.pause')}">Ⅱ</button>
        <button id="customize-toggle" class="customize-toggle" type="button" aria-label="${t('hud.customize')}" title="${t('hud.customize')}"><span class="customize-glyph" aria-hidden="true">${CINEMATIC_ICONS.cube}</span></button>
        <button id="fullscreen-toggle" class="fullscreen-toggle" type="button" aria-label="${t('hud.fullscreen-enter')}" title="${t('hud.fullscreen-enter')}"><span class="fullscreen-glyph" aria-hidden="true">${CINEMATIC_ICONS.fullscreen}</span></button>
        <div id="target-info">${t('hud.no-target')} <span>· ${t('hud.lock')}</span></div><pre id="debug" class="hidden"></pre>
        <div id="touch-controls" class="touch-controls hidden" aria-label="${t('hud.touch-controls')}">
          <div id="touch-joystick" class="touch-joystick" role="application" aria-label="${t('hud.touch-joystick')}" tabindex="-1"><span id="touch-joystick-knob"></span></div>
          <button id="touch-fire" class="touch-fire touch-weapon" type="button" aria-label="${t('hud.touch-fire')}" aria-disabled="false"><span class="touch-weapon-glyph" aria-hidden="true">◎</span><small>${t('hud.touch-fire')}</small><i class="touch-weapon-state" id="touch-laser-state" role="status" aria-live="polite">${t('hud.weapon-ready')}</i><span class="touch-weapon-countdown" id="touch-laser-countdown" aria-hidden="true"></span><i class="touch-cooldown touch-state-ring" aria-hidden="true"><b id="touch-laser-progress"></b></i></button>
          <div class="touch-special-weapons" aria-label="${t('hud.weapons')}">
            <button id="touch-plasma" class="touch-action touch-weapon touch-plasma" type="button" aria-label="${t('hud.touch-plasma')}" aria-disabled="true"><b class="touch-lock hidden" aria-hidden="true">${CINEMATIC_ICONS.lock}</b><span class="touch-weapon-glyph" aria-hidden="true">✦</span><small>${t('hud.touch-plasma')}</small><i class="touch-weapon-state" id="touch-plasma-state" role="status" aria-live="polite">${t('hud.weapon-locked')}</i><span class="touch-weapon-countdown" id="touch-plasma-countdown" aria-hidden="true"></span><i class="touch-cooldown touch-state-ring" aria-hidden="true"><b id="touch-plasma-progress"></b></i></button>
            <button id="touch-burst" class="touch-action touch-weapon touch-burst" type="button" aria-label="${t('hud.touch-burst')}" aria-disabled="true"><b class="touch-lock hidden" aria-hidden="true">${CINEMATIC_ICONS.lock}</b><span class="touch-weapon-glyph" aria-hidden="true">✧</span><small>${t('hud.touch-burst')}</small><i class="touch-weapon-state" id="touch-burst-state" role="status" aria-live="polite">${t('hud.weapon-locked')}</i><span class="touch-weapon-countdown" id="touch-burst-countdown" aria-hidden="true"></span><i class="touch-cooldown touch-state-ring" aria-hidden="true"><b id="touch-burst-progress"></b></i></button>
          </div>
          <div id="touch-actions" class="touch-actions" aria-label="${t('hud.touch-actions')}">
            <button id="touch-roll-left" class="touch-action touch-roll" type="button" aria-label="${t('hud.touch-roll-left')}"><span aria-hidden="true">↶</span><small>${t('hud.touch-roll-left')}</small></button>
            <button id="touch-roll-right" class="touch-action touch-roll" type="button" aria-label="${t('hud.touch-roll-right')}"><span aria-hidden="true">↷</span><small>${t('hud.touch-roll-right')}</small></button>
            <button id="touch-shield" class="touch-action touch-shield" type="button" aria-pressed="${this.shieldVisible}" aria-label="${t('hud.touch-shield')}"><span aria-hidden="true">◈</span><small>${t('hud.touch-shield-short')}</small></button>
            <button id="touch-boost" class="touch-action touch-boost" type="button" aria-label="${t('hud.touch-boost')}"><span aria-hidden="true">»</span><small>${t('hud.touch-boost-short')}</small></button>
            <button id="touch-dodge" class="touch-action touch-dodge" type="button" aria-label="${t('hud.touch-dodge')}"><span aria-hidden="true">↻</span><small>${t('hud.touch-dodge-short')}</small></button>
            <button id="touch-target" class="touch-action touch-target" type="button" aria-label="${t('hud.touch-target')}"><span aria-hidden="true">⌖</span><small>${t('hud.touch-target')}</small></button>
          </div>
          <button id="touch-pause" class="touch-pause" type="button" aria-label="${t('hud.pause')}">Ⅱ</button>
        </div>
      </section>
      <div id="controls-help" class="controls-help hidden" role="dialog" aria-modal="true" aria-labelledby="controls-help-title">
        <div class="controls-help-panel">
          <div class="controls-help-heading"><div class="controls-help-title-block"><span id="controls-help-title">${t('hud.controls')}</span></div><div class="locale-toggle controls-help-locale" aria-label="${t('locale.select')}">${this.localeButtons()}</div>${this.invertYControl('help')}<button id="controls-help-fullscreen" class="controls-help-fullscreen" type="button" aria-label="${t('hud.fullscreen-enter')}" title="${t('hud.fullscreen-enter')}"><span class="fullscreen-glyph" aria-hidden="true">${CINEMATIC_ICONS.fullscreen}</span></button><button id="controls-help-close" type="button" aria-label="${t('hud.close-controls')}" title="${t('hud.close-controls')}">×</button></div>
          <p class="help-orientation-note"><span class="inline-glyph" aria-hidden="true">${CINEMATIC_ICONS.rotate}</span>${t('hud.orientation-help')}</p>
          <div class="controls-help-grid">
            <span><kbd>${t('hud.key.mouse')}</kbd>${t('hud.direction')}</span><span class="help-weapon-binding"><kbd>LMB / Z</kbd><span class="help-binding-copy"><b>${t('hud.laser')}</b><small>${t('hud.weapon-laser-help')}</small></span></span>
            <span class="help-weapon-binding"><kbd>RMB / X</kbd><span class="help-binding-copy"><b>${t('hud.plasma')}</b><small>${t('hud.weapon-plasma-help')}</small></span></span><span><kbd>${t('hud.key.arrows')}</kbd>${t('hud.turn-pitch')}</span>
            <span><kbd>${t('hud.key.ws')}</kbd>${t('hud.throttle')}</span><span><kbd>${t('hud.key.ad')}</kbd>${t('hud.roll')}</span>
            <span><kbd>${t('hud.key.qe')}</kbd>${t('hud.lateral')}</span><span><kbd>${t('hud.key.shift')}</kbd>${t('hud.boost-action')}</span>
            <span><kbd>${t('hud.key.space')}</kbd>${t('hud.dodge')}</span><span><kbd>${t('hud.key.lock')}</kbd>${t('hud.lock-target')}</span>
            <span><kbd>V</kbd>${t('hud.shield-toggle')}</span><span class="help-weapon-binding"><kbd>R</kbd><span class="help-binding-copy"><b>${t('hud.burst')}</b><small>${t('hud.weapon-burst-help')}</small></span></span>
            <span><kbd>M</kbd>${t('hud.mute')}</span><span><kbd>${t('hud.key.esc')}</kbd>${t('hud.pause')}</span>
            <span><kbd>H</kbd>${t('hud.help-action')}</span><span><kbd>N</kbd>${t('hud.switch-ship')}</span>
            <span><kbd>F3</kbd>${t('hud.debug')}</span>

          </div>
        </div>
      </div>
      <section id="pause" class="screen centered hidden"><div class="cinematic-overlay-panel pause-panel"><header class="cinematic-panel-heading"><div><span class="eyebrow">${t('pause.eyebrow')}</span><h2>${t('pause.mobile-title')}</h2></div><button id="pause-fullscreen" class="cinematic-icon-action" type="button" aria-label="${t('hud.fullscreen')}"><span class="fullscreen-glyph">${CINEMATIC_ICONS.fullscreen}</span></button></header><button id="resume" class="cinematic-primary stellar-command-pause-action stellar-command-pause-action--primary">${t('pause.resume')} <span class="action-glyph" aria-hidden="true">${CINEMATIC_ICONS.arrow}</span>${commandEnergy}</button><div id="pause-customization" class="pause-customization"><div class="pause-customization-heading"><span>${t('hud.customize')}</span></div><div class="pause-ship-options">${this.shipOptionsMarkup()}</div></div>${this.invertYControl('pause')}<div class="pause-utilities"><button id="pause-help" class="cinematic-utility stellar-command-pause-action stellar-command-pause-action--secondary" type="button"><span class="pause-utility-icon">${CINEMATIC_ICONS.controls}</span><span>${t('hud.controls')}</span>${commandEnergy}</button><details id="pause-audio" class="pause-audio" ${typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches && !this.audioSettingsOpen ? '' : 'open'}><summary class="cinematic-utility"><span class="pause-utility-icon">${CINEMATIC_ICONS.audio}</span><span>${t('hud.audio-settings')}</span></summary><div class="audio-settings">${(['master', 'music', 'sfx'] as const).map(bus => `<label>${t(`audio.${bus}`)}<input data-audio="${bus}" type="range" min="0" max="1" step="0.01" value="${audioValues.get(bus) ?? audioPreferences[bus]}"></label>`).join('')}</div></details></div><div class="pause-footer"><div class="locale-toggle pause-locale" aria-label="${t('locale.select')}">${this.localeButtons()}</div><button id="restart-pause" class="restart-link" type="button"><span class="restart-glyph" aria-hidden="true">${CINEMATIC_ICONS.rotate}</span>${t('pause.restart')}</button></div></div></section>
      <section id="result" class="screen centered cinematic-result hidden"><div class="cinematic-result__panel"><div id="result-label" class="eyebrow"></div><h2 id="result-title"></h2><p id="result-text"></p><div class="result-stat-frame"><span class="result-stat-icon" aria-hidden="true">✦</span><div id="result-stats"></div></div><button id="restart" class="cinematic-primary">${t('result.restart')} <span class="action-glyph" aria-hidden="true">${CINEMATIC_ICONS.arrow}</span></button></div></section>
      <pre id="renderer-diagnostics" class="renderer-diagnostics hidden" aria-live="polite"></pre><div id="fullscreen-hint" class="fullscreen-hint" role="status" aria-live="polite"><span>ⓘ</span><p id="fullscreen-hint-text"></p><button id="fullscreen-hint-close" type="button" aria-label="${t('hud.close-fullscreen-hint')}">×</button></div><div class="orientation-hint" role="status" aria-live="polite"><span>↻</span>${t('hud.rotate-device')}</div>
      `;

    // Pause keeps its existing markup and layout; only these two actions opt
    // into the shared Stellar Command surface and energy treatment.
    this.root.querySelector('#resume')?.classList.add('stellar-command-action', 'stellar-command-action--primary');
    this.root.querySelector('#pause-help')?.classList.add('stellar-command-action', 'stellar-command-action--secondary');
    this.elements = {};
    mountSessionDiagnostics(this.root.querySelector('.pause-panel')!);
    for (const element of this.root.querySelectorAll<HTMLElement>('[id]')) this.elements[element.id] = element;
    this.stageElements = Array.from(this.root.querySelectorAll<HTMLElement>('[data-stage]'));
    this.markerViews = [];
    this.radar = (this.elements.radar as HTMLCanvasElement).getContext('2d')!;
    this.root.querySelectorAll<HTMLButtonElement>('[data-info]').forEach(button => {
      const content = this.root.querySelector<HTMLElement>(`#${button.dataset.info}`)!;
      const setOpen = (open: boolean) => { button.setAttribute('aria-expanded', String(open)); content.hidden = !open; };
      button.onclick = event => { event.stopPropagation(); setOpen(content.hidden); };
      button.onkeydown = event => { if (event.key === 'Escape') { setOpen(false); event.stopPropagation(); } };
      button.onblur = () => setOpen(false);
    });
    this.elements.start.onclick = () => this.onStart((this.elements.fast as HTMLInputElement).checked);
    this.elements['audio-toggle'].onclick = () => this.onAudioToggle();
    this.elements['menu-offline'].onclick = () => this.fullscreenHint(t('menu.coming-soon'));
    this.elements['menu-discord'].onclick = () => {
      const invite = discordInvite(import.meta.env.VITE_DISCORD_INVITE);
      if (invite) window.open(invite, '_blank', 'noopener,noreferrer');
      else this.fullscreenHint(t('menu.coming-soon'));
    };
    this.elements['menu-audio-toggle'].onclick = () => this.onAudioToggle();
    this.elements['controls-help-toggle'].onclick = () => this.onHelp();
    this.elements['pause-toggle'].onclick = () => this.onPause();
    this.elements['customize-toggle'].onclick = () => this.onCustomize();
    this.elements['fullscreen-toggle'].onclick = () => this.onFullscreen();
    this.elements['menu-fullscreen'].onclick = () => this.onFullscreen();
    this.elements['menu-help'].onclick = () => this.onHelp();
    this.elements['controls-help-close'].onclick = () => this.onHelp();
    this.elements['controls-help-fullscreen'].onclick = () => this.onFullscreen();
    this.elements['pause-help'].onclick = () => this.onHelp();
    this.elements['pause-fullscreen'].onclick = () => this.onFullscreen();
    this.elements['touch-pause'].onclick = () => this.onPause();
    this.elements['fullscreen-hint-close'].onclick = () => this.fullscreenHint('');
    this.elements.resume.onclick = () => this.onResume();
    this.elements.restart.onclick = this.elements['restart-pause'].onclick = () => this.onRestart();
    this.root.querySelectorAll<HTMLButtonElement>('[data-ship]').forEach(button => {
      button.onclick = () => this.selectShip(button.dataset.ship as PlayerShipVariant);
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-ship-cycle]').forEach(button => {
      button.onclick = () => this.cycleShip(button.dataset.shipCycle === 'next' ? 1 : -1);
    });
    this.root.querySelectorAll<HTMLInputElement>('[data-audio]').forEach(input => {
      const saved = audioValues.get(input.dataset.audio!); if (saved) input.value = saved;
      input.oninput = () => this.onVolume(input.dataset.audio as 'master' | 'music' | 'sfx', Number(input.value));
    });
    this.root.querySelectorAll<HTMLInputElement>('[data-invert-y]').forEach(input => {
      input.checked = this.invertYAxis;
      input.onchange = () => this.setInvertYAxis(input.checked);
    });
    this.root.querySelector<HTMLDetailsElement>('#pause-audio')?.addEventListener('toggle', event => {
      this.audioSettingsOpen = (event.currentTarget as HTMLDetailsElement).open;
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-locale]').forEach(button => {
      const active = button.dataset.locale === getLocale();
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
      button.onclick = () => this.changeLocale(button.dataset.locale as Locale);
    });
    if (this.resultData) this.renderResult(this.resultData.won, this.resultData.progression);
    if (this.toastMessage) this.elements['toast-text'].textContent = this.toastMessage;
    this.setControlsHelp(this.controlsHelpOpen);
    if (this.trainingVisible) this.trainingHint(true);
    this.updateTouchControls();
    this.updateOrientationHint();
    this.audioMutedState(this.audioMuted);
    this.setFullscreenState(Boolean(document.fullscreenElement));
  }

  private invertYControl(scope: 'help' | 'pause') {
    const id = `${scope}-invert-y`;
    return `<div class="${scope}-invert-y cinematic-switch"><input id="${id}" data-invert-y type="checkbox" aria-label="${t('menu.invert-y')}" ${this.invertYAxis ? 'checked' : ''}><label for="${id}" class="cinematic-switch__track" aria-label="${t('menu.invert-y')}"></label><label for="${id}" class="cinematic-switch__copy"><b>${t('menu.invert-y')}</b></label><span class="ui-info"><button type="button" data-info="${id}-info" aria-label="${t('menu.invert-y-description')}" aria-expanded="false" aria-controls="${id}-info">i</button><span id="${id}-info" role="tooltip" hidden>${t('menu.invert-y-description')}</span></span></div>`;
  }

  private localeButtons() { return `<button type="button" data-locale="en-US">EN</button><button type="button" data-locale="pt-BR">PT-BR</button>`; }

  private assetUrl(path: string) { return new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI).href; }

  private shipOption(variant: PlayerShipVariant, index: string, nameKey: string, roleKey: string) {
    const active = this.selectedShip === variant;
    const miniature = shipCatalogEntry(variant).miniature;
    const originalSrc = this.assetUrl(`images/ships/${miniature}.png`);
    return `<button type="button" class="ship-option ${active ? 'active' : ''}" data-ship="${variant}" aria-pressed="${active}"><span class="cinematic-menu__ship-thumbnail"><img src="${originalSrc}" alt="" aria-hidden="true"></span><span class="ship-option-head"><b>${t('menu.ship-number')} ${index}</b><i>${t(active ? 'menu.ship-selected' : 'menu.ship-available')}</i></span><strong>${t(nameKey)}</strong><span class="ship-role">${t(roleKey)}</span><small><span>${t('menu.stat-speed')} <b>115</b></span><span>${t('menu.stat-shield')} <b>120</b></span><span>${t('menu.stat-hull')} <b>100</b></span></small><span class="cinematic-menu__ship-check" aria-hidden="true">${active ? '✓' : ''}</span></button>`;
  }

  private shipNameKey(variant: PlayerShipVariant) { return shipCatalogEntry(variant).nameKey; }
  private shipRoleKey(variant: PlayerShipVariant) { return shipCatalogEntry(variant).roleKey; }
  private shipOptionsMarkup() { return SHIP_CATALOG.map(entry => this.shipOption(entry.id, entry.order, entry.nameKey, entry.roleKey)).join(''); }


  private selectShip(variant: PlayerShipVariant) {
    if (variant === this.selectedShip) return;
    this.setShipSelection(variant);
    this.onShipSelect(variant);
  }

  setShipSelection(variant: PlayerShipVariant) {
    if (variant === this.selectedShip) return;
    this.selectedShip = variant;
    saveMenuSettings(this.selectedShip, this.invertYAxis);
    this.root.querySelectorAll<HTMLButtonElement>('[data-ship]').forEach(button => {
      const active = button.dataset.ship === variant;
      button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active));
      const check = button.querySelector<HTMLElement>('.cinematic-menu__ship-check');
      if (check) check.textContent = active ? '✓' : '';
      const state = button.querySelector<HTMLElement>('.ship-option-head i');
      if (state) state.textContent = t(active ? 'menu.ship-selected' : 'menu.ship-available');
    });
    this.elements['selected-ship-name'].textContent = t(this.shipNameKey(variant));
    this.elements['selected-ship-role'].textContent = t(this.shipRoleKey(variant));
    const selectedLabel = this.elements['selected-ship-label'];
    if (selectedLabel) selectedLabel.textContent = t('menu.ship-selected');
    const hudName = this.elements['hud-ship-name'];
    if (hudName) hudName.textContent = t(this.shipNameKey(variant));
  }

  private cycleShip(direction: number) {
    const variants = PLAYER_SHIP_VARIANTS;
    const current = variants.indexOf(this.selectedShip);
    this.selectShip(variants[(current + direction + variants.length) % variants.length]);
  }

  private changeLocale(locale: Locale) {
    if (locale === getLocale()) return;
    const pauseVisible = this.pauseOverlayVisible;
    const customizationVisible = this.customizationOpen;
    const helpVisible = this.controlsHelpOpen;
    // Do not leave a toast rendered in the previous language after the HUD is
    // rebuilt. Gameplay state is untouched; the next dynamic message uses the
    // newly selected locale through the existing t() source of truth.
    this.toastMessage = '';
    this.toastTime = 0;
    setLocale(locale); this.render(); this.show(this.currentScreen);
    if (pauseVisible) this.setPauseOverlay(true);
    if (customizationVisible) this.setCustomizationOpen(true);
    if (helpVisible) this.openControlsHelp();
    this.onTouchControlsChanged();
  }

  get touchJoystickElement() { return this.elements['touch-joystick']; }
  get touchJoystickKnobElement() { return this.elements['touch-joystick-knob']; }
  get touchFireElement() { return this.elements['touch-fire']; }
  get touchPlasmaElement() { return this.elements['touch-plasma']; }
  get touchBurstElement() { return this.elements['touch-burst']; }
  get touchBoostElement() { return this.elements['touch-boost']; }
  get touchDodgeElement() { return this.elements['touch-dodge']; }
  get touchShieldElement() { return this.elements['touch-shield']; }
  get touchRollLeftElement() { return this.elements['touch-roll-left']; }
  get touchRollRightElement() { return this.elements['touch-roll-right']; }
  get touchTargetElement() { return this.elements['touch-target']; }
  get menuPreviewElement() { return this.root.querySelector<HTMLElement>('.cinematic-menu__ship-preview-region'); }
  get selectedShipVariant() { return this.selectedShip; }
  get invertYAxisEnabled() { return this.invertYAxis; }

  private setInvertYAxis(enabled: boolean) {
    if (enabled === this.invertYAxis) return;
    this.invertYAxis = enabled;
    saveMenuSettings(this.selectedShip, this.invertYAxis);
    this.root.querySelectorAll<HTMLInputElement>('[data-invert-y]').forEach(input => { input.checked = enabled; });
    const touchToggle = this.elements['touch-invert-y'];
    if (touchToggle) {
      touchToggle.classList.toggle('active', enabled);
      touchToggle.setAttribute('aria-pressed', String(enabled));
    }
    this.onInvertYAxisChanged(enabled);
  }

  setTouchControlsEnabled(enabled: boolean) {
    this.touchControlsEnabled = enabled;
    this.root.classList.toggle('touch-enabled', enabled);
    this.updateTouchControls();
  }

  setPauseOverlay(visible: boolean) {
    this.pauseOverlayVisible = visible;
    this.elements.pause?.classList.toggle('hidden', !visible);
    this.root.classList.toggle('pause-open', visible);
    this.updateTouchControls();
  }

  setCustomizationOpen(visible: boolean) {
    this.customizationOpen = visible;
    this.root.classList.toggle('customize-open', visible);
    this.elements['pause-customization']?.classList.toggle('active', visible);
  }

  show(screen: Screen) {
    const enteringPlaying = screen === 'playing' && this.currentScreen !== 'playing';
    this.currentScreen = screen;
    if (enteringPlaying) this.orientationHintRemaining = this.isPortraitTouch() ? 7 : 0;
    if (screen !== 'playing') this.toggleControlsHelp(false);
    for (const id of ['menu', 'intro', 'hud', 'pause', 'result']) this.elements[id].classList.add('hidden');
    if (screen === 'playing') this.elements.hud.classList.remove('hidden');
    else if (screen === 'victory' || screen === 'defeat') this.elements.result.classList.remove('hidden');
    else this.elements[screen].classList.remove('hidden');
    this.root.classList.toggle('in-flight', screen === 'playing');
    this.root.classList.toggle('is-menu', screen === 'menu');
    this.updateTouchControls();
    this.updateOrientationHint();
  }

  countdown(value: string, progress = 0) {
    this.countdownValue = value;
    // Apply the constrained launch state before replacing the numeral so the
    // localized launch word never paints once with the numeric font size.
    this.elements.countdown.classList.toggle('is-launch', value === t('intro.launch'));
    this.elements.countdown.textContent = value;
    this.elements.intro.style.setProperty('--launch-progress', `${Math.max(0, Math.min(1, progress)) * 100}%`);
  }
  toast(message: string) { this.toastMessage = message; this.elements['toast-text'].textContent = message; this.toastTime = 6; }
  resetSession() {
    this.toastTime = this.hitTime = this.impactTime = this.threatTime = this.damageTime = this.repairTime = 0;
    this.toastMessage = ''; this.criticalHullAnnounced = false;
    this.elements.toast.classList.remove('visible');
    this.elements['threat-warning'].classList.remove('visible');
    this.elements['repair-locator'].classList.add('hidden');
  }
  trainingHint(visible: boolean) {
    this.trainingVisible = visible;
    const hint = this.elements['training-hint'];
    if (hint) {
      hint.textContent = t(this.touchControlsEnabled ? 'training.hint-touch' : 'training.hint');
      hint.classList.toggle('hidden', !visible);
    }
  }
  trainingComplete() { this.trainingHint(false); this.toast(t('training.complete')); }
  hit(heavy = false) { this.hitTime = heavy ? 0.2 : 0.13; this.impactTime = Math.max(this.impactTime, heavy ? 0.2 : 0.1); this.elements.hitmarker.classList.toggle('heavy', heavy); }
  threat() { this.threatTime = Math.max(this.threatTime, 0.5); }
  solarWarning(heat: number) { const warning = this.elements['solar-warning']; warning.classList.toggle('visible', heat > 0); warning.style.setProperty('--solar-heat', heat.toFixed(3)); }
  navigationStatus(snapshot: OrbitalNavigationSnapshot) {
    const labels: Record<OrbitalNavigationSnapshot['region'], string> = {
      'deep-space': t('hud.navigation.deep-space'),
      'planetary-approach': t('hud.navigation.planetary-approach'),
      'orbital-region': t('hud.navigation.orbital-region'),
    };
    const region = this.elements['navigation-region'];
    const destination = this.elements['navigation-destination'];
    const surfaceLabel = this.elements['navigation-surface-label'];
    const altitudeLabel = this.elements['navigation-altitude-label'];
    if (!region || !destination || !surfaceLabel || !altitudeLabel) return;
    region.textContent = labels[snapshot.region];
    destination.textContent = snapshot.destination;
    this.elements['navigation-sector'].textContent = t(`hud.region.${snapshot.spaceRegionId}`).toUpperCase();
    this.elements['navigation-neighbor'].textContent = `${t('hud.region-next')} ${t(`hud.region.${snapshot.regionNeighborId}`).toUpperCase()} · ${Math.round(snapshot.regionNeighborDistance)} m · ${t(`hud.region-direction.${snapshot.regionNeighborDirection}`)}`;
    surfaceLabel.textContent = `${t('hud.navigation.surface')} `;
    altitudeLabel.textContent = `${t('hud.navigation.altitude')} `;
    this.elements['navigation-surface'].textContent = `${Math.round(snapshot.surfaceDistance)} m`;
    this.elements['navigation-altitude'].textContent = `${Math.round(snapshot.altitude)} m`;
  }
  shieldVisibility(visible: boolean) { this.shieldVisible = visible; this.elements['shield-visibility'].textContent = t(visible ? 'hud.shield-visible' : 'hud.shield-hidden'); }
  audioMutedState(muted: boolean) {
    this.audioMuted = muted;
    for (const id of ['audio-toggle', 'menu-audio-toggle']) {
      const toggle = this.elements[id];
      if (!toggle) continue;
      toggle.innerHTML = muted ? CINEMATIC_ICONS.muted : CINEMATIC_ICONS.audio;
      toggle.setAttribute('aria-pressed', String(muted));
      toggle.setAttribute('aria-label', t(muted ? 'hud.audio-unmute' : 'hud.audio-mute'));
      toggle.setAttribute('title', t(muted ? 'hud.audio-unmute' : 'hud.audio-mute'));
    }
  }
  setFullscreenState(active: boolean) {
    this.root.classList.toggle('fullscreen-active', active);
    const label = t(active ? 'hud.fullscreen-exit' : 'hud.fullscreen-enter');
    for (const id of ['fullscreen-toggle', 'touch-fullscreen', 'menu-fullscreen', 'controls-help-fullscreen']) {
      const button = this.elements[id];
      if (!button) continue;
      button.setAttribute('aria-label', label);
      button.setAttribute('title', label);
      const icon = button.querySelector<HTMLElement>('.fullscreen-glyph');
      if (icon) icon.innerHTML = active ? CINEMATIC_ICONS.fullscreenExit : CINEMATIC_ICONS.fullscreen;
    }
    const pauseButton = this.elements['pause-fullscreen'];
    if (pauseButton) {
      const icon = pauseButton.querySelector<HTMLElement>('.fullscreen-glyph');
      if (icon) icon.innerHTML = active ? CINEMATIC_ICONS.fullscreenExit : CINEMATIC_ICONS.fullscreen;
      const label = t(active ? 'hud.fullscreen-exit' : 'hud.fullscreen');
      pauseButton.setAttribute('aria-label', label);
      pauseButton.setAttribute('title', label);
    }
  }
  fullscreenHint(message: string) {
    const hint = this.elements['fullscreen-hint'];
    const text = this.elements['fullscreen-hint-text'];
    if (!hint || !text) return;
    text.textContent = message;
    hint.classList.toggle('visible', Boolean(message));
  }
  damage() { this.damageTime = 0.35; }
  repair(amount: number) {
    const value = Math.max(0, Math.round(amount));
    if (!value) return;
    this.repairTime = 0.8;
    this.toast(t('hud.hull-repaired', { amount: value }));
  }
  repairLocator(locator: { kind: 'cell' | 'core' | 'nanite'; distance: number } | undefined, hull: number, maxHull = 100, direction = '') {
    const panel = this.elements['repair-locator'];
    if (!panel) return;
    const visible = Boolean(locator) && hull > 0 && hull < maxHull;
    panel.classList.toggle('hidden', !visible);
    if (!visible || !locator) return;
    const severity = hull <= 25 ? 'priority' : hull <= 50 ? 'strong' : 'discreet';
    panel.className = `repair-locator ${severity}`;
    this.elements['repair-locator-kind'].textContent = t(`hud.repair-${locator.kind}`);
    this.elements['repair-locator-distance'].textContent = `${direction ? `${direction} · ` : ''}${Math.round(locator.distance)} m`;
  }

  result(won: boolean, progression: ProgressionManager) {
    this.resultData = { won, progression }; this.show(won ? 'victory' : 'defeat'); this.renderResult(won, progression);
  }

  private renderResult(won: boolean, progression: ProgressionManager) {
    this.elements['result-label'].textContent = t(won ? 'result.victory.label' : 'result.defeat.label');
    this.elements['result-title'].textContent = t(won ? 'result.victory.title' : 'result.defeat.title');
    this.elements['result-text'].textContent = t(won ? 'result.victory.text' : 'result.defeat.text');
    this.elements['result-stats'].textContent = t('result.stats', { kills: progression.kills, score: formatScore(progression.score) });
  }

  private formatWeaponTime(seconds: number) {
    const total = Math.max(0, Math.ceil(seconds));
    return `${Math.floor(total / 60).toString().padStart(2, '0')}:${(total % 60).toString().padStart(2, '0')}`;
  }

  update(dt: number, player: PlayerShip, progression: ProgressionManager, targets: Target[], selected: Target | undefined, scene: Scene, laserCd: number, plasmaCd: number, burstCd: number, bossObjective?: string) {
    const e = this.elements;
    const text = (id: string, value: string) => { if (e[id].textContent !== value) e[id].textContent = value; };
    text('stage-title', stageTitle(progression.stage)); text('objective', stageObjective(progression.stage));
    text('hud-ship-name', t(this.shipNameKey(player.variant)));
    text('mission-time', `${Math.floor(progression.elapsed / 60).toString().padStart(2, '0')}:${Math.floor(progression.elapsed % 60).toString().padStart(2, '0')}${progression.fast ? ' · 4×' : ''}`);
    text('kills', progression.kills.toString().padStart(2, '0')); text('score', progression.score.toString().padStart(5, '0'));
    const speedValue = Math.round(player.speed).toString();
    const shieldValue = Math.ceil(player.health.shield).toString();
    const hullValue = Math.ceil(player.health.hull).toString();
    text('speed', speedValue.padStart(3, '0')); text('shield-value', shieldValue); text('hull-value', hullValue);
    text('mobile-speed-value', speedValue); text('mobile-shield-value', shieldValue); text('mobile-hull-value', hullValue);
    const criticalHull = player.health.hull > 0 && player.health.hull <= 10;
    if (criticalHull && !this.criticalHullAnnounced) this.toast(t('hud.hull-critical'));
    if (!criticalHull) this.criticalHullAnnounced = false;
    else this.criticalHullAnnounced = true;
    e['hull-row'].classList.toggle('repair-pulse', this.repairTime > 0); e['hull-row'].classList.toggle('hull-warning', player.health.hull > 10 && player.health.hull <= 50); e['hull-row'].classList.toggle('hull-critical', player.health.hull > 0 && player.health.hull <= 25); e['hull-row'].classList.toggle('hull-last', player.health.hull > 0 && player.health.hull <= 10);
    e.speed.classList.toggle('boosting', player.boosting); e.speed.classList.toggle('accelerating', !player.boosting && player.speedTrend > 2.5); e.speed.classList.toggle('braking', !player.boosting && player.speedTrend < -2.5);
    e['shield-bar'].style.width = `${player.health.shield / CONFIG.player.shield * 100}%`; e['hull-bar'].style.width = `${player.health.hull}%`;
    const speedRatio = Math.max(0, Math.min(1, (player.speed - CONFIG.player.minSpeed) / Math.max(1, CONFIG.player.boostSpeed - CONFIG.player.minSpeed)));
    const activeSpeedSegments = Math.max(1, Math.min(14, Math.round(speedRatio * 14)));
    Array.from(e['speed-scale'].children).forEach((segment, index) => segment.classList.toggle('active', index < activeSpeedSegments));
    text('dodge-status', player.dodgeCooldown > 0 ? t('hud.dodge-cooldown', { seconds: player.dodgeCooldown.toFixed(1) }) : t('hud.dodge-ready'));
    this.updateTouchActions(player);
    if (this.orientationHintRemaining > 0) {
      this.orientationHintRemaining = Math.max(0, this.orientationHintRemaining - dt);
      this.updateOrientationHint();
    }
    const updateWeapon = (id: 'laser' | 'plasma' | 'burst', cooldown: number, interval: number, unlockRemaining = 0) => {
      const locked = unlockRemaining > 0;
      const row = e[`${id}-weapon`];
      const lock = e[`${id}-lock`];
      if (id !== 'laser') {
        row.classList.toggle('locked', locked);
        lock.classList.toggle('hidden', !locked);
      }
      const status = locked
        ? t('hud.weapon-unlocks-in', { time: this.formatWeaponTime(unlockRemaining) })
        : cooldown > 0.025
          ? t('hud.weapon-recharging', { time: cooldown.toFixed(1) })
          : t('hud.weapon-ready');
      const countdown = locked
        ? this.formatWeaponTime(unlockRemaining)
        : cooldown > 0.025
          ? `${cooldown.toFixed(1)}s`
          : '';
      text(`${id}-status`, status);
      text(`${id}-countdown`, countdown);
      row.setAttribute('aria-label', `${t(`hud.${id}`)} · ${status}`);
      e[`${id}-status`].classList.toggle('waiting-unlock', locked);
      e[`${id}-status`].classList.toggle('recharging', !locked && cooldown > 0.025);
      e[`${id}-status`].classList.toggle('ready', !locked && cooldown <= 0.025);
      const ratio = locked
        ? 1 - unlockRemaining / (id === 'plasma' ? WEAPON_UNLOCK_TIMES.plasma : WEAPON_UNLOCK_TIMES.burst)
        : cooldown > 0 ? 1 - cooldown / interval : 1;
      const percent = Math.max(0, Math.min(100, Math.round(ratio * 100)));
      if (this.weaponProgressValues.get(id) !== percent) {
        this.weaponProgressValues.set(id, percent);
        e[`${id}-progress`].style.width = `${percent}%`;
        e[`${id}-progress`].parentElement?.style.setProperty('--weapon-progress', `${percent}%`);
      }
      row.classList.toggle('recharging', !locked && cooldown > 0.025);
      row.classList.toggle('ready', !locked && cooldown <= 0.025);
      const touchButton = e[`touch-${id}`];
      const touchState = e[`touch-${id}-state`];
      const touchProgress = e[`touch-${id}-progress`];
      if (touchButton && touchState) {
        touchButton.classList.toggle('locked', locked);
        touchButton.classList.toggle('recharging', !locked && cooldown > 0.025);
        touchButton.classList.toggle('ready', !locked && cooldown <= 0.025);
        text(`touch-${id}-state`, status);
        text(`touch-${id}-countdown`, countdown);
        touchButton.setAttribute('aria-label', `${t(`hud.touch-${id}`)} · ${status}`);
        touchButton.setAttribute('aria-disabled', String(locked));
        touchButton.querySelector('.touch-lock')?.classList.toggle('hidden', !locked);
      }
      if (touchProgress && this.weaponProgressValues.get(`touch-${id}`) !== percent) {
        this.weaponProgressValues.set(`touch-${id}`, percent);
        touchProgress.style.width = `${percent}%`;
        touchProgress.parentElement?.style.setProperty('--weapon-progress', `${percent}%`);
      }
    };
    updateWeapon('laser', laserCd, CONFIG.weapons.laserInterval);
    updateWeapon('plasma', plasmaCd, CONFIG.weapons.plasmaInterval, progression.weaponUnlockRemaining(2));
    updateWeapon('burst', burstCd, CONFIG.weapons.burstInterval, progression.weaponUnlockRemaining(3));
    e['weapon-test-badge'].classList.toggle('hidden', !progression.weaponTestMode);
    this.root.classList.toggle('weapon-test-enabled', progression.weaponTestMode);
    for (const el of this.stageElements) el.classList.toggle('active', Number(el.dataset.stage) <= progression.stage);
    e['boss-info'].classList.toggle('hidden', !bossObjective); text('boss-objective', bossObjective ?? '');
    const hasTarget = Boolean(selected);
    e['target-info'].classList.toggle('has-target', hasTarget);
    text('target-info', selected ? `${selected.name.toUpperCase()}  /  ${Math.round(Vector3.Distance(player.position, selected.position))} m` : `${t('hud.no-target')} · ${t('hud.lock')}`);
    this.toastTime -= dt; this.hitTime -= dt; this.impactTime -= dt; this.threatTime -= dt; this.damageTime -= dt; this.repairTime -= dt;
    e.toast.classList.toggle('visible', this.toastTime > 0); e.hitmarker.style.opacity = this.hitTime > 0 ? '1' : '0'; e['impact-flash'].style.opacity = this.impactTime > 0 ? `${Math.min(0.3, this.impactTime * 1.8)}` : '0'; e['threat-flash'].style.opacity = this.threatTime > 0 ? `${Math.min(0.55, this.threatTime * 2.2)}` : '0'; e['threat-warning'].classList.toggle('visible', this.threatTime > 0); e['damage-flash'].style.opacity = this.damageTime > 0 ? '1' : '0';
    this.drawRadar(player, targets); text('contacts', t('hud.contacts', { count: targets.length })); this.drawMarkers(scene, player, targets, selected);
  }

  aim(x: number, y: number) { this.elements['aim-cursor'].style.left = `${(x + 1) * 50}%`; this.elements['aim-cursor'].style.top = `${(y + 1) * 50}%`; }
  debugInfo(value: string) { this.elements.debug.classList.toggle('hidden', !this.debug); if (this.debug) this.elements.debug.textContent = value; }
  rendererDiagnostics(backend: string, engineClass: string, menuBackground: string, requestedRenderer: string) {
    const panel = this.root.querySelector<HTMLElement>('#renderer-diagnostics');
    if (!panel) return;
    panel.textContent = `RENDERER ${backend} (${engineClass}) · REQUEST ${requestedRenderer} · MENU BACKGROUND ${menuBackground.toUpperCase()}`;
    panel.classList.toggle('hidden', !this.debug);
  }
  debugModeChanged() { this.root.querySelector<HTMLElement>('#renderer-diagnostics')?.classList.toggle('hidden', !this.debug); }

  get controlsHelpOpen() { return this.controlsHelpIsOpen; }

  private controlsHelpIsOpen = false;

  openControlsHelp() { this.setControlsHelp(true); }
  closeControlsHelp() { this.setControlsHelp(false); }

  private toggleControlsHelp(open?: boolean) {
    this.setControlsHelp(open ?? !this.controlsHelpIsOpen);
  }

  private setControlsHelp(open: boolean) {
    const panel = this.elements['controls-help'];
    const toggle = this.elements['controls-help-toggle'];
    if (!panel || !toggle) return;
    this.controlsHelpIsOpen = open;
    panel.classList.toggle('hidden', !open);
    toggle.setAttribute('aria-expanded', String(open));
    this.root.classList.toggle('help-open', open);
  }

  private isPortraitTouch() {
    return this.touchControlsEnabled && typeof window !== 'undefined' && window.matchMedia('(orientation: portrait)').matches;
  }

  private dismissOrientationHint() {
    this.orientationHintRemaining = 0;
    this.updateOrientationHint();
  }

  private updateOrientationHint() {
    const hint = this.root.querySelector<HTMLElement>('.orientation-hint');
    if (!hint) return;
    const visible = this.orientationHintRemaining > 0 && this.currentScreen === 'playing' && this.isPortraitTouch();
    hint.classList.toggle('visible', visible);
    hint.setAttribute('aria-hidden', String(!visible));
  }

  private updateTouchControls() {
    const controls = this.elements['touch-controls'];
    if (!controls) return;
    controls.classList.toggle('hidden', !this.touchControlsEnabled || this.currentScreen !== 'playing' || this.pauseOverlayVisible);
  }

  private updateTouchActions(player: PlayerShip) {
    const shield = this.elements['touch-shield'];
    const boost = this.elements['touch-boost'];
    const dodge = this.elements['touch-dodge'];
    if (!shield || !boost || !dodge) return;
    shield.classList.toggle('active', player.shieldVisible);
    shield.setAttribute('aria-pressed', String(player.shieldVisible));
    boost.classList.toggle('active', player.boosting);
    boost.classList.toggle('unavailable', player.boost <= 1 && !player.boosting);
    dodge.classList.toggle('cooldown', player.dodgeCooldown > 0);
    dodge.setAttribute('aria-label', player.dodgeCooldown > 0 ? t('hud.dodge-cooldown', { seconds: player.dodgeCooldown.toFixed(1) }) : t('hud.touch-dodge'));
  }

  private drawMarkers(scene: Scene, player: PlayerShip, targets: Target[], selected?: Target) {
    const engine = scene.getEngine(), camera = scene.activeCamera!; const width = engine.getRenderWidth(), height = engine.getRenderHeight(); let index = 0; let selectedVisible = false;
    for (const target of targets) {
      const delta = target.position.subtract(camera.position); if (Vector3.Dot(delta, camera.getForwardRay().direction) <= 0) continue;
      const point = Vector3.Project(target.position, Matrix.IdentityReadOnly, scene.getTransformMatrix(), camera.viewport.toGlobal(width, height)); const x = point.x / width * 100, y = point.y / height * 100;
      if (x < 2 || x > 98 || y < 8 || y > 88) continue; const active = target.id === selected?.id; if (active) selectedVisible = true;
      const marker = this.markerViews[index] ?? this.createMarker(); index++;
      const targetName = target.name.toLowerCase();
      const kind = target.id >= 10000 ? 'boss' : targetName.includes('elite') ? 'elite' : targetName.includes('assault') || targetName.includes('assalto') ? 'assault' : 'scout';
      marker.root.dataset.kind = kind;
      marker.root.classList.toggle('selected', active); marker.root.style.left = `${x}%`; marker.root.style.top = `${y}%`; marker.root.hidden = false;
      marker.label.textContent = active ? `${Math.round(Vector3.Distance(player.position, target.position))} m` : ''; marker.label.hidden = !active;
    }
    for (; index < this.markerViews.length; index++) this.markerViews[index].root.hidden = true;
    const arrow = this.elements['target-arrow']; arrow.classList.toggle('hidden', !selected || selectedVisible);
    if (selected && !selectedVisible) { const direction = selected.position.subtract(player.position).normalize(); const x = Vector3.Dot(direction, player.right), y = -Vector3.Dot(direction, player.up); const angle = Math.atan2(y, x); arrow.style.left = `${50 + Math.cos(angle) * 37}%`; arrow.style.top = `${46 + Math.sin(angle) * 30}%`; arrow.style.transform = `rotate(${angle + Math.PI / 2}rad)`; }
  }

  private createMarker(): MarkerView {
    const root = document.createElement('div'); root.className = 'target-marker';
    const icon = document.createElement('i'); root.append(icon);
    const label = document.createElement('span'); root.append(label);
    this.elements.markers.append(root); const marker = { root, label }; this.markerViews.push(marker); return marker;
  }

  private drawRadar(player: PlayerShip, targets: Target[]) {
    const ctx = this.radar;
    ctx.clearRect(0, 0, 140, 140); ctx.strokeStyle = '#6da7aa44'; ctx.lineWidth = 1;
    for (const radius of [28, 57]) { ctx.beginPath(); ctx.arc(70, 70, radius, 0, Math.PI * 2); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(70, 10); ctx.lineTo(70, 130); ctx.moveTo(10, 70); ctx.lineTo(130, 70); ctx.stroke(); ctx.fillStyle = '#bcefed'; ctx.beginPath(); ctx.moveTo(70, 64); ctx.lineTo(66, 74); ctx.lineTo(74, 74); ctx.fill();
    for (const target of targets) { const d = target.position.subtract(player.position); const x = Vector3.Dot(d, player.right) / 14, y = -Vector3.Dot(d, player.forward) / 14; const factor = Math.min(1, 55 / Math.max(1, Math.hypot(x, y))); const name = target.name.toLowerCase(); ctx.fillStyle = target.id >= 10000 ? '#d6a3ff' : name.includes('elite') ? '#ffd37d' : name.includes('assault') || name.includes('assalto') ? '#ffb078' : '#f09d84'; ctx.fillRect(68 + x * factor, 68 + y * factor, 4, 4); }
  }
}
