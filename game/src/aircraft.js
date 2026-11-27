// Sky Courier aircraft: a small prop plane built from primitives, and the arcade
// flight model that flies it. The model is one group; the physics is one state.
import * as THREE from 'three';
import { PLANE, WORLD } from './config.js';
import { terrainHeight } from './terrain.js';

/** Build the plane mesh. Red and white, nav lights lit, prop spinning. */
export function createAircraft() {
  const group = new THREE.Group();
  group.name = 'aircraft';
  const red = new THREE.MeshStandardMaterial({ color: 0xc23b2e, roughness: 0.45, metalness: 0.25 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.4, metalness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.6, metalness: 0.3 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x9fd8ef, roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.85,
  });

  // Fuselage: a tapered cylinder along Z, nose toward -Z (the flight direction).
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.55, 7.5, 12), white);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.z = 0.4;
  group.add(fuselage);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.8, 12), red);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -3.9;
  group.add(nose);
  // Canopy: a glass half-dome over the cockpit.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  canopy.scale.set(1, 0.75, 1.6);
  canopy.position.set(0, 0.55, -1.2);
  group.add(canopy);
  // Main wing: one wide, slightly swept slab with red tips.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(11, 0.28, 2.1), white);
  wing.position.set(0, -0.1, -0.6);
  group.add(wing);
  for (const side of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 2.1), red);
    tip.position.set(side * 5.4, -0.1, -0.6);
    group.add(tip);
  }
  // Tail: horizontal stabiliser and a red fin.
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.2, 1.1), white);
  tailplane.position.set(0, 0.25, 3.6);
  group.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.7, 1.4), red);
  fin.position.set(0, 0.9, 3.6);
  group.add(fin);
  // Propeller: two dark blades and a red spinner, spinning on the nose.
  const prop = new THREE.Group();
  prop.position.z = -4.9;
  for (const angle of [0, Math.PI / 2]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.4, 0.12), dark);
    blade.rotation.z = angle;
    prop.add(blade);
  }
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 10), red);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.z = -0.3;
  prop.add(spinner);
  group.add(prop);
  // Fixed gear: two wheels and a tail wheel.
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6), dark);
    leg.position.set(side * 1.1, -1.1, -0.9);
    group.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 1.1, -1.6, -0.9);
    group.add(wheel);
  }
  // Navigation lights: red left, green right, white tail. Lit, always.
  const lights = [];
  const lightDefs = [
    { color: 0xff2a2a, pos: [-5.8, -0.1, -0.6] },
    { color: 0x2aff5a, pos: [5.8, -0.1, -0.6] },
    { color: 0xffffff, pos: [0, 0.3, 4.3] },
  ];
  for (const def of lightDefs) {
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 6),
      new THREE.MeshBasicMaterial({ color: def.color }),
    );
    lamp.position.set(...def.pos);
    group.add(lamp);
    lights.push(lamp);
  }
  group.traverse((obj) => { obj.castShadow = false; obj.receiveShadow = false; });
  return { group, prop, lights };
}

/** Fresh flight state: parked on the runway, engine idling. */
export function createFlightState() {
  return {
    pos: new THREE.Vector3(WORLD.RUNWAY.x, 2.2, WORLD.RUNWAY.z + 120),
    heading: Math.PI,
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    verticalSpeed: 0,
    onGround: true,
    propAngle: 0,
  };
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

/**
 * Advance the flight model one step. `ctl` carries stick deflection -1..1 for
 * pitch and roll, throttle 0..1, and a brake flag. Returns ground contact info.
 */
export function stepFlight(state, ctl, dt, heightAt) {
  // Stick eases the nose toward its target; the plane answers at every speed,
  // but below stall speed the controls go mushy and the nose drops.
  const stalled = state.speed < PLANE.STALL_SPEED && !state.onGround;
  const authority = stalled ? 0.35 : 1;
  const targetPitch = clamp(ctl.pitch, -1, 1) * PLANE.MAX_PITCH * authority;
  const targetRoll = clamp(ctl.roll, -1, 1) * PLANE.MAX_ROLL * authority;
  state.pitch += (targetPitch - state.pitch) * Math.min(1, dt * 3.2);
  state.roll += (targetRoll - state.roll) * Math.min(1, dt * 3.8);
  if (stalled) state.pitch -= 0.25 * dt;

  // Throttle sets the speed the engine wants; climb bleeds it, descent buys it.
  state.throttle = clamp(ctl.throttle, 0, 1);
  const wantSpeed = PLANE.MIN_THROTTLE_SPEED
    + state.throttle * (PLANE.MAX_THROTTLE_SPEED - PLANE.MIN_THROTTLE_SPEED);
  state.speed += (wantSpeed - state.speed) * Math.min(1, dt * 0.35);
  state.speed -= Math.sin(state.pitch) * PLANE.CLIMB_PENALTY * dt;
  if (state.onGround && ctl.brake) state.speed = Math.max(0, state.speed - 22 * dt);
  state.speed = Math.max(0, state.speed);

  // A banked turn: heading follows the bank, faster when faster.
  state.heading += Math.sin(state.roll) * PLANE.TURN_FACTOR * (state.speed / 55) * dt;

  const dir = new THREE.Vector3(
    Math.sin(state.heading) * Math.cos(state.pitch),
    Math.sin(state.pitch),
    Math.cos(state.heading) * Math.cos(state.pitch),
  );
  const prevY = state.pos.y;
  state.pos.addScaledVector(dir, state.speed * dt);
  state.verticalSpeed = (state.pos.y - prevY) / Math.max(dt, 1e-6);
  state.propAngle += (4 + state.throttle * 46) * dt;

  // Ground contact: the runway is flat, the valley is not.
  const ground = heightAt(state.pos.x, state.pos.z);
  const clearance = state.pos.y - ground;
  const onRunway = Math.abs(state.pos.x - WORLD.RUNWAY.x) < WORLD.RUNWAY.width / 2 + 6
    && Math.abs(state.pos.z - WORLD.RUNWAY.z) < WORLD.RUNWAY.length / 2;
  const contact = { ground, clearance, onRunway, touched: false };
  if (clearance <= 2.2) {
    contact.touched = true;
    state.pos.y = ground + 2.2;
    state.onGround = true;
    if (state.pitch > 0.08) state.pitch = 0.08;
  } else {
    state.onGround = false;
  }
  return contact;
}

/** Pose the mesh from the flight state: position, heading, pitch and bank. */
export function poseAircraft(mesh, state) {
  mesh.group.position.copy(state.pos);
  mesh.group.rotation.set(0, 0, 0);
  mesh.group.rotateY(state.heading + Math.PI);
  mesh.group.rotateX(state.pitch);
  mesh.group.rotateZ(-state.roll);
  mesh.prop.rotation.z = state.propAngle;
}

/** Height of the ground under the plane (the same function the mesh uses). */
export { terrainHeight };
