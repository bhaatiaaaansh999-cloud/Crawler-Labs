import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeStudio } from './studio.js';
import { gemMaterial, followRotation, setStone } from './gem.js';
import { buildBracelet, openChain } from './bracelet/build.js';
import { FAULTS, breakIt } from './bracelet/faults.js';
import { DEFAULTS } from './bracelet/params.js';
import { stoneGeometry } from './bracelet/link.js';
import { PIECES, METALS, metalMaterial, dress } from './pieces.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const phone = matchMedia('(max-width:760px)').matches;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const BOUNCES = phone ? 4 : 6;

// ------------------------------------------------------------------ scene
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.75 : 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.95;
stage.prepend(renderer.domElement);
const studio = makeStudio(renderer);
const scene = new THREE.Scene();
scene.environment = studio.soft;
const camera = new THREE.PerspectiveCamera(28, 1, 1, 4000);
const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, enablePan: false, autoRotate: !calm, autoRotateSpeed: 0.7 });
renderer.domElement.style.touchAction = 'pan-y';       // one finger up and down still scrolls the page
controls.addEventListener('start', () => { controls.autoRotate = false; flight = null; });

const holder = new THREE.Group();                         // whatever is on show
scene.add(holder);
let flight = null, awake = 2;
const wake = () => { awake = 3; };
controls.addEventListener('change', wake);

function resize() {
  const { clientWidth: width, clientHeight: height } = renderer.domElement;
  if (!width) return;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  // Leave room for the panel: beside the piece on a wide screen, none on a phone.
  const side = width > 760 ? 0.5 * (panel.offsetWidth + 24) : 0;
  camera.setViewOffset(width, height, side, 0, width, height);
  wake();
}
const panel = $('panel');
const watchSize = new ResizeObserver(resize);

renderer.setAnimationLoop(() => {
  if (flight) {
    flight.t = Math.min(1, flight.t + 0.028);
    const k = 1 - (1 - flight.t) ** 3;
    camera.position.lerpVectors(flight.from, flight.to, k);
    controls.target.lerpVectors(flight.fromT, flight.toT, k);
    if (flight.t === 1) flight = null;
    wake();
  }
  controls.update();
  if (awake > 0) { awake--; renderer.render(scene, camera); }
});

function flyTo(target, dir, distance, jump = false) {
  const to = target.clone().addScaledVector(dir.clone().normalize(), distance);
  if (jump || calm) { camera.position.copy(to); controls.target.copy(target); flight = null; } else {
    flight = { t: 0, from: camera.position.clone(), to, fromT: controls.target.clone(), toT: target.clone() };
  }
  wake();
}

// Distance at which something of this size fills the free part of the stage.
function fit(radius, fill = 1) {
  const width = renderer.domElement.clientWidth;
  const free = width > 760 ? (width - panel.offsetWidth - 24) / width : 1;
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  return (radius / fill) / (half * Math.min(1, camera.aspect * free));
}

// ------------------------------------------------------------------ state
const state = {
  mode: 'code', wrist: DEFAULTS.wrist, stone: DEFAULTS.stone, legReach: DEFAULTS.legReach, legSweep: DEFAULTS.legSweep,
  metal: 'rose', gem: 'ruby', open: 0, fault: null, piece: 'spider', pMetal: 'own', pGem: 'own', apart: 0, wire: false,
};
const metal = metalMaterial('rose');
let bracelet = null, piece = null, report = {}, loads = {};

// ------------------------------------------------------- the coded bracelet
const gemCache = new Map();
const gemFor = (d) => {
  const g = stoneGeometry(d);
  if (!gemCache.has(g)) gemCache.set(g, gemMaterial(g, state.gem, studio.sharp, BOUNCES));
  return gemCache.get(g);
};

function drop(root) {
  const keep = new Set(gemCache.keys());
  root?.traverse((o) => { if (o.isMesh && !keep.has(o.geometry)) o.geometry.dispose(); });
}

function rebuild() {
  const t0 = performance.now();
  drop(bracelet);
  const { wrist, stone, legReach, legSweep } = state;
  const input = state.mode === 'break' ? {} : { wrist, stone, legReach, legSweep };
  bracelet = buildBracelet(input, { metal, gem: gemFor });
  const ms = performance.now() - t0;
  bracelet.traverse((o) => { if (o.isMesh && o.material.isShaderMaterial) followRotation(o); });
  if (state.mode === 'break') { if (state.fault) breakIt(bracelet, state.fault); } else unfold();
  bracelet.rotation.x = -Math.PI / 2;
  holder.clear();
  holder.add(bracelet);
  const u = bracelet.userData;
  $('links').textContent = u.links;
  $('pitch').textContent = `${u.pitch.toFixed(2)} mm`;
  $('gems').textContent = u.stones;
  $('time').textContent = `${Math.max(1, Math.round(ms))} ms`;
  $('wristNow').textContent = `${(state.wrist / 10).toFixed(1)} cm`;
  drawPlan(u.chain);
  wake();
}

// Opened flat, the bracelet also turns round so its good side faces you.
function unfold() {
  openChain(bracelet, state.open);
  bracelet.rotation.z = Math.PI * state.open;
}

const frontView = new THREE.Vector3(0.14, 0.42, 1);
const wholeBracelet = (jump) => {
  const r = 33 + (state.wrist - 170) * 0.17 + state.open * 74;
  flyTo(new THREE.Vector3(0, 0, 0), state.open > 0.5 ? new THREE.Vector3(0, -0.02, 1).lerp(frontView, 1 - state.open) : frontView, fit(r + 8), jump);
};

// The top view under the stage: the real solver output, drawn as lines.
function drawPlan(chain) {
  const svg = $('plan'), { hinges, skin } = chain;
  const pts = hinges.map(([x, y]) => [x.toFixed(2), (-y).toFixed(2)]);
  const line = (a, b, c) => `<line class="${c}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`;
  svg.innerHTML = `<ellipse rx="${skin.a}" ry="${skin.b}"/>`
    + pts.slice(0, -1).map((p, i) => line(p, pts[i + 1], i === 0 ? 'head' : i === pts.length - 2 ? 'tail' : 'link')).join('')
    + pts.slice(1, -1).map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r=".9"/>`).join('')
    + `<text x="0" y="-3">${chain.count} links</text><text x="0" y="5" class="sub">${chain.pitch.toFixed(2)} mm each</text>`;
}

// ------------------------------------------------------------- break it
const PARTS = { hole: 'Link_08', inside_out: 'Link_12', collision: 'Link_10', pivot: 'Link_15', lost_stone: 'Link_05', loose_stone: 'Link_18', thin: 'Link_01' };
const CHECKS = {
  size: 'Fits the wrist', closed: 'No holes', normals: 'Faces point out', hinges: 'Rings sit on pins',
  clearance: 'Links do not touch', stones: 'Stones are held', thickness: 'Thick enough to cast',
};

function showReport() {
  const r = report[state.fault ? `bad_${state.fault}` : 'good_170'];
  $('faultText').textContent = state.fault ? FAULTS[state.fault].what : 'A 17 cm bracelet straight from the generator. Pick a mistake to see which check catches it.';
  const order = Object.entries(CHECKS).sort(([a], [b]) => (r?.[a]?.ok ?? true) - (r?.[b]?.ok ?? true));   // failures first
  $('results').replaceChildren(...order.map(([key, label]) => {
    const li = document.createElement('li'), ok = r?.[key]?.ok;
    li.className = ok ? 'ok' : 'bad';
    const b = document.createElement('b'), s = document.createElement('span'), e = document.createElement('em');
    b.textContent = label; s.textContent = r?.[key]?.note ?? 'No result loaded.'; e.textContent = ok ? 'Pass' : 'Fail';
    li.append(b, e);
    if (!ok) li.append(s);
    return li;
  }));
}

function lookAtFault() {
  const name = PARTS[state.fault];
  if (!name) return wholeBracelet();
  holder.updateMatrixWorld(true);
  const node = bracelet.children.find((c) => c.name === name);
  const at = new THREE.Vector3(state.fault === 'thin' ? 5 : 4, 0, 1).applyMatrix4(node.matrixWorld);
  const out = new THREE.Vector3(0, 0, 1).transformDirection(node.matrixWorld);
  const inside = state.fault === 'hole';
  const dir = out.multiplyScalar(inside ? -1 : 1).add(new THREE.Vector3(0, inside ? 1.5 : 0.75, 0));
  controls.autoRotate = false;
  flyTo(at, dir, fit(19));
}

// ----------------------------------------------------------- collection
const loader = new GLTFLoader();
// Some hosts refuse to serve .glb files. The same file as text always works.
async function fetchPiece(id) {
  try { return await loader.loadAsync(`models/${id}.glb`); } catch {
    const { glb } = await (await fetch(`models/${id}.glb.json`)).json();
    return loader.parseAsync(Uint8Array.from(atob(glb), (c) => c.charCodeAt(0)).buffer, '');
  }
}
const load = (id) => (loads[id] ??= fetchPiece(id).then(({ scene: root }) => {
  root.scale.setScalar(1000);
  root.updateMatrixWorld(true);
  dress(root, studio.sharp, BOUNCES);
  const box = new THREE.Box3().setFromObject(root), mid = box.getCenter(new THREE.Vector3());
  root.position.sub(mid);
  root.updateMatrixWorld(true);
  let triangles = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
    o.userData.home = o.position.clone();
    const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
    o.userData.away = c;                                   // which way it leaves when pulled apart
  });
  return { root, radius: box.getBoundingSphere(new THREE.Sphere()).radius, triangles };
}));

async function showPiece(id) {
  state.piece = id;
  const info = PIECES.find((p) => p.id === id);
  $('note').textContent = `Loading the ${info.name.toLowerCase()}`;
  $('note').hidden = false;
  let got;
  try { got = await load(id); } catch { delete loads[id]; $('note').textContent = 'This piece did not load. Tap its name to try again.'; return; }
  if (state.piece !== id || state.mode !== 'collection') return;
  $('note').hidden = true;
  piece = got;
  holder.clear();
  holder.add(piece.root);
  $('tris').textContent = Math.round(piece.triangles).toLocaleString('en');
  paintPiece(); pullApart();
  const aim = new THREE.Vector3(...(info.focus ?? [0, 0, 0])).multiplyScalar(piece.radius);
  flyTo(aim, new THREE.Vector3(...info.view), fit(piece.radius * 0.92) / (info.zoom ?? 1));
}

function paintPiece() {
  piece?.root.traverse((o) => {
    if (o.userData.metal) {
      const key = state.pMetal === 'own' ? o.userData.metal : state.pMetal;
      o.material.color.setHex(METALS[key].color);
      o.material.wireframe = state.wire;
    }
    if (o.userData.stone) setStone(o.material, state.pGem === 'own' ? o.userData.stone : state.pGem);
  });
  wake();
}

function pullApart() {
  const inv = new THREE.Matrix3(), v = new THREE.Vector3();
  piece?.root.traverse((o) => {
    if (!o.userData.home) return;
    v.copy(o.userData.away).multiplyScalar(state.apart * 1.1);
    inv.setFromMatrix4(o.parent.matrixWorld).invert();
    o.position.copy(o.userData.home).add(v.applyMatrix3(inv));
  });
  wake();
}

// ------------------------------------------------------------- controls
const radios = (box, name, items, pick) => {
  $(box).innerHTML = items.map(([value, label, colour], i) =>
    `<label${colour ? ` class="dot" title="${label}"` : ''}><input type="radio" name="${name}" id="${name}-${value}" value="${value}"${i ? '' : ' checked'}><span${colour ? ` style="--c:${colour}"` : ''}>${label}</span></label>`).join('');
  $(box).addEventListener('change', (e) => pick(e.target.value));
};
const hex = (k) => `#${METALS[k].color.toString(16).padStart(6, '0')}`;
const GEMS = [['ruby', 'Ruby', '#c4122f'], ['emerald', 'Emerald', '#12894a'], ['sapphire', 'Sapphire', '#1b43c4'], ['citrine', 'Citrine', '#e79a1c'], ['diamond', 'Diamond', '#e9edf2']];

radios('metals', 'metal', ['rose', 'yellow', 'white', 'black'].map((k) => [k, METALS[k].name, hex(k)]), (v) => {
  state.metal = v; metal.color.setHex(METALS[v].color); metal.roughness = v === 'black' ? 0.26 : 0.15; wake();
});
radios('stones', 'gem', GEMS, (v) => { state.gem = v; gemCache.forEach((m) => setStone(m, v)); wake(); });
radios('pMetals', 'pmetal', [['own', 'Original'], ...['yellow', 'rose', 'white', 'black'].map((k) => [k, METALS[k].name, hex(k)])], (v) => { state.pMetal = v; paintPiece(); });
radios('pStones', 'pgem', [['own', 'Original'], ...GEMS], (v) => { state.pGem = v; paintPiece(); });
radios('pieces', 'piece', PIECES.map((p) => [p.id, p.name]), showPiece);
radios('faults', 'fault', [['none', 'Nothing wrong'], ...Object.entries(FAULTS).map(([k, f]) => [k, f.label])], (v) => {
  state.fault = v === 'none' ? null : v; rebuild(); showReport(); lookAtFault();
});

let queued = false;
for (const id of ['wrist', 'stone', 'legReach', 'legSweep']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => {
    state[id] = Number(e.target.value);
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; rebuild(); });
  });
}
$('wrist').addEventListener('change', () => wholeBracelet());
$('open').addEventListener('input', (e) => { state.open = Number(e.target.value); controls.autoRotate = false; unfold(); wholeBracelet(true); });
$('apart').addEventListener('input', (e) => { state.apart = Number(e.target.value); pullApart(); });
$('wire').addEventListener('change', (e) => { state.wire = e.target.checked; paintPiece(); });

const MODES = ['code', 'break', 'collection'];
function setMode(mode, jump) {
  state.mode = mode;
  for (const m of MODES) { $(`p-${m}`).hidden = m !== mode; $(`m-${m}`).checked = m === mode; }
  $('intro').hidden = mode !== 'code';
  $('note').hidden = true;
  controls.autoRotate = !calm;
  if (mode === 'collection') showPiece(state.piece);
  else {
    if (mode === 'break') showReport();
    rebuild();
    if (mode === 'break' && state.fault) lookAtFault(); else wholeBracelet(jump);
  }
}
$('modes').addEventListener('change', (e) => setMode(e.target.value));

// ---------------------------------------------------------------- start
watchSize.observe(stage);
resize();
setMode('code', true);
$('note').hidden = true;
fetch('models/report.json').then((r) => r.json()).then((r) => { report = r; showReport(); fillTable(); }).catch(() => {});

function fillTable() {
  document.querySelectorAll('[data-check]').forEach((el) => { el.textContent = report.good_170?.[el.dataset.check]?.note ?? ''; });
}
