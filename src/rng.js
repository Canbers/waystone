/**
 * Seeded RNG: Mulberry32. Deterministic given a seed.
 * Master seed yields per-stage sub-RNG streams so stage logic changes
 * don't affect downstream stages.
 * @module rng
 */

/**
 * Mulberry32 PRNG. Returns a function that yields uint32 values in [0, 0xffffffff].
 * @param {number} seed - Initial seed (integer).
 * @returns {() => number} Next random uint32.
 */
export function mulberry32(seed) {
  return function next() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
}

/**
 * Create a sub-RNG for a named stage. Derives a deterministic seed from
 * master seed + stage name so each stage has its own stream.
 * @param {number} masterSeed - Master spec seed.
 * @param {string} stageName - Stage identifier (e.g. 'resolve', 'partition').
 * @returns {() => number} Next random uint32 for this stage.
 */
export function stageRng(masterSeed, stageName) {
  let hash = masterSeed;
  for (let i = 0; i < stageName.length; i++) {
    hash = Math.imul(hash ^ stageName.charCodeAt(i), 16777619);
  }
  return mulberry32(hash >>> 0);
}

/**
 * Return a float in [0, 1) from a uint32.
 * @param {number} u32 - Value from Mulberry32.
 * @returns {number}
 */
export function toFloat(u32) {
  return u32 / (0xffffffff + 1);
}
