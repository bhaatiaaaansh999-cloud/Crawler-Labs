// Small modelling toolkit. Every function returns one closed solid with
// normals facing out, as a plain THREE.BufferGeometry.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';

export function fromTriangles(points, faces) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  g.setIndex(faces.flat());
  if (signedVolume(g) < 0) flip(g);
  g.computeVertexNormals();
  return g;
}

// Add up the small pyramids between every triangle and the origin.
// A closed mesh with outward faces always gives a positive number.
export function signedVolume(g) {
  const p = g.attributes.position, ix = g.index;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let v = 0;
  for (let i = 0; i < ix.count; i += 3) {
    a.fromBufferAttribute(p, ix.getX(i));
    b.fromBufferAttribute(p, ix.getX(i + 1));
    c.fromBufferAttribute(p, ix.getX(i + 2));
    v += a.dot(b.cross(c)) / 6;
  }
  return v;
}

export function flip(g) {
  const ix = g.index.array;
  for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
  g.computeVertexNormals();
  return g;
}

// Stitch a stack of closed rings into a tube and cap both ends.
export function loft(rings) {
  const n = rings[0].length, pts = rings.flat(), faces = [];
  for (let r = 0; r + 1 < rings.length; r++)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = r * n + i, b = r * n + j, c = a + n, d = b + n;
      faces.push([a, b, d], [a, d, c]);
    }
  for (const [r, order] of [[0, 1], [rings.length - 1, 0]]) {
    const mid = rings[r].reduce((s, q) => s.map((v, k) => v + q[k] / n), [0, 0, 0]);
    const m = pts.push(mid) - 1;
    for (let i = 0; i < n; i++) {
      const a = r * n + i, b = r * n + ((i + 1) % n);
      faces.push(order ? [m, b, a] : [m, a, b]);
    }
  }
  return fromTriangles(pts, faces);
}

// A curved arm that gets thinner: legs, jaws, antennae.
export function taperedTube(control, r0, r1, segments = 18, sides = 10, swell = 0) {
  const curve = new THREE.CatmullRomCurve3(control.map((c) => new THREE.Vector3(...c)));
  const frames = curve.computeFrenetFrames(segments, false);
  const ring = (centre, k, r) => Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    return centre.clone()
      .addScaledVector(frames.normals[k], Math.cos(a) * r)
      .addScaledVector(frames.binormals[k], Math.sin(a) * r).toArray();
  });
  const rings = [];
  for (let k = 0; k <= segments; k++) {
    const t = k / segments;
    rings.push(ring(curve.getPointAt(t), k, r0 + (r1 - r0) * t + swell * Math.sin(Math.PI * t)));
  }
  // round off the tip
  const end = curve.getPointAt(1), dir = frames.tangents[segments];
  for (const a of [0.45, 0.9, 1.3])
    rings.push(ring(end.clone().addScaledVector(dir, Math.sin(a) * r1), segments, Math.cos(a) * r1));
  return loft(rings);
}

// Spin a closed outline of [radius, height] points around an axis.
export function lathe(outline, axis = 'z', steps = 40) {
  const n = outline.length, pts = [], faces = [];
  for (let s = 0; s < steps; s++) {
    const a = (s / steps) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a);
    for (const [r, h] of outline) pts.push(axis === 'z' ? [r * c, r * q, h] : [r * c, h, r * q]);
  }
  for (let s = 0; s < steps; s++)
    for (let i = 0; i < n; i++) {
      const t = (s + 1) % steps, j = (i + 1) % n;
      const a = s * n + i, b = s * n + j, c = t * n + i, d = t * n + j;
      faces.push([a, b, d], [a, d, c]);
    }
  return fromTriangles(pts, faces);
}

export function cylinderY(radius, y0, y1, x = 0, z = 0, steps = 28) {
  const bevel = Math.min(0.12, radius * 0.3);
  const ring = (y, r) => Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    return [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
  });
  return loft([ring(y0, radius - bevel), ring(y0 + bevel, radius), ring(y1 - bevel, radius), ring(y1, radius - bevel)]);
}

export function box([x0, x1], [y0, y1], [z0, z1]) {
  const ring = (x) => [[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]];
  return loft([ring(x0), ring(x1)]);
}

export function ball(radius, x, y, z, detail = 20) {
  const g = new THREE.SphereGeometry(radius, detail, detail * 0.7 | 0);
  const pts = [], map = new Map(), idx = [];
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {           // weld the seam and the poles
    const v = [p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z];
    const key = v.map((c) => c.toFixed(5)).join();
    if (!map.has(key)) map.set(key, pts.push(v) - 1);
    idx.push(map.get(key));
  }
  const faces = [];
  for (let i = 0; i < g.index.count; i += 3) {
    const f = [0, 1, 2].map((k) => idx[g.index.getX(i + k)]);
    if (new Set(f).size === 3) faces.push(f);
  }
  return fromTriangles(pts, faces);
}

const pow = (v, e) => Math.sign(v) * Math.abs(v) ** e;

// The back plate of one segment. Two curves per slice: the outside of the
// shell and its inside. Where the inside dips below, the plate is solid.
// Where it rises, the plate becomes a roof that covers the next hinge.
export function shell(slices, sides = 30, soft = 0.72) {
  const m = sides + 1, pts = [], faces = [];
  for (const s of slices) {
    for (let i = 0; i < m; i++) {
      const a = (i / sides) * Math.PI;
      // two raised ridges along the back, like the plates of a real centipede
      const u = i / sides, ridge = (s.ridge ?? 0) * (Math.exp(-(((u - 0.24) * 16) ** 2)) + Math.exp(-(((u - 0.76) * 16) ** 2)));
      const y = s.w * pow(Math.cos(a), soft), back = (s.bow ?? 0) * Math.cos(a) ** 2;
      pts.push([s.x - back, y + ridge * Math.cos(a) * 0.5, s.base + (s.top - s.base) * pow(Math.sin(a), soft) + ridge]);
    }
    for (let i = 0; i < m; i++) {
      const a = (i / sides) * Math.PI;
      pts.push([s.x - (s.bow ?? 0) * Math.cos(a) ** 2, s.inW * pow(Math.cos(a), soft), s.base + (s.inTop - s.base) * pow(Math.sin(a), soft)]);
    }
  }
  const row = 2 * m, O = (k, i) => k * row + i, I = (k, i) => k * row + m + i;
  const quad = (a, b, c, d) => faces.push([a, b, c], [a, c, d]);
  for (let k = 0; k + 1 < slices.length; k++) {
    for (let i = 0; i < sides; i++) {
      quad(O(k, i), O(k, i + 1), O(k + 1, i + 1), O(k + 1, i));
      quad(I(k, i), I(k + 1, i), I(k + 1, i + 1), I(k, i + 1));
    }
    quad(O(k, 0), O(k + 1, 0), I(k + 1, 0), I(k, 0));
    quad(O(k, sides), I(k, sides), I(k + 1, sides), O(k + 1, sides));
  }
  const last = slices.length - 1;
  for (let i = 0; i < sides; i++) {
    quad(O(0, i), I(0, i), I(0, i + 1), O(0, i + 1));
    quad(O(last, i), O(last, i + 1), I(last, i + 1), I(last, i));
  }
  return fromTriangles(pts, faces);
}

// Round brilliant, 1 mm across, girdle at z = 0. Built from its corner
// points, so every facet is a true flat plane.
export function brilliant(d) {
  const r = d / 2, v = [];
  const put = (count, turn, rad, z) => {
    for (let i = 0; i < count; i++) {
      const a = ((i + turn) / count) * Math.PI * 2;
      v.push(new THREE.Vector3(Math.cos(a) * rad * r, Math.sin(a) * rad * r, z * r));
    }
  };
  put(8, 0, 0.56, 0.32);      // table
  put(8, 0.5, 0.80, 0.19);    // where star and kite facets meet
  put(16, 0, 1, 0.025);       // girdle, top edge
  put(16, 0, 1, -0.025);      // girdle, bottom edge
  put(8, 0.5, 0.24, -0.70);   // long lower facets
  v.push(new THREE.Vector3(0, 0, -0.86 * r));
  return new ConvexGeometry(v);
}
