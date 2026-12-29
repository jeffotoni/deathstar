type TouchAction = 'boost' | 'dodge' | 'shield' | 'plasma' | 'burst' | 'rollLeft' | 'rollRight' | 'target';
type TouchPointerRole = 'joystick' | 'fire' | TouchAction;

export interface FlightAxes {
  device: 'keyboard' | 'pointer' | 'joystick' | 'keyboard+pointer' | 'keyboard+joystick';
  rawHorizontal: number;
  rawVertical: number;
  horizontal: number;
  vertical: number;
  invertY: boolean;
}

type FlightAxisSource = {
  mouseX?: number;
  mouseY?: number;
  touchX?: number;
  touchY?: number;
  joystickActive?: boolean;
  down?: (code: string) => boolean;
};

const clampAxis = (value: number) => Math.max(-1, Math.min(1, value));

/**
 * Converts device-specific screen/keyboard signals into the flight semantic
 * convention: +X is right and +Y is up. Babylon's pitch sign is deliberately
 * handled by PlayerShip after this normalization, so invertY is applied once.
 */
export function normalizeFlightAxes(source: FlightAxisSource, invertY = false): FlightAxes {
  const down = source.down ? source.down.bind(source) : () => false;
  const pointer = source.joystickActive === true ? 'joystick' : 'pointer';
  const pointerX = source.joystickActive === true ? source.touchX ?? 0 : source.mouseX ?? 0;
  const pointerYScreen = source.joystickActive === true ? source.touchY ?? 0 : source.mouseY ?? 0;
  const keyboardX = Number(down('ArrowRight')) - Number(down('ArrowLeft'));
  const keyboardY = Number(down('ArrowUp')) - Number(down('ArrowDown'));
  const keyboardActive = keyboardX !== 0 || keyboardY !== 0;
  const pointerActive = pointer === 'joystick' || Math.abs(pointerX) > 0.0001 || Math.abs(pointerYScreen) > 0.0001;
  const rawHorizontal = clampAxis(pointerX + keyboardX);
  // Pointer and joystick Y are screen-space: positive means down.
  const rawVertical = clampAxis(-pointerYScreen + keyboardY);
  return {
    device: pointer === 'joystick'
      ? (keyboardActive ? 'keyboard+joystick' : 'joystick')
      : (keyboardActive ? (pointerActive ? 'keyboard+pointer' : 'keyboard') : 'pointer'),
    rawHorizontal,
    rawVertical,
    horizontal: rawHorizontal,
    vertical: invertY ? -rawVertical : rawVertical,
    invertY,
  };
}

const TOUCH_ACTION_CODES: Record<TouchAction, string> = {
  boost: 'ShiftLeft',
  dodge: 'Space',
  shield: 'KeyV',
  plasma: 'KeyX',
  burst: 'KeyR',
  rollLeft: 'KeyA',
  rollRight: 'KeyD',
  target: 'KeyF',
};

export class InputManager {
  keys = new Set<string>();
  pressed = new Set<string>();
  mouseX = 0;
  mouseY = 0;
  touchX = 0;
  touchY = 0;
  fire = false;
  secondary = false;
  enabled = false;
  readonly supportsTouch = typeof navigator !== 'undefined' && (
    navigator.maxTouchPoints > 0 ||
    'ontouchstart' in window ||
    (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches)
  );
  private desktopFire = false;
  private desktopSecondary = false;
  private touchFire = false;
  private touchPlasma = false;
  private joystickPointerId: number | undefined;
  private firePointerId: number | undefined;
  private touchPointers = new Map<number, TouchPointerRole>();
  private touchActionPointerIds = new Map<TouchAction, number>();
  private touchIdentifiers = new Map<TouchPointerRole, number>();
  private pendingTouchIdentifiers = new Map<TouchPointerRole, number>();
  private touchActionElements: Partial<Record<TouchAction, HTMLElement>> = {};
  private touchBoost = false;
  private touchHeldActions = new Set<string>();
  private invertYAxis = false;
  private touchPressed = new Set<string>();
  private joystickElement?: HTMLElement;
  private joystickKnob?: HTMLElement;
  private touchListeners: Array<() => void> = [];
  private _touchModeActive = false;
  onPause = () => {};

  constructor(private canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.code === 'Escape' && !e.repeat) {
        this.onPause();
        return;
      }
      if (!this.enabled) return;
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      this.syncWeapons();
    });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); this.syncWeapons(); });
    // Babylon prevents pointerdown's default action, suppressing legacy mouse
    // events during a drag. Use pointer events for both steering and weapons.
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const bounds = canvas.getBoundingClientRect();
      this.mouseX = Math.max(-1, Math.min(1, (e.clientX - bounds.left) / bounds.width * 2 - 1));
      this.mouseY = Math.max(-1, Math.min(1, (e.clientY - bounds.top) / bounds.height * 2 - 1));
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || !this.enabled) return;
      if (e.button === 0) this.desktopFire = true;
      if (e.button === 2) this.desktopSecondary = true;
      this.syncWeapons();
    });
    window.addEventListener('pointerup', (e) => {
      if (this.touchPointers.has(e.pointerId)) {
        this.releaseTouchPointer(e.pointerId);
        return;
      }
      if (e.pointerType === 'touch') return;
      this.desktopFire = (e.buttons & 1) !== 0;
      this.desktopSecondary = (e.buttons & 2) !== 0;
      this.syncWeapons();
    });
    // Releasing one button of a multi-button pointer emits pointermove.
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      if (!(e.buttons & 1)) this.desktopFire = false;
      if (!(e.buttons & 2)) this.desktopSecondary = false;
      if (this.enabled && e.target === canvas) {
        this.desktopFire = (e.buttons & 1) !== 0;
        this.desktopSecondary = (e.buttons & 2) !== 0;
      }
      this.syncWeapons();
    });
    window.addEventListener('pointercancel', (e) => {
      if (this.touchPointers.has(e.pointerId)) this.releaseTouchPointer(e.pointerId);
      else if (e.pointerType !== 'touch') this.clear();
    });
    window.addEventListener('lostpointercapture', (e) => {
      if (this.touchPointers.has(e.pointerId)) this.releaseTouchPointer(e.pointerId);
    });
    // iOS browsers can finish a touch sequence without delivering the
    // corresponding PointerEvent to the element that captured the pointer.
    // The identifier is mapped only after the role is known, so releasing one
    // finger cannot clear an independent joystick/fire/action pointer.
    const endTouch = (event: TouchEvent) => {
      for (const [role, identifier] of this.touchIdentifiers) {
        if (Array.from(event.changedTouches).some(touch => touch.identifier === identifier)) this.releaseTouchRole(role);
      }
    };
    window.addEventListener('touchend', endTouch, { capture: true, passive: true });
    window.addEventListener('touchcancel', endTouch, { capture: true, passive: true });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => { if (this.enabled) this.onPause(); this.clear(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.enabled) this.onPause();
      if (document.hidden) this.clear();
    });
    window.addEventListener('orientationchange', () => this.clear());
    screen.orientation?.addEventListener('change', () => this.clear());
  }

  get mobileModeActive() { return this._touchModeActive; }
  get joystickActive() { return this.joystickPointerId !== undefined; }

  setTouchYAxisInverted(inverted: boolean) {
    // Kept as the public compatibility name used by the existing HUD wiring;
    // the preference is global and applies to keyboard, pointer and joystick.
    this.invertYAxis = inverted;
  }

  get invertYAxisEnabled() { return this.invertYAxis; }

  flightAxes(): FlightAxes {
    return normalizeFlightAxes(this, this.invertYAxis);
  }

  attachTouchControls(joystick: HTMLElement, knob: HTMLElement, fire: HTMLElement, actions: Partial<Record<TouchAction, HTMLElement>> = {}) {
    this.detachTouchControls();
    this.joystickElement = joystick;
    this.joystickKnob = knob;
    this.fireElement = fire;
    this.touchActionElements = actions;

    const listen = <K extends keyof HTMLElementEventMap>(element: HTMLElement, type: K, handler: (event: HTMLElementEventMap[K]) => void) => {
      element.addEventListener(type, handler as EventListener, { passive: false });
      this.touchListeners.push(() => element.removeEventListener(type, handler as EventListener));
    };
    const isTouchPointer = (event: PointerEvent) => event.pointerType === 'touch' || event.pointerType === 'pen' || (!event.pointerType && this.supportsTouch);
    const trackTouchIdentifier = (element: HTMLElement, role: TouchPointerRole) => {
      const rememberTouch = (event: TouchEvent) => {
        const identifier = event.changedTouches[0]?.identifier;
        if (identifier === undefined) return;
        this.pendingTouchIdentifiers.set(role, identifier);
        if (this.rolePointerId(role) !== undefined) this.touchIdentifiers.set(role, identifier);
      };
      const endTouch = (event: TouchEvent) => {
        const pendingIdentifier = this.pendingTouchIdentifiers.get(role);
        if (pendingIdentifier !== undefined && Array.from(event.changedTouches).some(touch => touch.identifier === pendingIdentifier)) this.pendingTouchIdentifiers.delete(role);
        const identifier = this.touchIdentifiers.get(role);
        if (identifier !== undefined) {
          if (Array.from(event.changedTouches).some(touch => touch.identifier === identifier)) this.releaseTouchRole(role);
        } else if (this.isTouchTarget(event.target, element)) {
          // Older WebKit versions may omit identifier data on touchend. The
          // element target still identifies which independent role ended.
          this.releaseTouchRole(role);
        }
      };
      listen(element, 'touchstart', rememberTouch);
      listen(element, 'touchend', endTouch);
      listen(element, 'touchcancel', endTouch);
    };

    trackTouchIdentifier(joystick, 'joystick');
    trackTouchIdentifier(fire, 'fire');

    listen(joystick, 'pointerdown', event => {
      if (!isTouchPointer(event) || !this.enabled || this.joystickPointerId !== undefined) return;
      event.preventDefault();
      this._touchModeActive = true;
      this.joystickPointerId = event.pointerId;
      this.touchPointers.set(event.pointerId, 'joystick');
      this.applyPendingTouchIdentifier('joystick');
      this.capture(joystick, event.pointerId);
      this.updateJoystick(event);
    });
    listen(joystick, 'pointermove', event => {
      if (event.pointerId !== this.joystickPointerId) return;
      event.preventDefault();
      this.updateJoystick(event);
    });
    const endJoystick = (event: PointerEvent) => {
      if (event.pointerId !== this.joystickPointerId) return;
      event.preventDefault();
      this.releaseTouchPointer(event.pointerId);
    };
    listen(joystick, 'pointerup', endJoystick);
    listen(joystick, 'pointercancel', endJoystick);
    listen(joystick, 'lostpointercapture', endJoystick);

    listen(fire, 'pointerdown', event => {
      if (!isTouchPointer(event) || !this.enabled || this.firePointerId !== undefined) return;
      event.preventDefault();
      this._touchModeActive = true;
      this.firePointerId = event.pointerId;
      this.touchPointers.set(event.pointerId, 'fire');
      this.applyPendingTouchIdentifier('fire');
      this.touchFire = true;
      this.capture(fire, event.pointerId);
      this.syncWeapons();
    });
    const endFire = (event: PointerEvent) => {
      if (event.pointerId !== this.firePointerId) return;
      event.preventDefault();
      this.releaseTouchPointer(event.pointerId);
    };
    listen(fire, 'pointerup', endFire);
    listen(fire, 'pointercancel', endFire);
    listen(fire, 'lostpointercapture', endFire);

    for (const action of Object.keys(actions) as TouchAction[]) {
      const button = actions[action];
      if (!button) continue;
      listen(button, 'pointerdown', event => {
        if (!isTouchPointer(event) || !this.enabled || this.touchActionPointerIds.has(action) || this.touchPointers.has(event.pointerId)) return;
        event.preventDefault();
        this._touchModeActive = true;
        this.touchActionPointerIds.set(action, event.pointerId);
        this.touchPointers.set(event.pointerId, action);
        this.applyPendingTouchIdentifier(action);
        if (action === 'boost') this.touchBoost = true;
        else if (action === 'plasma') this.touchPlasma = true;
        else if (action === 'rollLeft' || action === 'rollRight') this.touchHeldActions.add(TOUCH_ACTION_CODES[action]);
        else this.touchPressed.add(TOUCH_ACTION_CODES[action]);
        this.capture(button, event.pointerId);
        this.syncWeapons();
      });
      const endAction = (event: PointerEvent) => {
        if (event.pointerId !== this.touchActionPointerIds.get(action)) return;
        event.preventDefault();
        this.releaseTouchPointer(event.pointerId);
      };
      listen(button, 'pointerup', endAction);
      listen(button, 'pointercancel', endAction);
      listen(button, 'lostpointercapture', endAction);
      trackTouchIdentifier(button, action);
    }
  }

  detachTouchControls() {
    for (const remove of this.touchListeners) remove();
    this.touchListeners = [];
    this.clearTouchState();
    this.joystickElement = undefined;
    this.joystickKnob = undefined;
    this.fireElement = undefined;
    this.touchActionElements = {};
    this.pendingTouchIdentifiers.clear();
  }

  down(code: string) { return this.keys.has(code) || (code === 'ShiftLeft' && this.touchBoost) || this.touchHeldActions.has(code); }
  consume(code: string) {
    const had = this.pressed.has(code) || this.touchPressed.has(code);
    this.pressed.delete(code);
    this.touchPressed.delete(code);
    return had;
  }

  clear() {
    this.keys.clear(); this.pressed.clear();
    this.desktopFire = false; this.desktopSecondary = false;
    this.clearTouchState();
    this.mouseX = 0; this.mouseY = 0;
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    this.clear();
    this.canvas.style.cursor = enabled ? 'none' : 'default';
  }

  private updateJoystick(event: PointerEvent) {
    const element = this.joystickElement;
    if (!element) return;
    const bounds = element.getBoundingClientRect();
    const radius = Math.max(1, Math.min(bounds.width, bounds.height) * 0.36);
    const dx = event.clientX - (bounds.left + bounds.width / 2);
    const dy = event.clientY - (bounds.top + bounds.height / 2);
    const length = Math.hypot(dx, dy);
    const deadzone = radius * 0.09;
    const magnitude = length <= deadzone ? 0 : Math.min(1, (length - deadzone) / (radius - deadzone));
    const x = length > 0 ? dx / length * magnitude : 0;
    const y = length > 0 ? dy / length * magnitude : 0;
    this.touchX = Math.max(-1, Math.min(1, x));
    // Keep raw screen-space Y here. The shared normalizer applies the semantic
    // up/down conversion and the global invertY preference exactly once.
    this.touchY = Math.max(-1, Math.min(1, y));
    if (this.joystickKnob) this.joystickKnob.style.transform = `translate(${x * radius}px, ${y * radius}px)`;
  }

  private resetJoystickKnob() { if (this.joystickKnob) this.joystickKnob.style.transform = 'translate(0, 0)'; }

  private capture(element: HTMLElement, pointerId: number) {
    try { element.setPointerCapture(pointerId); } catch { /* Pointer capture can race pointercancel on iOS. */ }
  }

  private releaseTouchPointer(pointerId: number) {
    const role = this.touchPointers.get(pointerId);
    if (!role) return;
    this.touchPointers.delete(pointerId);
    if (role === 'joystick' && pointerId === this.joystickPointerId) {
      this.joystickPointerId = undefined;
      this.touchX = 0; this.touchY = 0; this.resetJoystickKnob();
    }
    if (role === 'fire' && pointerId === this.firePointerId) {
      this.firePointerId = undefined;
      this.touchFire = false;
    }
    if (role === 'boost' && pointerId === this.touchActionPointerIds.get('boost')) {
      this.touchActionPointerIds.delete('boost');
      this.touchBoost = false;
    }
    if (role !== 'joystick' && role !== 'fire' && role !== 'boost' && pointerId === this.touchActionPointerIds.get(role)) {
      this.touchActionPointerIds.delete(role);
      if (role === 'plasma') this.touchPlasma = false;
      if (role === 'rollLeft' || role === 'rollRight') this.touchHeldActions.delete(TOUCH_ACTION_CODES[role]);
    }
    this.touchIdentifiers.delete(role);
    this.pendingTouchIdentifiers.delete(role);
    this.syncWeapons();
  }

  private rolePointerId(role: TouchPointerRole) {
    if (role === 'joystick') return this.joystickPointerId;
    if (role === 'fire') return this.firePointerId;
    return this.touchActionPointerIds.get(role);
  }

  private applyPendingTouchIdentifier(role: TouchPointerRole) {
    const identifier = this.pendingTouchIdentifiers.get(role);
    if (identifier === undefined) return;
    this.touchIdentifiers.set(role, identifier);
    this.pendingTouchIdentifiers.delete(role);
  }

  private releaseTouchRole(role: TouchPointerRole) {
    const pointerId = this.rolePointerId(role);
    if (pointerId !== undefined) this.releaseTouchPointer(pointerId);
  }

  private isTouchTarget(target: EventTarget | null, element: HTMLElement) {
    return target === element || (typeof Node !== 'undefined' && target instanceof Node && element.contains(target));
  }

  private clearTouchState() {
    for (const [pointerId, role] of this.touchPointers) {
      const element = role === 'joystick'
        ? this.joystickElement
        : role === 'fire'
          ? this.fireElement
          : this.touchActionElements[role];
      this.releaseCapture(element, pointerId);
    }
    this.touchPointers.clear();
    this.touchActionPointerIds.clear();
    this.touchIdentifiers.clear();
    this.pendingTouchIdentifiers.clear();
    this.joystickPointerId = undefined;
    this.firePointerId = undefined;
    this.touchX = 0; this.touchY = 0; this.touchFire = false; this.touchPlasma = false; this.touchBoost = false; this.touchHeldActions.clear(); this.touchPressed.clear();
    this.resetJoystickKnob();
    this.syncWeapons();
  }

  private syncWeapons() {
    // Keyboard and pointer hold the same semantic weapon flags. OR-combining
    // sources means holding LMB+Z (or RMB+X) still produces one weapon stream.
    this.fire = this.desktopFire || this.touchFire || this.keys.has('KeyZ');
    this.secondary = this.desktopSecondary || this.touchPlasma || this.keys.has('KeyX');
  }

  private fireElement?: HTMLElement;

  private releaseCapture(element: HTMLElement | undefined, pointerId: number) {
    try {
      if (element?.hasPointerCapture(pointerId)) element.releasePointerCapture(pointerId);
    } catch { /* Pointer capture may already be gone on iOS. */ }
  }
}
