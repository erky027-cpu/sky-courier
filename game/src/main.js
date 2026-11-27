// Sky Courier boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there. The game
// moves between five screens: title, play, paused, mission complete and game over.
//
// ?seed=N fixes the course. ?shot=start|play|canyon|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import * as THREE from 'three';
import { BEST_KEY, MISSIONS, PLANE, SCORE } from './config.js';
import { createRandom } from './random.js';
import { createTerrain, terrainHeight } from './terrain.js';
import { createAircraft, createFlightState, poseAircraft } from './aircraft.js';
import { createCourse, createRingMeshes, updateRings } from './rings.js';
import { createHud, updateHud, showToast } from './hud.js';
import { createSound } from './sound.js';
import {
  createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, ACTION_VIEW, ACTION_MUTE,
} from './input.js';
import { createRenderer, drawDashboard } from './render.js';
import {
  createWorld, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_COMPLETE, SCREEN_OVER,
  EVENT_RING, EVENT_LANDED, EVENT_CRASH, EVENT_COMPLETE, EVENT_FUEL_LOW,
} from './world.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const hudRoot = document.getElementById('hud');
const overlay = document.getElementById('overlay');
const status = document.getElementById('status');

const world = createWorld(seed);
const hud = createHud(hudRoot);
const sound = createSound();
const input = createInput(canvas);
const renderer = createRenderer(canvas);
const terrain = createTerrain(renderer.scene);
const aircraft = createAircraft();
renderer.scene.add(aircraft.group);
let ringVisuals = createRingMeshes(renderer.scene, world.state.course);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

function showOverlay(html) {
  overlay.innerHTML = html;
  overlay.classList.add('show');
  wireOverlayButtons();
}

function hideOverlay() {
  overlay.classList.remove('show');
  overlay.innerHTML = '';
}

function missionCards(selected) {
  return MISSIONS.map((m, i) => `
    <button class="mission-card${i === selected ? ' selected' : ''}" data-mission="${i}">
      <span class="mission-num">${i + 1}</span>
      <span class="mission-name">${m.name}</span>
      <span class="mission-blurb">${m.blurb}</span>
    </button>`).join('');
}

function titleHtml(best) {
  return `
    <div class="panel title-panel">
      <h1>SKY COURIER</h1>
      <p class="tagline">Canyon Run &mdash; a valley, a runway, and rings in the sky</p>
      <div class="missions">${missionCards(world.state.missionIndex)}</div>
      <p class="controls">Fly: <b>Arrow keys / WASD</b> &middot; Throttle: <b>Shift / Ctrl</b>
        &middot; Mouse drag steers &middot; <b>V</b> cockpit view &middot; <b>P</b> pause &middot; <b>M</b> mute</p>
      <p class="best">Best score: <b>${best}</b></p>
      <button class="big-button" data-action="fly">FLY MISSION ${world.state.missionIndex + 1}</button>
    </div>`;
}

function pausedHtml() {
  return `
    <div class="panel">
      <h2>PAUSED</h2>
      <p class="tagline">Score ${world.state.score} &middot; Ring ${world.state.nextRing + 1} of ${world.state.course.length}</p>
      <button class="big-button" data-action="resume">RESUME</button>
      <button class="ghost-button" data-action="title">QUIT TO TITLE</button>
    </div>`;
}

function completeHtml() {
  const s = world.state;
  const fuelBonus = Math.round(s.fuel) * SCORE.FUEL_BONUS_PER_UNIT;
  return `
    <div class="panel">
      <h2>MISSION COMPLETE</h2>
      <p class="tagline">${s.mission.name} &mdash; all rings threaded</p>
      <div class="score-lines">
        <div><span>Rings</span><b>${s.ringsPassed} &times; 100</b></div>
        <div><span>Fast rings</span><b>+${s.timeBonus}</b></div>
        <div><span>Mission complete</span><b>+${SCORE.MISSION_COMPLETE}</b></div>
        <div><span>Fuel bonus</span><b>+${fuelBonus}</b></div>
        <div><span>Time</span><b>${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, '0')}</b></div>
        <div class="total"><span>Total score</span><b>${s.score}</b></div>
      </div>
      <button class="big-button" data-action="fly">FLY AGAIN</button>
      <button class="ghost-button" data-action="title">CHANGE MISSION</button>
    </div>`;
}

function overHtml() {
  return `
    <div class="panel">
      <h2>CRASHED</h2>
      <p class="tagline">${world.state.reason || 'The valley wins this time.'}</p>
      <p class="best">Score: <b>${world.state.score}</b> &middot; Best: <b>${readBest()}</b></p>
      <button class="big-button" data-action="fly">TRY AGAIN</button>
      <button class="ghost-button" data-action="title">CHANGE MISSION</button>
    </div>`;
}

function wireOverlayButtons() {
  overlay.querySelectorAll('[data-mission]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlock();
      sound.click();
      world.loadMission(Number(btn.dataset.mission));
      rebuildRings();
      showOverlay(titleHtml(readBest()));
    });
  });
  overlay.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlock();
      sound.click();
      const action = btn.dataset.action;
      if (action === 'fly') startGame();
      else if (action === 'resume') resumeGame();
      else if (action === 'title') toTitle();
    });
  });
}

function rebuildRings() {
  renderer.scene.remove(ringVisuals.group);
  ringVisuals = createRingMeshes(renderer.scene, world.state.course);
}

function announce(message) {
  status.textContent = message;
}

let screen = SCREEN_TITLE;
let best = readBest();
let view = 'chase';
let throttle = 0;
let elapsed = 0;

function startGame() {
  world.reset();
  rebuildRings();
  throttle = 0;
  screen = SCREEN_PLAY;
  hideOverlay();
  announce(`Flying ${world.state.mission.name}. Thread the rings.`);
}

function resumeGame() {
  screen = SCREEN_PLAY;
  hideOverlay();
  announce('Flying.');
}

function toTitle() {
  world.reset();
  rebuildRings();
  screen = SCREEN_TITLE;
  showOverlay(titleHtml(best));
  announce('Sky Courier. Choose a mission.');
}

function endGame(complete) {
  screen = complete ? SCREEN_COMPLETE : SCREEN_OVER;
  if (world.state.score > best) {
    best = world.state.score;
    saveBest(best);
  }
  if (complete) {
    sound.complete();
    showOverlay(completeHtml());
    announce(`Mission complete. Score ${world.state.score}.`);
  } else {
    sound.crash();
    showOverlay(overHtml());
    announce(`Crashed. Score ${world.state.score}.`);
  }
}

function runShot(name) {
  const staged = stageShot(name, world);
  rebuildRings();
  // Sync the visuals to the staged world, then paint twice and signal ready.
  const f = world.state.flight;
  poseAircraft(aircraft, f);
  updateRings(ringVisuals, world.state.nextRing, 0);
  // The chase camera eases toward the plane over frames; in a staged shot there
  // are only two paints, so snap it (dt 1 makes the ease factor 1).
  if (staged.view === 'orbit') {
    renderer.orbit(f, 0);
  } else {
    renderer.frame(f, aircraft.group, staged.view, 1);
  }
  if (staged.screen === SCREEN_COMPLETE) {
    // The staged run really completed the mission: show its true score.
    showOverlay(completeHtml());
  } else if (staged.screen === SCREEN_TITLE) {
    showOverlay(titleHtml(0));
  }
  updateHud(hud, world.hudState());
  if (staged.view === 'cockpit') drawDashboard(renderer.dash, world.hudState());
  let painted = 0;
  function paint() {
    if (staged.view === 'orbit') renderer.orbit(f, 0.5);
    else renderer.frame(f, aircraft.group, staged.view, 1);
    updateRings(ringVisuals, world.state.nextRing, 0.5);
    renderer.draw();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      showToast(hud, muted ? 'Sound muted' : 'Sound on');
    }
    if (actions & ACTION_VIEW && screen === SCREEN_PLAY) {
      view = view === 'chase' ? 'cockpit' : 'chase';
      showToast(hud, view === 'cockpit' ? 'Cockpit view' : 'Chase view');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_COMPLETE)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      showOverlay(pausedHtml());
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      resumeGame();
    } else if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startGame();
    }
  }

  function step() {
    const stick = input.stick();
    throttle = Math.max(0, Math.min(1, throttle + input.throttleDelta(STEP)));
    const ctl = { pitch: stick.pitch, roll: stick.roll, throttle, brake: false };
    const events = world.step(STEP, ctl);
    if (events & EVENT_RING) {
      sound.ring();
      showToast(hud, `Ring ${world.state.ringsPassed} of ${world.state.course.length} — +100`);
    }
    if (events & EVENT_LANDED) {
      sound.landing();
      showToast(hud, 'Touchdown — fuel full (+250)');
    }
    if (events & EVENT_FUEL_LOW) showToast(hud, 'Low fuel — find a ring');
    if (events & EVENT_CRASH) endGame(false);
    else if (events & EVENT_COMPLETE) endGame(true);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    elapsed += dt;
    handleActions();
    if (screen === SCREEN_TITLE) {
      // The title orbits the parked plane; the world idles.
      renderer.orbit(world.state.flight, elapsed);
    } else if (screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) break;
      }
      const f = world.state.flight;
      poseAircraft(aircraft, f);
      renderer.frame(f, aircraft.group, view, dt);
      sound.update(throttle, f.speed, !f.onGround);
      updateHud(hud, world.hudState());
      if (view === 'cockpit') drawDashboard(renderer.dash, world.hudState());
    } else {
      // Paused, complete and over: hold the last frame behind the panel.
      const f = world.state.flight;
      poseAircraft(aircraft, f);
      renderer.frame(f, aircraft.group, view, dt);
    }
    updateRings(ringVisuals, world.state.nextRing, elapsed);
    for (const cloud of terrain.clouds) {
      cloud.position.x += cloud.userData.drift * dt;
      if (cloud.position.x > 2000) cloud.position.x = -2000;
    }
    renderer.draw();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      showOverlay(pausedHtml());
      announce('Paused.');
    }
  });

  showOverlay(titleHtml(best));
  announce('Sky Courier. Choose a mission and fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
