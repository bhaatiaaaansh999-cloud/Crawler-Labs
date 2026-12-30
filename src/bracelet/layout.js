// Where does every link go?
//
// A link is rigid, so hinge to hinge is a straight line of fixed length.
// The job is to close a chain of straight lines around an oval wrist:
//   1. pick a whole number of links that gets closest to the pitch we want
//   2. walk around the oval, stepping by exactly one link each time
//   3. adjust the link length until the last step lands on the first point
const TAU = Math.PI * 2;

// Perimeter of an ellipse (Ramanujan, error far below 0.001 mm here).
export function ellipsePerimeter(a, b) {
  const h = ((a - b) / (a + b)) ** 2;
  return Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
}

// Half axes of an oval with a given perimeter.
export function ovalFor(perimeter, ratio) {
  const b = perimeter / ellipsePerimeter(ratio, 1);
  return { a: ratio * b, b };
}

const pointAt = ({ a, b }, t) => [a * Math.cos(t), b * Math.sin(t)];

// Angle of the next point that sits exactly `length` away in a straight line.
function step(oval, t, length) {
  const [x, y] = pointAt(oval, t);
  let lo = t, hi = t + Math.PI / 2;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2, [u, v] = pointAt(oval, mid);
    if (Math.hypot(u - x, v - y) < length) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

function walk(oval, start, lengths) {
  const ts = [start];
  for (const l of lengths) ts.push(step(oval, ts[ts.length - 1], l));
  return ts;
}

export function layoutChain(p) {
  // The hinge line runs a little outside the skin: half a hinge plus the
  // sag of a straight link against a curved wrist.
  const lift = 1.75;
  const skin = ovalFor(p.wrist + p.ease, p.ovality);
  const oval = { a: skin.a + lift, b: skin.b + lift };
  const room = ellipsePerimeter(oval.a, oval.b) - p.headLength - p.tailLength;
  const count = Math.round(room / p.pitch);
  if (count < 4) throw new Error('Too small for a chain');

  const start = -Math.PI / 2 - 0.35;   // the bite sits at the front, a little off centre
  const lengthsFor = (link) => [p.headLength, ...Array(count).fill(link), p.tailLength];
  let lo = p.pitch * 0.7, hi = p.pitch * 1.3;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const ts = walk(oval, start, lengthsFor(mid));
    if (ts[ts.length - 1] - start < TAU) lo = mid; else hi = mid;
  }
  const pitch = (lo + hi) / 2;
  const hinges = walk(oval, start, lengthsFor(pitch)).map((t) => pointAt(oval, t));
  return { count, pitch, hinges, skin, oval };
}

// Lay the closed chain out flat. Every hinge has a small turn; scale all the
// turns by the same amount and walk the chain again. 0 is closed, 1 is straight.
export function unroll(hinges, open) {
  const n = hinges.length - 1, heading = [], length = [];
  for (let i = 0; i < n; i++) {
    const dx = hinges[i + 1][0] - hinges[i][0], dy = hinges[i + 1][1] - hinges[i][1];
    let h = Math.atan2(dy, dx);
    if (i) while (h < heading[i - 1] - 1e-6) h += TAU;
    heading.push(h); length.push(Math.hypot(dx, dy));
  }
  const mid = heading[n >> 1];                                // the middle link keeps its direction
  const out = [[0, 0]];
  for (let i = 0; i < n; i++) {
    const h = mid + (heading[i] - mid) * (1 - open);
    out.push([out[i][0] + Math.cos(h) * length[i], out[i][1] + Math.sin(h) * length[i]]);
  }
  return out;
}
