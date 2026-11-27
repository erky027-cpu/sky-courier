// Sky Courier renderer: the Three.js scene, the chase and cockpit cameras, and
// the sky dome. The world (terrain, rings, plane) lives in the scene; this file
// owns the camera, the light and the sky, and paints the frame.
import * as THREE from 'three';
import { WORLD } from './config.js';

function makeSkyDome() {
  // A gradient dome: deep blue overhead, pale at the horizon, warm haze below.
  const geo = new THREE.SphereGeometry(6000, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(0x2a6bc4) },
      mid: { value: new THREE.Color(0x9cc8e8) },
      low: { value: new THREE.Color(0xe8dcc0) },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 top; uniform vec3 mid; uniform vec3 low;
      varying vec3 vPos;
      void main() {
        float h = normalize(vPos).y;
        vec3 col = h > 0.12
          ? mix(mid, top, smoothstep(0.12, 0.65, h))
          : mix(low, mid, smoothstep(-0.08, 0.12, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

function makeDashboardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  return { canvas, ctx: canvas.getContext('2d'), tex: new THREE.CanvasTexture(canvas) };
}

/** Draw the cockpit panel: attitude ball, altimeter, airspeed and compass strip. */
export function drawDashboard(dash, s) {
  const { ctx, canvas } = dash;
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = '#1a1d22';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#3a4048';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, W - 8, H - 8);
  // Attitude ball, left.
  const cx = 90;
  const cy = 128;
  const r = 78;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-s.roll);
  ctx.translate(0, Math.max(-r, Math.min(r, s.pitch * 110)));
  ctx.fillStyle = '#3f8fd2';
  ctx.fillRect(-r - 8, -r - 8, (r + 8) * 2, r + 8);
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(-r - 8, 0, (r + 8) * 2, r + 8);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-r - 8, 0);
  ctx.lineTo(r + 8, 0);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#ffb020';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy);
  ctx.lineTo(cx + 30, cy);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  // Round gauges: airspeed, altitude, fuel.
  const gauges = [
    { x: 250, label: 'KT', value: Math.round(s.speed * 1.944), max: 180 },
    { x: 360, label: 'FT', value: Math.round(s.altitude * 3.281), max: 1000 },
    { x: 460, label: 'FUEL', value: Math.round(s.fuel), max: 100 },
  ];
  for (const g of gauges) {
    ctx.beginPath();
    ctx.arc(g.x, cy, 46, 0, Math.PI * 2);
    ctx.fillStyle = '#22262c';
    ctx.fill();
    ctx.strokeStyle = '#8a929c';
    ctx.lineWidth = 3;
    ctx.stroke();
    const a = -Math.PI * 0.75 + (Math.min(1, g.value / g.max) * Math.PI * 1.5);
    ctx.strokeStyle = '#ffb020';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(g.x, cy);
    ctx.lineTo(g.x + Math.cos(a) * 38, cy + Math.sin(a) * 38);
    ctx.stroke();
    ctx.fillStyle = '#e8ecf0';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(g.value), g.x, cy + 8);
    ctx.fillStyle = '#9aa2ac';
    ctx.font = '13px monospace';
    ctx.fillText(g.label, g.x, cy + 66);
  }
  dash.tex.needsUpdate = true;
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xcfe0ea, 900, 5200);

  const hemi = new THREE.HemisphereLight(0xbfd9ff, 0x5d7a4a, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
  sun.position.set(1200, 1800, 800);
  scene.add(sun);

  const sky = makeSkyDome();
  scene.add(sky);
  // The sun disc, hung low in the sky ahead of the runway.
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(180, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff6c8, fog: false }),
  );
  sunDisc.position.set(900, 900, -4200);
  sunDisc.lookAt(0, 0, 0);
  scene.add(sunDisc);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 9000);

  // Cockpit dashboard: a curved panel with a live gauge texture.
  const dash = makeDashboardTexture();
  const dashMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.7),
    new THREE.MeshBasicMaterial({ map: dash.tex, transparent: false }),
  );
  dashMesh.position.set(0, -0.85, -1.6);
  dashMesh.rotation.x = -0.35;
  dashMesh.visible = false;
  scene.add(dashMesh);
  // Cockpit nose: the plane's own nose cone shows in cockpit view.
  const noseMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.55, 1.6, 12),
    new THREE.MeshStandardMaterial({ color: 0xc23b2e, roughness: 0.45 }),
  );
  noseMesh.rotation.x = -Math.PI / 2;
  noseMesh.position.set(0, -0.55, -2.6);
  noseMesh.visible = false;
  scene.add(noseMesh);

  const camPos = new THREE.Vector3();
  const camTarget = new THREE.Vector3();
  const chaseOffset = new THREE.Vector3();

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  return {
    scene,
    camera,
    renderer,
    dash,
    dashMesh,
    noseMesh,
    /** Frame the plane: chase cam behind it, or cockpit cam from the seat. */
    frame(flight, aircraftGroup, view, dt) {
      const forward = new THREE.Vector3(
        Math.sin(flight.heading) * Math.cos(flight.pitch),
        Math.sin(flight.pitch),
        Math.cos(flight.heading) * Math.cos(flight.pitch),
      );
      const up = new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(forward, up).normalize();
      if (view === 'cockpit') {
        dashMesh.visible = true;
        noseMesh.visible = true;
        aircraftGroup.visible = false;
        camPos.copy(flight.pos).addScaledVector(forward, 1.2).addScaledVector(up, 0.9);
        camTarget.copy(flight.pos).addScaledVector(forward, 60).addScaledVector(up, 2);
        camera.position.copy(camPos);
        camera.lookAt(camTarget);
        camera.fov = 68;
        camera.updateProjectionMatrix();
      } else {
        dashMesh.visible = false;
        noseMesh.visible = false;
        aircraftGroup.visible = true;
        // Chase: behind and above, eased so the camera never snaps.
        const back = 13 + flight.speed * 0.045;
        const height = 4.2 + flight.speed * 0.012;
        chaseOffset.copy(flight.pos)
          .addScaledVector(forward, -back)
          .addScaledVector(up, height);
        camera.position.lerp(chaseOffset, Math.min(1, dt * 5));
        camTarget.copy(flight.pos).addScaledVector(forward, 30);
        camera.lookAt(camTarget);
        camera.fov = 62 + Math.min(10, flight.speed * 0.08);
        camera.updateProjectionMatrix();
      }
    },
    /** Orbit the parked plane for the title screen. */
    orbit(flight, time) {
      dashMesh.visible = false;
      noseMesh.visible = false;
      const a = time * 0.12;
      camera.position.set(
        flight.pos.x + Math.sin(a) * 26,
        flight.pos.y + 7 + Math.sin(time * 0.3) * 1.5,
        flight.pos.z + Math.cos(a) * 26,
      );
      camera.lookAt(flight.pos.x, flight.pos.y + 1, flight.pos.z - 40);
      camera.fov = 58;
      camera.updateProjectionMatrix();
    },
    draw() {
      renderer.render(scene, camera);
    },
  };
}
