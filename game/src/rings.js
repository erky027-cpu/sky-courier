// Sky Courier rings: the course the missions fly. Rings are laid along the valley
// path terrain.js draws, at altitudes the mission sets, and the next one pulses
// gold until the plane threads it.
import * as THREE from 'three';
import { courseXAt, terrainHeight } from './terrain.js';
import { createRandom } from './random.js';

const RING_RADIUS = 18;

/** Lay out a mission's rings along the valley course. Seeded, so it never moves. */
export function createCourse(mission, seed) {
  const rand = createRandom(seed);
  const rings = [];
  // The course starts just past the runway and winds down the valley (-Z).
  let along = 260;
  for (let i = 0; i < mission.rings; i += 1) {
    along += mission.ringSpacing;
    const z = 300 - along * 0.92;
    const x = courseXAt(z) + (rand() * 2 - 1) * 40;
    const ground = terrainHeight(x, z);
    const alt = mission.ringAltMin + rand() * (mission.ringAltMax - mission.ringAltMin);
    rings.push({
      index: i,
      pos: new THREE.Vector3(x, ground + alt, z),
      radius: RING_RADIUS,
      passed: false,
    });
  }
  return rings;
}

/** Build the glowing ring meshes for a course. */
export function createRingMeshes(scene, rings) {
  const group = new THREE.Group();
  group.name = 'rings';
  const meshes = rings.map((ring) => {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(ring.radius, 1.4, 12, 42),
      new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.95 }),
    );
    mesh.position.copy(ring.pos);
    // The torus lies in the XY plane by default: its hole faces along Z, which
    // is the course direction, so the plane threads it flying down the valley.
    mesh.userData.ring = ring;
    group.add(mesh);
    // A soft halo so the ring reads from far away.
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeGlowTexture(),
        color: 0xffb020,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    halo.scale.set(70, 70, 1);
    halo.position.copy(ring.pos);
    halo.userData.ring = ring;
    group.add(halo);
    return { mesh, halo, ring };
  });
  scene.add(group);
  return { group, meshes };
}

let glowTexture = null;
function makeGlowTexture() {
  if (glowTexture) return glowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  glowTexture = new THREE.CanvasTexture(canvas);
  return glowTexture;
}

/**
 * Test the plane against the next ring: threaded when it crosses the ring's
 * plane within the radius. Returns the ring passed this step, or null.
 */
export function checkRingPass(rings, nextIndex, prevPos, pos) {
  const ring = rings[nextIndex];
  if (!ring) return null;
  // The ring faces along Z (its plane is the XY plane at ring.pos.z): the plane
  // threads it when it crosses that z between the two steps, near the centre.
  const crossed = (prevPos.z - ring.pos.z) * (pos.z - ring.pos.z) <= 0
    && Math.abs(pos.z - ring.pos.z) < 12;
  if (!crossed) return null;
  const dx = pos.x - ring.pos.x;
  const dy = pos.y - ring.pos.y;
  if (Math.sqrt(dx * dx + dy * dy) < ring.radius - 1) {
    ring.passed = true;
    return ring;
  }
  return null;
}

/** Animate the rings: the next one pulses, passed ones go green and dim. */
export function updateRings(visuals, nextIndex, time) {
  for (const item of visuals.meshes) {
    const isNext = item.ring.index === nextIndex;
    const isPassed = item.ring.passed;
    if (isPassed) {
      item.mesh.material.color.setHex(0x2aff5a);
      item.mesh.material.opacity = 0.35;
      item.halo.material.opacity = 0.12;
    } else if (isNext) {
      const pulse = 1 + Math.sin(time * 5) * 0.12;
      item.mesh.scale.setScalar(pulse);
      item.mesh.material.color.setHex(0xffb020);
      item.mesh.material.opacity = 0.95;
      item.halo.material.opacity = 0.55 + Math.sin(time * 5) * 0.15;
    } else {
      item.mesh.scale.setScalar(1);
      item.mesh.material.color.setHex(0xff8c1a);
      item.mesh.material.opacity = 0.7;
      item.halo.material.opacity = 0.3;
    }
  }
}
