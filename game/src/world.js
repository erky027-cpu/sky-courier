// Sky Courier world: the game itself. Holds the flight state, the mission, the
// fuel and the score, and steps them forward. It owns no rendering and no DOM;
// it answers in events the main loop turns into screens and sounds.
import { PLANE, SCORE, MISSIONS, WORLD } from './config.js';
import { createFlightState, stepFlight } from './aircraft.js';
import { createCourse, checkRingPass } from './rings.js';
import { terrainHeight, riverXAt } from './terrain.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_COMPLETE = 'complete';
export const SCREEN_OVER = 'over';

export const EVENT_NONE = 0;
export const EVENT_RING = 1;
export const EVENT_LANDED = 2;
export const EVENT_CRASH = 4;
export const EVENT_COMPLETE = 8;
export const EVENT_FUEL_LOW = 16;

export function createWorld(seed) {
  const state = {
    seed,
    screen: SCREEN_TITLE,
    missionIndex: 0,
    mission: MISSIONS[0],
    flight: createFlightState(),
    course: [],
    nextRing: 0,
    ringsPassed: 0,
    fuel: PLANE.FUEL_MAX,
    score: 0,
    timeBonus: 0,
    time: 0,
    landed: false,
    tookOff: false,
    damage: 0,
    best: 0,
    reason: '',
    lowPassDone: false,
  };

  function loadMission(index) {
    state.missionIndex = index;
    state.mission = MISSIONS[index];
    state.flight = createFlightState();
    state.course = createCourse(state.mission, state.seed + index * 101);
    state.nextRing = 0;
    state.ringsPassed = 0;
    state.fuel = PLANE.FUEL_MAX;
    state.score = 0;
    state.timeBonus = 0;
    state.time = 0;
    state.landed = false;
    state.tookOff = false;
    state.damage = 0;
    state.reason = '';
    state.lowPassDone = false;
  }

  function reset(missionIndex) {
    loadMission(missionIndex ?? state.missionIndex);
  }

  function objective() {
    const m = state.mission;
    if (m.needsLanding && !state.landed) return 'Land on runway 27, then thread the rings';
    if (state.nextRing < state.course.length) {
      return `Ring ${state.nextRing + 1} of ${state.course.length} — ${m.name}`;
    }
    return `${m.name} — all rings cleared`;
  }

  /** Step the live game one tick. Returns an event bitmask. */
  function step(dt, ctl) {
    const f = state.flight;
    const prevPos = f.pos.clone();
    const contact = stepFlight(f, ctl, dt, terrainHeight);
    state.time += dt;

    // Fuel: throttle drinks it; empty means glide.
    const drain = (PLANE.FUEL_DRAIN_CRUISE
      + f.throttle * (PLANE.FUEL_DRAIN_FULL - PLANE.FUEL_DRAIN_CRUISE))
      * state.mission.fuelDrain;
    if (state.fuel > 0) state.fuel = Math.max(0, state.fuel - drain * dt);
    if (state.fuel <= 0 && f.throttle > 0.15) ctl.throttle = 0.15;

    // Time limit, where the mission sets one.
    if (state.mission.timeLimit > 0 && state.time > state.mission.timeLimit) {
      state.reason = 'Out of time';
      return EVENT_CRASH;
    }

    // Ceiling: the canyon mission punishes climbing out of the canyon.
    if (state.mission.ceiling > 0 && f.pos.y - terrainHeight(f.pos.x, f.pos.z) > state.mission.ceiling) {
      state.damage += 12 * dt;
      if (state.damage >= 100) {
        state.reason = 'Climbed out of the canyon';
        return EVENT_CRASH;
      }
    }

    // Rings: thread the next one.
    let events = EVENT_NONE;
    const ring = checkRingPass(state.course, state.nextRing, prevPos, f.pos);
    if (ring) {
      state.nextRing += 1;
      state.ringsPassed += 1;
      state.fuel = Math.min(PLANE.FUEL_MAX, state.fuel + PLANE.FUEL_PER_RING);
      const timeBonus = state.time < 120 ? SCORE.RING_TIME_BONUS : 0;
      state.timeBonus += timeBonus;
      state.score += SCORE.RING + timeBonus;
      events |= EVENT_RING;
    }

    // Low pass: skimming the runway fast earns a bonus once a flight.
    if (!state.lowPassDone && !f.onGround && f.speed > 60
      && f.pos.y - terrainHeight(f.pos.x, f.pos.z) < 12
      && Math.abs(f.pos.x - WORLD.RUNWAY.x) < 200
      && Math.abs(f.pos.z - WORLD.RUNWAY.z) < 400) {
      state.lowPassDone = true;
      state.score += SCORE.LOW_PASS_BONUS;
    }

    // Ground: landing, bounce or crash.
    if (contact.touched) {
      const hardVertical = f.verticalSpeed < -PLANE.CRASH_VSPEED;
      const tooFast = f.speed > PLANE.CRASH_SPEED;
      if (contact.onRunway) {
        // A landing only counts once the plane has actually been airborne:
        // parked on the strip at the start of a flight is not a landing.
        if (!hardVertical && f.speed < PLANE.LAND_MAX_SPEED) {
          if (!state.landed && state.tookOff) {
            state.landed = true;
            state.fuel = PLANE.FUEL_MAX;
            state.score += SCORE.LANDING;
            events |= EVENT_LANDED;
          }
        } else if (hardVertical || tooFast) {
          state.reason = 'Crashed on the runway';
          return EVENT_CRASH;
        }
      } else if (hardVertical || tooFast) {
        state.reason = 'Flew into the terrain';
        return EVENT_CRASH;
      } else {
        // A gentle scrape off the strip: damage, keep flying.
        state.damage += 25;
        f.pos.y = contact.ground + 2.2;
        if (state.damage >= 100) {
          state.reason = 'Airframe gave out';
          return EVENT_CRASH;
        }
      }
    }

    // River: ditching in the water ends the flight.
    if (Math.abs(f.pos.x - riverXAt(f.pos.z)) < 14 && f.pos.y < 2.5 && !f.onGround) {
      state.reason = 'Ditched in the river';
      return EVENT_CRASH;
    }

    // Took off: wheels left the ground after the start.
    if (!state.tookOff && !f.onGround && state.time > 2) state.tookOff = true;

    // Mission complete: every ring threaded (and the landing done, where asked).
    const ringsDone = state.nextRing >= state.course.length;
    const landingDone = !state.mission.needsLanding || state.landed;
    if (ringsDone && landingDone) {
      state.score += SCORE.MISSION_COMPLETE + Math.round(state.fuel) * SCORE.FUEL_BONUS_PER_UNIT;
      return EVENT_COMPLETE;
    }
    if (state.fuel < 25 && !step.warnedLow) {
      step.warnedLow = true;
      events |= EVENT_FUEL_LOW;
    }
    if (state.fuel > 30) step.warnedLow = false;
    return events;
  }

  /** The numbers the HUD shows. */
  function hudState() {
    const f = state.flight;
    const ground = terrainHeight(f.pos.x, f.pos.z);
    return {
      speed: f.speed,
      altitude: Math.max(0, f.pos.y - ground),
      verticalSpeed: f.verticalSpeed,
      throttle: f.throttle,
      fuel: state.fuel,
      score: state.score,
      ringsPassed: state.ringsPassed,
      ringsTotal: state.course.length,
      time: state.time,
      heading: f.heading,
      pitch: f.pitch,
      roll: f.roll,
      stalled: f.speed < PLANE.STALL_SPEED && !f.onGround,
      terrainWarning: !f.onGround && f.pos.y - ground < 25 && f.verticalSpeed < -2,
      ceilingWarning: state.mission.ceiling > 0
        && f.pos.y - ground > state.mission.ceiling - 15,
      objective: objective(),
    };
  }

  loadMission(0);
  return { state, reset, loadMission, step, hudState, objective };
}
