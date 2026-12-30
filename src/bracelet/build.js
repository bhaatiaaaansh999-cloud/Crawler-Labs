// Turns a handful of numbers into a finished bracelet, as a normal
// THREE.Group. Nothing is loaded from a file.
import * as THREE from 'three';
import { withDefaults } from './params.js';
import { layoutChain, unroll } from './layout.js';
import { buildLink, buildHead, buildTail, stoneGeometry } from './link.js';

// Stand a part on hinge A and aim it at hinge B.
function place(node, [ax, ay], [bx, by]) {
  const x = new THREE.Vector3(bx - ax, by - ay, 0).normalize();
  const z = new THREE.Vector3(x.y, -x.x, 0);             // away from the wrist
  const y = new THREE.Vector3().crossVectors(z, x);
  node.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  node.position.set(ax, ay, 0);
}

export function buildBracelet(input = {}, materials = {}) {
  const p = withDefaults(input);
  const chain = layoutChain(p);
  const { count, pitch, hinges } = chain;
  const metal = materials.metal ?? new THREE.MeshStandardMaterial({ name: 'metal', color: 0xe3a27f, metalness: 1, roughness: 0.2 });
  const gem = materials.gem ?? new THREE.MeshStandardMaterial({ name: 'stone', color: 0xc01030, roughness: 0.05 });
  const root = new THREE.Group();
  root.name = 'Centipede';

  const add = (name, part, i) => {
    const node = new THREE.Group();
    node.name = name;
    const body = new THREE.Mesh(part.metal, metal);
    body.name = `${name}_metal`;
    node.add(body);
    part.stones.forEach((s, k) => {
      const m = new THREE.Mesh(stoneGeometry(s.d), typeof gem === 'function' ? gem(s.d) : gem);
      m.name = `${name}_stone_${k}`;
      m.position.set(s.x, s.y, s.z);
      node.add(m);
    });
    place(node, hinges[i], hinges[i + 1]);
    root.add(node);
  };

  add('Head', buildHead(p), 0);
  const link = buildLink(p, pitch);                      // one mould, used for every link
  for (let i = 1; i <= count; i++) add(`Link_${String(i).padStart(2, '0')}`, link, i);
  add('Tail', buildTail(p), count + 1);

  root.userData.chain = chain;
  Object.assign(root.userData, { wrist: p.wrist, ease: p.ease, inside: p.wrist + p.ease, links: count, pitch, stones: count + 4, stone: p.stone });
  return root;
}

// Open the finished chain without building it again. Only the parts move.
export function openChain(root, amount) {
  const { hinges } = root.userData.chain, now = unroll(hinges, amount);
  const c = now.reduce((s, q) => [s[0] + q[0] / now.length, s[1] + q[1] / now.length], [0, 0]);
  root.children.forEach((node, i) => place(node,
    amount ? [now[i][0] - c[0], now[i][1] - c[1]] : hinges[i],
    amount ? [now[i + 1][0] - c[0], now[i + 1][1] - c[1]] : hinges[i + 1]));
}
