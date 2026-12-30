// Makes the modelled pieces small enough for a phone.
//   node tools/shrink.mjs <folder with raw .glb files>
//
// Metal is curved, so it can lose triangles without anyone noticing. Stones
// are flat facets, and the stone shader needs each facet exact, so they are
// left alone. Soft shadow in the corners is worked out once here and stored
// in the vertex colours, so the page gets it for free.
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshBVH } from 'three-mesh-bvh';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplifyPrimitive, quantize, prune, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const STONE = /diamond|ruby|citrine|emerald|tsavorite|sapphire|spinel/i;
const from = process.argv[2], io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
await MeshoptSimplifier.ready;

const triangles = (doc) => doc.getRoot().listNodes().reduce((n, node) =>
  n + (node.getMesh()?.listPrimitives().reduce((k, p) => k + p.getIndices().getCount() / 3, 0) ?? 0), 0);

function shadeCorners(doc, rays = 56) {
  const nodes = doc.getRoot().listNodes().filter((n) => n.getMesh());
  const toGeo = (prim, matrix) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(prim.getAttribute('POSITION').getArray()), 3));
    g.setIndex([...prim.getIndices().getArray()]);
    return g.applyMatrix4(matrix);
  };
  const world = (n) => new THREE.Matrix4().fromArray(n.getWorldMatrix());
  const all = mergeGeometries(nodes.flatMap((n) => n.getMesh().listPrimitives().map((p) => toGeo(p, world(n)))));
  const bvh = new MeshBVH(all);
  all.computeBoundingSphere();
  const reach = all.boundingSphere.radius * 0.35, ray = new THREE.Ray(), done = new Set();
  const dirs = Array.from({ length: rays }, (_, i) => {           // even spread over a half dome, denser at the top
    const u = (i + 0.5) / rays, a = i * 2.39996, r = Math.sqrt(u);
    return new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u));
  });
  for (const n of nodes) for (const prim of n.getMesh().listPrimitives()) {
    if (done.has(prim) || STONE.test(prim.getMaterial()?.getName() ?? '')) continue;
    done.add(prim);
    const m = world(n), nm = new THREE.Matrix3().getNormalMatrix(m);
    const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), out = new Uint8Array(P.getCount() * 4);
    const v = new THREE.Vector3(), k = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i < P.getCount(); i++) {
      v.fromArray(P.getElement(i, [])).applyMatrix4(m);
      k.fromArray(N.getElement(i, [])).applyMatrix3(nm).normalize();
      q.setFromUnitVectors(up, k);
      let open = 0;
      for (const d of dirs) {
        ray.direction.copy(d).applyQuaternion(q);
        ray.origin.copy(v).addScaledVector(k, reach * 0.004);
        const hit = bvh.raycastFirst(ray, THREE.DoubleSide);
        open += hit ? Math.min(1, hit.distance / reach) : 1;
      }
      const c = Math.round(255 * Math.pow(open / rays, 1.25));
      out.set([c, c, c, 255], i * 4);
    }
    prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setNormalized(true).setArray(out).setBuffer(doc.getRoot().listBuffers()[0]));
  }
}

for (const file of fs.readdirSync(from).filter((f) => /^raw_.*\.glb$/.test(f))) {
  const name = file.replace(/^raw_|\.glb$/g, ''), doc = await io.read(path.join(from, file));
  const before = triangles(doc);
  await doc.transform(weld());
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const count = prim.getIndices().getCount() / 3;
    if (STONE.test(prim.getMaterial()?.getName() ?? '') || count < 300) continue;
    simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: 0.12, error: 0.0009, lockBorder: false });
  }
  shadeCorners(doc);
  // Blender wrote millimetres. glTF means metres, so say so once at the top.
  const metres = doc.createNode('Metres').setScale([0.001, 0.001, 0.001]), sceneNode = doc.getRoot().listScenes()[0];
  for (const n of sceneNode.listChildren()) { sceneNode.removeChild(n); metres.addChild(n); }
  sceneNode.addChild(metres);
  await doc.transform(dedup({ keepUniqueNames: true }), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10 }));
  const out = path.join('models', `${name}.glb`);
  await io.write(out, doc);
  fs.writeFileSync(`${out}.json`, JSON.stringify({ glb: fs.readFileSync(out).toString('base64') }));   // for hosts that block .glb
  console.log(name.padEnd(10), `${Math.round(before / 1000)}k to ${Math.round(triangles(doc) / 1000)}k triangles`, `${(fs.statSync(path.join(from, file)).size / 1e6).toFixed(1)} MB to ${(fs.statSync(out).size / 1e6).toFixed(2)} MB`,
    [...new Set(doc.getRoot().listMaterials().map((m) => m.getName()))].join(' '));
}
