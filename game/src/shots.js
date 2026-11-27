// Sky Courier screenshot scenes: ?shot=start|play|canyon|end stages a scene by
// playing the real rules forward with a simple autopilot, so each frame is what
// a short game really looks like and the same seed always gives the same frame.
import { SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './world.js';
import { PLANE } from './config.js';
import { terrainHeight } from './terrain.js';

const STEP = 1 / 60;

/** Steer toward the next ring: bank into the heading error, pitch for altitude. */
function autopilot(world, mission) {
  const f = world.state.flight;
  const ring = world.state.course[world.state.nextRing];
  if (!ring) return { pitch: 0, roll: 0, throttle: 0.3, brake: false };
  const dx = ring.pos.x - f.pos.x;
  const dz = ring.pos.z - f.pos.z;
  const dy = ring.pos.y - f.pos.y;
  const dist = Math.max(1, Math.hypot(dx, dz));
  const wantHeading = Math.atan2(dx, dz);
  let headingErr = wantHeading - f.heading;
  while (headingErr > Math.PI) headingErr -= Math.PI * 2;
  while (headingErr < -Math.PI) headingErr += Math.PI * 2;
  const wantPitch = Math.max(-0.3, Math.min(0.3, Math.atan2(dy, dist)));
  const speedTarget = 52;
  return {
    pitch: Math.max(-1, Math.min(1, (wantPitch - f.pitch) * 2.2)),
    roll: Math.max(-1, Math.min(1, headingErr * 1.6)),
    throttle: f.speed < speedTarget ? 0.85 : 0.55,
    brake: false,
  };
}

/** Run the world forward for `seconds` under the autopilot. Returns the events. */
function flyFor(world, seconds) {
  let events = 0;
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const ctl = autopilot(world, world.state.mission);
    events |= world.step(STEP, ctl);
    if (world.state.screen === SCREEN_OVER || world.state.screen === SCREEN_COMPLETE) break;
    if (events & 8) break;
  }
  return events;
}

/** Taxi to the runway end and rotate: full throttle, ease the nose up at speed. */
function takeOff(world) {
  const st = world.state;
  for (let i = 0; i < 14 / STEP; i += 1) {
    const ctl = {
      pitch: st.flight.speed > 40 ? 0.35 : 0,
      roll: 0,
      throttle: 0.95,
      brake: false,
    };
    world.step(STEP, ctl);
    if (!st.flight.onGround) break;
  }
}

/**
 * Stage the named scene on a fresh world and return the screen to draw.
 * start: title over the parked plane. play: mid-flight through the rings.
 * canyon: low through the canyon. end: mission complete on the runway.
 */
export function stageShot(name, world) {
  // Canyon uses mission 2; every other shot flies mission 1 (Ring Run).
  world.reset(name === 'canyon' ? 1 : 0);
  if (name === 'play') {
    takeOff(world);
    flyFor(world, 20);
    return { screen: SCREEN_PLAY, view: 'chase' };
  }
  if (name === 'canyon') {
    takeOff(world);
    flyFor(world, 26);
    return { screen: SCREEN_PLAY, view: 'chase' };
  }
  if (name === 'end') {
    // Fly mission 1 (Ring Run) to completion under the autopilot, then show
    // the mission-complete panel over the flight.
    takeOff(world);
    const events = flyFor(world, 300);
    void events;
    return { screen: SCREEN_COMPLETE, view: 'chase' };
  }
  // start (and anything unknown): the title over the parked plane.
  return { screen: SCREEN_TITLE, view: 'orbit' };
}
