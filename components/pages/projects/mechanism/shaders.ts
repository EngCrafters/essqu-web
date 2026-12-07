/*
 * The mechanism's shaders. Everything is lit by one small studio written as a function (soft boxes
 * above and to the left, a warm strip, a horizon and the pointer's own light), so metal and glass
 * get real, moving reflections without a single texture. The core is a second light at the
 * machine's centre, and `uWave` is the pulse it sends out through every part.
 */

import { MATERIAL } from './geometry'

const HEAD = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
#define TAU 6.28318530718
`

const LIGHT = /* glsl */ `
uniform vec3 uEye;
uniform vec3 uCore;      // the core's position
uniform vec3 uAxis;      // the machine's axis, toward what it makes
uniform vec3 uPointer;   // where the pointer's light comes from
uniform vec2 uWave;      // the pulse from the core: its radius and strength
uniform float uGlow;     // how brightly the core burns
uniform float uTime;

const vec3 COOL = vec3(0.30, 0.66, 1.0);
const vec3 WARM = vec3(1.0, 0.66, 0.24);

// A rectangular light seen in direction d, its edges softened by s.
float box(vec3 d, vec3 l, vec3 u, vec3 v, vec2 size, float s) {
  float c = dot(d, l);
  if (c <= 0.02) return 0.0;
  vec2 p = abs(vec2(dot(d, u), dot(d, v)) / c);
  vec2 e = 1.0 - smoothstep(size - s, size + s, p);
  return e.x * e.y;
}

vec3 studio(vec3 d, float s) {
  // The room: a deep floor, a lighter ceiling, a bright horizon and a fill from the viewer's side.
  vec3 c = mix(vec3(0.012, 0.020, 0.044), vec3(0.070, 0.115, 0.200), smoothstep(-0.8, 0.9, d.y));
  c += vec3(0.06, 0.14, 0.30) * exp(-d.y * d.y * mix(30.0, 5.0, s));
  c += vec3(0.040, 0.054, 0.080) * smoothstep(0.1, 1.0, d.z);
  // The lights: above, to the left, and a warm strip on the side the work leaves from.
  c += vec3(0.80, 0.91, 1.00) * 2.9 * box(d, vec3(0.0, 0.9138, 0.4061), vec3(1.0, 0.0, 0.0), vec3(0.0, -0.4061, 0.9138), vec2(0.95, 0.30), s);
  c += vec3(0.46, 0.74, 1.00) * 2.8 * box(d, vec3(-0.8944, 0.0, 0.4472), vec3(0.4472, 0.0, 0.8944), vec3(0.0, 1.0, 0.0), vec2(0.13, 1.1), s);
  c += vec3(1.00, 0.70, 0.34) * 1.5 * box(d, vec3(0.9285, 0.0, 0.3714), vec3(0.3714, 0.0, -0.9285), vec3(0.0, 1.0, 0.0), vec2(0.15, 0.8), s);
  c += vec3(0.85, 0.93, 1.00) * 0.9 * exp((dot(d, uPointer) - 1.0) * mix(60.0, 9.0, s));
  return c;
}

// The pulse: a shell of light leaving the core, cool on the way in, warm on the way out.
vec3 wave(vec3 p) {
  vec3 q = p - uCore;
  float x = (length(q) - uWave.x) * 7.0;
  return mix(COOL, WARM, smoothstep(0.2, 0.9, dot(q, uAxis))) * exp(-x * x) * uWave.y;
}

// 0 for the nearest parts, 1 for the farthest: distance softens them into the blueprint's blue.
float far(vec3 p) {
  return smoothstep(-0.3, 1.5, -p.z);
}

// A filmic curve: deep shadows, highlights that roll off instead of clipping.
vec3 expose(vec3 c) {
  c *= 1.05;
  return pow(clamp(c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0), vec3(1.0 / 2.2));
}
`

// ---------------------------------------------------------------- metal

export const METAL_VERTEX = /* glsl */ `${HEAD}
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aPart;
uniform mat4 uView;
uniform mat4 uModel;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vLocal;
out float vTurned;
out float vOrder;
flat out int vMaterial;
void main() {
  vec4 w = uModel * vec4(aPosition, 1.0);
  vWorld = w.xyz;
  vNormal = mat3(uModel) * aNormal;
  vLocal = aPosition;
  vTurned = abs(aNormal.z);
  vOrder = aPart.x;
  vMaterial = int(aPart.y + 0.5);
  gl_Position = uView * w;
}`

/** `turned`: samples across the fine grooves a lathe leaves on every flat face. */
export const metalFragment = (turned: number) => /* glsl */ `${HEAD}${LIGHT}
in vec3 vWorld;
in vec3 vNormal;
in vec3 vLocal;
in float vTurned;
in float vOrder;
flat in int vMaterial;
uniform mat4 uModel;
uniform float uBuilt;    // how far the light has travelled through this part
uniform vec2 uGroove;    // light in the machine: where it has got to round the main ring, and its strength
out vec4 color;

float line(float d, float w, float px) {
  return 1.0 - smoothstep(w, w + px, d);
}

// n marks around a circle; a is in turns, r and px in lengths.
float marks(float a, float n, float r, float w, float px) {
  float d = abs(fract(a * n - 0.5) - 0.5) / n * TAU * r;
  return line(d, w, px);
}

void main() {
  float px = length(fwidth(vLocal.xy)) * 0.75;
  if (vOrder > uBuilt) discard;
  vec3 V = normalize(uEye - vWorld);
  vec3 N = normalize(vNormal);
  if (dot(N, V) < 0.0) N = -N;
  vec3 R = reflect(-V, N);
  float nv = clamp(dot(N, V), 0.0, 1.0);

  vec3 f0 = vec3(0.24, 0.29, 0.38);
  float rough = 0.15;
  if (vMaterial == ${MATERIAL.dark}) { f0 = vec3(0.10, 0.13, 0.19); rough = 0.34; }
  else if (vMaterial == ${MATERIAL.brass}) { f0 = vec3(0.98, 0.66, 0.27); rough = 0.17; }
  else if (vMaterial == ${MATERIAL.steel} || vMaterial == ${MATERIAL.rail}) { f0 = vec3(0.62, 0.70, 0.81); rough = 0.11; }
  else if (vMaterial == ${MATERIAL.dial}) { f0 = vec3(0.10, 0.135, 0.21); rough = 0.2; }
  else if (vMaterial == ${MATERIAL.wire}) { f0 = vec3(0.55, 0.66, 0.80); rough = 0.6; }

  // Faces cut on a lathe smear every reflection along the radius, into fans of light.
  vec3 room = studio(R, rough);
  if (vTurned > 0.9) {
    vec3 across = normalize(mat3(uModel) * vec3(vLocal.xy, 0.0));
    for (int i = 1; i <= ${turned}; i++) {
      float k = 0.42 * float(i) / float(${turned});
      room += studio(reflect(-V, normalize(N + across * k)), rough) + studio(reflect(-V, normalize(N - across * k)), rough);
    }
    room /= float(1 + 2 * ${turned});
  }

  vec3 F = f0 + (1.0 - f0) * pow(1.0 - nv, 5.0);
  vec3 c = room * F;
  // A cool outline, so every edge stays drawn against the dark.
  c += COOL * 0.16 * pow(1.0 - nv, 3.0);

  // The core lights whatever faces it.
  vec3 toCore = uCore - vWorld;
  float d2 = dot(toCore, toCore);
  vec3 L = toCore / sqrt(d2);
  c += WARM * f0 * uGlow * (0.5 * max(dot(N, L), 0.0) + 1.5 * pow(max(dot(R, L), 0.0), 18.0)) / (0.35 + d2 * 2.0);

  // The main ring's dial: graduations on both faces, and a groove that carries light.
  if (vMaterial == ${MATERIAL.dial}) {
    float r = length(vLocal.xy);
    float a = atan(vLocal.y, vLocal.x) / TAU;
    float fine = marks(a, 360.0, r, 0.0007, px) * step(0.957, r) * step(r, 0.978) * clamp(1.4 - px * 160.0, 0.0, 1.0);
    float five = marks(a, 72.0, r, 0.0011, px) * step(0.945, r) * step(r, 0.978);
    float ten = marks(a, 36.0, r, 0.0016, px) * step(0.934, r) * step(r, 0.978);
    float edge = line(abs(r - 0.981), 0.0007, px) * 0.6;
    c += vec3(0.62, 0.80, 1.0) * 0.62 * max(max(fine * 0.5, five * 0.8), max(ten, edge));

    float groove = line(abs(r - 0.9115), 0.0045, px);
    float behind = fract(uGroove.x - a);
    float head = exp(-behind * 7.0) + 0.75 * exp(-fract(behind + 0.5) * 11.0);
    c = mix(c, vec3(0.0), groove * 0.7);
    c += groove * uGroove.y * (COOL * (0.3 + 2.2 * head) + vec3(0.9) * pow(head, 5.0));
    c += COOL * uGroove.y * (0.03 + 0.2 * head) * exp(-abs(r - 0.9115) * 80.0);
  }

  // Light carried by the machine itself, turning from cool to warm as the work moves through it.
  float along = dot(vWorld - uCore, uAxis);
  vec3 charge = mix(COOL, WARM, smoothstep(0.1, 0.9, along));
  if (vMaterial == ${MATERIAL.light}) c = charge * uGroove.y * 0.95;
  if (vMaterial == ${MATERIAL.rail}) {
    float x = (fract(along * 0.5 - uTime * 0.2) - 0.5) * 11.0;
    c += (charge + 0.25) * exp(-x * x) * uGroove.y * 1.5;
  }

  c += wave(vWorld) * (0.2 + f0) * 0.38;
  c = mix(c, c * 0.35 + vec3(0.006, 0.020, 0.058), 0.8 * far(vWorld));

  // Where the light is still building the part, it runs white-hot.
  c += (COOL * 1.6 + vec3(1.1)) * exp(-(uBuilt - vOrder) * 22.0);
  color = vec4(expose(c), 1.0);
}`

// ---------------------------------------------------------------- glass

export const GLASS_VERTEX = /* glsl */ `${HEAD}
layout(location = 0) in vec3 aPosition;
uniform mat4 uView;
uniform mat4 uModel;
out vec3 vWorld;
out vec2 vAt;
void main() {
  vec4 w = uModel * vec4(aPosition, 1.0);
  vWorld = w.xyz;
  vAt = aPosition.xy;
  gl_Position = uView * w;
}`

export const GLASS_FRAGMENT = /* glsl */ `${HEAD}${LIGHT}
in vec3 vWorld;
in vec2 vAt;
uniform mat4 uModel;
uniform int uPlate;
uniform float uRadius;
uniform float uDrawn;    // how much of the engraving has been drawn
uniform float uClear;    // the glass itself, 0 to 1
uniform float uOrder;    // 0 while the machine searches, 1 when everything lines up
out vec4 color;

float line(float d, float w, float px) {
  return 1.0 - smoothstep(w, w + px, abs(d));
}
float disc(float d, float r, float px) {
  return 1.0 - smoothstep(r, r + px, d);
}

// The engravings are drawn on a plate of radius 1.

// A thought: open arcs and loose strokes that cross, drift and never quite close.
float thought(vec2 p, float px) {
  float t = uTime;
  p += 0.014 * vec2(sin(p.y * 7.0 + t * 0.35), cos(p.x * 6.0 - t * 0.3));
  float e = 0.0;
  for (int i = 0; i < 7; i++) {
    float k = float(i);
    vec2 q = p - 0.27 * vec2(sin(k * 2.4 + 0.3 + t * 0.05), cos(k * 1.7 - t * 0.04));
    float a = atan(q.y, q.x) + k * 1.9 + t * 0.06 * (mod(k, 2.0) * 2.0 - 1.0);
    e = max(e, line(length(q) - 0.2 - 0.1 * k, 0.0012, px) * smoothstep(-0.45, 0.55, cos(a)) * (0.6 + 0.35 * sin(k * 5.0)));
  }
  for (int i = 0; i < 5; i++) {
    float k = float(i);
    float a = k * 0.83 + 0.4 + 0.05 * sin(t * 0.17 + k);
    vec2 n = vec2(cos(a), sin(a));
    float along = dot(p, vec2(-n.y, n.x)) - 0.15 * cos(k * 7.0);
    e = max(e, line(dot(p, n) - 0.3 * sin(k * 3.7 + 0.5), 0.001, px) * (1.0 - smoothstep(0.38, 0.72, abs(along))) * 0.55);
  }
  return e;
}

// Structure: a braced lattice still settling, and exact once everything lines up.
float structure(vec2 p, float px) {
  p += (1.0 - uOrder) * 0.026 * vec2(sin(p.y * 5.0 + uTime * 0.4), cos(p.x * 4.6 - uTime * 0.35));
  const float s = 0.18;
  float e = 0.0;
  for (int i = 0; i < 3; i++) {
    float a = float(i) * TAU / 6.0;
    e = max(e, line(abs(fract(dot(p, vec2(cos(a), sin(a))) / s + 0.5) - 0.5) * s, 0.0012, px));
  }
  // A joint wherever the members meet.
  float k = floor(p.x / s + 0.5);
  vec2 joint = vec2(k * s, (floor(p.y / (s * 1.1547) - k * 0.5 + 0.5) + k * 0.5) * s * 1.1547);
  vec2 q = abs(p);
  float hexagon = max(q.x, q.x * 0.5 + q.y * 0.866);
  float inside = 1.0 - smoothstep(0.805, 0.815, hexagon);
  return max(max(e * 0.6, disc(length(p - joint), 0.011, px)) * inside, line(hexagon - 0.81, 0.0022, px));
}

// A system: traces step from ring to ring and end in contacts.
float system(vec2 p, float px) {
  float r = length(p);
  float a = atan(p.y, p.x) / TAU + 1.0 / 72.0;
  float e = max(line(r - 0.635, 0.0032, px), line(r - 0.952, 0.0026, px));
  e = max(e, line(r - 0.79, 0.0012, px) * 0.5);
  const float n = 30.0;
  float id = mod(floor(a * n), n);
  float f = (fract(a * n) - 0.5) / n * TAU;
  float side = (mod(id * 7.0, 3.0) - 1.0) * 0.055;
  float bend = clamp((r - 0.74) / 0.075, 0.0, 1.0) * side;
  float trace = line((f - bend) * r, 0.0024, px) * step(0.635, r) * step(r, 0.882);
  float contact = line(length(vec2((f - side) * r, r - 0.899)) - 0.0165, 0.0028, px);
  float pad = mod(id, 3.0) < 0.5 ? disc(length(vec2(f * r, r - 0.69)), 0.016, px) : 0.0;
  return max(max(e, trace * 0.8), max(contact, pad));
}

// Resolved: exact circles, evenly stepped, make one rosette inside a ring of graduations.
float resolved(vec2 p, float px) {
  float r = length(p);
  float a = atan(p.y, p.x);
  const float s = TAU / 12.0;
  float f = mod(a + s * 0.5, s) - s * 0.5;
  float e = 0.0;
  for (int i = -3; i <= 3; i++) {
    float g = f + float(i) * s;
    e = max(e, line(length(r * vec2(cos(g), sin(g)) - vec2(0.5, 0.0)) - 0.29, 0.0028, px));
  }
  e = max(e, max(line(r - 0.21, 0.0045, px), line(r - 0.79, 0.0045, px)));
  float d = abs(fract(a / TAU * 72.0 - 0.5) - 0.5) / 72.0 * TAU * r;
  e = max(e, line(d, 0.0022, px) * step(0.86, r) * step(r, 0.93));
  return max(e, line(r - 0.94, 0.003, px));
}

void main() {
  vec3 V = normalize(uEye - vWorld);
  // Ground like a lens: slightly curved, so reflections bend and slide across it.
  vec3 N = normalize(mat3(uModel) * vec3(vAt * 0.5, 1.0));
  if (dot(N, V) < 0.0) N = -N;
  vec2 p = vAt / uRadius;
  float px = length(fwidth(p)) * 0.8;
  float r = length(p);
  float e = uPlate == 0 ? thought(p, px) : uPlate == 1 ? structure(p, px) : uPlate == 2 ? system(p, px) : resolved(p, px);

  // Engraved from the centre out, with a bright cutting edge.
  float cut = smoothstep(0.0, 0.05, uDrawn * 1.08 - r);
  float edge = exp(-abs(uDrawn * 1.08 - r) * 26.0) * step(uDrawn, 0.999);

  vec3 ink = uPlate == 3 ? vec3(1.0, 0.62, 0.20) : uPlate == 2 ? vec3(0.62, 0.83, 1.0) : vec3(0.34, 0.66, 1.0);
  float strength = uPlate == 0 ? 0.075 : uPlate == 1 ? 0.08 : uPlate == 2 ? 0.13 : 0.24;
  vec3 c = ink * strength * e * (cut + edge * 1.5);
  c += wave(vWorld) * (e * 0.62 + 0.025);
  // The core behind the glass lights its engraving.
  vec3 toCore = uCore - vWorld;
  c += WARM * uGlow * e * cut * 0.16 / (0.3 + dot(toCore, toCore));

  float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  vec3 body = studio(reflect(-V, N), 0.1) * (0.02 + 0.5 * fresnel) + vec3(0.001, 0.003, 0.008);
  body += COOL * 0.05 * smoothstep(0.9, 1.0, r);
  c = c * mix(1.0, 0.5, far(vWorld)) + body * uClear * mix(1.0, 0.5, far(vWorld));
  color = vec4(expose(c), (0.05 + 0.25 * fresnel) * uClear);
}`

// ---------------------------------------------------------------- the core

export const CORE_VERTEX = /* glsl */ `${HEAD}
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
uniform mat4 uView;
uniform mat4 uModel;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vLocal;
void main() {
  vec4 w = uModel * vec4(aPosition, 1.0);
  vWorld = w.xyz;
  vNormal = mat3(uModel) * aNormal;
  vLocal = aPosition;
  gl_Position = uView * w;
}`

export const CORE_FRAGMENT = /* glsl */ `${HEAD}${LIGHT}
in vec3 vWorld;
in vec3 vNormal;
in vec3 vLocal;
out vec4 color;
void main() {
  vec3 V = normalize(uEye - vWorld);
  vec3 N = normalize(vNormal);
  float nv = clamp(dot(N, V), 0.0, 1.0);
  vec3 q = vLocal * 15.0;
  float s = sin(q.x + uTime * 0.9 + sin(q.y * 1.3 - uTime * 0.7)) * sin(q.z * 1.1 - uTime * 0.6 + sin(q.x * 0.8));
  // Hottest where a facet faces you, amber toward the edges.
  vec3 c = mix(vec3(0.95, 0.36, 0.05), vec3(1.0, 0.78, 0.42), 0.15 + 0.25 * s + 0.65 * nv * nv) * (0.16 + 1.05 * pow(nv, 5.0));
  c += studio(reflect(-V, N), 0.08) * (0.08 + 0.9 * pow(1.0 - nv, 4.0));
  color = vec4(expose(c * (0.1 + 0.95 * uGlow)), 1.0);
}`

// ---------------------------------------------------------------- light in the air

/** A camera-facing glow around the core. */
export const GLOW_VERTEX = /* glsl */ `${HEAD}
const vec2 CORNER[4] = vec2[4](vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(-1.0, 1.0), vec2(1.0, 1.0));
uniform mat4 uView;
uniform vec3 uCore;
uniform float uSize;
out vec2 vAt;
void main() {
  vAt = CORNER[gl_VertexID];
  gl_Position = uView * vec4(uCore + vec3(vAt * uSize, 0.0), 1.0);
}`

export const GLOW_FRAGMENT = /* glsl */ `${HEAD}
in vec2 vAt;
uniform float uGlow;
out vec4 color;
void main() {
  float r = length(vAt);
  vec3 c = vec3(1.0, 0.66, 0.28) * (exp(-r * r * 46.0) * 0.22 + exp(-r * 6.5) * 0.30) + vec3(0.16, 0.40, 1.0) * exp(-r * r * 4.5) * 0.15;
  color = vec4(c * uGlow * max(1.0 - r, 0.0), 0.0);
}`

/**
 * What passes through the machine. Each streak is one instance whose whole path is a function of
 * time: adrift and unaligned on the way in, drawn onto a lattice as it crosses the plates, focused
 * through the core, and leaving as one of 37 exactly parallel lines.
 */
export const FLOW_VERTEX = /* glsl */ `${HEAD}
layout(location = 0) in vec4 aSeed;
layout(location = 1) in vec2 aSlot;
uniform mat4 uView;
uniform mat4 uModel;
uniform vec2 uScreen;    // in device pixels
uniform float uPixel;    // device pixels per CSS pixel
uniform float uTime;
uniform float uFlow;
out vec4 vColor;
out float vSide;

const float FROM = -3.3;
const float TO = 3.1;

float order(float z) { return smoothstep(-2.0, -0.75, z); }

vec3 path(float z) {
  float a = aSeed.z * TAU + z * (aSeed.w - 0.5) * 1.1;
  float r = 0.1 + 1.25 * sqrt(aSeed.y) * (0.75 + 0.25 * aSeed.w);
  vec2 wild = r * vec2(cos(a), sin(a));
  wild += 0.13 * vec2(sin(z * 3.1 + aSeed.w * 40.0 + uTime * 0.5), cos(z * 2.6 + aSeed.x * 37.0 - uTime * 0.4));
  float focus = z < 0.0 ? mix(2.6, 0.16, smoothstep(-1.5, -0.1, z)) : mix(0.16, 1.0, smoothstep(0.1, 0.75, z));
  return vec3(mix(wild, aSlot * focus, order(z)), z);
}

void main() {
  float u = fract(aSeed.x + uTime * 0.036);
  float z = mix(FROM, TO, u);
  float o = order(z);
  float reach = mix(0.016, 0.17, o);
  vec3 tilt = (vec3(aSeed.y, aSeed.z, aSeed.w) - 0.5) * 0.07 * (1.0 - o);
  vec4 head = uView * uModel * vec4(path(z + reach * 0.5) + tilt, 1.0);
  vec4 tail = uView * uModel * vec4(path(z - reach * 0.5) - tilt, 1.0);

  bool front = gl_VertexID > 1;
  vSide = (gl_VertexID & 1) == 0 ? -1.0 : 1.0;
  vec4 here = front ? head : tail;
  vec2 d = (head.xy / head.w - tail.xy / tail.w) * uScreen;
  vec2 n = length(d) > 0.001 ? normalize(vec2(-d.y, d.x)) : vec2(0.0, 1.0);
  float width = mix(1.5, 1.15, o) * uPixel;
  here.xy += n * vSide * (width + 1.0) / uScreen * here.w;
  gl_Position = here;

  float fade = smoothstep(FROM, FROM + 1.0, z) * (1.0 - smoothstep(TO - 1.7, TO, z));
  float twinkle = mix(0.65 + 0.35 * sin(uTime * 1.3 + aSeed.w * 50.0), 1.0, o);
  float bright = mix(0.3 + 0.45 * aSeed.w, 0.85, o) * (front ? 1.0 : mix(1.0, 0.0, o));
  vec3 c = mix(vec3(0.42, 0.72, 1.0), vec3(1.0, 0.76, 0.40), smoothstep(-0.12, 0.3, z));
  vColor = vec4(c, fade * twinkle * bright * uFlow);
}`

export const FLOW_FRAGMENT = /* glsl */ `${HEAD}
in vec4 vColor;
in float vSide;
out vec4 color;
void main() {
  float a = vColor.a * (1.0 - smoothstep(0.35, 1.0, abs(vSide)));
  color = vec4(vColor.rgb * a, 0.0);
}`

/** Centre lines, drawn as on any engineering drawing: long dash, gap, short dash, gap. */
export const AXES_VERTEX = /* glsl */ `${HEAD}
layout(location = 0) in vec3 aFrom;
layout(location = 1) in vec3 aTo;
uniform mat4 uView;
uniform mat4 uModel;
uniform vec2 uScreen;
uniform float uPixel;
uniform float uBuilt;
out vec2 vAt;       // along the line: in lengths from its middle, and −1 to 1
out float vSide;
void main() {
  vec3 middle = (aFrom + aTo) * 0.5;
  vec3 from = mix(middle, aFrom, uBuilt);
  vec3 to = mix(middle, aTo, uBuilt);
  vec4 a = uView * uModel * vec4(from, 1.0);
  vec4 b = uView * uModel * vec4(to, 1.0);
  bool end = gl_VertexID > 1;
  vSide = (gl_VertexID & 1) == 0 ? -1.0 : 1.0;
  vec4 here = end ? b : a;
  vec2 d = (b.xy / b.w - a.xy / a.w) * uScreen;
  here.xy += normalize(vec2(-d.y, d.x)) * vSide * (0.6 * uPixel + 1.0) / uScreen * here.w;
  gl_Position = here;
  float s = end ? 1.0 : -1.0;
  vAt = vec2(s * length(to - from) * 0.5, s);
}`

export const AXES_FRAGMENT = /* glsl */ `${HEAD}
in vec2 vAt;
in float vSide;
uniform float uBuilt;
out vec4 color;
void main() {
  float x = mod(abs(vAt.x) + 0.055, 0.17);
  float px = fwidth(vAt.x);
  float dash = 1.0 - smoothstep(0.11 - px, 0.11, x) + smoothstep(0.13 - px, 0.13, x) * (1.0 - smoothstep(0.15 - px, 0.15, x));
  float a = dash * (1.0 - smoothstep(0.3, 1.0, abs(vSide))) * (1.0 - smoothstep(0.8, 1.0, abs(vAt.y))) * 0.5 * uBuilt;
  color = vec4(vec3(0.56, 0.78, 1.0) * a, 0.0);
}`
