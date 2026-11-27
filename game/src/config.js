// Sky Courier: tuning and mission data. One place for every number the flight
// model, the world and the HUD agree on, so a balance change is one edit here.
export const WORLD = {
  // Playable terrain spans this square, in metres. The course stays inside it.
  SIZE: 4000,
  // Terrain seed: fixed, so every load builds the same valley, river and runway.
  TERRAIN_SEED: 1337,
  // Runway centre (x, z) and heading, in metres and radians. Heading 0 faces +Z.
  RUNWAY: { x: 0, z: 300, heading: Math.PI, length: 700, width: 26 },
};

export const PLANE = {
  // Flight envelope, metres per second.
  STALL_SPEED: 26,
  CRUISE_SPEED: 55,
  MAX_SPEED: 88,
  // Throttle 0..1 maps to this speed band; the model eases toward it.
  MIN_THROTTLE_SPEED: 24,
  MAX_THROTTLE_SPEED: 88,
  // How fast the nose follows the stick, radians per second at full deflection.
  PITCH_RATE: 0.55,
  ROLL_RATE: 1.5,
  MAX_PITCH: 0.55,
  MAX_ROLL: 1.0,
  // Climb bleeds speed; descent buys it back. Metres per second squared.
  CLIMB_PENALTY: 14,
  // Coordinated turn: heading rate follows bank angle and speed.
  TURN_FACTOR: 1.15,
  // Fuel: units, drained per second; a ring refuels, a landing refills.
  FUEL_MAX: 100,
  FUEL_DRAIN_CRUISE: 0.32,
  FUEL_DRAIN_FULL: 0.85,
  FUEL_PER_RING: 14,
  // A touchdown gentler than this vertical speed, on the runway, is a landing.
  LAND_VSPEED: 6,
  LAND_MAX_SPEED: 46,
  // Hitting terrain harder than this is a crash, not a bounce.
  CRASH_VSPEED: 9,
  CRASH_SPEED: 48,
};

export const SCORE = {
  RING: 100,
  RING_TIME_BONUS: 50,
  LANDING: 250,
  MISSION_COMPLETE: 500,
  FUEL_BONUS_PER_UNIT: 5,
  LOW_PASS_BONUS: 25,
};

export const MISSIONS = [
  {
    id: 'ring-run',
    name: 'Ring Run',
    blurb: 'Thread 8 sky rings in order. Each ring tops up your fuel.',
    rings: 8,
    ceiling: 0,
    ringSpacing: 420,
    ringAltMin: 70,
    ringAltMax: 220,
    fuelDrain: 1.0,
    timeLimit: 0,
  },
  {
    id: 'canyon-dash',
    name: 'Canyon Dash',
    blurb: 'Stay under 150 m through the canyon and hit 6 rings. Fast and low.',
    rings: 6,
    ceiling: 150,
    ringSpacing: 380,
    ringAltMin: 45,
    ringAltMax: 130,
    fuelDrain: 1.25,
    timeLimit: 240,
  },
  {
    id: 'touch-and-go',
    name: 'Touch & Go',
    blurb: 'Land on runway 27, then take off and thread 4 rings.',
    rings: 4,
    ceiling: 0,
    ringSpacing: 460,
    ringAltMin: 80,
    ringAltMax: 200,
    fuelDrain: 1.0,
    timeLimit: 0,
    needsLanding: true,
  },
];

export const KEYS = {
  PITCH_UP: ['ArrowUp', 'KeyW'],
  PITCH_DOWN: ['ArrowDown', 'KeyS'],
  ROLL_LEFT: ['ArrowLeft', 'KeyA'],
  ROLL_RIGHT: ['ArrowRight', 'KeyD'],
  THROTTLE_UP: ['ShiftLeft', 'ShiftRight', 'Equal'],
  THROTTLE_DOWN: ['ControlLeft', 'ControlRight', 'Minus'],
  CONFIRM: ['Space', 'Enter'],
  PAUSE: ['KeyP', 'Escape'],
  RESTART: ['KeyR'],
  VIEW: ['KeyV'],
  MUTE: ['KeyM'],
};

export const BEST_KEY = 'sky-courier-best';
