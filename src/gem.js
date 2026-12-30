// The stone shader.
//
// Glass-like materials in three.js bend the background once and stop. A cut
// stone sparkles because light goes in, bounces off the back facets several
// times, and only then comes out. A cut stone is convex, so it can be
// described by its facets alone: one flat plane each. The shader follows a
// ray from plane to plane. No textures, no extra geometry.
import * as THREE from 'three';

// Collect the flat faces of a stone as (normal, distance).
export function facetsOf(geometry, limit = 96) {
  const p = geometry.attributes.position, ix = geometry.index;
  const n = ix ? ix.count : p.count, planes = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  geometry.computeBoundingSphere();
  const { center, radius } = geometry.boundingSphere;
  const at = (v, i) => v.fromBufferAttribute(p, ix ? ix.getX(i) : i);
  for (let i = 0; i < n; i += 3) {
    at(a, i); at(b, i + 1); at(c, i + 2);
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    const area = normal.length() / radius ** 2;
    if (area < 1e-5) continue;
    normal.normalize();
    if (normal.dot(a.clone().sub(center)) < 0) normal.negate();
    const d = normal.dot(a), same = planes.find((q) => q.normal.dot(normal) > 0.9994 && Math.abs(q.d - d) < radius * 0.02);
    if (same) same.area += area; else planes.push({ normal, d, area });
  }
  planes.sort((x, y) => y.area - x.area);
  return planes.slice(0, limit).map((q) => new THREE.Vector4(q.normal.x, q.normal.y, q.normal.z, q.d));
}

const vertexShader = /* glsl */`
  varying vec3 vObj; varying vec3 vEye;
  #include <common>
  void main() {
    vec4 local = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      mat4 m = modelMatrix * instanceMatrix;
    #else
      mat4 m = modelMatrix;
    #endif
    vObj = position;
    vEye = (inverse(m) * vec4(cameraPosition, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * m * local;
  }`;

const fragmentShader = /* glsl */`
  uniform vec4 facets[FACETS];
  uniform samplerCube room; uniform mat3 toWorld;
  uniform vec3 tint; uniform float ior, fire, size, glow;
  varying vec3 vObj; varying vec3 vEye;

  vec3 look(vec3 d) { return min(textureLod(room, normalize(toWorld * d), 0.0).rgb, vec3(9.0)); }

  float fresnel(float c, float n) {
    float r = (n - 1.0) / (n + 1.0); r *= r;
    return r + (1.0 - r) * pow(1.0 - clamp(c, 0.0, 1.0), 5.0);
  }

  void main() {
    vec3 n = normalize(cross(dFdx(vObj), dFdy(vObj)));
    vec3 ray = normalize(vObj - vEye);
    if (dot(n, ray) > 0.0) n = -n;

    float f = fresnel(-dot(ray, n), ior);
    vec3 colour = look(reflect(ray, n)) * f;

    vec3 p = vObj, d = refract(ray, n, 1.0 / ior), left = vec3(1.0 - f);
    for (int bounce = 0; bounce < BOUNCES; bounce++) {
      float t = 1e9; vec3 wall = n;
      for (int i = 0; i < FACETS; i++) {              // nearest facet ahead
        float along = dot(facets[i].xyz, d);
        if (along > 1e-4) {
          float hit = (facets[i].w - dot(facets[i].xyz, p)) / along;
          if (hit < t) { t = hit; wall = facets[i].xyz; }
        }
      }
      t = max(t, 0.0);
      p += d * t;
      left *= pow(tint, vec3(t / size));              // colour builds up with distance
      vec3 g = refract(d, -wall, ior);
      if (dot(g, g) > 0.0) {
        float back = fresnel(dot(d, wall), ior);
        vec3 r = refract(d, -wall, ior - fire), b = refract(d, -wall, ior + fire);
        vec3 seen = vec3(look(dot(r, r) > 0.0 ? r : g).r, look(g).g, look(dot(b, b) > 0.0 ? b : g).b);
        colour += left * seen * (1.0 - back);
        left *= back;
      }
      d = reflect(d, wall);
    }
    colour += left * tint * glow;                     // light still trapped inside
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export const STONES = {
  ruby: { tint: [0.95, 0.06, 0.12], ior: 1.77, fire: 0.012 },
  emerald: { tint: [0.13, 0.86, 0.40], ior: 1.58, fire: 0.01 },
  sapphire: { tint: [0.12, 0.30, 0.95], ior: 1.77, fire: 0.012 },
  citrine: { tint: [0.95, 0.56, 0.09], ior: 1.55, fire: 0.01 },
  orange: { tint: [0.97, 0.30, 0.05], ior: 1.77, fire: 0.012 },
  diamond: { tint: [0.97, 0.98, 1.0], ior: 2.42, fire: 0.035 },
  spinel: { tint: [0.10, 0.10, 0.12], ior: 1.72, fire: 0.005 },
};

export function gemMaterial(geometry, stone, room, bounces = 5) {
  const facets = facetsOf(geometry), s = STONES[stone];
  const m = new THREE.ShaderMaterial({
    vertexShader, fragmentShader,
    defines: { FACETS: facets.length, BOUNCES: bounces },
    uniforms: {
      facets: { value: facets }, room: { value: room }, toWorld: { value: new THREE.Matrix3() },
      tint: { value: new THREE.Vector3(...s.tint) }, ior: { value: s.ior }, fire: { value: s.fire },
      size: { value: geometry.boundingSphere.radius }, glow: { value: 0.55 },
    },
  });
  m.name = stone;
  return m;
}

export function setStone(material, stone) {
  const s = STONES[stone], u = material.uniforms;
  u.tint.value.set(...s.tint); u.ior.value = s.ior; u.fire.value = s.fire;
}

// The shader works in the stone's own space, so before each draw it needs to
// know which way that stone is turned.
export function followRotation(mesh) {
  mesh.onBeforeRender = () => {
    const m = mesh.material;
    m.uniforms.toWorld.value.setFromMatrix4(mesh.matrixWorld);
    m.uniformsNeedUpdate = true;
  };
}
