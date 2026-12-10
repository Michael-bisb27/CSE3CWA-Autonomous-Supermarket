// Seedable Mulberry32 PRNG for deterministic, reproducible 60-day simulations

function createPRNG(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng, min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function sampleNormal(rng, mean, stdDev, minVal, maxVal) {
  const u1 = Math.max(1e-9, rng());
  const u2 = rng();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  const val = Math.round(mean + z * stdDev);
  return Math.max(minVal, Math.min(maxVal, val));
}

function weightedPick(rng, items, weightFn) {
  let total = 0;
  for (let i = 0; i < items.length; i++) {
    total += weightFn(items[i]);
  }
  if (total <= 0) return items[0];
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weightFn(items[i]);
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

module.exports = {
  createPRNG,
  randInt,
  sampleNormal,
  weightedPick,
};
