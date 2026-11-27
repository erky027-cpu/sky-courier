// Deterministic randomness: a mulberry32 stream and a smooth value-noise field,
// both seeded, so the same seed always builds the same terrain and the same course.
export function createRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A 2D value-noise field: smooth hills from a seeded grid of random heights. */
export function createNoise(seed) {
  const rand = createRandom(seed);
  const SIZE = 256;
  const grid = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < grid.length; i += 1) grid[i] = rand() * 2 - 1;

  function hash(ix, iz) {
    const x = ((ix % SIZE) + SIZE) % SIZE;
    const z = ((iz % SIZE) + SIZE) % SIZE;
    return grid[z * SIZE + x];
  }

  function smooth(t) {
    return t * t * (3 - 2 * t);
  }

  // Two octaves: broad hills plus finer detail. Coordinates are in grid cells.
  function noise(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = smooth(x - ix);
    const fz = smooth(z - iz);
    const a = hash(ix, iz);
    const b = hash(ix + 1, iz);
    const c = hash(ix, iz + 1);
    const d = hash(ix + 1, iz + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  }

  return function valueNoise(x, z) {
    return noise(x, z) * 0.7 + noise(x * 2.7 + 11.3, z * 2.7 + 7.1) * 0.3;
  };
}
