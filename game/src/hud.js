// Sky Courier HUD: the instruments. A DOM overlay in avionics style (amber on
// dark glass) plus a small attitude indicator drawn on its own canvas, updated
// from the flight state every frame. All numbers are the game's own.
export function createHud(root) {
  root.innerHTML = `
    <div class="hud-top">
      <div class="hud-compass"><div class="compass-strip"></div><div class="compass-mark">▲</div></div>
      <div class="hud-objective"></div>
    </div>
    <div class="hud-left">
      <div class="hud-block"><label>AIRSPEED</label><div class="hud-value"><span class="hud-speed">0</span><span class="hud-unit"> kt</span></div></div>
      <div class="hud-block"><label>ALTITUDE</label><div class="hud-value"><span class="hud-alt">0</span><span class="hud-unit"> ft</span></div></div>
      <div class="hud-block"><label>VERT SPEED</label><div class="hud-value"><span class="hud-vs">0</span><span class="hud-unit"> ft/m</span></div></div>
      <div class="hud-block"><label>THROTTLE</label><div class="hud-bar"><div class="hud-bar-fill hud-throttle"></div></div></div>
    </div>
    <div class="hud-right">
      <div class="hud-block"><label>FUEL</label><div class="hud-bar"><div class="hud-bar-fill hud-fuel"></div></div></div>
      <div class="hud-block"><label>SCORE</label><div class="hud-value hud-score">0</div></div>
      <div class="hud-block"><label>RINGS</label><div class="hud-value hud-rings">0/0</div></div>
      <div class="hud-block"><label>TIME</label><div class="hud-value hud-time">0:00</div></div>
    </div>
    <div class="hud-attitude"><canvas width="150" height="150"></canvas><div class="hud-att-label">ATTITUDE</div></div>
    <div class="hud-center"><div class="hud-cross">+</div></div>
    <div class="hud-warn"></div>
    <div class="hud-toast"></div>
  `;
  const el = (sel) => root.querySelector(sel);
  const attitude = el('.hud-attitude canvas');
  return {
    speed: el('.hud-speed'),
    alt: el('.hud-alt'),
    vs: el('.hud-vs'),
    throttle: el('.hud-throttle'),
    fuel: el('.hud-fuel'),
    score: el('.hud-score'),
    rings: el('.hud-rings'),
    time: el('.hud-time'),
    compass: el('.compass-strip'),
    objective: el('.hud-objective'),
    warn: el('.hud-warn'),
    toast: el('.hud-toast'),
    attitudeCtx: attitude.getContext('2d'),
    attitude,
  };
}

const MS_TO_KT = 1.94384;
const M_TO_FT = 3.28084;

function compassStrip(headingDeg) {
  // A strip of ticks centred on the current heading, 60 degrees each side.
  let html = '';
  const start = Math.floor((headingDeg - 60) / 10) * 10;
  for (let deg = start; deg <= headingDeg + 60; deg += 10) {
    const norm = ((deg % 360) + 360) % 360;
    const label = norm % 30 === 0
      ? (norm === 0 ? 'N' : norm === 90 ? 'E' : norm === 180 ? 'S' : norm === 270 ? 'W' : String(norm / 10))
      : '';
    const offset = ((deg - headingDeg + 540) % 360) - 180;
    const x = 50 + (offset / 120) * 50;
    html += `<span class="compass-tick" style="left:${x.toFixed(1)}%">${label}<i></i></span>`;
  }
  return html;
}

function drawAttitude(ctx, pitch, roll) {
  const W = 150;
  const H = 150;
  const cx = W / 2;
  const cy = H / 2;
  const r = 62;
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  // Sky and ground roll with the plane and shift with pitch.
  ctx.translate(cx, cy);
  ctx.rotate(-roll);
  const pitchPx = Math.max(-r, Math.min(r, pitch * 90));
  ctx.translate(0, pitchPx);
  ctx.fillStyle = '#3f8fd2';
  ctx.fillRect(-r - 10, -r - 10 - pitchPx, (r + 10) * 2, r + 10 + pitchPx);
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(-r - 10, 0, (r + 10) * 2, r + 10);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r - 10, 0);
  ctx.lineTo(r + 10, 0);
  ctx.stroke();
  ctx.restore();
  // Fixed aircraft symbol and the bezel.
  ctx.strokeStyle = '#ffb020';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy);
  ctx.lineTo(cx + 26, cy);
  ctx.moveTo(cx, cy - 8);
  ctx.lineTo(cx, cy + 8);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
}

/** Refresh every instrument from the live state. Cheap enough to run each frame. */
export function updateHud(hud, s) {
  hud.speed.textContent = String(Math.round(s.speed * MS_TO_KT));
  hud.alt.textContent = String(Math.round(Math.max(0, s.altitude) * M_TO_FT));
  hud.vs.textContent = String(Math.round(s.verticalSpeed * M_TO_FT * 60));
  hud.throttle.style.width = `${Math.round(s.throttle * 100)}%`;
  hud.fuel.style.width = `${Math.max(0, Math.round(s.fuel))}%`;
  hud.fuel.classList.toggle('low', s.fuel < 25);
  hud.score.textContent = String(s.score);
  hud.rings.textContent = `${s.ringsPassed}/${s.ringsTotal}`;
  const t = Math.max(0, Math.floor(s.time));
  hud.time.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  const headingDeg = ((s.heading * 180) / Math.PI % 360 + 360) % 360;
  hud.compass.innerHTML = compassStrip(headingDeg);
  hud.objective.textContent = s.objective;
  drawAttitude(hud.attitudeCtx, s.pitch, s.roll);
  // Warnings: stall, low fuel, terrain, ceiling. Only one shows, worst first.
  let warn = '';
  if (s.stalled) warn = '⚠ STALL';
  else if (s.fuel <= 0) warn = '⚠ FUEL EMPTY — GLIDE';
  else if (s.fuel < 25) warn = '⚠ LOW FUEL';
  else if (s.terrainWarning) warn = '⚠ TERRAIN';
  else if (s.ceilingWarning) warn = '⚠ TOO HIGH — DESCEND';
  hud.warn.textContent = warn;
  hud.warn.classList.toggle('show', warn !== '');
}

export function showToast(hud, message) {
  hud.toast.textContent = message;
  hud.toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => hud.toast.classList.remove('show'), 2200);
}
