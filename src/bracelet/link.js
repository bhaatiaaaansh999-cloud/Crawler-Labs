// The three kinds of part in the chain: head, link, tail.
//
// Local axes, the same for all of them:
//   x  along the chain, from this part's own hinge to the next one
//   y  across the wrist, where the legs go
//   z  away from the skin
// The part's origin is its hinge, so turning the part turns it the way
// the real one would.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shell, taperedTube, lathe, cylinderY, box, ball, brilliant } from './geometry.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const RING = 1.36;                       // outside radius of a hinge ring
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

// The ring in the middle that turns on the previous part's pin.
function frontHinge(p) {
  const hole = p.pin + p.pinGap, e = 0.15;
  return [
    lathe([[hole, -1.6], [RING - e, -1.6], [RING, -1.6 + e], [RING, 1.6 - e], [RING - e, 1.6], [hole, 1.6]], 'y'),
    box([0.95, 2.6], [-1.55, 1.55], [-0.95, 0.85]),
  ];
}

// Two arms and the pin that the next part turns on.
function backHinge(p, x) {
  const arms = [-1, 1].flatMap((s) => {
    const y = s > 0 ? [1.85, 3.4] : [-3.4, -1.85];
    return [box([x - 4.2, x], y, [-0.95, 0.85]), cylinderY(RING, y[0], y[1], x)];
  });
  return [...arms, cylinderY(p.pin, -3.6, 3.6, x)];
}

// A cup that follows the bottom of the stone, plus four claws over its edge.
export function setting(d, x, y, top, { claws = 4, turn = 0.5 } = {}) {
  const r = d / 2, girdle = top + 0.86 * r + 0.1, air = 0.06, wall = 0.78;
  // Radius of the stone at height z, with a little air added.
  const cone = (z) => r * (1 - Math.max(0, (girdle - z) / r - 0.025) * 1.126) + air;
  const zTop = girdle - 0.12, zLow = Math.max(top - 0.35, girdle - 0.72 * r);
  const cup = lathe([
    [cone(zLow), zLow], [cone(zLow) + wall + 0.15, zLow - 0.1],
    [cone(zTop) + wall, zTop - 0.15], [cone(zTop) + wall - 0.12, zTop], [cone(zTop) + 0.02, zTop],
  ]).translate(x, y, 0);
  const stem = lathe([[0.3, top - 0.5], [cone(zLow) + wall + 0.1, top - 0.5], [cone(zLow) + wall + 0.1, zLow + 0.05], [Math.max(0.35, cone(zLow) + 0.02), zLow + 0.02]])
    .translate(x, y, 0);
  const metal = [cup];
  if (zLow - top > 0.05) metal.push(stem);
  const cr = Math.max(0.36, r * 0.17);
  for (let i = 0; i < claws; i++) {
    const a = ((i + turn) / claws) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    // The claw tip rests on the sloping crown with a hair of air under it.
    const slope = Math.atan2(0.32 - 0.025, 1 - 0.56), at = 0.86 * r;
    const zc = girdle + (0.025 + (1 - 0.86) * Math.tan(slope)) * r;
    const tip = [at + Math.sin(slope) * (cr + 0.06), zc + Math.cos(slope) * (cr + 0.06)];
    const P = (rad, z) => [x + c * rad, y + s * rad, z];
    metal.push(taperedTube([
      P(cone(zLow) + wall * 0.7 + 0.1, zLow), P(r + cr + 0.02, girdle - 0.35),
      P(r + cr + 0.06, girdle + 0.05), P(r + cr * 0.8, girdle + 0.05 + cr * 0.85), P(...tip)], cr, cr, 14, 10));
  }
  return { metal, stone: { d, x, y, z: girdle } };
}

// A leg has a thick thigh, a knee that lifts, and a thin foot that curls down.
const legs = (p, x, reach, sweep, lift = 1.9) => [-1, 1].flatMap((s) => {
  const W = p.halfWidth, knee = [x + sweep * 0.35, s * mix(W, reach, 0.5), lift];
  return [
    taperedTube([[x, s * (W - 1.7), 0.1], [x + sweep * 0.1, s * (W + 0.5), lift * 0.62], knee], p.legRadius * 1.25, p.legRadius * 0.95, 14, 12, 0.14),
    taperedTube([knee, [x + sweep * 0.62, s * mix(W, reach, 0.82), lift * 0.72], [x + sweep, s * reach, -0.7]], p.legRadius * 0.95, p.legRadius * 0.56, 16, 12),
    ball(p.legRadius * 1.12, ...knee, 14),
  ];
});

export function buildLink(p, pitch) {
  const L = pitch + 2.6, W = p.halfWidth;
  const slices = range(1.5, L, 34).map((x) => {
    const roof = smooth(pitch - 2.6, pitch - 1.5, x);
    const lip = smooth(L - 1.2, L - 0.55, x) * (1 - smooth(L - 0.35, L + 0.1, x) * 0.6);
    return {
      x, base: -0.6,
      ridge: 0.34 * smooth(2.8, 4.6, x), bow: 1.15 * smooth(pitch - 0.6, L, x),
      w: mix(W - 1.0, W + 0.35, smooth(1.5, 7, x)) + lip * 0.22,
      top: mix(1.55, 2.75, smooth(2.5, 4.4, x)) + 0.45 * smooth(pitch - 1, L, x) + lip * 0.25,
      inW: mix(W - 1.8, W - 0.45, smooth(1.5, 7, x)),
      inTop: mix(-1.3, 2.08, roof),
    };
  });
  const seat = setting(p.stone, 5.6, 0, 2.75);
  return {
    metal: mergeGeometries([shell(slices), ...legs(p, 4.9, p.legReach, p.legSweep), ...frontHinge(p), ...backHinge(p, pitch), ...seat.metal]),
    stones: [seat.stone],
  };
}

export function buildTail(p) {
  const L = p.tailLength, W = p.halfWidth;
  const slices = range(1.5, 9.6, 30).map((x) => {
    const t = smooth(4, 9.6, x), end = Math.sqrt(Math.max(0.02, 1 - smooth(8.2, 9.75, x)));
    const w = mix(mix(W - 1.0, W - 0.2, smooth(1.5, 4, x)), 1.7, t) * (0.35 + 0.65 * end);
    return { x, base: -0.5, w, inW: w * 0.86, top: mix(1.55, 2.6, smooth(2.5, 4.4, x)) * (0.45 + 0.55 * end) * (1 - 0.35 * t), inTop: -1.25 + 0.5 * t };
  });
  const seat = setting(3.0, 5.4, 0, 2.6);
  return {
    metal: mergeGeometries([shell(slices), ...frontHinge(p), ...legs(p, 4.6, p.legReach * 0.92, p.legSweep + 1.4), ...seat.metal,
      taperedTube([[7.6, 0, 0.1], [9.6, 0, 0.15], [11.4, 0, 0.05], [L, 0, 0]], 0.95, 0.6), ball(1.15, L, 0, 0)]),
    stones: [seat.stone],
  };
}

export function buildHead(p) {
  const H = p.headLength, W = p.halfWidth, L = H + 2.6;
  const slices = range(4.4, L, 44).map((x) => {
    const nose = Math.sqrt(Math.max(0.01, smooth(3.9, 7.4, x)));
    const roof = smooth(H - 2.6, H - 1.5, x);
    const lip = smooth(L - 1.2, L - 0.55, x) * (1 - smooth(L - 0.35, L + 0.1, x) * 0.6);
    return {
      x, base: -0.6, ridge: 0.3 * smooth(6.5, 9, x), bow: 1.0 * smooth(H - 0.6, L, x),
      w: (W + 0.9) * nose * mix(1, 0.92, smooth(9, H, x)) + lip * 0.2,
      inW: (W + 0.1) * nose * mix(1, 0.9, smooth(9, H, x)) - 0.12,
      top: mix(0.7, 3.1, nose) + 0.25 * lip, inTop: mix(-1.35 * nose, 2.2, roof),
    };
  });
  const parts = [shell(slices), ...backHinge(p, H)];
  for (const s of [-1, 1]) {
    // Jaws: out, round the ball at the end of the tail, and closed.
    parts.push(taperedTube([[7.4, s * 3.4, 0], [4.4, s * 4.7, 0.1], [1.2, s * 4.1, 0.05], [-0.7, s * 2.6, 0], [-0.55, s * 1.62, 0]], 0.95, 0.4, 28, 14, 0.35));
    parts.push(taperedTube([[7.2, s * 2.2, 1.2], [4.6, s * 4.4, 4.0], [0.8, s * 7.2, 5.2], [-4.2, s * 9.6, 4.2]], 0.62, 0.36, 26, 10));
  }
  const main = setting(p.stone, 11.6, 0, 3.05), eyes = [-1, 1].map((s) => setting(1.8, 7.9, s * 3.1, 2.95, { claws: 3, turn: s * 0.25 }));
  parts.push(...main.metal, ...eyes.flatMap((e) => e.metal));
  return { metal: mergeGeometries(parts), stones: [main.stone, ...eyes.map((e) => e.stone)] };
}

const cuts = new Map();
export function stoneGeometry(d) {
  const key = d.toFixed(3);
  if (!cuts.has(key)) cuts.set(key, brilliant(d));
  return cuts.get(key);
}
