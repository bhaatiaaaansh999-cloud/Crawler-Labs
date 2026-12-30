// The light. Jewellery is mostly reflection, so the room matters more than
// the lamps. This builds a dark room with a few bright panels, films it from
// the middle, and gives that picture to the metal and the stones.
import * as THREE from 'three';

const PANELS = [
  // [width, height, brightness, direction, colour]
  [8, 3, 12, [0.15, 1, 0.3], 0xfff6ea],
  [2.4, 8, 8, [-1, 0.25, 0.35], 0xfff0e0],
  [1.8, 8, 10, [1, 0.3, 0.15], 0xeef4ff],
  [6, 1.2, 5, [0.1, 0.15, -1], 0xffe6cf],
  [5, 1.6, 5, [-0.3, 0.42, 1], 0xffffff],
  [2, 5, 3.2, [0.62, 0.05, 1], 0xfff2e6],
  [6, 6, 1.8, [0.1, -1, 0.2], 0xffd9c4],
];

export function makeStudio(renderer, wall = 0x352624) {
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), new THREE.MeshBasicMaterial({ color: wall, side: THREE.BackSide })));
  for (const [w, h, power, dir, colour] of PANELS) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(...dir).normalize().multiplyScalar(6);
    m.lookAt(0, 0, 0);
    room.add(m);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const soft = pmrem.fromScene(room, 0, 0.1, 50).texture;
  const target = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const old = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  new THREE.CubeCamera(0.1, 50, target).update(renderer, room);
  renderer.toneMapping = old;
  pmrem.dispose();
  return { soft, sharp: target.texture };
}
