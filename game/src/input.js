// Sky Courier input: keyboard and mouse, read every frame. The game polls
// this, never events mid-frame, so a held key steers smoothly and a tap is one
// action. Arrow keys / WASD fly, Shift / Ctrl work the throttle, Space confirms.
import { KEYS } from './config.js';

const ACTION_CONFIRM = 1;
const ACTION_PAUSE = 2;
const ACTION_RESTART = 4;
const ACTION_VIEW = 8;
const ACTION_MUTE = 16;

export { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, ACTION_VIEW, ACTION_MUTE };

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  // Pointer drag steers: drag left to bank left, drag up to climb.
  let pointerDown = false;
  let pointerPitch = 0;
  let pointerRoll = 0;
  let lastX = 0;
  let lastY = 0;

  function codeOf(e) {
    return e.code;
  }

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    keys.add(e.code);
    if (KEYS.CONFIRM.includes(e.code)) actions |= ACTION_CONFIRM;
    if (KEYS.PAUSE.includes(e.code)) actions |= ACTION_PAUSE;
    if (KEYS.RESTART.includes(e.code)) actions |= ACTION_RESTART;
    if (KEYS.VIEW.includes(e.code)) actions |= ACTION_VIEW;
    if (KEYS.MUTE.includes(e.code)) actions |= ACTION_MUTE;
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onPointerDown(e) {
    pointerDown = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e) {
    if (!pointerDown) return;
    pointerRoll = Math.max(-1, Math.min(1, pointerRoll + (e.clientX - lastX) / 160));
    pointerPitch = Math.max(-1, Math.min(1, pointerPitch - (e.clientY - lastY) / 160));
    lastX = e.clientX;
    lastY = e.clientY;
  }

  function onPointerUp() {
    pointerDown = false;
    pointerPitch = 0;
    pointerRoll = 0;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);

  function held(list) {
    return list.some((code) => keys.has(code));
  }

  return {
    /** Stick deflection this frame: pitch +1 climbs, roll +1 banks right. */
    stick() {
      let pitch = 0;
      let roll = 0;
      if (held(KEYS.PITCH_UP)) pitch += 1;
      if (held(KEYS.PITCH_DOWN)) pitch -= 1;
      if (held(KEYS.ROLL_LEFT)) roll -= 1;
      if (held(KEYS.ROLL_RIGHT)) roll += 1;
      pitch += pointerPitch;
      roll += pointerRoll;
      return {
        pitch: Math.max(-1, Math.min(1, pitch)),
        roll: Math.max(-1, Math.min(1, roll)),
      };
    },
    /** Throttle keys nudge the lever; the caller holds the value. */
    throttleDelta(dt) {
      let d = 0;
      if (held(KEYS.THROTTLE_UP)) d += 0.55 * dt;
      if (held(KEYS.THROTTLE_DOWN)) d -= 0.7 * dt;
      return d;
    },
    /** One-shot actions since the last call; reading them clears them. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Any key at all, for "press any key" screens. */
    anyKey() {
      return keys.size > 0;
    },
  };
}
