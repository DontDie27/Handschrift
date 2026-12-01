// Reproduzierbarer Zufall: gleicher Seed = gleiches Schriftbild.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Werte grob normalverteilt in [-1, 1]. */
export function centered(rnd) {
  return (rnd() + rnd() + rnd() - 1.5) / 1.5;
}
