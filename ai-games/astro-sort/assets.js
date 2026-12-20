import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const cache = new Map();
function shared(key, build) {
  if (!cache.has(key)) cache.set(key, build());
  return cache.get(key);
}

const finish = { roughness: .4, clearcoat: 1, clearcoatRoughness: .15 };
const clay = new THREE.MeshPhysicalMaterial({ ...finish, roughness: .35, vertexColors: true });
const tilt = THREE.MathUtils.degToRad(25);

// Boulder, the confirmed cube look: rounded meteor rock, slightly oversized so neighbours overlap with no seams.
const BOULDER = { size: 1.08, radius: .19, segments: 5, seed: 741, scale: 1.6,
  params: { roughness: .48, clearcoat: .85, clearcoatRoughness: .2 },
  bowls: [[310, 212, 76], [153, 150, 43], [183, 352, 50], [381, 366, 27]],
  scatter: [[10, 8, 17], [110, 1, 4]], depth: .64, lip: .105 };

export function blockGeometry() {
  const { size, radius, segments } = BOULDER;
  return shared('cube', () => new RoundedBoxGeometry(size, size, size, segments, radius));
}

export function blockMaterial() {
  return shared('block', () => {
    const maps = meteorTextures(BOULDER);
    return new THREE.MeshPhysicalMaterial({
      ...BOULDER.params, ...maps,
      normalScale: new THREE.Vector2(BOULDER.scale, BOULDER.scale),
      clearcoatNormalMap: maps.normalMap,
      clearcoatNormalScale: new THREE.Vector2(.75, .75),
    });
  });
}

function meteorTextures(look) {
  const size = 512, count = size * size;
  let seed = look.seed;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  // Heights in texel units preserve slopes across pit sizes without 8-bit banding.
  const height = new Float32Array(count), shade = new Float32Array(count);
  const metal = look.flecks ? new Uint8Array(count) : null;
  const smooth = THREE.MathUtils.smoothstep;
  const pits = [...(look.bowls || [])];
  for (const [amount, min, max] of look.scatter) {
    const target = pits.length + amount;
    const spacing = look.cracks ? .52 : metal ? .71 : 1.04;
    for (let n = 0; n < amount * 10 && pits.length < target; n++) {
      const r = min + rand() * (max - min), inset = 55 + 1.32 * r;
      const x = inset + rand() * (size - 2 * inset), y = inset + rand() * (size - 2 * inset);
      let free = true;
      for (const p of pits) {
        if ((x-p[0])**2 + (y-p[1])**2 < (spacing * (r+p[2]))**2) {
          free = false;
          break;
        }
      }
      if (free) pits.push([x, y, r]);
    }
  }

  for (const [cx, cy, r] of pits) {
    const extent = 1.32 * r, skew = (rand() - .5) * .32;
    const stretch = 1 + rand() * (metal ? .46 : .16);
    for (let y = Math.floor(cy-extent); y <= cy+extent; y++) {
      const dy = (y-cy) / r;
      for (let x = Math.floor(cx-extent); x <= cx+extent; x++) {
        const k = y * size + x, dx = (x-cx) / r + skew * dy;
        const d = Math.sqrt(dx*dx + (dy*stretch)**2);
        if (d >= 1.28) continue;
        const bowl = 1 - smooth(d*d, 0, 1);
        const rim = 1 - smooth(Math.abs(d-1), 0, .23);
        // Later impacts flatten older rims inside their bowls.
        height[k] = height[k] * (1 - .72*bowl) + r * (look.lip*rim - look.depth*bowl);
        shade[k] = shade[k] * (1-bowl) + 15*rim - (metal ? 43 : 94)*bowl;
      }
    }
  }

  if (look.cracks) {
    function fracture(ax, ay, bx, by, width, branch = false) {
      const dx = bx-ax, dy = by-ay;
      if (dx*dx + dy*dy > 16) {
        const bend = (rand() - .5) * .42;
        const mx = (ax+bx)/2 - dy*bend, my = (ay+by)/2 + dx*bend;
        fracture(ax, ay, mx, my, width);
        fracture(mx, my, bx, by, width);
        if (branch) fracture(mx, my, mx - .24*dy, my + .24*dx, 1.1);
        return;
      }
      for (let j = 0; j < 5; j++) {
        const x = ax + j*dx/5, y = ay + j*dy/5;
        for (let v = Math.floor(y)-2; v <= y+2; v++) {
          for (let u = Math.floor(x)-2; u <= x+2; u++) {
            const f = 1 - smooth((u-x)**2 + (v-y)**2, 0, width*width);
            const k = v*size + u;
            cuts[k] = Math.max(cuts[k], f);
          }
        }
      }
    }
    const cuts = new Float32Array(count);
    for (const [a,b] of [[0,1],[0,5],[1,2],[3,2],[4,5]]) {
      const [x,y] = pits[a], [u,v] = pits[b];
      fracture(x,y,u,v,1.9,true);
    }
    for (let k = 0; k < count; k++) {
      height[k] -= 2.5*cuts[k];
      shade[k] -= 98*cuts[k];
    }
  }

  if (metal) {
    for (let n = 0; n < look.flecks; n++) {
      const cx = 64+384*rand(), cy = 64+384*rand(), r = 1+5*rand()**3;
      const slope = rand()-.5, tone = 70+85*rand();
      for (let y = Math.floor(cy-r); y <= cy+r; y++) {
        for (let x = Math.floor(cx-r); x <= cx+r; x++) {
          const d = Math.abs(x-cx+slope*(y-cy)) + 1.35*Math.abs(y-cy);
          if (d > r) continue;
          const k = y*size+x;
          metal[k] = 255;
          shade[k] -= tone;
          height[k] += .5*(r-d);
        }
      }
    }
  }

  const color = new ImageData(size, size), normal = new ImageData(size, size);
  const mask = metal && new ImageData(size, size);
  const noise = new Float32Array(count);
  for (let k = 0; k < count; k++) noise[k] = rand()-.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = y*size+x, i = 4*k;
      const fade = smooth(Math.min(x,y,511-x,511-y), 51, 80);
      const grain = noise[k] + .55*noise[(y>>2)*size+(x>>2)];
      height[k] = fade*(height[k] + .38*grain);
      color.data[i] = color.data[i+1] = color.data[i+2] = 249 + fade*(shade[k]+26*grain-7);
      color.data[i+3] = 255;
      if (mask) {
        mask.data[i+2] = metal[k];
        mask.data[i+3] = 255;
      }
    }
  }
  // Sobel gradients. Canvas rows increase downwards, opposite texture V.
  const h = height, out = normal.data;
  for (let k = 0; k < count; k++) {
    let nx = 0, ny = 0;
    if (k > size && k < count-size-1) {
      const a = k-size, b = k+size;
      nx = (h[a-1]+2*h[k-1]+h[b-1] - h[a+1]-2*h[k+1]-h[b+1])/8;
      ny = (h[b-1]+2*h[b]+h[b+1] - h[a-1]-2*h[a]-h[a+1])/8;
    }
    const s = 127.5 / Math.sqrt(1+nx*nx+ny*ny), i = k*4;
    out[i] = 127.5+nx*s;
    out[i+1] = 127.5+ny*s;
    out[i+2] = 127.5+s;
    out[i+3] = 255;
  }
  function texture(data, space = THREE.NoColorSpace) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d').putImageData(data, 0, 0);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = space;
    return map;
  }
  const maps = { map: texture(color, THREE.SRGBColorSpace), normalMap: texture(normal) };
  if (mask) maps.metalnessMap = texture(mask);
  return maps;
}

export function debrisGeometry() {
  return shared('crumb', () => new THREE.IcosahedronGeometry(.13, 1));
}

// Bake transforms and linear RGB into indexed parts before merging.
function modelParts() {
  const parts = [];
  function add(geometry, tint) {
    const color = new THREE.Color(tint);
    const rgb = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    parts.push(geometry);
  }
  function ball(tint, x, y, z, rx, ry, rz, angle = 0, width = 8, height = 6) {
    add(new THREE.SphereGeometry(1, width, height)
      .scale(rx, ry, rz).rotateZ(angle).translate(x, y, z), tint);
  }
  return { add, ball, merge: () => mergeGeometries(parts, false) };
}

function lathe(profile, segments) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

// Indexed rounded box with continuous normals across the six face seams.
function softBox(w, h, d, r) {
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3);
  const { position, normal } = g.attributes;
  const core = new THREE.Vector3(w / 2 - r, h / 2 - r, d / 2 - r);
  const min = core.clone().negate();
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    q.copy(p).clamp(min, core);
    p.sub(q).normalize();
    normal.setXYZ(i, p.x, p.y, p.z);
    q.addScaledVector(p, r);
    position.setXYZ(i, q.x, q.y, q.z);
  }
  return g;
}

const uTime = { value: 0 };
export function tickAstronauts(seconds) {
  uTime.value = seconds;
}

// Crew get their own copy of the clay with a soft light rim, so they pop off cubes of their own colour.
const crew = clay.clone();
crew.defines = { RIM: 1 };
const carrying = clay.clone();
carrying.defines = { CARRYING: 1, RIM: 1 };

// Undo the sleeve splay, then turn inward. Use the palm offset from the shoulder.
const inward = .83 + THREE.MathUtils.degToRad(15);
const lift = THREE.MathUtils.degToRad(-70);
const reach = .078 * Math.sin(inward) + .072 * Math.cos(inward);
export const HOLD_POINT = new THREE.Vector3(0,
  -.039 - reach * Math.cos(lift) - .003 * Math.sin(lift),
  -reach * Math.sin(lift) + .003 * Math.cos(lift));

export function setAstronautCarrying(group, on) {
  group.children[0].material = on ? carrying : crew;
}

crew.onBeforeCompile = carrying.onBeforeCompile = clay.onBeforeCompile = shader => {
  shader.uniforms.uTime = uTime;
  shader.vertexShader = `
    uniform float uTime;
    attribute float limb;
    attribute vec3 pivot;
  ` + shader.vertexShader.replace('#include <beginnormal_vertex>', `
    #include <beginnormal_vertex>
    float phase = modelMatrix[3].x * 1.7 + modelMatrix[3].y * 1.3;
    float stroke = uTime * 10.053096 + phase;
    float breath = 1.0 + 0.02 * sin(uTime * 2.4 + phase);
    mat3 swim = mat3(1.0);
    if (limb > 0.5) {
      float side = mod(limb, 2.0) < 0.5 ? 1.0 : -1.0;
      float kick = side * sin(stroke) * radians(limb < 2.5 ? 35.0 : -25.0);
      float flap = limb < 2.5 ? side * cos(stroke) * radians(10.0) : 0.0;
      float c = cos(kick), s = sin(kick), a = cos(flap), b = sin(flap);
      swim = mat3(a,b,0.0, -b,a,0.0, 0.0,0.0,1.0)
           * mat3(1.0,0.0,0.0, 0.0,c,s, 0.0,-s,c);
      #ifdef CARRYING
      if (limb < 2.5) {
        float raise = ${lift} + radians(4.0) * sin(stroke);
        float turnIn = -side * ${inward};
        c = cos(raise); s = sin(raise);
        a = cos(turnIn); b = sin(turnIn);
        swim = mat3(1.0,0.0,0.0, 0.0,c,s, 0.0,-s,c)
             * mat3(a,b,0.0, -b,a,0.0, 0.0,0.0,1.0);
      }
      #endif
    }
    objectNormal = swim * objectNormal / breath;
  `).replace('#include <begin_vertex>', `
    #include <begin_vertex>
    transformed = (pivot + swim * (transformed - pivot)) * breath;
  `);
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
    #include <emissivemap_fragment>
    #ifdef RIM
      vec3 toEye = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition);
      totalEmissiveRadiance += vec3(1.0, 0.95, 0.85) * 0.5 * pow(1.0 - clamp(dot(normal, toEye), 0.0, 1.0), 3.0);
    #endif
  `);
};

const nozzle = new THREE.Vector3(.009, -.168, -.09);

function astronautGeometry(team) {
  let suit = team;
  const body = modelParts(), head = modelParts(), pieces = [];
  let { add, ball } = body;
  function record(parts, id, x, y, shape) {
    const g = parts.merge(), count = g.attributes.position.count;
    shape?.(g);
    const pivots = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    for (let i = 0; i < count; i++) pivots.setXYZ(i, x, y, 0);
    g.setAttribute('pivot', pivots);
    g.setAttribute('limb', new THREE.BufferAttribute(new Float32Array(count).fill(id), 1));
    pieces.push(g);
  }
  // Chibi: big glossy helmet with a black glass visor, tiny body, stubby legs, all in a deeper shade of the team colour.
  const { h, s: sat, l } = suit.getHSL({});
  const deep = new THREE.Color().setHSL(h, Math.min(1, sat * 1.15), l * .82);
  const grey = 0xd9d6e0, white = 0xf6f4fa, gold = new THREE.Color(1.6, 1.15, .25); // gold > 1 reads as a lit lamp
  suit = deep;
  function band(x, y, z, radius, h, angle = 0, aspect = 1) {
    add(lathe([[.78,-1],[.94,-.94],[1,-.56],[1,.56],[.94,.94],[.78,1]], 28)
      .scale(radius, h, radius * aspect).rotateZ(angle).translate(x, y, z), suit);
  }
  add(softBox(.154, .13, .085, .022).translate(0, -.031, -.086), suit);
  ball(gold, 0, -.022, -.129, .019, .019, .005);
  add(lathe([[.026,0],[.027,.007],[.019,.031],[.032,.056],[.032,.08]], 12)
    .translate(nozzle.x, nozzle.y, nozzle.z), 0x544c62);
  // Smooth parts: enough slices that curves stay round up close.
  const smooth = (tint, x, y, z, rx, ry, rz, angle = 0) => ball(tint, x, y, z, rx, ry, rz, angle, 24, 16);
  // Capsule limbs: one continuous rounded tube from a to b, so a limb reads as one soft shape, not stacked lumps.
  const tube = (tint, a, b, r) => {
    const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), len = d.length();
    add(new THREE.CapsuleGeometry(r, len, 8, 20)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
      .translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), tint);
  };
  smooth(suit, 0, -.069, 0, .071, .083, .059);
  band(0, -.093, 0, .072, .014, 0, .83);
  add(softBox(.046, .044, .021, .008).translate(0, -.093, .06), grey);
  ball(gold, 0, -.093, .071, .012, .012, .005);

  for (const s of [-1, 1]) {
    const arm = s * .83, leg = s * .27;
    const sleeve = modelParts(), boot = modelParts();
    ({ add, ball } = sleeve);
    tube(suit, [s*.064, -.042, 0], [s*.124, -.099, .003], .028);
    smooth(white, s*.14, -.111, .003, .025, .034, .025, arm);
    ball(white, s*.129, -.121, .021, .013, .021, .014, s*.45, 16, 10);
    record(sleeve, s < 0 ? 1 : 2, s*.062, -.039);
    ({ add, ball } = boot);
    tube(suit, [s*.042, -.12, 0], [s*.056, -.2, .006], .035);
    smooth(suit, s*.062, -.214, .016, .038, .03, .05, leg);
    smooth(white, s*.064, -.237, .013, .036, .014, .05, leg);
    // Stubby legs: squash the boot toward the hip.
    record(boot, s < 0 ? 3 : 4, s*.036, -.115, g => g.translate(0, .115, 0).scale(1, .72, 1).translate(0, -.115, 0));
    ({ add, ball } = head);
    ball(suit, s*.116, .11, .019, .026, .045, .044, 0, 20, 14);
    ball(gold, s*.139, .11, .022, .007, .021, .021, 0, 12, 8);
  }
  ({ add, ball } = head);
  ball(suit, 0, .127, 0, .126, .123, .123, 0, 24, 16);
  add(lathe([[.094,.069],[.099,.08],[.098,.088],[.094,.094],[.087,.095],[.084,.09]], 24)
    .scale(1, 1, .92).rotateX(Math.PI/2).translate(0, .117, 0), 0x2a2340);

  // Bake amber edge reflections into the curved faceplate.
  const visor = new THREE.SphereGeometry(1, 24, 12, 0, turn, 0, Math.PI/2)
    .scale(.091, .06, .083).rotateX(Math.PI/2).translate(0, .117, .074);
  add(visor, 0x191524);
  const { position, color } = visor.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)/.091, y = (position.getY(i)-.117)/.083;
    const edge = Math.exp(-(((Math.hypot(x,y)-.92)/.09)**2));
    // Glossy black glass: near-black, a touch lighter toward the top, with a thin cool reflection at the rim.
    const c = new THREE.Color(0x07060c).lerp(new THREE.Color(0x26243a), Math.max(y, 0) * .8)
      .lerp(new THREE.Color(0x8fa6c8), .35 * edge);
    color.setXYZ(i, c.r, c.g, c.b);
  }
  add(new THREE.SphereGeometry(1, 10, 6).scale(.012,.026,.003)
    .rotateZ(-.72).rotateX(-.44).rotateY(-.44).translate(-.047,.159,.116), 0xffffff);
  ball(0xdedafa, .039, .16, .119, .01, .008, .005);
  record(body, 0, 0, 0);
  // Chibi head: 1.3x the helmet, raised so it sits on the shoulders.
  record(head, 0, 0, 0, g => g.translate(0, -.127, 0).scale(1.3, 1.3, 1.3).translate(0, .152, 0));
  const geometry = mergeGeometries(pieces, false);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), .32);
  return geometry;
}

// Robots from the two reference pictures, built like the astronaut (same limb ids and pivots, so they animate the same way).
// round: egg head with ear pods, black face screen and glowing smile eyes; box: rounded TV head, oval eyes, antenna.
function robotGeometry(team, kind) {
  const body = modelParts(), head = modelParts(), pieces = [];
  let { add, ball } = body;
  const record = (parts, id, x, y, shape) => {
    const g = parts.merge(), count = g.attributes.position.count;
    shape?.(g);
    const pivots = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    for (let i = 0; i < count; i++) pivots.setXYZ(i, x, y, 0);
    g.setAttribute('pivot', pivots);
    g.setAttribute('limb', new THREE.BufferAttribute(new Float32Array(count).fill(id), 1));
    pieces.push(g);
  };
  const { h, s: sat, l } = team.getHSL({});
  const suit = new THREE.Color().setHSL(h, Math.min(1, sat * 1.15), l * .82);
  const pale = suit.clone().lerp(new THREE.Color(0xffffff), .62); // light tint instead of white, so the team colour still reads
  const screen = 0x0b0a12, eye = kind === 'round' ? new THREE.Color(.3, 1.7, 1.6) : new THREE.Color(.45, 1.7, .8); // > 1 reads as lit
  const smooth = (tint, x, y, z, rx, ry, rz, angle = 0) => ball(tint, x, y, z, rx, ry, rz, angle, 24, 16);
  const tube = (tint, a, b, r) => {
    const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), len = d.length();
    add(new THREE.CapsuleGeometry(r, len, 8, 20)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
      .translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), tint);
  };
  smooth(suit, 0, -.068, 0, .075, .085, .065); // round belly
  add(lathe([[.026,0],[.027,.007],[.019,.031],[.032,.056],[.032,.08]], 12).translate(nozzle.x, nozzle.y, nozzle.z), 0x544c62);
  for (const s of [-1, 1]) {
    const arm = modelParts(), leg = modelParts();
    ({ add, ball } = arm);
    tube(suit, [s*.064, -.045, 0], [s*.118, -.1, .01], .027);
    smooth(kind === 'round' ? pale : suit, s*.13, -.112, .018, .036, .03, .032, s * .5); // mitten hand
    record(arm, s < 0 ? 1 : 2, s*.062, -.04);
    ({ add, ball } = leg);
    tube(suit, [s*.038, -.13, 0], [s*.05, -.2, .01], .036);
    smooth(suit, s*.052, -.215, .018, .04, .03, .046);
    record(leg, s < 0 ? 3 : 4, s*.036, -.12, g => g.translate(0, .12, 0).scale(1, .72, 1).translate(0, -.12, 0));
  }
  ({ add, ball } = head);
  if (kind === 'round') {
    smooth(pale, 0, .127, 0, .13, .118, .118);
    for (const s of [-1, 1]) smooth(suit, s*.14, .118, -.005, .036, .058, .054); // ear pods
    add(new THREE.SphereGeometry(1, 32, 16, 0, turn, 0, Math.PI / 2).scale(.1, .052, .072).rotateX(Math.PI / 2).translate(0, .113, .072), screen); // face screen dome
    for (const s of [-1, 1]) add(new THREE.TorusGeometry(.021, .0065, 8, 20, Math.PI).translate(s*.04, .104, .126), eye); // ^ ^ smile eyes
  } else {
    add(softBox(.25, .2, .2, .06).translate(0, .125, 0), suit);
    add(softBox(.2, .13, .02, .03).translate(0, .113, .094), screen);
    for (const s of [-1, 1]) ball(eye, s*.042, .113, .105, .017, .028, .005, 0, 16, 12);
    smooth(suit, 0, .228, 0, .036, .014, .036); // antenna base
    add(new THREE.CylinderGeometry(.007, .009, .05, 10).translate(0, .255, 0), suit);
    smooth(eye, 0, .285, 0, .02, .02, .02);
  }
  record(body, 0, 0, 0);
  record(head, 0, 0, 0, g => g.translate(0, -.127, 0).scale(1.3, 1.3, 1.3).translate(0, .152, 0));
  const geometry = mergeGeometries(pieces, false);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), .32);
  return geometry;
}

// Soft round glow at the nozzle, so the jet reads even when the crew is tiny.
function jetHalo(key, color) {
  const map = shared('haloMap', () => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  });
  const halo = new THREE.Sprite(shared('halo:' + key, () => new THREE.SpriteMaterial({
    map, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, opacity: .8
  })));
  halo.scale.set(.15, .15, 1);
  halo.position.y = -.035;
  return halo;
}

function jetLayer(key, color, radius, length, opacity) {
  // Teardrop: round and full at the nozzle, tapering to a point.
  const geometry = shared('drop:' + radius + ':' + length, () =>
    lathe([[0,0],[.55,-.04],[.95,-.14],[1,-.26],[.8,-.48],[.48,-.72],[.18,-.92],[0,-1]], 20).scale(radius, length, radius));
  const material = shared('light:' + key, () => {
    const mat = new THREE.MeshBasicMaterial({
      color, opacity, blending: THREE.AdditiveBlending, transparent: true,
      depthWrite: false, toneMapped: false
    });
    mat.onBeforeCompile = shader => {
      shader.uniforms.uTime = uTime;
      shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float t = uTime * 23.0 + modelMatrix[3].x * 5.0 + modelMatrix[3].y;
        transformed.y *= 1.0 + 0.055 * sin(t) + 0.035 * sin(1.73 * t);
      `);
    };
    return mat;
  });
  return new THREE.Mesh(geometry, material);
}

export const CREW_STYLES = ['Astronaut', 'Robo round', 'Robo box'];
export function makeAstronaut(colorHex, style = 0) {
  const group = new THREE.Group();
  const suit = new THREE.Color(colorHex);
  const geometry = shared('pilot:' + style + ':' + suit.getHexString(), () => style ? robotGeometry(suit, style === 1 ? 'round' : 'box') : astronautGeometry(suit));
  group.add(new THREE.Mesh(geometry, crew));
  const flame = new THREE.Group();
  const key = suit.getHexString();
  const { h, s, l } = suit.getHSL({});
  const outer = new THREE.Color().setHSL(h, Math.min(1, s * 1.3), Math.max(.18, l))
    .multiplyScalar(1.65);
  group.userData.fireColor = outer;
  flame.add(
    jetLayer('glow:' + key, outer, .042, .2, .45),
    jetLayer('outer:' + key, outer, .03, .17, .9),
    jetLayer('core:' + key, suit.clone().lerp(new THREE.Color(0xffffff), .85), .016, .115, 1),
    jetHalo(key, outer)
  );
  flame.name = 'flame';
  flame.position.copy(nozzle);
  group.add(flame);
  return group;
}

function saucerGeometry(hull) {
  const { add, ball, merge } = modelParts();
  add(lathe([
    [0,-.21],[.13,-.206],[.23,-.19],[.32,-.163],[.395,-.123],
    [.458,-.075],[.49,-.037],[.5,0],[.495,.032],[.479,.059],
    [.455,.083],[.423,.103],[.39,.118],[.35,.125],[0,.125]
  ], 64), hull);
  add(new THREE.TorusGeometry(.356,.014,10,64).rotateX(Math.PI/2).translate(0,.124,0), hull);
  // A dark lining keeps the number legible through the glass.
  add(new THREE.SphereGeometry(.337,48,20,0,turn,0,Math.PI/2)
    .scale(1,.89,1).translate(0,.123,0), 0x20132e);
  for (let i = 0; i < 6; i++) {
    const lamp = new THREE.SphereGeometry(1,24,12);
    const p = lamp.attributes.position;
    add(lamp, 0xff8310);
    for (let j = 0; j < p.count; j++) {
      const t = Math.max(0,p.getY(j));
      lamp.attributes.color.setXYZ(j, 1.6+t, .22+1.35*t, .015+.48*t**3);
    }
    lamp.scale(.057,.019,.057).rotateX(.57).translate(0,.098,.432).rotateY(i*turn/6);
  }
  return merge();
}

export function makeUFO(colorHex) {
  const group = new THREE.Group();
  const hull = new THREE.Color(colorHex);
  const geometry = shared('ufo:' + hull.getHexString(), () => saucerGeometry(hull));
  const material = shared('ufoClay', () => new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: .26, clearcoat: 1, clearcoatRoughness: .1
  }));
  group.add(new THREE.Mesh(geometry, material));
  const dome = shared('canopy', () => new THREE.SphereGeometry(.346,64,24,0,turn,0,Math.PI/2)
    .scale(1,.9,1).translate(0,.123,0));
  const glass = shared('glass', () => new THREE.MeshPhysicalMaterial({
    color: 0x75578f, transparent: true, opacity: .55, depthWrite: false,
    roughness: .05, clearcoat: 1, clearcoatRoughness: .06
  }));
  group.add(new THREE.Mesh(dome, glass));
  const shine = shared('glint', () => new THREE.SphereGeometry(1,16,10)
    .scale(.033,.083,.008).rotateZ(-.78).rotateX(-.64).rotateY(-.57)
    .translate(-.153,.304,.236));
  group.add(new THREE.Mesh(shine, shared('reflection', () =>
    new THREE.MeshBasicMaterial({ color: 0xeeeaff, toneMapped: false }))));
  // Glowing lamps sit just proud of the baked ones so they read bright yellow under tone mapping.
  group.add(new THREE.Mesh(shared('lampGlow', () => {
    const parts = [];
    for (let i = 0; i < 6; i++) parts.push(new THREE.SphereGeometry(1,16,8)
      .scale(.05,.017,.05).rotateX(.57).translate(0,.099,.438).rotateY(i*turn/6));
    return mergeGeometries(parts);
  }), shared('lampLight', () => new THREE.MeshBasicMaterial({ color: 0xffe14a, toneMapped: false }))));
  group.rotation.x = THREE.MathUtils.degToRad(15);
  return group;
}

export function makeDockRing() {
  const group = new THREE.Group();
  const geometry = shared('socket', () => {
    const { ball, add, merge } = modelParts();
    ball(0x272354, 0, -.056, 0, .415, .047, .415, 0, 32, 8);
    add(new THREE.TorusGeometry(.424, .077, 12, 40).rotateX(Math.PI / 2), 0xb6a5fc);
    return merge().rotateX(tilt);
  });
  const material = shared('socketClay', () => new THREE.MeshPhysicalMaterial({
    ...finish, vertexColors: true, transparent: true, opacity: .55, depthWrite: false
  }));
  group.add(new THREE.Mesh(geometry, material));
  return group;
}

const turn = 2 * Math.PI;
function oval(c, fill, x, y, rx, ry, angle = 0) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, angle, 0, turn);
  c.fill();
}
function stops(g, colors) {
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
function vertical(c, y, end, ...colors) {
  return stops(c.createLinearGradient(0, y, 0, end), colors);
}
function glow(c, x, y, radius, ...colors) {
  return stops(c.createRadialGradient(x, y, 0, x, y, radius), colors);
}
function texture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function sky(c, w, h) {
  let seed = 737;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const s = Math.min(w, h);
  c.fillStyle = vertical(c, 0, h, '#8054df', '#453ab2', '#24288b', '#182374', '#293d9c');
  c.fillRect(0, 0, w, h);
  function haze(x, y, rx, ry, color, angle = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(rx, ry);
    oval(c, glow(c, 0, 0, 1, color, 'transparent'), 0, 0, 1, 1);
    c.restore();
  }
  haze(w / 2, 0, w * .68, h * .47, '#a2dfff99');
  for (let i = -2; i <= 2; i++)
    haze(w * (.5 + i * .125), h * .09, w * .078, h * .38, '#d0eaff12', -i * .21);
  for (let i = 0; i < 45; i++) {
    const x = (i % 2 ? .96 : .04) + (rand() - .5) * .25;
    haze(w * x, rand() * h, s * (.15 + rand() * .32), s * (.04 + rand() * .09),
      i % 3 ? '#9956ff26' : '#49bfff28', -.5);
  }
  for (let i = 0; i < 130; i++) {
    const x = rand() * w, y = rand() * h;
    if (Math.abs(x / w - .5) < .29 && rand() < .85) continue;
    const r = s * (.0008 + rand() ** 4 * .003);
    haze(x, y, r * 3, r * 3, '#a4ccff66');
    oval(c, '#eaf6ff99', x, y, r * .62, r * .62);
  }
  // Blur only the distant scenery, once when baking the background.
  c.save();
  c.filter = 'blur(' + s * .009 + 'px)';
  c.globalAlpha = .42;
  for (const [u, v, size] of [[.975, .18, .135], [.015, .57, .17]]) {
    const x = w * u, y = h * v, r = s * size;
    oval(c, glow(c, x - r * .45, y - r * .8, r * 1.8,
      '#efb6ff', '#8862ce', '#342680', '#191d63'), x, y, r, r);
    if (u > .5) {
      c.beginPath();
      c.ellipse(x, y, r * 1.65, r * .32, -.4, 0, Math.PI);
      c.lineWidth = .13 * r;
      c.strokeStyle = '#d6acff';
      c.stroke();
    }
  }
  for (const [u, v, size] of [[.1,.24,.042],[.16,.28,.016],[.91,.47,.055],[.84,.51,.02],[.06,.82,.05]]) {
    const x = u * w, y = v * h, r = size * s;
    c.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = turn * i / 7, d = r * (.75 + rand() * .35);
      c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    c.closePath();
    c.fillStyle = vertical(c, y - r, y + r, '#ac95ec', '#242167', '#151659');
    c.fill();
  }
  c.restore();
}

export function makeBackdrop(width, height) {
  const group = new THREE.Group();
  group.position.z = -41;
  const scale = 2048 / Math.max(width, height);
  const map = texture(Math.max(1, Math.round(width * scale)),
    Math.max(1, Math.round(height * scale)), sky);
  const background = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map, depthWrite: false, toneMapped: false }));
  background.renderOrder = -10;
  group.add(background);
  return group;
}

// ---- Rockets: 3D clay rockets with black glass windows, one per crew colour. ----
const SAUCER = { disc: 1, portholes: 1, pro: 1, classic: 1, pedestal: 1 };
const STYLES = [['Toy rocket', 'toy'], ['Capsule', 'capsule'], ['Orb', 'orb'], ['Portholes', 'portholes'], ['Portholes pro', 'pro'], ['Classic', 'classic'], ['Gold lamps', 'disc'], ['Pedestal', 'pedestal']];
export const UFO_STYLES = STYLES.map(s => s[0]);
export const UFO_LABEL = STYLES.map(() => .2); // number sits this far (in token sizes) below the centre, under the window
export const makeUFOSprite = (colorHex, style) => rocket3D(new THREE.Color(colorHex), STYLES[style][1]);

const lathe3 = pts => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(40), 48);
function rocket3D(c, kind) {
  const clay = k => new THREE.MeshPhysicalMaterial({ color: c.clone().multiplyScalar(k), roughness: .3, clearcoat: 1, clearcoatRoughness: .12, transparent: true });
  const body = clay(1), dark = clay(.62), light = new THREE.MeshPhysicalMaterial({
    color: c.clone().lerp(new THREE.Color(0xffffff), .55), roughness: .3, clearcoat: 1, transparent: true });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x07060c, roughness: .04, metalness: .3, clearcoat: 1, clearcoatRoughness: .02, transparent: true });
  const metal = new THREE.MeshPhysicalMaterial({ color: 0x3a3450, roughness: .4, metalness: .4, transparent: true });
  const g = new THREE.Group(), r = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); r.add(m); return m; };
  const porthole = (y, z, rad) => {
    add(new THREE.TorusGeometry(rad, rad * .24, 16, 40), light, 0, y, z);
    add(new THREE.SphereGeometry(rad, 32, 16, 0, turn, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, .55), glass, 0, y, z);
  };
  // Toy-rocket parts: glossy white, puffy fins, a colour-rimmed black window and a chunky clay flame.
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf6f3fa, roughness: .28, clearcoat: 1, clearcoatRoughness: .1, transparent: true });
  const puffyFin = (sx, sy, mat, x0, y0, angles) => {
    const f = new THREE.Shape(); f.moveTo(0, .04 * sy); f.bezierCurveTo(.16 * sx, -.02 * sy, .22 * sx, -.16 * sy, .2 * sx, -.36 * sy); f.bezierCurveTo(.13 * sx, -.3 * sy, .06 * sx, -.26 * sy, 0, -.24 * sy);
    const fg = new THREE.ExtrudeGeometry(f, { depth: .015, bevelEnabled: true, bevelThickness: .035, bevelSize: .03, bevelSegments: 6, curveSegments: 20 }).translate(x0, y0, -.008);
    for (const a of angles) add(fg.clone().rotateY(THREE.MathUtils.degToRad(a)), mat);
  };
  const window = (y, z, rad, rim = body) => {
    add(new THREE.TorusGeometry(rad, rad * .38, 20, 48), rim, 0, y, z);
    add(new THREE.SphereGeometry(rad, 32, 16, 0, turn, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, .5), glass, 0, y, z + .01);
  };
  if (kind === 'toy') { // like the reference: white glossy body, team-colour nose, fins, band and window rim, clay flame
    add(lathe3([[.001, -.24], [.15, -.24], [.2, -.14], [.215, .01], [.2, .13], [.17, .2], [.001, .21]]), white);
    add(lathe3([[.001, .17], [.172, .18], [.16, .26], [.125, .34], [.07, .41], [.001, .45]]), body); // nose cone
    add(lathe3([[.15, -.31], [.205, -.3], [.222, -.255], [.216, -.19], [.18, -.17]]), body); // fat band
    add(lathe3([[.001, -.3], [.1, -.3], [.125, -.34], [.11, -.37], [.001, -.37]]), dark); // nozzle
    puffyFin(1, 1, body, .15, -.02, [0, 180, 90]);
    add(new THREE.TorusGeometry(.085, .032, 20, 48), body, 0, .04, .19); // window rim
    add(new THREE.SphereGeometry(.085, 32, 16, 0, turn, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, .5), glass, 0, .04, .2);
  } else if (kind === 'orb') { // glossy ball with two glowing antennae (from the reference)
    add(new THREE.SphereGeometry(.27, 64, 48), body, 0, -.02);
    const bulb = new THREE.MeshStandardMaterial({ color: 0x5dffd0, emissive: 0x2affc0, emissiveIntensity: .9, roughness: .2, transparent: true, toneMapped: false });
    const chrome = new THREE.MeshPhysicalMaterial({ color: 0xd8dce6, roughness: .22, metalness: .85, clearcoat: 1, transparent: true });
    for (const s of [-1, 1]) {
      const a = s * .62, dir = new THREE.Vector3(Math.sin(a), Math.cos(a), 0), base = dir.clone().multiplyScalar(.25).add(new THREE.Vector3(0, -.02, 0));
      add(new THREE.CylinderGeometry(.018, .028, .1, 20), chrome, ...base.clone().addScaledVector(dir, .04).toArray()).rotation.z = -a;
      add(new THREE.SphereGeometry(.05, 32, 20), bulb, ...base.clone().addScaledVector(dir, .12).toArray());
    }
    add(lathe3([[.001, -.27], [.07, -.27], [.09, -.31], [.075, -.33], [.001, -.33]]), metal); // nozzle
  } else if (SAUCER[kind]) { // wide flying saucers after the three references; no white, glass stays black
    const deep = clay(.45);
    const glow = (col, emis) => new THREE.MeshStandardMaterial({ color: col, emissive: emis, emissiveIntensity: .9, roughness: .25, transparent: true, toneMapped: false });
    const gold = new THREE.MeshPhysicalMaterial({ color: 0xf2b21c, roughness: .25, metalness: .6, clearcoat: 1, transparent: true });
    const topY = rr => .085 - (rr - .17) * .2; // height of the disc's upper slope at radius rr
    // wide disc: rounded rim, gentle upper slope, shallow belly
    if (kind === 'pro') add(lathe3([[.001, -.13], [.18, -.135], [.33, -.1], [.41, -.045], [.43, .005], [.41, .03], [.33, .052], [.17, .085], [.001, .09]]), body); // thicker slab
    else if (kind !== 'pedestal') add(lathe3([[.001, -.07], [.18, -.075], [.33, -.05], [.41, -.02], [.43, .005], [.41, .03], [.33, .052], [.17, .085], [.001, .09]]), body);
    const seams = n => { for (let i = 0; i < n; i++) { // panel lines across the upper slope
      const t = i / n * turn, a = new THREE.Vector3(Math.cos(t) * .19, topY(.19) + .004, Math.sin(t) * .19), e = new THREE.Vector3(Math.cos(t) * .405, topY(.405) + .004, Math.sin(t) * .405);
      const m = add(new THREE.CylinderGeometry(.0055, .0055, a.distanceTo(e), 6), deep, ...a.clone().lerp(e, .5).toArray());
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), e.clone().sub(a).normalize()); } };
    const ringOf = (n, rr, make) => { for (let i = 0; i < n; i++) { const t = (i + .5) / n * turn; make(Math.cos(t) * rr, topY(rr), Math.sin(t) * rr, t); } };
    if (kind === 'disc') { // ref 4: thin wide disc, gold-rimmed pearl lamps, big black dome, round belly drum
      ringOf(7, .33, (x, y, z) => {
        add(new THREE.TorusGeometry(.042, .01, 12, 32).rotateX(Math.PI / 2), gold, x, y + .006, z).rotation.x = .2;
        add(new THREE.SphereGeometry(.04, 24, 12, 0, turn, 0, Math.PI / 2).scale(1, .5, 1), glow(0xffc23a, 0xc86a00), x, y + .006, z).rotation.x = .2;
      });
      add(new THREE.SphereGeometry(.2, 48, 24, 0, turn, 0, Math.PI / 2).scale(1, 1.05, 1), glass, 0, .085);
      add(lathe3([[.001, -.15], [.16, -.145], [.22, -.11], [.23, -.07], [.001, -.07]]), deep); // belly drum
    } else if (kind === 'portholes' || kind === 'pro') { // ref 2: panelled disc, ringed glowing portholes, fat collar, black bubble dome
      seams(12);
      ringOf(6, .31, (x, y, z, t) => {
        add(new THREE.TorusGeometry(.04, .013, 12, 32), deep, x, y + .006, z).rotation.x = -Math.PI / 2 + .2;
        add(new THREE.CylinderGeometry(.034, .034, .012, 28), kind === 'pro' ? glow(0xffd23a, 0xd08000) : glow(0x18c8ff, 0x0078b0), x, y + .004, z).rotation.x = .2;
      });
      add(new THREE.TorusGeometry(.195, .03, 18, 64).rotateX(Math.PI / 2), deep, 0, .09);
      add(new THREE.SphereGeometry(.19, 48, 24, 0, turn, 0, Math.PI / 2).scale(1, 1.15, 1), glass, 0, .09);
      add(new THREE.CylinderGeometry(.1, .13, .03, 40), glow(0xffcf4a, 0xffa000), 0, kind === 'pro' ? -.14 : -.08); // warm under-glow
    } else if (kind === 'pedestal') { // ref 5: thick rounded drum, orange collar and flared base, soft bumps, black dome
      const orange = new THREE.MeshPhysicalMaterial({ color: 0xff7000, roughness: .3, clearcoat: 1, clearcoatRoughness: .12, transparent: true });
      add(lathe3([[.001, -.07], [.32, -.07], [.39, -.045], [.415, .01], [.39, .065], [.32, .09], [.001, .09]]), body); // drum
      for (let i = 0; i < 8; i++) { const t = (i + .5) / 8 * turn; add(new THREE.SphereGeometry(.068, 24, 16).scale(1, .8, .7), orange, Math.cos(t) * .395, .01, Math.sin(t) * .39).rotation.y = -t; }
      add(lathe3([[.001, .08], [.25, .08], [.265, .095], [.255, .12], [.001, .12]]), orange); // collar
      add(new THREE.SphereGeometry(.22, 48, 24, 0, turn, 0, Math.PI / 2).scale(1, .95, 1), glass, 0, .115);
      add(lathe3([[.001, -.06], [.15, -.06], [.17, -.1], [.22, -.16], [.21, -.175], [.001, -.175]]), orange); // flared base
    } else { // ref 3 'classic': smooth lens, soft bumps round the rim, deep collar, black dome
      ringOf(8, .37, (x, y, z) => add(new THREE.SphereGeometry(.034, 24, 16).scale(1, .75, 1), deep, x, y + .006, z));
      add(new THREE.TorusGeometry(.185, .028, 18, 64).rotateX(Math.PI / 2), deep, 0, .09);
      add(new THREE.SphereGeometry(.18, 48, 24, 0, turn, 0, Math.PI / 2).scale(1, .95, 1), glass, 0, .09);
    }
    add(lathe3([[.001, -.07], [.06, -.075], [.075, -.1], [.06, -.115], [.001, -.115]]), metal); // thruster under the middle
  } else { // capsule: stubby body, big window, two side boosters
    add(lathe3([[.001, -.27], [.18, -.27], [.24, -.17], [.255, 0], [.22, .16], [.14, .29], [.001, .35]]), body);
    add(new THREE.TorusGeometry(.245, .02, 12, 48).rotateX(Math.PI / 2), dark, 0, -.17);
    for (const x of [-.31, .31]) {
      add(new THREE.CapsuleGeometry(.065, .2, 8, 24), dark, x, -.08);
      add(new THREE.CylinderGeometry(.05, .045, .04, 20), metal, x, -.25);
      add(new THREE.CylinderGeometry(.02, .02, .14, 8).rotateZ(Math.PI / 2), metal, x * .72, -.04);
    }
    add(new THREE.CylinderGeometry(.11, .13, .06, 32), metal, 0, -.3);
    porthole(.06, .22, .11);
  }
  // Flames, hidden until the rocket is tapped. Every piece hangs from the nozzle (its origin), so the game can flicker it by scaling.
  const fire = new THREE.Group();
  const part = (geo, mat, x, y, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); fire.add(m); return m; };
  const tear = (w, h) => lathe3([[.001, 0], [w * .9, -h * .16], [w, -h * .42], [w * .55, -h * .75], [.001, -h]]); // teardrop hanging down
  const glowMat = (col, o = 1) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, depthWrite: false, toneMapped: false }); // normal blend keeps the colour; additive washed it to white
  // Plasma flame in the rocket's own colour; dark colours lift toward white so the glow still shows.
  const hue = c.clone().lerp(new THREE.Color(0xffffff), Math.max(0, .35 - c.getHSL({}).l)), tint = k => hue.clone().lerp(new THREE.Color(0xffffff), k);
  const plasma = (x, y, k, z = 0) => {
    part(tear(.11 * k, .3 * k), glowMat(tint(0), .7), x, y + .02 * k, z);
    part(tear(.075 * k, .44 * k), glowMat(tint(0), .9), x, y, z);
    part(tear(.045 * k, .3 * k), glowMat(tint(.3), .8), x, y, z + .01);
    const core = glowMat(tint(.7)); core.blending = THREE.AdditiveBlending; // hot glowing centre
    part(tear(.03 * k, .2 * k), core, x, y, z + .02);
  };
  const FLAMES = { // [x, y, size] under each nozzle
    toy: [[0, -.36, 1]], capsule: [[0, -.33, .9], [-.31, -.27, .5], [.31, -.27, .5]], orb: [[0, -.32, .85]], disc: [[0, -.16, .7]], pedestal: [[0, -.18, .7]], portholes: [[0, -.11, .7]], pro: [[0, -.17, .7]], classic: [[0, -.11, .7]],
  };
  for (const [x, y, k, z] of FLAMES[kind]) plasma(x, y, k, z);
  fire.visible = false;
  r.add(fire);
  g.userData.fire = fire;
  r.rotation.x = SAUCER[kind] ? .42 : .25; // lean the top toward the camera; saucers more, to show the dome
  r.scale.setScalar(SAUCER[kind] ? 1.3 : { toy: .9, capsule: 1.05 }[kind] ?? 1.15); // UFOs drawn big: nearly the full column
  g.add(r);
  // Invisible 1x1 frame keeps every design the same size. No ready ring: the game still toggles this empty placeholder.
  g.add(new THREE.Mesh(shared('ufoPlane', () => new THREE.PlaneGeometry(1, 1)), new THREE.MeshBasicMaterial({ visible: false })));
  const ring = new THREE.Object3D();
  g.userData.ring = ring;
  return g;
}
