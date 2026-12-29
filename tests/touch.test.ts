import assert from 'node:assert/strict';
import { test } from 'node:test';

type Listener = (event: any) => void;

class FakeEventTarget {
  private listeners = new Map<string, Listener[]>();
  addEventListener(type: string, listener: Listener) {
    const list = this.listeners.get(type) ?? [];
    list.push(listener); this.listeners.set(type, list);
  }
  removeEventListener(type: string, listener: Listener) {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter(item => item !== listener));
  }
  dispatch(type: string, event: any = {}) {
    event.type = type; event.target ??= this; event.preventDefault ??= () => {};
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
}

class FakeElement extends FakeEventTarget {
  style: Record<string, string> = {};
  captured = new Set<number>();
  setPointerCapture(pointerId: number) { this.captured.add(pointerId); }
  hasPointerCapture(pointerId: number) { return this.captured.has(pointerId); }
  releasePointerCapture(pointerId: number) { this.captured.delete(pointerId); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}

const fakeWindow = new FakeEventTarget();
const fakeDocument = new FakeEventTarget();
const fakeScreen = { orientation: new FakeEventTarget() };
Object.defineProperty(globalThis, 'window', { value: fakeWindow, configurable: true });
Object.defineProperty(globalThis, 'document', { value: fakeDocument, configurable: true });
Object.defineProperty(globalThis, 'navigator', { value: { maxTouchPoints: 2 }, configurable: true });
Object.defineProperty(globalThis, 'screen', { value: fakeScreen, configurable: true });
Object.defineProperty(globalThis, 'HTMLInputElement', { value: class {}, configurable: true });
Object.defineProperty(globalThis, 'matchMedia', { value: () => ({ matches: true }), configurable: true });

const { InputManager, normalizeFlightAxes } = await import('../src/core/InputManager.ts');

test('touch controls support simultaneous steering and continuous fire', () => {
  const canvas = new FakeElement();
  const joystick = new FakeElement();
  const knob = new FakeElement();
  const fire = new FakeElement();
  const input = new InputManager(canvas as unknown as HTMLCanvasElement);
  input.attachTouchControls(joystick as unknown as HTMLElement, knob as unknown as HTMLElement, fire as unknown as HTMLElement);
  input.setEnabled(true);

  joystick.dispatch('pointerdown', { pointerType: 'touch', pointerId: 11, clientX: 75, clientY: 25 });
  fire.dispatch('pointerdown', { pointerType: 'touch', pointerId: 22 });
  assert.ok(input.joystickActive);
  assert.ok(input.touchX > 0 && input.touchY < 0, 'raw joystick Y remains screen-space');
  assert.ok(input.flightAxes().horizontal > 0 && input.flightAxes().vertical > 0, 'normalized joystick direction is right and up');
  assert.equal(input.fire, true);

  joystick.dispatch('pointerup', { pointerType: 'touch', pointerId: 11 });
  assert.equal(input.joystickActive, false);
  assert.equal(input.fire, true, 'releasing the joystick must not release fire');

  fire.dispatch('lostpointercapture', { pointerType: 'touch', pointerId: 22 });
  assert.equal(input.fire, false, 'lost fire capture must clear continuous fire');
  assert.equal(knob.style.transform, 'translate(0, 0)');
});

test('Z and X hold the same continuous weapon channels as mouse without duplicating them', () => {
  const canvas = new FakeElement();
  const input = new InputManager(canvas as unknown as HTMLCanvasElement);
  input.setEnabled(true);

  fakeWindow.dispatch('keydown', { code: 'KeyZ', target: fakeWindow, repeat: false });
  assert.equal(input.fire, true, 'Z starts the continuous primary laser channel');
  canvas.dispatch('pointerdown', { pointerType: 'mouse', button: 0 });
  assert.equal(input.fire, true, 'LMB and Z share one boolean channel');
  fakeWindow.dispatch('pointerup', { pointerType: 'mouse', buttons: 0 });
  assert.equal(input.fire, true, 'releasing LMB does not stop a still-held Z');
  fakeWindow.dispatch('keyup', { code: 'KeyZ' });
  assert.equal(input.fire, false, 'releasing Z stops primary fire');

  fakeWindow.dispatch('keydown', { code: 'KeyX', target: fakeWindow, repeat: false });
  assert.equal(input.secondary, true, 'X starts continuous plasma fire');
  canvas.dispatch('pointerdown', { pointerType: 'mouse', button: 2 });
  assert.equal(input.secondary, true, 'RMB and X share one boolean channel');
  fakeWindow.dispatch('pointerup', { pointerType: 'mouse', buttons: 0 });
  assert.equal(input.secondary, true, 'releasing RMB does not stop a still-held X');
  fakeWindow.dispatch('keyup', { code: 'KeyX' });
  assert.equal(input.secondary, false, 'releasing X stops plasma fire');
});

test('touch pitch normalizes to nose-up and applies global Y inversion once', () => {
  const canvas = new FakeElement();
  const joystick = new FakeElement();
  const knob = new FakeElement();
  const fire = new FakeElement();
  const input = new InputManager(canvas as unknown as HTMLCanvasElement);
  input.attachTouchControls(joystick as unknown as HTMLElement, knob as unknown as HTMLElement, fire as unknown as HTMLElement);
  input.setEnabled(true);

  joystick.dispatch('pointerdown', { pointerType: 'touch', pointerId: 71, clientX: 50, clientY: 0 });
  assert.ok(input.touchY < 0, 'raw touch Y is negative when the stick moves up');
  assert.ok(input.flightAxes().vertical > 0, 'default normalized touch Y must pitch up');
  joystick.dispatch('pointerup', { pointerType: 'touch', pointerId: 71 });

  input.setTouchYAxisInverted(true);
  joystick.dispatch('pointerdown', { pointerType: 'touch', pointerId: 72, clientX: 50, clientY: 0 });
  assert.ok(input.touchY < 0, 'global inversion must not mutate raw touch state');
  assert.ok(input.flightAxes().vertical < 0, 'inverted normalized touch Y must pitch down');
  joystick.dispatch('pointerup', { pointerType: 'touch', pointerId: 72 });
  assert.equal(input.touchY, 0, 'releasing the joystick must still neutralize inverted pitch');
});

test('shared flight normalization keeps X stable while invertY affects every source', () => {
  const keyboard = { down: (code: string) => code === 'ArrowLeft' || code === 'ArrowUp' };
  assert.deepEqual(normalizeFlightAxes(keyboard, false), { device: 'keyboard', rawHorizontal: -1, rawVertical: 1, horizontal: -1, vertical: 1, invertY: false });
  assert.deepEqual(normalizeFlightAxes(keyboard, true), { device: 'keyboard', rawHorizontal: -1, rawVertical: 1, horizontal: -1, vertical: -1, invertY: true });
  assert.equal(normalizeFlightAxes({ mouseX: -0.5, mouseY: -0.5 }, false).horizontal, -0.5);
  assert.equal(normalizeFlightAxes({ mouseX: -0.5, mouseY: -0.5 }, false).vertical, 0.5);
  assert.equal(normalizeFlightAxes({ mouseX: -0.5, mouseY: -0.5 }, true).horizontal, -0.5);
  assert.equal(normalizeFlightAxes({ touchX: 0.5, touchY: -0.5, joystickActive: true }, false).vertical, 0.5);
});

test('touchend fallback releases fire without releasing the joystick pointer', () => {
  const canvas = new FakeElement();
  const joystick = new FakeElement();
  const knob = new FakeElement();
  const fire = new FakeElement();
  const input = new InputManager(canvas as unknown as HTMLCanvasElement);
  input.attachTouchControls(joystick as unknown as HTMLElement, knob as unknown as HTMLElement, fire as unknown as HTMLElement);
  input.setEnabled(true);

  joystick.dispatch('touchstart', { changedTouches: [{ identifier: 601 }] });
  joystick.dispatch('pointerdown', { pointerType: 'touch', pointerId: 601, clientX: 100, clientY: 0 });
  fire.dispatch('touchstart', { changedTouches: [{ identifier: 602 }] });
  fire.dispatch('pointerdown', { pointerType: 'touch', pointerId: 602 });
  assert.equal(input.fire, true);
  assert.equal(input.joystickActive, true);

  fire.dispatch('touchend', { changedTouches: [{ identifier: 602 }] });
  assert.equal(input.fire, false, 'releasing the fire touch must stop continuous fire');
  assert.equal(input.joystickActive, true, 'releasing fire must not release the joystick');
  assert.notEqual(input.touchX, 0);

  joystick.dispatch('touchcancel', { changedTouches: [{ identifier: 601 }] });
  assert.equal(input.joystickActive, false);
  assert.equal(input.touchX, 0);
});

test('repeated touch fire taps clear through touchend and touchcancel', () => {
  const canvas = new FakeElement();
  const joystick = new FakeElement();
  const knob = new FakeElement();
  const fire = new FakeElement();
  const input = new InputManager(canvas as unknown as HTMLCanvasElement);
  input.attachTouchControls(joystick as unknown as HTMLElement, knob as unknown as HTMLElement, fire as unknown as HTMLElement);
  input.setEnabled(true);

  for (let cycle = 0; cycle < 12; cycle++) {
    const identifier = 650 + cycle;
    fire.dispatch('touchstart', { changedTouches: [{ identifier }] });
    fire.dispatch('pointerdown', { pointerType: 'touch', pointerId: identifier });
    assert.equal(input.fire, true, `fire active on cycle ${cycle + 1}`);
    fire.dispatch(cycle % 2 === 0 ? 'touchend' : 'touchcancel', { changedTouches: [{ identifier }] });
    assert.equal(input.fire, false, `fire released on cycle ${cycle + 1}`);
  }
});

test('touch state clears on orientation changes and pause-style disabling', () => {
  const canvas = new FakeElement();
  const joystick = new FakeElement();
  const knob = new FakeElement();
  const fire = new FakeElement();
  const input = new InputManager(canvas as unknown as HTMLCanvasElement);
  input.attachTouchControls(joystick as unknown as HTMLElement, knob as unknown as HTMLElement, fire as unknown as HTMLElement);
  input.setEnabled(true);
  joystick.dispatch('pointerdown', { pointerType: 'touch', pointerId: 31, clientX: 100, clientY: 50 });
  fire.dispatch('pointerdown', { pointerType: 'touch', pointerId: 32 });
  fakeWindow.dispatch('orientationchange');
  assert.equal(input.touchX, 0);
  assert.equal(input.touchY, 0);
  assert.equal(input.fire, false);

  joystick.dispatch('pointerdown', { pointerType: 'touch', pointerId: 33, clientX: 0, clientY: 50 });
  input.setEnabled(false);
  assert.equal(input.joystickActive, false);
  assert.equal(input.fire, false);
});

test('global pointer termination releases joystick even when WebKit omits pointerType', () => {
  const canvas = new FakeElement();
  const joystick = new FakeElement();
  const knob = new FakeElement();
  const fire = new FakeElement();
  const input = new InputManager(canvas as unknown as HTMLCanvasElement);
  input.attachTouchControls(joystick as unknown as HTMLElement, knob as unknown as HTMLElement, fire as unknown as HTMLElement);
  input.setEnabled(true);

  joystick.dispatch('pointerdown', { pointerType: 'touch', pointerId: 41, clientX: 100, clientY: 0 });
  fire.dispatch('pointerdown', { pointerType: 'touch', pointerId: 42 });
  assert.equal(input.joystickActive, true);
  assert.notEqual(knob.style.transform, 'translate(0, 0)');

  fakeWindow.dispatch('pointerup', { pointerId: 41, buttons: 0, pointerType: '' });
  assert.equal(input.joystickActive, false);
  assert.equal(input.touchX, 0);
  assert.equal(input.touchY, 0);
  assert.equal(knob.style.transform, 'translate(0, 0)');
  assert.equal(input.fire, true, 'releasing the pilot pointer must preserve fire');

  fakeWindow.dispatch('pointercancel', { pointerId: 42, pointerType: '' });
  assert.equal(input.fire, false);
});

test('repeated multitouch pointer cycles do not leave stale joystick or fire state', () => {
  const canvas = new FakeElement();
  const joystick = new FakeElement();
  const knob = new FakeElement();
  const fire = new FakeElement();
  const input = new InputManager(canvas as unknown as HTMLCanvasElement);
  input.attachTouchControls(joystick as unknown as HTMLElement, knob as unknown as HTMLElement, fire as unknown as HTMLElement);
  input.setEnabled(true);

  for (let cycle = 0; cycle < 12; cycle++) {
    const joystickId = 100 + cycle * 2;
    const fireId = joystickId + 1;
    joystick.dispatch('pointerdown', { pointerType: 'touch', pointerId: joystickId, clientX: 0, clientY: 100 });
    fire.dispatch('pointerdown', { pointerType: 'touch', pointerId: fireId });
    fakeWindow.dispatch('lostpointercapture', { pointerId: joystickId, pointerType: '' });
    assert.equal(input.joystickActive, false);
    assert.equal(input.touchX, 0);
    assert.equal(input.touchY, 0);
    assert.equal(input.fire, true);
    fakeWindow.dispatch('pointercancel', { pointerId: fireId, pointerType: '' });
    assert.equal(input.fire, false);
  }
});

test('rebinding fresh HUD controls across five restarts keeps touch input live', () => {
  const canvas = new FakeElement();
  const input = new InputManager(canvas as unknown as HTMLCanvasElement);

  for (let restart = 0; restart < 5; restart++) {
    const joystick = new FakeElement();
    const knob = new FakeElement();
    const fire = new FakeElement();
    input.attachTouchControls(joystick as unknown as HTMLElement, knob as unknown as HTMLElement, fire as unknown as HTMLElement);
    input.setEnabled(true);
    joystick.dispatch('pointerdown', { pointerType: 'touch', pointerId: 200 + restart, clientX: 100, clientY: 0 });
    fire.dispatch('pointerdown', { pointerType: 'touch', pointerId: 300 + restart });
    assert.ok(input.joystickActive, `joystick active after restart ${restart + 1}`);
    assert.equal(input.fire, true, `fire active after restart ${restart + 1}`);
    input.setEnabled(false);
    assert.equal(input.joystickActive, false);
    assert.equal(input.fire, false);
    assert.equal(knob.style.transform, 'translate(0, 0)');
  }
});

test('touch actions map to desktop key semantics alongside joystick and fire', () => {
  const canvas = new FakeElement();
  const joystick = new FakeElement();
  const knob = new FakeElement();
  const fire = new FakeElement();
  const boost = new FakeElement();
  const dodge = new FakeElement();
  const shield = new FakeElement();
  const input = new InputManager(canvas as unknown as HTMLCanvasElement);
  input.attachTouchControls(joystick as unknown as HTMLElement, knob as unknown as HTMLElement, fire as unknown as HTMLElement, {
    boost: boost as unknown as HTMLElement,
    dodge: dodge as unknown as HTMLElement,
    shield: shield as unknown as HTMLElement,
  });
  input.setEnabled(true);

  joystick.dispatch('pointerdown', { pointerType: 'touch', pointerId: 501, clientX: 100, clientY: 0 });
  fire.dispatch('pointerdown', { pointerType: 'touch', pointerId: 502 });
  boost.dispatch('pointerdown', { pointerType: 'touch', pointerId: 503 });
  assert.equal(input.down('ShiftLeft'), true);
  assert.equal(input.fire, true);
  assert.equal(input.joystickActive, true);

  dodge.dispatch('pointerdown', { pointerType: 'touch', pointerId: 504 });
  assert.equal(input.consume('Space'), true);
  assert.equal(input.consume('Space'), false, 'dodge is a single consumed action');
  shield.dispatch('pointerdown', { pointerType: 'touch', pointerId: 505 });
  assert.equal(input.consume('KeyV'), true);

  fakeWindow.dispatch('lostpointercapture', { pointerId: 503, pointerType: '' });
  assert.equal(input.down('ShiftLeft'), false, 'boost stops when its finger is released');
  assert.equal(input.fire, true, 'fire remains independent');
  input.clear();
  assert.equal(input.joystickActive, false);
  assert.equal(input.fire, false);
  assert.equal(input.down('ShiftLeft'), false);
});

test('mobile weapon and flight controls preserve held and tapped semantics', () => {
  const canvas = new FakeElement();
  const joystick = new FakeElement();
  const knob = new FakeElement();
  const fire = new FakeElement();
  const plasma = new FakeElement();
  const burst = new FakeElement();
  const rollLeft = new FakeElement();
  const rollRight = new FakeElement();
  const target = new FakeElement();
  const input = new InputManager(canvas as unknown as HTMLCanvasElement);
  input.attachTouchControls(joystick as unknown as HTMLElement, knob as unknown as HTMLElement, fire as unknown as HTMLElement, {
    plasma: plasma as unknown as HTMLElement,
    burst: burst as unknown as HTMLElement,
    rollLeft: rollLeft as unknown as HTMLElement,
    rollRight: rollRight as unknown as HTMLElement,
    target: target as unknown as HTMLElement,
  });
  input.setEnabled(true);

  fire.dispatch('pointerdown', { pointerType: 'touch', pointerId: 601 });
  plasma.dispatch('pointerdown', { pointerType: 'touch', pointerId: 602 });
  rollLeft.dispatch('pointerdown', { pointerType: 'touch', pointerId: 603 });
  assert.equal(input.fire, true, 'laser remains held continuously');
  assert.equal(input.secondary, true, 'plasma remains held continuously');
  assert.equal(input.down('KeyA'), true, 'left roll maps to A while held');

  burst.dispatch('pointerdown', { pointerType: 'touch', pointerId: 604 });
  target.dispatch('pointerdown', { pointerType: 'touch', pointerId: 605 });
  assert.equal(input.consume('KeyR'), true, 'rupture is a one-tap action');
  assert.equal(input.consume('KeyR'), false, 'rupture does not repeat from one touch');
  assert.equal(input.consume('KeyF'), true, 'target action reuses target selection');

  fakeWindow.dispatch('pointerup', { pointerType: 'touch', pointerId: 602 });
  fakeWindow.dispatch('pointerup', { pointerType: 'touch', pointerId: 603 });
  assert.equal(input.secondary, false, 'plasma stops on release');
  assert.equal(input.down('KeyA'), false, 'roll stops on release');
  assert.equal(input.fire, true, 'releasing other controls does not stop laser');
  input.clear();
  assert.equal(input.fire, false);
});

test('touch joystick filters tiny center drift and reaches full response at the edge', () => {
  const canvas = new FakeElement();
  const joystick = new FakeElement();
  const knob = new FakeElement();
  const fire = new FakeElement();
  const input = new InputManager(canvas as unknown as HTMLCanvasElement);
  input.attachTouchControls(joystick as unknown as HTMLElement, knob as unknown as HTMLElement, fire as unknown as HTMLElement);
  input.setEnabled(true);

  joystick.dispatch('pointerdown', { pointerType: 'touch', pointerId: 701, clientX: 52, clientY: 50 });
  assert.equal(input.touchX, 0, 'a small center drift is inside the radial deadzone');
  joystick.dispatch('pointermove', { pointerType: 'touch', pointerId: 701, clientX: 100, clientY: 50 });
  assert.equal(input.touchX, 1, 'the outer edge still gives full steering response');
  input.clear();
});
