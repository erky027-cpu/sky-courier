// Sky Courier terrain: one height function shared by the mesh, the flight model
// and the rings, so the ground the plane can hit is the ground you see.
// A valley with a river, a runway flattened into it, and a course corridor the
// rings follow, ringed by mountains at the map edge.
import * as THREE from 'three';
import { WORLD } from './config.js';
import { createNoise, createRandom } from './random.js';

const noise = createNoise(WORLD.TERRAIN_SEED);
const rand = createRandom(WORLD.TERRAIN_SEED + 7);

// The river winds down the valley: x as a function of z.
export function riverXAt(z) {
  return 700 * Math.sin(z * 0.0012 + 0.8) - 200;
}

// The ring course weaves down the valley toward -Z: x as a function of z.
export function courseXAt(z) {
  const t = (300 - z) / 0.92;
  return 550 * Math.sin(t * 0.0011) + 180 * Math.sin(t * 0.0029 + 1.7);
}

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Ground height in metres at (x, z). Pure function: the mesh and the physics agree. */
export function terrainHeight(x, z) {
  let h = noise(x * 0.0016, z * 0.0016) * 85 + noise(x * 0.005 + 31, z * 0.005 + 17) * 22;
  // Mountains rise toward the map edge.
  const edge = Math.max(Math.abs(x), Math.abs(z));
  h += smoothstep(1250, 1850, edge) * 260;
  // River channel carves down.
  const dRiver = Math.abs(x - riverXAt(z));
  if (dRiver < 30) h -= (1 - dRiver / 30) * 9;
  // Runway apron flattens to the strip.
  const rx = (x - WORLD.RUNWAY.x) / 480;
  const rz = (z - WORLD.RUNWAY.z) / 190;
  const dRun = Math.sqrt(rx * rx + rz * rz);
  if (dRun < 1) h = h * smoothstep(0.55, 1, dRun);
  // Course corridor flattens to a gentle profile so low flight is fair.
  const dCourse = Math.abs(x - courseXAt(z));
  if (dCourse < 130) {
    const profile = 25 + 15 * noise(z * 0.002 + 5, 3.3);
    h = profile + (h - profile) * smoothstep(55, 130, dCourse);
  }
  return Math.max(h, -2);
}

function heightColor(h, slope) {
  // Sand by the river, grass on the valley floor, rock on the steep and high,
  // snow on the peaks. Slope pushes any height toward rock.
  const c = new THREE.Color();
  if (h < 3) c.setHex(0xc2b280);
  else if (h < 45) c.setHex(0x5d8a4a);
  else if (h < 110) c.setHex(0x4a6e3f);
  else if (h < 185) c.setHex(0x7a6a55);
  else c.setHex(0xe8eef2);
  if (slope > 0.55) c.lerp(new THREE.Color(0x6e6258), 0.6);
  // A little variation so the ground does not read as flat colour.
  const v = 0.92 + noise(h * 0.7, h * 1.3) * 0.08;
  c.multiplyScalar(v);
  return c;
}

function makeCloudTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 9; i += 1) {
    const cx = 40 + Math.random() * 176;
    const cy = 50 + Math.random() * 30;
    const r = 26 + Math.random() * 30;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

/** Build the whole static world into the scene. Returns live handles. */
export function createTerrain(scene) {
  const size = WORLD.SIZE;
  const segments = 127;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const heights = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    heights[i] = h;
    pos.setY(i, h);
  }
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i += 1) {
    const slope = 1 - nrm.getY(i);
    const c = heightColor(heights[i], slope);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const terrain = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }),
  );
  terrain.name = 'terrain';
  scene.add(terrain);

  // River ribbon: a translucent blue strip following the channel.
  const riverGeo = new THREE.PlaneGeometry(46, size, 1, 128);
  riverGeo.rotateX(-Math.PI / 2);
  const rpos = riverGeo.attributes.position;
  for (let i = 0; i < rpos.count; i += 1) {
    const z = rpos.getZ(i);
    rpos.setX(i, rpos.getX(i) + riverXAt(z));
    rpos.setY(i, 1.1);
  }
  const river = new THREE.Mesh(
    riverGeo,
    new THREE.MeshStandardMaterial({
      color: 0x3f8fd2, transparent: true, opacity: 0.85, roughness: 0.25, metalness: 0.1,
    }),
  );
  river.name = 'river';
  scene.add(river);

  // Runway: asphalt strip, centre dashes, threshold bars, edge lights.
  const rw = WORLD.RUNWAY;
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(rw.width, 0.8, rw.length),
    new THREE.MeshStandardMaterial({ color: 0x2e3138, roughness: 0.9 }),
  );
  strip.position.set(rw.x, 0.4, rw.z);
  strip.name = 'runway';
  scene.add(strip);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf5f5f0 });
  for (let dz = -rw.length / 2 + 40; dz < rw.length / 2 - 20; dz += 40) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.2, 18), dashMat);
    dash.position.set(rw.x, 0.9, rw.z + dz);
    scene.add(dash);
  }
  for (const side of [-1, 1]) {
    for (let dz = -rw.length / 2 + 20; dz <= rw.length / 2 - 20; dz += 60) {
      const light = new THREE.Mesh(
        new THREE.SphereGeometry(0.5, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0x7fd4ff }),
      );
      light.position.set(rw.x + side * (rw.width / 2 + 2), 1.2, rw.z + dz);
      scene.add(light);
    }
  }
  // Windsock beside the runway.
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.25, 9, 8),
    new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.6 }),
  );
  pole.position.set(rw.x + 30, 4.5, rw.z - 120);
  scene.add(pole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(1.4, 5, 10, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xff7f2a, roughness: 0.7, side: THREE.DoubleSide }),
  );
  sock.rotation.z = Math.PI / 2 - 0.25;
  sock.position.set(rw.x + 33, 8.6, rw.z - 120);
  scene.add(sock);
  // Hangar: a low barn beside the strip.
  const hangar = new THREE.Mesh(
    new THREE.BoxGeometry(46, 16, 34),
    new THREE.MeshStandardMaterial({ color: 0x8a94a6, roughness: 0.8, metalness: 0.2 }),
  );
  hangar.position.set(rw.x - 52, 8, rw.z + 60);
  scene.add(hangar);
  const roof = new THREE.Mesh(
    new THREE.CylinderGeometry(17, 17, 46, 3, 1),
    new THREE.MeshStandardMaterial({ color: 0x6e7889, roughness: 0.8, metalness: 0.2 }),
  );
  roof.rotation.z = Math.PI / 2;
  roof.rotation.y = Math.PI / 2;
  roof.scale.set(1, 1, 0.55);
  roof.position.set(rw.x - 52, 16, rw.z + 60);
  scene.add(roof);

  // Trees: instanced cones on the grass, clear of the runway, course and river.
  const treeGeo = new THREE.ConeGeometry(4, 14, 7);
  const treeMat = new THREE.MeshStandardMaterial({ color: 0x2f5d33, roughness: 1 });
  const trees = new THREE.InstancedMesh(treeGeo, treeMat, 420);
  const dummy = new THREE.Object3D();
  let placed = 0;
  let guard = 0;
  while (placed < 420 && guard < 6000) {
    guard += 1;
    const x = (rand() * 2 - 1) * 1900;
    const z = (rand() * 2 - 1) * 1900;
    const h = terrainHeight(x, z);
    if (h < 4 || h > 95) continue;
    if (Math.abs(x - courseXAt(z)) < 90) continue;
    if (Math.abs(x - riverXAt(z)) < 34) continue;
    const rx = (x - rw.x) / 480;
    const rz = (z - rw.z) / 190;
    if (rx * rx + rz * rz < 1.4) continue;
    dummy.position.set(x, h + 6, z);
    dummy.scale.setScalar(0.7 + rand() * 0.9);
    dummy.rotation.y = rand() * Math.PI * 2;
    dummy.updateMatrix();
    trees.setMatrixAt(placed, dummy.matrix);
    placed += 1;
  }
  trees.count = placed;
  trees.name = 'trees';
  scene.add(trees);

  // Clouds: soft sprites drifting above the valley.
  const cloudTex = makeCloudTexture();
  const clouds = [];
  for (let i = 0; i < 18; i += 1) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    sprite.position.set((rand() * 2 - 1) * 1800, 300 + rand() * 160, (rand() * 2 - 1) * 1800);
    sprite.scale.set(220 + rand() * 220, 90 + rand() * 60, 1);
    sprite.userData.drift = 2 + rand() * 3;
    scene.add(sprite);
    clouds.push(sprite);
  }

  return { heightAt: terrainHeight, riverXAt, courseXAt, clouds };
}
