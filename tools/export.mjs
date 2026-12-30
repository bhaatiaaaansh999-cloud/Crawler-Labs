// Builds the bracelet without a browser and saves it as a GLB.
//   node tools/export.mjs                      one good bracelet
//   node tools/export.mjs --wrist 190          another size
//   node tools/export.mjs --all                good sizes, extreme sizes and every broken one
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildBracelet } from '../src/bracelet/build.js';
import { FAULTS, breakIt } from '../src/bracelet/faults.js';

// The exporter expects a browser. This is the one piece Node lacks.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((b) => { this.result = b; this.onloadend?.(); }); }
};

const out = path.resolve('build');
fs.mkdirSync(out, { recursive: true });

export async function save(name, params, fault) {
  const root = buildBracelet(params);
  const { chain, ...facts } = root.userData;
  root.userData = {};
  const brief = { name, ...facts, fault: fault ?? null, caughtBy: fault ? FAULTS[fault].caughtBy : null };   // what was ordered
  if (fault) breakIt(root, fault);
  const scene = new THREE.Scene();
  const metres = new THREE.Group();
  metres.name = 'Metres';
  metres.scale.setScalar(fault === 'units' ? 1 : 0.001);            // glTF is always in metres
  metres.add(root);
  scene.add(metres);
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true });
  fs.writeFileSync(path.join(out, `${name}.glb`), Buffer.from(glb));
  fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(brief, null, 1));
  console.log(name, `${brief.links} links`, `${(glb.byteLength / 1e6).toFixed(1)} MB`);
}

const args = process.argv.slice(2);
if (args.includes('--all')) {
  for (const w of [150, 170, 195]) await save(`good_${w}`, { wrist: w });
  const EXTREMES = {
    smallest: { wrist: 140, stone: 3, legReach: 8, legSweep: 0 },
    largest: { wrist: 210, stone: 4.4, legReach: 13, legSweep: 5 },
    small_big_stone: { wrist: 140, stone: 4.4, legReach: 13, legSweep: 5 },
    large_small_stone: { wrist: 210, stone: 3, legReach: 8, legSweep: 5 },
    odd: { wrist: 163.7, stone: 3.55, legReach: 11.2, legSweep: 1.3 },
  };
  for (const [n, params] of Object.entries(EXTREMES)) await save(`good_${n}`, params);
  for (const f of Object.keys(FAULTS)) await save(`bad_${f}`, { wrist: 170 }, f);
} else {
  const params = {};
  for (let i = 0; i < args.length; i += 2) params[args[i].replace(/^--/, '')] = Number(args[i + 1]);
  await save('bracelet', params);
}
