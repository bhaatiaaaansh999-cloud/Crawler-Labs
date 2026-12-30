// The modelled collection, and what its materials look like on the web.
import * as THREE from 'three';
import { gemMaterial, followRotation, STONES } from './gem.js';

export const PIECES = [
  { id: 'spider', name: 'Spider ring', view: [0.5, 0.75, 1] },
  { id: 'ant', name: 'Ant ring', view: [0.7, 0.5, 1] },
  { id: 'beetle', name: 'Beetle pendant', view: [0.15, 0.2, 1], focus: [0, -0.62, 0], zoom: 2.1 },
  { id: 'mantis', name: 'Mantis bangle', view: [0.35, 0.45, 1] },
  { id: 'centipede', name: 'Centipede bracelet', view: [0.2, 0.6, 1] },
  { id: 'dragonfly', name: 'Dragonfly brooch', view: [0.1, 0.35, 1] },
];

export const METALS = {
  yellow: { name: 'Yellow gold', color: 0xf5c56a },
  rose: { name: 'Rose gold', color: 0xf3b89a },
  white: { name: 'White gold', color: 0xe9e4da },
  black: { name: 'Black rhodium', color: 0x3a3a42 },
};

const ENAMEL = { 1: 0x0aa898, 2: 0x0784b0, 3: 0x0a50c8, 4: 0x1c2cc0, 5: 0x4a18a8 };
const METAL_OF = [[/Yellow/, 'yellow'], [/Rose/, 'rose'], [/White/, 'white'], [/Rhodium/, 'black']];
const STONE_OF = [[/Diamond/, 'diamond'], [/Fire_Sapphire/, 'ruby'], [/Ruby/, 'ruby'], [/Citrine/, 'citrine'], [/Emerald|Tsavorite/, 'emerald'], [/Sapphire/, 'sapphire'], [/Spinel/, 'spinel']];

export const metalMaterial = (key, shaded = false) => new THREE.MeshPhysicalMaterial({
  name: key, color: METALS[key].color, metalness: 1, roughness: key === 'black' ? 0.26 : 0.15, vertexColors: shaded,
});

// Swap the plain exported materials for real metal, stone and enamel.
export function dress(root, room, bounces) {
  const metals = new Map(), stones = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const from = o.material.name ?? '';
    const stone = STONE_OF.find(([re]) => re.test(from))?.[1];
    if (stone && STONES[stone]) {
      const cache = (o.geometry.userData.cut ??= {});
      o.material = cache[stone] ??= gemMaterial(o.geometry, stone, room, bounces);
      o.userData.stone = stone;
      followRotation(o);
      stones.push(o);
    } else if (/Enamel/.test(from)) {
      o.material = new THREE.MeshPhysicalMaterial({ color: ENAMEL[from.match(/\d/)?.[0]] ?? ENAMEL[2], roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.82, side: THREE.DoubleSide });
    } else {
      const key = METAL_OF.find(([re]) => re.test(from))?.[1] ?? 'yellow';
      if (!metals.has(key)) metals.set(key, metalMaterial(key, true));
      o.material = metals.get(key);
      o.userData.metal = key;
    }
  });
  return root;
}
