// Ways to break a good bracelet on purpose. Each one is a mistake that
// really happens in production. A checker is only worth something if it
// catches these and still lets the good ones through.
import * as THREE from 'three';
import { flip } from './geometry.js';

const part = (root, name) => root.children.find((c) => c.name === name);
const metalOf = (node) => node.children[0];
const ownCopy = (mesh) => { mesh.geometry = mesh.geometry.clone(); return mesh.geometry; };

export const FAULTS = {
  units: { label: 'Wrong units', what: 'Exported in millimetres where the file format expects metres, so the piece is 1,000 times too big.', caughtBy: 'size', apply() {} },
  hole: { label: 'Hole in the mesh', what: 'A patch of faces is missing on the skin side of one link. From the front it looks perfect.', caughtBy: 'closed',
    apply(root) { 
      const g = ownCopy(metalOf(part(root, 'Link_08'))), p = g.attributes.position, ix = g.index.array, kept = [];
      for (let i = 0; i < ix.length; i += 3) {
        const tri = [ix[i], ix[i + 1], ix[i + 2]], mid = (get) => tri.reduce((t, k) => t + p[get](k) / 3, 0);
        const inPatch = mid('getZ') < -0.96 && mid('getX') > 1.8 && mid('getX') < 3.9 && Math.abs(mid('getY')) < 3.4;
        if (!inPatch) kept.push(...tri);
      }
      g.setIndex(kept);
    } },
  inside_out: { label: 'Inside out', what: 'One link has its faces pointing inwards. Many viewers hide this.', caughtBy: 'normals',
    apply(root) { flip(ownCopy(metalOf(part(root, 'Link_12')))); } },
  collision: { label: 'Links collide', what: 'One link is turned on its hinge until it runs into its neighbour.', caughtBy: 'clearance',
    apply(root) { part(root, 'Link_10').rotateY(THREE.MathUtils.degToRad(24)); } },
  pivot: { label: 'Off its hinge', what: 'One link has slid 1.2 mm off its pin. The chain is not joined any more.', caughtBy: 'hinges',
    apply(root) { part(root, 'Link_15').translateX(1.2); } },
  lost_stone: { label: 'Stone missing', what: 'One setting is empty.', caughtBy: 'stones',
    apply(root) { const n = part(root, 'Link_05'); n.remove(n.children[1]); } },
  loose_stone: { label: 'Loose stone', what: 'One stone was cut 12% too small, so it rattles in its setting.', caughtBy: 'stones',
    apply(root) { part(root, 'Link_18').children[1].scale.setScalar(0.88); } },
  thin: { label: 'Too thin to cast', what: 'The legs of every link are thinned to wire. They would break in the mould or on the wrist.', caughtBy: 'thickness',
    apply(root) {
      const g = ownCopy(metalOf(part(root, 'Link_01'))), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i)) > 6.4) p.setZ(i, 0.6 + (p.getZ(i) - 0.6) * 0.12);
      g.computeVertexNormals();
      for (const n of root.children) if (n.name.startsWith('Link_')) metalOf(n).geometry = g;
    } },
};

export function breakIt(root, name) {
  FAULTS[name].apply(root);
  return root;
}
