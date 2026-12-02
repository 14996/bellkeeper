/* 钟楼旅馆 — level construction, props, interactables. */

import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { DORM_DESIGNS, FLOOR_SPECS, ROOM_BAYS, roomsForFloor, layoutForRoom } from './level-data.js';

export { DORM_DESIGNS, FLOOR_SPECS, ROOM_MANIFEST, ROOM_BAYS } from './level-data.js';

export const ROOM_W = 10.5;
export const ROOM_HALF_W = ROOM_W / 2;
export const ROOM_D = 15.1;
export const ROOM_CENTER_Z = ROOM_D / 2;
export const ROOM_X = ROOM_BAYS;
export const ROOM_DEPTH = ROOM_D;
// Defaults for legacy/showcase helpers. Playable rooms take their shell, door
// and lamp values from level-data.js (ROOM_MANIFEST), not from these constants.
export const WALL_H = 3.2;
export const FLOOR_H = 4.2;
export const FLOOR_YS = [-4.2, 0, 4.2, 8.4];
export const CORRIDOR_HALF = 2.02;
export const BUILDING_X = 22.1;
export const BUILDING_Z = 17.1;
export const STAIR_X0 = 22.1;
export const STAIR_X1 = 29.0;

const ROOM_DESIGNS = [
  { number: '101', name: '松木房', en: 'PINE ROOM', side: 1, wall: 0x4d5b48, accent: 0x8b6a44, light: 0xffd6a0, style: 'pine' },
  { number: '102', name: '镜中房', en: 'MIRROR ROOM', side: 1, wall: 0x46525d, accent: 0x7d8b96, light: 0xbfd8ee, style: 'mirror' },
  { number: '103', name: '儿童房', en: 'CHILD ROOM', side: 1, wall: 0x5c4448, accent: 0xa86e5d, light: 0xffb58f, style: 'child' },
  { number: '104', name: '钟表房', en: 'CLOCK ROOM', side: 1, wall: 0x5c503c, accent: 0xb08a4e, light: 0xffcf83, style: 'clock' },
  { number: '105', name: '储藏室', en: 'STORE ROOM', side: 1, wall: 0x464640, accent: 0x77705f, light: 0xe7d3a6, style: 'storage' },
  { number: '201', name: '蓝调房', en: 'BLUE ROOM', side: -1, wall: 0x394b5a, accent: 0x6e8fa4, light: 0x9cc7e6, style: 'blue' },
  { number: '202', name: '浴室房', en: 'BATH ROOM', side: -1, wall: 0x4b5653, accent: 0x8d9c94, light: 0xd9e7dd, style: 'bath' },
  { number: '203', name: '书房', en: 'STUDY', side: -1, wall: 0x4f4234, accent: 0x9a7952, light: 0xffce91, style: 'study' },
  { number: '204', name: '空房', en: 'EMPTY ROOM', side: -1, wall: 0x44423e, accent: 0x6c675e, light: 0xc7c1b3, style: 'empty' },
  { number: '205', name: '阁楼房', en: 'ATTIC ROOM', side: -1, wall: 0x4b4439, accent: 0x806b4d, light: 0xffc47d, style: 'attic' },
];

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeTexture(w, h, draw, rx = 1, ry = 1, srgb = true) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Height maps are sampled by both bump mapping and the parallax shader.  They
// must stay in linear space, hence srgb=false.
function makeWoodHeight() {
  return makeTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#9a9a9a';
    c.fillRect(0, 0, w, h);
    const r = mulberry32(88);
    for (let y = 0; y < h; y += 64) {
      c.fillStyle = '#242424';
      c.fillRect(0, y, w, 4);
      c.fillStyle = 'rgba(245,245,245,0.22)';
      c.fillRect(0, y + 4, w, 1);
      for (let i = 0; i < 24; i++) {
        const yy = y + 9 + r() * 49;
        c.strokeStyle = `rgba(40,40,40,${0.12 + r() * 0.2})`;
        c.lineWidth = 0.8 + r() * 1.8;
        c.beginPath();
        c.moveTo(0, yy);
        c.bezierCurveTo(w * 0.3, yy + r() * 4 - 2, w * 0.7, yy + r() * 4 - 2, w, yy);
        c.stroke();
      }
    }
    for (let x = 0; x < w; x += 64) {
      c.fillStyle = 'rgba(30,30,30,0.75)';
      c.fillRect(x, 0, 2, h);
    }
    for (let i = 0; i < 120; i++) {
      c.fillStyle = r() > 0.5 ? 'rgba(35,35,35,0.18)' : 'rgba(230,230,230,0.14)';
      c.beginPath();
      c.ellipse(r() * w, r() * h, 2 + r() * 8, 1 + r() * 3, r() * 3, 0, Math.PI * 2);
      c.fill();
    }
  }, 1, 1, false);
}

function makeCarpetHeight() {
  return makeTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#858585';
    c.fillRect(0, 0, w, h);
    const r = mulberry32(31);
    for (let i = 0; i < 2600; i++) {
      const x = r() * w;
      const y = r() * h;
      const a = r() * Math.PI;
      c.strokeStyle = r() > 0.5 ? 'rgba(45,45,45,0.22)' : 'rgba(220,220,220,0.2)';
      c.lineWidth = 1 + r() * 2.2;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * (2 + r() * 7), y + Math.sin(a) * (2 + r() * 7));
      c.stroke();
    }
    c.fillStyle = '#333333';
    c.fillRect(0, 0, w, 16);
    c.fillRect(0, h - 16, w, 16);
    c.fillRect(0, 0, 16, h);
    c.fillRect(w - 16, 0, 16, h);
    const g = c.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, 360);
    g.addColorStop(0, 'rgba(30,30,30,0)');
    g.addColorStop(1, 'rgba(30,30,30,0.28)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }, 1, 1, false);
}

function makeWallpaperHeight() {
  return makeTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#8d8d8d';
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(38,38,38,0.55)';
    for (let x = 0; x < w; x += 32) c.fillRect(x, 0, 2, h);
    c.strokeStyle = 'rgba(42,42,42,0.5)';
    c.lineWidth = 1.2;
    for (let y = 18; y < h; y += 64) {
      for (let x = 16; x < w; x += 64) {
        c.beginPath();
        c.moveTo(x, y - 13);
        c.lineTo(x + 13, y);
        c.lineTo(x, y + 13);
        c.lineTo(x - 13, y);
        c.closePath();
        c.stroke();
        c.beginPath();
        c.arc(x, y, 3.2, 0, Math.PI * 2);
        c.fillStyle = 'rgba(45,45,45,0.5)';
        c.fill();
      }
    }
    const r = mulberry32(19);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = r() > 0.5 ? 'rgba(45,45,45,0.1)' : 'rgba(235,235,235,0.09)';
      c.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
    }
  }, 1, 1, false);
}

function makeStone() {
  return makeTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#4f4b42';
    c.fillRect(0, 0, w, h);
    const r = mulberry32(51);
    const rows = 5;
    const rowH = h / rows;
    for (let row = 0; row < rows; row++) {
      const y = row * rowH;
      let x = -12 - r() * 74;
      while (x < w + 20) {
        const bw = 68 + r() * 82;
        const inset = 4 + r() * 4;
        const j = () => (r() - 0.5) * 3.2;
        const pts = [
          [x + inset + j(), y + inset + j()],
          [x + bw - inset + j(), y + inset + j()],
          [x + bw - inset + j(), y + rowH - inset + j()],
          [x + inset + j(), y + rowH - inset + j()],
        ];
        const v = 106 + Math.floor(r() * 38);
        c.beginPath();
        c.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < 4; i++) c.lineTo(pts[i][0], pts[i][1]);
        c.closePath();
        c.fillStyle = `rgb(${v + 12}, ${v + 8}, ${v - 3})`;
        c.fill();
        c.save();
        c.clip();
        const g = c.createLinearGradient(0, y, 0, y + rowH);
        g.addColorStop(0, 'rgba(236,228,207,0.17)');
        g.addColorStop(0.35, 'rgba(236,228,207,0.03)');
        g.addColorStop(1, 'rgba(0,0,0,0.24)');
        c.fillStyle = g;
        c.fillRect(x, y, bw, rowH);
        for (let k = 0; k < 18; k++) {
          c.fillStyle = r() > 0.5 ? 'rgba(18,17,14,0.14)' : 'rgba(210,202,180,0.07)';
          c.fillRect(x + r() * bw, y + r() * rowH, 2 + r() * 12, 1 + r() * 3);
        }
        c.restore();
        c.strokeStyle = 'rgba(15,14,12,0.97)';
        c.lineWidth = 4.5 + r() * 2;
        c.stroke();
        c.strokeStyle = 'rgba(210,201,180,0.2)';
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(pts[0][0] + 2, pts[0][1] + 1);
        c.lineTo(pts[1][0] - 2, pts[1][1] + 1);
        c.stroke();
        if (r() > 0.72) {
          c.strokeStyle = 'rgba(10,10,9,0.4)';
          c.lineWidth = 1;
          const cx = x + r() * bw, cy = y + r() * rowH;
          c.beginPath();
          c.moveTo(cx, cy);
          c.lineTo(cx + r() * 26 - 13, cy + 9 + r() * 22);
          c.lineTo(cx + r() * 34 - 17, cy + 24 + r() * 24);
          c.stroke();
        }
        x += bw;
      }
    }
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = r() > 0.5 ? 'rgba(20,19,16,0.11)' : 'rgba(194,188,170,0.07)';
      c.fillRect(r() * w, r() * h, 1 + r() * 5, 1 + r() * 4);
    }
  });
}

function makeStoneHeight() {
  return makeTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#1d1d1d';
    c.fillRect(0, 0, w, h);
    const r = mulberry32(52);
    const rows = 5;
    const rowH = h / rows;
    for (let row = 0; row < rows; row++) {
      const y = row * rowH;
      let x = -12 - r() * 74;
      while (x < w + 20) {
        const bw = 68 + r() * 82;
        const inset = 4 + r() * 4;
        const j = () => (r() - 0.5) * 3.2;
        const pts = [
          [x + inset + j(), y + inset + j()],
          [x + bw - inset + j(), y + inset + j()],
          [x + bw - inset + j(), y + rowH - inset + j()],
          [x + inset + j(), y + rowH - inset + j()],
        ];
        const v = 150 + Math.floor(r() * 38);
        c.beginPath();
        c.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < 4; i++) c.lineTo(pts[i][0], pts[i][1]);
        c.closePath();
        c.fillStyle = `rgb(${v}, ${v}, ${v})`;
        c.fill();
        c.save();
        c.clip();
        for (let k = 0; k < 24; k++) {
          const n = 130 + Math.floor(r() * 90);
          c.fillStyle = `rgb(${n}, ${n}, ${n})`;
          c.fillRect(x + r() * bw, y + r() * rowH, 2 + r() * 16, 1 + r() * 4);
        }
        c.fillStyle = 'rgba(255,255,255,0.55)';
        c.fillRect(x, y + 2, bw, 3);
        c.fillStyle = 'rgba(0,0,0,0.55)';
        c.fillRect(x, y + rowH - 7, bw, 4);
        c.restore();
        c.strokeStyle = '#0c0c0c';
        c.lineWidth = 7;
        c.stroke();
        x += bw;
      }
    }
  }, 1, 1, false);
}

function makeNormalFromHeight(heightTex, strength = 2.2) {
  const src = heightTex.image;
  const w = src.width;
  const h = src.height;
  const sctx = src.getContext('2d');
  const data = sctx.getImageData(0, 0, w, h).data;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const out = ctx.createImageData(w, h);
  const at = (x, y) => data[((y + h) % h * w + (x + w) % w) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      const i = (y * w + x) * 4;
      out.data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      out.data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out.data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out.data[i + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// True parallax: shift the sampled UV by the tangent-space view direction and
// the height map.  Three has no built-in parallax for MeshStandardMaterial, so
// patch map/normal/roughness lookups with the offset UV.  The map's own
// repeat/offset is preserved via vMapUv captured in the vertex shader.
function enableParallax(material, heightTex, normalTex, scale = 0.02, normalScale = 0.9) {
  if (normalTex) {
    material.normalMap = normalTex;
    material.normalScale = new THREE.Vector2(normalScale, normalScale);
  }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uParallaxMap = { value: heightTex };
    shader.uniforms.uParallaxScale = { value: scale };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vParallaxUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n\tvParallaxUv = vMapUv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uParallaxMap;
uniform float uParallaxScale;
varying vec2 vParallaxUv;
vec2 shParallaxOffset(vec2 uv) {
  vec3 dp1 = dFdx(vViewPosition);
  vec3 dp2 = dFdy(vViewPosition);
  vec2 duv1 = dFdx(vParallaxUv);
  vec2 duv2 = dFdy(vParallaxUv);
  vec3 T = normalize(dp1 * duv2.y - dp2 * duv1.y);
  vec3 B = normalize(-dp1 * duv2.x + dp2 * duv1.x);
  vec3 N = normalize(cross(dp1, dp2));
  vec3 V = normalize(vViewPosition);
  if (dot(N, V) < 0.0) N = -N;
  vec3 viewTS = vec3(dot(V, T), dot(V, B), dot(V, N));
  float h = texture2D(uParallaxMap, uv).r;
  return -viewTS.xy / max(abs(viewTS.z), 0.28) * (h - 0.5) * uParallaxScale;
}`)
      .replace('void main() {', 'void main() {\n\tvec2 shParallaxUv = vParallaxUv + shParallaxOffset(vParallaxUv);');
    // Patch the standard chunks themselves instead of renaming every
    // occurrence of the varyings: renaming the declarations too would
    // redeclare shParallaxUv and fail shader compilation (black materials).
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace(/vMapUv/g, 'shParallaxUv'))
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(/vNormalMapUv/g, 'shParallaxUv'))
      .replace('#include <roughnessmap_fragment>', THREE.ShaderChunk.roughnessmap_fragment.replace(/vRoughnessMapUv/g, 'shParallaxUv'));
  };
  material.customProgramCacheKey = () => 'sh-parallax-v3';
  material.needsUpdate = true;
}

function makeWallpaper() {
  return makeTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#c9c0ae';
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(92, 82, 68, 0.16)';
    for (let x = 0; x < w; x += 32) c.fillRect(x, 0, 2, h);
    c.strokeStyle = 'rgba(88, 77, 62, 0.28)';
    c.lineWidth = 1.3;
    for (let y = 18; y < h; y += 64) {
      for (let x = 16; x < w; x += 64) {
        c.beginPath();
        c.moveTo(x, y - 13);
        c.lineTo(x + 13, y);
        c.lineTo(x, y + 13);
        c.lineTo(x - 13, y);
        c.closePath();
        c.stroke();
        c.beginPath();
        c.arc(x, y, 3.2, 0, Math.PI * 2);
        c.fillStyle = 'rgba(88, 77, 62, 0.2)';
        c.fill();
      }
    }
    const r = mulberry32(19);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = r() > 0.5 ? 'rgba(72, 62, 49, 0.045)' : 'rgba(245, 238, 220, 0.035)';
      c.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
    }
    const grad = c.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(35, 28, 20, 0.22)');
    grad.addColorStop(0.45, 'rgba(35, 28, 20, 0)');
    grad.addColorStop(1, 'rgba(35, 28, 20, 0.28)');
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
  });
}

function makeCarpet() {
  return makeTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#5b211d';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#2b0e0d';
    c.fillRect(0, 0, w, 18);
    c.fillRect(0, h - 18, w, 18);
    c.fillRect(0, 0, 18, h);
    c.fillRect(w - 18, 0, 18, h);
    c.strokeStyle = 'rgba(191, 143, 83, 0.16)';
    c.lineWidth = 2;
    for (let y = 34; y < h - 20; y += 58) {
      for (let x = 34; x < w - 20; x += 72) {
        c.beginPath();
        c.moveTo(x, y - 18);
        c.quadraticCurveTo(x + 20, y - 6, x, y + 18);
        c.quadraticCurveTo(x - 20, y + 6, x, y - 18);
        c.stroke();
      }
    }
    const r = mulberry32(4);
    for (let i = 0; i < 7000; i++) {
      const x = r() * w;
      const y = r() * h;
      c.strokeStyle = r() > 0.5 ? 'rgba(22, 5, 5, 0.2)' : 'rgba(205, 146, 94, 0.1)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + (r() - 0.5) * 1.6, y + 2 + r() * 5);
      c.stroke();
    }
    for (let i = 0; i < 3200; i++) {
      c.fillStyle = r() > 0.5 ? 'rgba(18, 3, 3, 0.14)' : 'rgba(210, 150, 96, 0.07)';
      c.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 3);
    }
    const g = c.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, 340);
    g.addColorStop(0, 'rgba(140, 70, 40, 0.06)');
    g.addColorStop(1, 'rgba(10, 2, 2, 0.22)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
}

function makeWood() {
  return makeTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#7e5a3b';
    c.fillRect(0, 0, w, h);
    const r = mulberry32(8);
    for (let y = 0; y < h; y += 64) {
      c.fillStyle = 'rgba(34, 22, 13, 0.22)';
      c.fillRect(0, y, w, 2);
      c.fillStyle = 'rgba(225, 190, 140, 0.045)';
      c.fillRect(0, y + 2, w, 1);
      for (let i = 0; i < 30; i++) {
        c.strokeStyle = `rgba(45, 26, 14, ${0.04 + r() * 0.08})`;
        c.lineWidth = 1;
        c.beginPath();
        const yy = y + 6 + r() * 52;
        c.moveTo(0, yy);
        c.bezierCurveTo(w * 0.3, yy + r() * 5 - 2.5, w * 0.7, yy + r() * 5 - 2.5, w, yy);
        c.stroke();
      }
    }
    for (let x = 0; x < w; x += 64) {
      c.fillStyle = 'rgba(36, 21, 11, 0.16)';
      c.fillRect(x, 0, 1.5, h);
    }
    for (let i = 0; i < 12; i++) {
      c.fillStyle = 'rgba(30, 17, 9, 0.1)';
      c.beginPath();
      c.ellipse(r() * w, r() * h, 5 + r() * 16, 2 + r() * 6, r() * 3, 0, Math.PI * 2);
      c.fill();
    }
  });
}

function makeTile() {
  return makeTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#a9aa9d';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(60, 65, 58, 0.55)';
    c.lineWidth = 3;
    for (let x = 0; x <= w; x += 64) {
      c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke();
    }
    for (let y = 0; y <= h; y += 64) {
      c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke();
    }
    const r = mulberry32(13);
    for (let i = 0; i < 500; i++) {
      c.fillStyle = r() > 0.5 ? 'rgba(55, 60, 52, 0.07)' : 'rgba(235, 238, 225, 0.06)';
      c.fillRect(r() * w, r() * h, 1 + r() * 7, 1 + r() * 7);
    }
  });
}

function makeCeiling() {
  return makeTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#7d7668';
    c.fillRect(0, 0, w, h);
    const r = mulberry32(23);
    for (let i = 0; i < 500; i++) {
      c.fillStyle = r() > 0.4 ? 'rgba(40, 34, 26, 0.05)' : 'rgba(230, 224, 207, 0.045)';
      c.fillRect(r() * w, r() * h, 1 + r() * 9, 1 + r() * 9);
    }
    c.strokeStyle = 'rgba(50, 44, 35, 0.12)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(w * 0.22, h * 0.68, 22, 0, Math.PI * 2);
    c.arc(w * 0.7, h * 0.3, 35, 0, Math.PI * 2);
    c.stroke();
  });
}

function makePainting(seed, warm) {
  return makeTexture(256, 320, (c, w, h) => {
    const r = mulberry32(seed);
    const grad = c.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, warm ? '#33241a' : '#1d2226');
    grad.addColorStop(0.55, warm ? '#1b120d' : '#10161a');
    grad.addColorStop(1, '#080706');
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(199, 181, 149, 0.55)';
    c.beginPath();
    c.ellipse(w * 0.5, h * 0.38, 43, 58, r() * 0.2 - 0.1, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(40, 25, 18, 0.8)';
    c.beginPath();
    c.ellipse(w * 0.5, h * 0.31, 48, 35, 0, Math.PI, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(18, 8, 6, 0.95)';
    c.beginPath(); c.ellipse(w * 0.44, h * 0.36, 5, 3.2, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(w * 0.57, h * 0.36, 5, 3.2, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(35, 14, 10, 0.65)';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(w * 0.45, h * 0.48);
    c.quadraticCurveTo(w * 0.5, h * 0.51, w * 0.56, h * 0.47);
    c.stroke();
    c.fillStyle = 'rgba(70, 45, 31, 0.6)';
    c.beginPath();
    c.moveTo(w * 0.2, h);
    c.lineTo(w * 0.32, h * 0.66);
    c.quadraticCurveTo(w * 0.5, h * 0.57, w * 0.69, h * 0.66);
    c.lineTo(w * 0.82, h);
    c.closePath();
    c.fill();
    for (let i = 0; i < 30; i++) {
      c.strokeStyle = `rgba(220, 200, 170, ${0.02 + r() * 0.04})`;
      c.lineWidth = 0.7;
      c.beginPath();
      c.moveTo(r() * w, r() * h);
      c.lineTo(r() * w, r() * h);
      c.stroke();
    }
    c.fillStyle = 'rgba(0, 0, 0, 0.3)';
    c.fillRect(0, 0, w, 10);
    c.fillRect(0, h - 10, w, 10);
  });
}

function makeSign(number) {
  return makeTexture(256, 112, (c, w, h) => {
    c.fillStyle = '#0a0a0b';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#8e7348';
    c.lineWidth = 5;
    c.strokeRect(7, 7, w - 14, h - 14);
    c.strokeStyle = 'rgba(201, 165, 92, 0.28)';
    c.lineWidth = 1;
    c.strokeRect(14, 14, w - 28, h - 28);
    c.fillStyle = '#c9a55c';
    c.font = '54px Georgia, serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(number, w / 2, h / 2 + 3);
    c.fillStyle = 'rgba(201, 165, 92, 0.48)';
    c.font = '12px monospace';
    c.fillText('SUITE', w / 2, h - 23);
  });
}

function makePaper() {
  return makeTexture(256, 320, (c, w, h) => {
    c.fillStyle = '#b7a98f';
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(80, 70, 54, 0.16)';
    for (let i = 0; i < 10; i++) c.fillRect(20, 35 + i * 24, w - 40, 1.4);
    c.fillStyle = 'rgba(90, 78, 58, 0.62)';
    c.font = '16px Georgia, serif';
    c.fillText('FRONT DESK', 28, 62);
    c.font = '12px Georgia, serif';
    for (let i = 0; i < 7; i++) {
      c.fillStyle = 'rgba(65, 55, 40, 0.75)';
      c.fillRect(28, 100 + i * 24, 90 + (i * 37) % 90, 2);
    }
    c.strokeStyle = 'rgba(125, 38, 28, 0.7)';
    c.lineWidth = 3;
    c.beginPath(); c.arc(w - 58, h - 55, 18, 0, Math.PI * 2); c.stroke();
    c.font = '10px Georgia, serif';
    c.fillStyle = 'rgba(125, 38, 28, 0.8)';
    c.fillText('NIGHT', w - 78, h - 50);
  });
}

export class World {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;
    this.rooms = [];
    this.doors = [];
    this.hitboxes = [];
    this.colliders = [];
    this.solidMeshes = [];
    this.occluders = [];
    this.keys = [];
    this.pickups = [];
    this.time = 0;
    this.monsterRoom = null;
    this.keyRooms = [];
    this.exitDoor = null;

    this.tex = {
      wall: makeWallpaper(),
      carpet: makeCarpet(),
      wood: makeWood(),
      tile: makeTile(),
      ceiling: makeCeiling(),
      stone: makeStone(),
      wallHeight: makeWallpaperHeight(),
      carpetHeight: makeCarpetHeight(),
      woodHeight: makeWoodHeight(),
      stoneHeight: makeStoneHeight(),
    };
    this.tex.wallNormal = makeNormalFromHeight(this.tex.wallHeight, 1.6);
    this.tex.carpetNormal = makeNormalFromHeight(this.tex.carpetHeight, 2.7);
    this.tex.woodNormal = makeNormalFromHeight(this.tex.woodHeight, 2.0);
    this.tex.stoneNormal = makeNormalFromHeight(this.tex.stoneHeight, 3.2);

    this.mats = {
      woodDark: new THREE.MeshStandardMaterial({ color: 0x2a1b12, roughness: 0.82 }),
      wood: new THREE.MeshStandardMaterial({ color: 0x5f422b, roughness: 0.8 }),
      woodLight: new THREE.MeshStandardMaterial({ color: 0x8c6848, roughness: 0.78 }),
      brass: new THREE.MeshStandardMaterial({ color: 0xa8874f, roughness: 0.3, metalness: 0.85 }),
      metal: new THREE.MeshStandardMaterial({ color: 0x4b4a45, roughness: 0.35, metalness: 0.7 }),
      black: new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.95 }),
      fabric: new THREE.MeshStandardMaterial({ color: 0x3f332e, roughness: 1 }),
      paper: new THREE.MeshStandardMaterial({ map: makePaper(), roughness: 0.95 }),
      mirror: new THREE.MeshStandardMaterial({ color: 0x838c8b, roughness: 0.13, metalness: 0.9 }),
      tile: new THREE.MeshStandardMaterial({ map: this.tex.tile, color: 0x9ba39a, roughness: 0.4 }),
    };

    this.scene.background = new THREE.Color(0x05070a);
    this.scene.fog = new THREE.FogExp2(0x05070a, 0.042);

    this.build();
    this.bake();
  }

  /**
   * A diegetic scale model of the hotel on the foyer console table.
   * The Blender blockout is authored in metres, so keep it tiny but readable,
   * and never let its meshes take part in the gameplay collision bake.
   */
  installFrameworkModel() {
    const loader = new GLTFLoader();
    loader.load('./assets/framework_blockout.glb', (gltf) => {
      const source = gltf.scene;
      source.updateMatrixWorld(true);
      const geometries = [];
      source.traverse((o) => {
        if (!o.isMesh || Array.isArray(o.material)) return;
        const src = o.geometry;
        if (!src.attributes.position) return;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', src.attributes.position.clone());
        if (src.attributes.normal) geo.setAttribute('normal', src.attributes.normal.clone());
        if (src.index) geo.setIndex(src.index.clone());
        const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
        nonIndexed.applyMatrix4(o.matrixWorld);
        geometries.push(nonIndexed);
      });

      const merged = mergeGeometries(geometries, false);
      if (!merged) {
        console.warn('[Bellkeeper] framework model merge failed');
        return;
      }
      merged.computeBoundingBox();

      // A single warm-bronze batch keeps this display piece at one draw call.
      const material = new THREE.MeshStandardMaterial({
        color: 0xc99d68,
        metalness: 0.08,
        roughness: 0.52,
        side: THREE.DoubleSide,
      });
      const model = new THREE.Mesh(merged, material);
      model.castShadow = false;
      model.receiveShadow = true;

      const size = new THREE.Vector3();
      merged.boundingBox.getSize(size);
      const longest = Math.max(size.x, size.z) || 1;
      model.scale.setScalar(0.95 / longest);
      model.rotation.y = -0.38;
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const pad = this.modelPedestal || { x: 2.32, z: 1.05, top: 0.8 };
      model.position.set(
        pad.x - (box.min.x + box.max.x) * 0.5,
        pad.top - box.min.y,
        pad.z - (box.min.z + box.max.z) * 0.5,
      );
      this.scene.add(model);
      this.buildingModel = model;
      console.info('[Bellkeeper] framework model loaded', {
        batches: 1,
        triangles: merged.attributes.position.count / 3,
      });
    }, undefined, (err) => {
      console.warn('[Bellkeeper] framework model failed to load', err);
    });
  }

  addBox(parent, w, h, d, mat, x, y, z, solid = false) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    if (solid) this.solidMeshes.push(mesh);
    return mesh;
  }

  // Wall line-of-sight check for interaction.  Hitboxes live on layer 2 so the
  // normal interaction ray ignores walls; without this check a wardrobe can be
  // used through the partition.  Only room shell/partition walls are tested so
  // furniture still does not block legitimate bed/wardrobe interactions.
  occluded(origin, target) {
    if (!this._losRay) {
      this._losRay = new THREE.Raycaster();
      this._losDir = new THREE.Vector3();
    }
    this._losDir.subVectors(target, origin);
    const dist = this._losDir.length();
    if (dist < 0.08) return false;
    this._losDir.multiplyScalar(1 / dist);
    this._losRay.set(origin, this._losDir);
    this._losRay.near = 0.02;
    this._losRay.far = dist - 0.035;
    return this._losRay.intersectObjects(this.occluders, false).length > 0;
  }

  wallMat(color, rx = 2, ry = 1.2) {
    const map = this.tex.wall.clone();
    map.needsUpdate = true;
    map.repeat.set(rx, ry);
    const height = this.tex.wallHeight.clone();
    height.needsUpdate = true;
    height.repeat.copy(map.repeat);
    const normal = this.tex.wallNormal.clone();
    normal.needsUpdate = true;
    normal.repeat.copy(map.repeat);
    const mat = new THREE.MeshStandardMaterial({ map, color, roughness: 0.96 });
    enableParallax(mat, height, normal, 0.03, 1.1);
    return mat;
  }

  floorMat(rx = 2.4, ry = 2.4) {
    const map = this.tex.wood.clone();
    map.needsUpdate = true;
    map.repeat.set(rx, ry);
    const height = this.tex.woodHeight.clone();
    height.needsUpdate = true;
    height.repeat.copy(map.repeat);
    const normal = this.tex.woodNormal.clone();
    normal.needsUpdate = true;
    normal.repeat.copy(map.repeat);
    const mat = new THREE.MeshStandardMaterial({ map, color: 0x8b6b4d, roughness: 0.72 });
    enableParallax(mat, height, normal, 0.026, 1.3);
    return mat;
  }

  carpetMat(rx = 8, ry = 1.4) {
    const map = this.tex.carpet.clone();
    map.needsUpdate = true;
    map.repeat.set(rx, ry);
    const height = this.tex.carpetHeight.clone();
    height.needsUpdate = true;
    height.repeat.copy(map.repeat);
    const normal = this.tex.carpetNormal.clone();
    normal.needsUpdate = true;
    normal.repeat.copy(map.repeat);
    const mat = new THREE.MeshStandardMaterial({ map, color: 0xa77b5f, roughness: 0.9 });
    enableParallax(mat, height, normal, 0.04, 1.6);
    return mat;
  }

  stoneMat(rx = 2, ry = 1.2, color = 0x8f8a7d) {
    const map = this.tex.stone.clone();
    map.needsUpdate = true;
    map.repeat.set(rx, ry);
    const height = this.tex.stoneHeight.clone();
    height.needsUpdate = true;
    height.repeat.copy(map.repeat);
    const normal = this.tex.stoneNormal.clone();
    normal.needsUpdate = true;
    normal.repeat.copy(map.repeat);
    const mat = new THREE.MeshStandardMaterial({ map, color: 0xf0ece1, roughness: 0.86 });
    enableParallax(mat, height, normal, 0.032, 1.6);
    return mat;
  }

  ceilingMat(rx = 3, ry = 3) {
    const map = this.tex.ceiling.clone();
    map.needsUpdate = true;
    map.repeat.set(rx, ry);
    return new THREE.MeshStandardMaterial({ map, color: 0x8f8879, roughness: 1 });
  }

  build() {
    this.scene.add(new THREE.HemisphereLight(0x384250, 0x060504, 0.42));
    this.scene.fog = new THREE.FogExp2(0x05070a, 0.028);
    this.buildDormitory();
  }

  /* Dormitory layout ------------------------------------------------------ */

  buildDormitory() {
    for (const floorSpec of FLOOR_SPECS) {
      this.buildFloorShell(floorSpec.base, floorSpec.floor, floorSpec.wallTint);
      this.buildFloorCorridor(floorSpec.base, floorSpec.floor, floorSpec.basement, floorSpec);
      this.buildRoomsForFloor(floorSpec);
    }

    this.buildFoyer();
    this.buildStairwell(1);
    this.buildStairwell(-1);
    this.buildCorridorProps();
  }

  buildFloorShell(base, floor, wallTint) {
    const slab = this.addBox(
      this.scene, BUILDING_X * 2, 0.12, BUILDING_Z * 2,
      new THREE.MeshStandardMaterial({ map: this.tex.wood.clone(), color: 0x6f563f, roughness: 0.86 }),
      0, base - 0.06, 0, false
    );
    slab.receiveShadow = true;
    this.addBox(this.scene, BUILDING_X * 2, 0.08, BUILDING_Z * 2, this.ceilingMat(10, 4), 0, base + 3.22, 0, false);

    // Back wall of every room on both sides.
    for (const side of [1, -1]) {
      this.addBox(this.scene, BUILDING_X * 2, WALL_H, 0.2,
        this.wallMat(wallTint, 12, 1.25), 0, base + WALL_H / 2, side * (BUILDING_Z + 0.12), true);
    }
  }

  buildFloorCorridor(base, floor, basement, floorSpec = null) {
    const corridorLight = floorSpec?.corridorLight ?? (basement ? 0x9fb6c8 : 0xffc785);
    const corridorIntensity = floorSpec?.corridorIntensity ?? (basement ? 12 : 20);
    const carpet = this.carpetMat(12, 1.2);
    this.addBox(this.scene, BUILDING_X * 2 - 0.2, 0.03, 4.0, carpet, 0, base + 0.015, 0, false);

    for (const side of [1, -1]) {
      const z = side * CORRIDOR_HALF;
      const gaps = ROOM_X.map((cx) => [cx - 0.68, cx + 0.68]);
      if (floor === 1 && side === -1) gaps.push([-1.1, 1.1]);
      gaps.sort((a, b) => a[0] - b[0]);
      let cursor = -BUILDING_X;
      const segments = [];
      for (const [a, b] of gaps) {
        const lo = Math.max(-BUILDING_X, a);
        const hi = Math.min(BUILDING_X, b);
        if (lo > cursor) segments.push([cursor, lo]);
        cursor = Math.max(cursor, hi);
      }
      if (cursor < BUILDING_X) segments.push([cursor, BUILDING_X]);

      for (const [a, b] of segments) {
        const w = b - a;
        if (w <= 0.01) continue;
        this.addBox(this.scene, w, WALL_H, 0.18,
          this.wallMat(basement ? 0x3d4344 : 0x5a5749, w / 2.2, 1.25),
          (a + b) / 2, base + WALL_H / 2, z, true);
        this.addBox(this.scene, w, 0.16, 0.07, this.mats.woodDark, (a + b) / 2, base + 0.08, z - side * 0.1, false);
        this.addBox(this.scene, w, 0.05, 0.06, this.mats.woodDark, (a + b) / 2, base + 3.05, z - side * 0.1, false);
      }
      for (const cx of ROOM_X) {
        this.addBox(this.scene, 1.36, 0.96, 0.18,
          this.wallMat(basement ? 0x3d4344 : 0x5a5749, 0.7, 0.5), cx, base + 2.72, z, false);
      }
    }

    // End walls: one central doorway per end.  The stair flight then runs
    // sideways (along Z), so the player turns left/right after leaving the
    // corridor instead of walking straight up a corridor-parallel flight.
    for (const sign of [1, -1]) {
      const x = sign * BUILDING_X;
      const gaps = [[-2.02, 2.02]];
      let cursor = -2.2;
      for (const [a, b] of gaps) {
        if (a > cursor) this.addBox(this.scene, 0.2, WALL_H, a - cursor, this.wallMat(0x55534b, 0.8, 1.2), x, base + WALL_H / 2, (cursor + a) / 2, true);
        cursor = Math.max(cursor, b);
      }
      if (cursor < 2.2) this.addBox(this.scene, 0.2, WALL_H, 2.2 - cursor, this.wallMat(0x55534b, 0.8, 1.2), x, base + WALL_H / 2, (cursor + 2.2) / 2, true);
    }

    // Corridor ceiling lamps.
    this.corridorLights = this.corridorLights || [];
    for (const x of [-18, -10, -2, 6, 14, 20.2]) {
      const fixture = this.addBox(this.scene, 0.34, 0.08, 0.34, this.mats.brass, x, base + 3.05, 0, false);
      fixture.castShadow = false;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xffe1b0, emissive: corridorLight, emissiveIntensity: 1.7, roughness: 0.4 })
      );
      bulb.position.set(x, base + 3.0, 0);
      this.scene.add(bulb);
      const light = new THREE.PointLight(corridorLight, corridorIntensity, 12, 1.9);
      light.position.set(x, base + 2.86, 0);
      this.scene.add(light);
      this.corridorLights.push({ light, base: corridorIntensity, bulb, seed: x * 0.7 + floor * 2.3 });
    }
  }

  buildRoomsForFloor(floorSpec) {
    const { base, floor, basement } = floorSpec;
    const designs = DORM_DESIGNS[basement ? 3 : floor - 1];
    for (const roomSpec of roomsForFloor(floor)) {
      const side = roomSpec.side;
      const template = designs[roomSpec.designSlot % designs.length];
      const design = { ...template, side };
      const layout = layoutForRoom(roomSpec.id, design.style);
      const cx = roomSpec.cx;
      const number = roomSpec.id;
      const roomW = roomSpec.shell.width;
      const roomD = roomSpec.shell.depth;
      const roomHalfW = roomW / 2;
      const roomCenterZ = roomD / 2;
      const group = new THREE.Group();
      group.position.set(cx, base, roomSpec.groupZ);
      if (side < 0) group.rotation.y = Math.PI;
      this.scene.add(group);

      const room = {
        index: this.rooms.length,
        id: number,
        name: design.name,
        en: design.en,
        side,
        cx,
        floor,
        y: base,
        basement,
        group,
        design,
        layout,
        door: null,
        wardrobe: null,
        key: null,
        lamp: null,
        light: null,
        baseLight: roomSpec.light.base,
        width: roomW,
        depth: roomD,
        groupZ: roomSpec.groupZ,
        centerZ: roomSpec.centerZ,
        shell: roomSpec.shell,
        center: new THREE.Vector3(cx, base + 1.2, roomSpec.centerZ),
        surfaces: [],
        entered: false,
        lastFlicker: 0,
        partition: true,
      };

      // Room shell: two side walls, rear wall and a ceiling.  The room is now
      // 10.5 x 15.1 m, so every piece of furniture has to be re-anchored.
      const floorMesh = this.addBox(group, roomW, 0.1, roomD, this.floorMat(4.4, 6.2), 0, -0.05, roomCenterZ, false);
      floorMesh.receiveShadow = true;
      this.addBox(group, roomW, 0.08, roomD, this.ceilingMat(3.4, 4.8), 0, 3.22, roomCenterZ, false);
      const wall = this.wallMat(design.wall, 3.4, 2.4);
      this.occluders.push(this.addBox(group, 0.18, WALL_H, roomD, wall, -roomHalfW, WALL_H / 2, roomCenterZ, true));
      this.occluders.push(this.addBox(group, 0.18, WALL_H, roomD, wall, roomHalfW, WALL_H / 2, roomCenterZ, true));
      this.occluders.push(this.addBox(group, roomW, WALL_H, 0.18, wall, 0, WALL_H / 2, roomD + 0.03, true));

      // The old full-width partition is gone.  A single L-shaped entry screen
      // on the bed side gives a real vestibule: the door opens, but the bed is
      // not visible until the player rounds the corner.
      this.addEntryScreen(group, room, design);

      // Door frame + door.
      const doorW = roomSpec.door.width;
      const frameMat = this.mats.woodDark;
      const frameT = roomSpec.door.frame || 0.12;
      const frameX = doorW / 2 + frameT / 2 + 0.01;
      this.addBox(group, frameT, roomSpec.door.height, 0.2, frameMat, -frameX, roomSpec.door.height / 2, 0.06, false);
      this.addBox(group, frameT, roomSpec.door.height, 0.2, frameMat, frameX, roomSpec.door.height / 2, 0.06, false);
      this.addBox(group, doorW + frameT * 2 + 0.02, 0.13, 0.2, frameMat, 0, roomSpec.door.height + 0.02, 0.06, false);
      room.door = this.createDoor({
        parent: group, x: 0, y: 0, z: 0.04, width: doorW, height: roomSpec.door.height, rotY: 0,
        isExit: false, sign: number, label: design.name, room,
      });

      if (layout.wardrobe) room.wardrobe = this.createWardrobe(group, design, room);
      if (design.style === 'bath') {
        this.addBathroomCorner(group, design, room, true);
      } else {
        if (layout.bed) this.addBed(group, design, room, layout);
        this.addBathroomCorner(group, design, room, false);
      }
      if (layout.desk) room.desk = this.addDesk(group, design, room);
      if (layout.sofa) this.addRoomSofa(group, design, room);
      if (layout.table) this.addCoffeeTable(group, design, room);
      if (layout.dresser) this.addDresser(group, design, room);
      if (layout.rug) this.addRug(group, design, room);
      this.addWindow(group, design, room);
      if (layout.painting && design.style !== 'bath') this.addPainting(group, design, this.rooms.length, room);
      this.addRoomLamp(group, design, room);

      room.key = this.createKey(group, room);
      this.keys.push(room.key);
      this.addRoomPickup(room);
      this.addRoomPickup(room, true);

      const plate = new THREE.Mesh(
        new THREE.PlaneGeometry(0.96, 0.42),
        new THREE.MeshBasicMaterial({ map: makeSign(number), transparent: true, side: THREE.DoubleSide })
      );
      plate.position.set(0, 2.56, -0.115);
      plate.rotation.y = Math.PI;
      group.add(plate);

      this.rooms.push(room);
    }
  }

  addEntryScreen(group, room, design) {
    const side = room.layout.screenSide === 'left' ? -1 : 1;
    const z = room.layout.openPlan ? 4.6 : room.shell.partitionZ;
    const inner = 0.92;
    const width = room.width / 2 - inner;
    const x = side * (inner + width / 2);
    this.occluders.push(this.addBox(group, width, WALL_H - 0.22, 0.16,
      this.wallMat(design.wall, 2.7, 1.5), x, (WALL_H - 0.22) / 2, z, true));
    this.addBox(group, width + 0.08, 0.1, 0.22, this.mats.woodDark, x, WALL_H - 0.2, z, false);

    // Return leg makes the screen an L instead of a floating panel.
    this.occluders.push(this.addBox(group, 0.16, WALL_H - 0.22, 1.55,
      this.wallMat(design.wall, 1.2, 1.4), side * inner, (WALL_H - 0.22) / 2, z + 0.7, true));
    this.addBox(group, 0.22, 0.1, 1.62, this.mats.woodDark, side * inner, WALL_H - 0.2, z + 0.7, false);

    // A narrow brass rail on the open edge reads as a hotel vestibule, not a
    // missing wall.
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.9, 8), this.mats.brass);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(side * inner, 1.18, z + 0.15);
    group.add(rail);
    room.entryScreen = { side, x, z, inner };
  }

  addBathroomCorner(group, design, room, fullRoom = false) {
    const bedSide = room.layout.bedSide === 'left' ? -1 : 1;
    const side = fullRoom ? 1 : -bedSide;
    const w = fullRoom ? 5.0 : 3.15;
    const d = fullRoom ? 5.0 : 3.55;
    const half = room.width / 2;
    const x = side * (half - w / 2 - 0.02);
    const z = room.depth - d / 2 - 0.04;
    const tile = this.mats.tile;

    // Tiled floor + a tiled rear wall panel.
    this.addBox(group, w, 0.035, d, tile, x, 0.018, z, false);
    this.addBox(group, w, 2.35, 0.035, tile, x, 1.175, room.depth - 0.08, false);
    // Half wall on the room side, open at the front.
    const wallX = side * (half - w - 0.08);
    const wallLen = d;
    this.occluders.push(this.addBox(group, 0.14, 1.35, wallLen - 0.95, tile, wallX, 0.675, z + 0.48, true));
    this.addBox(group, 0.2, 0.07, wallLen - 0.9, this.mats.woodDark, wallX, 1.39, z + 0.48, false);
    // Frosted glass upper section, open at the doorway end.
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(wallLen - 1.0, 1.15),
      new THREE.MeshStandardMaterial({ color: 0x9faeaa, transparent: true, opacity: 0.22, roughness: 0.35, side: THREE.DoubleSide })
    );
    glass.rotation.y = Math.PI / 2;
    glass.position.set(wallX, 1.98, z + 0.48);
    group.add(glass);

    const porcelain = new THREE.MeshStandardMaterial({ color: 0xc9c7bc, roughness: 0.32 });
    // Tub along the rear wall.
    const tubX = x + side * -0.2;
    const tubZ = room.depth - 0.62;
    const tubW = fullRoom ? 2.5 : 2.05;
    this.addBox(group, tubW, 0.55, 0.92, porcelain, tubX, 0.28, tubZ, true);
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(tubW - 0.2, 0.72),
      new THREE.MeshStandardMaterial({ color: 0x24383a, roughness: 0.16, metalness: 0.25 })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(tubX, 0.565, tubZ);
    group.add(water);
    this.addBox(group, tubW + 0.12, 0.08, 0.12, porcelain, tubX, 0.6, tubZ - 0.46, false);

    // Toilet and basin, kept out of the central aisle.
    const toiletX = side * (half - 0.42);
    const toiletZ = room.depth - 2.15;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.42, 14), porcelain);
    base.position.set(toiletX, 0.21, toiletZ);
    group.add(base);
    this.addBox(group, 0.46, 0.16, 0.58, porcelain, toiletX, 0.47, toiletZ, true);
    this.addBox(group, 0.18, 0.52, 0.5, porcelain, toiletX + side * 0.27, 0.52, toiletZ, true);
    const basinX = side * (half - 0.72);
    const basinZ = room.depth - 3.15;
    this.addBox(group, 1.05, 0.08, 0.5, porcelain, basinX, 0.82, basinZ, true);
    this.addBox(group, 0.85, 0.7, 0.36, this.mats.woodDark, basinX, 0.4, basinZ, false);
    const mirror = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.9),
      new THREE.MeshStandardMaterial({ color: 0xaeb8b3, metalness: 0.55, roughness: 0.22 })
    );
    mirror.position.set(basinX, 1.62, room.depth - 3.42);
    mirror.rotation.y = Math.PI;
    group.add(mirror);

    // A towel and a small bath mat.
    this.addBox(group, 0.62, 0.42, 0.05, new THREE.MeshStandardMaterial({ color: 0xd8d2c2, roughness: 0.95 }), basinX + side * 0.7, 0.75, room.depth - 2.86, false);
    this.addBox(group, 0.9, 0.02, 0.55, new THREE.MeshStandardMaterial({ color: 0x6e766e, roughness: 1 }), tubX - side * 0.7, 0.03, room.depth - 2.05, false);

    room.bath = { x, z, side, w, d, tub: new THREE.Vector3(x + side * -0.2, 0.3, room.depth - 0.62) };
  }

  addCoffeeTable(group, design, room) {
    const side = room.layout.bedSide === 'left' ? 1 : -1;
    const x = side * (room.width / 2 - 2.55);
    const z = room.depth - 5.6;
    const w = 1.63;
    const d = 0.82;
    this.addBox(group, w, 0.07, d, this.mats.woodLight, x, 0.43, z, true);
    for (const [dx, dz] of [[-0.64, -0.26], [0.64, -0.26], [-0.64, 0.26], [0.64, 0.26]]) {
      this.addBox(group, 0.07, 0.4, 0.07, this.mats.woodDark, x + dx, 0.2, z + dz, false);
    }
    // A folded newspaper and a chipped teacup: surface detail that also marks
    // this as a legal pickup anchor.
    this.addBox(group, 0.48, 0.018, 0.32, new THREE.MeshStandardMaterial({ color: 0xb9ae91, roughness: 1 }), x - 0.28, 0.48, z, false);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.08, 10), new THREE.MeshStandardMaterial({ color: 0xd5cebb, roughness: 0.6 }));
    cup.position.set(x + 0.35, 0.5, z + 0.08);
    group.add(cup);
    room.tableTop = new THREE.Vector3(x, 0.5, z);
    room.surfaces.push({ kind: 'table', x, z, y: 0.5 });
  }

  addRoomSofa(group, design, room) {
    const side = room.layout.bedSide === 'left' ? 1 : -1;
    const x = side * (room.width / 2 - 0.62);
    const z = room.depth - 5.05;
    const sofa = this.addSofa(0, 0, 2.55, 0.82, design.accent, group);
    sofa.position.set(x, 0, z);
    sofa.rotation.y = side * Math.PI / 2;
  }

  addRoomPickup(room, inner = false) {
    const surfaces = (room.surfaces || []).filter((s) => s.y < 1.4);
    if (!surfaces.length) return;
    // Deterministic per room / per slot: same seed run, same object placement,
    // but different rooms no longer share one fixed floor spot.
    const seed = room.index * 7 + (inner ? 3 : 1);
    const anchor = surfaces[seed % surfaces.length];
    const type = inner
      ? (seed % 2 === 0 ? 'medkit' : 'energy')
      : room.id === 'B01'
        ? 'fuse'
        : ['medkit', 'energy', 'tonic'][seed % 3];
    const jitterX = ((seed * 37) % 11 - 5) * 0.035;
    const jitterZ = ((seed * 53) % 9 - 4) * 0.035;
    const spot = { x: anchor.x + jitterX, y: anchor.y + 0.035, z: anchor.z + jitterZ };

    const group = new THREE.Group();
    group.position.set(spot.x, spot.y, spot.z);
    room.group.add(group);

    if (type === 'medkit') {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.17, 0.2),
        new THREE.MeshStandardMaterial({ color: 0xd8d2c2, roughness: 0.7 })
      );
      group.add(body);
      const crossA = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.035, 0.035), new THREE.MeshStandardMaterial({ color: 0x9d2f28, roughness: 0.6 }));
      crossA.position.y = 0.095;
      const crossB = crossA.clone();
      crossB.rotation.y = Math.PI / 2;
      group.add(crossA, crossB);
    } else if (type === 'energy') {
      const can = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.075, 0.22, 10),
        new THREE.MeshStandardMaterial({ color: 0x8a7632, metalness: 0.35, roughness: 0.45 })
      );
      group.add(can);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 5, 10), this.mats.brass);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.09;
      group.add(ring);
    } else if (type === 'fuse') {
      const fuse = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.048, 0.2, 8),
        new THREE.MeshStandardMaterial({ color: 0xc9bda1, roughness: 0.55 })
      );
      fuse.rotation.z = Math.PI / 2;
      fuse.position.y = 0.08;
      group.add(fuse);
      for (const sx of [-0.11, 0.11]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8), this.mats.brass);
        cap.rotation.z = Math.PI / 2;
        cap.position.set(sx, 0.08, 0);
        group.add(cap);
      }
    } else {
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.057, 0.18, 9),
        new THREE.MeshStandardMaterial({ color: 0x4f6a52, roughness: 0.25, transparent: true, opacity: 0.86 })
      );
      bottle.position.y = 0.02;
      group.add(bottle);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.07, 8), this.mats.brass);
      neck.position.y = 0.145;
      group.add(neck);
    }

    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.48, 0.42),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    );
    hit.layers.set(2);
    hit.position.y = 0.12;
    hit.userData.interact = { type: 'item', itemType: type, room, pickup: null };
    hit.userData.active = true;
    group.add(hit);
    this.hitboxes.push(hit);

    const pickup = { type, room, group, hit, active: true, inner };
    hit.userData.interact.pickup = pickup;
    room.pickups = room.pickups || [];
    room.pickups.push(pickup);
    if (!room.pickup) room.pickup = pickup;
    this.pickups.push(pickup);
  }

  takePickup(pickup) {
    if (!pickup || !pickup.active) return false;
    pickup.active = false;
    pickup.hit.userData.active = false;
    pickup.group.visible = false;
    return true;
  }

  buildFoyer() {
    const base = 0;
    const carpet = this.carpetMat(3, 4);
    this.addBox(this.scene, 6.0, 0.04, 3.9, carpet, 0, base + 0.02, 0, false);

    // The exit sits in the centre of the ground-floor corridor, like a dorm's
    // front lobby, rather than in a separate south wing that would overlap the
    // ground-floor rooms.
    this.exitDoor = this.createDoor({
      parent: this.scene, x: 0, y: base, z: -2.02,
      width: 2.12, rotY: 0, isExit: true, sign: 'EXIT', label: '前门',
    });
    this.exitDoor.open = false;

    // Heavy frame and a lit sign make the front door legible from the foyer.
    this.addBox(this.scene, 2.72, 0.26, 0.2, this.mats.woodDark, 0, 2.32, -2.0, false);
    this.addBox(this.scene, 0.14, 2.34, 0.2, this.mats.woodDark, -1.15, 1.17, -2.0, false);
    this.addBox(this.scene, 0.14, 2.34, 0.2, this.mats.woodDark, 1.15, 1.17, -2.0, false);
    this.addBox(this.scene, 1.52, 0.5, 0.08, this.mats.metal, 0, 2.58, -1.9, false);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.36), new THREE.MeshBasicMaterial({ map: makeSign('EXIT'), transparent: true }));
    sign.position.set(0, 2.58, -1.85);
    this.scene.add(sign);

    // Code panel beside the door.
    this.exitPanel = this.addBox(this.scene, 0.34, 0.5, 0.08, this.mats.metal, 1.48, 1.25, -1.99, false);
    const panelFace = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.34), new THREE.MeshBasicMaterial({ color: 0x11181c }));
    panelFace.position.set(1.48, 1.27, -1.93);
    this.scene.add(panelFace);
    this.addInteractable(new THREE.Box3(new THREE.Vector3(1.26, 0.95, -2.06), new THREE.Vector3(1.7, 1.55, -1.89)), 1.48, 1.25, -1.98, { type: 'exitpanel' });

    const light = new THREE.PointLight(0xffbf82, 16, 10, 1.8);
    light.position.set(0, 2.5, -0.6);
    this.scene.add(light);
    this.foyerLight = { light, base: 16 };

    this.addConsoleTable(3.55, -1.70);
    this.buildModelPedestal();
  }

  buildModelPedestal() {
    const x = 2.32;
    const z = 1.05;
    this.modelPedestal = { x, z, top: 0.775 };
    this.addBox(this.scene, 1.06, 0.72, 0.72, this.mats.woodDark, x, 0.36, z, true);
    this.addBox(this.scene, 1.18, 0.055, 0.82, this.mats.woodLight, x, 0.7475, z, false);

    const plaqueTex = makeTexture(320, 92, (c, w, h) => {
      c.fillStyle = '#191310';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#9a7a45';
      c.lineWidth = 3;
      c.strokeRect(6, 6, w - 12, h - 12);
      c.fillStyle = '#d6b06a';
      c.font = 'bold 25px Georgia, serif';
      c.textAlign = 'center';
      c.fillText('THE BELLKEEPER', w / 2, 39);
      c.fillStyle = 'rgba(214, 176, 106, 0.66)';
      c.font = '14px monospace';
      c.fillText('ARCHITECTURAL MODEL', w / 2, 64);
    });
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.52, 0.17),
      new THREE.MeshBasicMaterial({ map: plaqueTex, transparent: true }),
    );
    plaque.position.set(x, 0.57, z - 0.366);
    plaque.rotation.y = Math.PI;
    this.scene.add(plaque);

    const spot = new THREE.SpotLight(0xffd9a3, 42, 3.4, Math.PI / 4, 0.6, 1.3);
    spot.position.set(x, 2.05, z + 0.35);
    spot.target.position.set(x, 0.8, z);
    this.scene.add(spot);
    this.scene.add(spot.target);
  }

  buildStairwell(sign) {
    const x0 = STAIR_X0;
    const x1 = STAIR_X1;
    const ax = (v) => sign * v;
    const wallMat = this.stoneMat(2, 6, 0xd8cdb8);

    // A U-stair in each end hall: two same-width flights side by side, joined
    // by a full-width half-landing at the far wall.  The lower flight climbs
    // from the corridor landing to the half-landing; the return flight climbs
    // from the half-landing back to the next floor.  Both flights touch a long
    // wall, and there is no leftover side aisle or hollow strip.
    const zMin = -1.95;
    const zEntry = 1.9;
    const zMid = 6.65;        // half-landing begins
    const zMax = 9.0;
    const zc = (zMin + zMax) / 2;
    const depth = zMax - zMin;
    const width = x1 - x0;
    const hallCx = (x0 + x1) / 2;
    const halfRise = 2.1;

    // Inner flight hugs the corridor-side wall; outer flight hugs the outer
    // wall.  The 0.25m gap is only a stringer slot, not a walkable void.
    const innerX0 = 22.3;
    const innerX1 = 25.45;
    const outerX0 = 25.7;
    const outerX1 = 28.85;

    // Shell: bottom slab, top ceiling, outer wall, rear/front side walls.
    this.addBox(this.scene, width + 0.2, 0.12, depth, this.floorMat(3, 2), ax(hallCx), -4.28, zc, false);
    this.addBox(this.scene, width + 0.2, 0.1, depth, this.ceilingMat(3, 2), ax(hallCx), 12.64, zc, false);
    this.addBox(this.scene, 0.2, 17.0, depth, wallMat, ax(x1 + 0.1), 4.2, zc, true);
    for (const z of [zMin - 0.1, zMax + 0.1]) {
      this.addBox(this.scene, width, 17.0, 0.2, wallMat, ax(hallCx), 4.2, z, true);
    }
    // Solid corridor-side wall above the doorway, so the stair hall no longer
    // opens into a dark void behind the corridor end.
    this.addBox(this.scene, 0.2, 17.0, zMax - 2.02, wallMat, ax(x0), 4.2, (2.02 + zMax) / 2, true);

    // Corridor-side landing on every storey (also the top/bottom turn area).
    for (const level of FLOOR_YS) {
      this.addBox(this.scene, width, 0.12, zEntry - zMin, this.floorMat(1.6, 1.4),
        ax(hallCx), level - 0.06, (zMin + zEntry) / 2, false);
    }

    // Half-landing at the far wall, one per storey that has an upper flight.
    for (const level of FLOOR_YS) {
      if (level >= 8.4) continue;
      this.addBox(this.scene, width, 0.12, zMax - zMid, this.floorMat(2.4, 0.8),
        ax(hallCx), level + halfRise - 0.06, (zMid + zMax) / 2, false);
    }

    // The top floor has no flight above it.  Do NOT cap the stairwell with a
    // landing slab: only the corridor-side turn landing remains, and the
    // rest of the shaft is open to the ceiling.  This removes the useless
    // balcony/black "top layer" at the head of the stairs.
    const topLevel = 8.4;

    // Guard rail across the front edge of the top landing: from the stair
    // mouth all the way to the outer wall, closing the drop over the flights.
    // The inner stair mouth itself stays open.
    const frontRailZ = zEntry + 0.02;
    this.addBox(this.scene, outerX1 - outerX0 + 0.05, 0.07, 0.07, this.mats.woodDark,
      ax((outerX0 + outerX1) / 2), topLevel + 1.02, frontRailZ, true);
    for (const gx of [outerX0 + 0.05, (outerX0 + outerX1) / 2, outerX1 - 0.05]) {
      this.addBox(this.scene, 0.06, 1.04, 0.06, this.mats.woodDark,
        ax(gx), topLevel + 0.52, frontRailZ, true);
    }

    // Lower flight (outer band, front to half-landing) and return flight
    // (inner band, front top to half-landing).  Both are 10 steps for a
    // half-storey; the next storey repeats the same zig-zag.
    for (const level of FLOOR_YS) {
      // Build a U only where there is a next floor above.  The top floor (3F)
      // is just the arrival landing of the 2F->3F return flight; adding a
      // lower/upper run there would be a dead-end staircase nobody can use.
      if (level > 4.2) continue;
      this.buildStairFlightZ(sign, 1, level, level + halfRise, outerX0, outerX1, 10, zEntry, zMid);
      this.buildStairFlightZ(sign, -1, level + 4.2, level + halfRise, innerX0, innerX1, 10, zEntry, zMid);
    }

    // Landing lamps at the corridor turn and at the half-landing.
    for (const level of FLOOR_YS) {
      const light = new THREE.PointLight(0xffc58a, 24, 13, 1.7);
      light.position.set(ax(23.4), level + 2.46, 0);
      this.scene.add(light);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xffe2b4, emissive: 0xffb86e, emissiveIntensity: 2.4, roughness: 0.4 })
      );
      bulb.position.set(ax(23.4), level + 2.4, 0);
      this.scene.add(bulb);
      if (level <= 4.2) {
        const deep = new THREE.PointLight(0xffd2a0, 26, 13, 1.7);
        deep.position.set(ax(25.55), level + halfRise + 1.7, 8.15);
        this.scene.add(deep);
        const wallGlow = new THREE.PointLight(0xb7c4c4, 10, 8, 2.0);
        wallGlow.position.set(ax(22.7), level + halfRise + 0.9, 8.0);
        this.scene.add(wallGlow);
      }
    }
  }

  buildStairFlightZ(sign, dir, base, top, x0, x1, steps = 10, zStart = 1.9, zEnd = 6.65) {
    const width = x1 - x0;
    const cx = (x0 + x1) / 2;
    const zLen = zEnd - zStart;
    const rise = Math.abs(top - base);
    const stepZ = zLen / steps;
    const stepY = rise / steps;
    const ax = (v) => sign * v;

    for (let i = 0; i < steps; i++) {
      const z = zStart + (i + 0.5) * stepZ;
      // Sit each tread on the previous one so the flight reads as a solid
      // staircase.  Thin floating slabs looked like duplicated parallel steps.
      const stepTop = base + dir * (i + 0.5) * stepY;
      const stepH = stepY + 0.16;
      const step = this.addBox(this.scene, width, stepH, stepZ + 0.012, this.mats.woodDark, ax(cx), stepTop - stepH / 2, z, false);
      step.receiveShadow = true;
    }

    // Sloped stringers and railings are decoration only.  Marking their long,
    // rotated boxes solid made huge axis-aligned colliders that read as
    // invisible walls in the stairwell.
    const midZ = (zStart + zEnd) / 2;
    const midY = (base + top) / 2;
    const slope = -dir * Math.atan2(rise, zLen);
    // No closed soffit: a full-width plane under a half-flight reads as a
    // giant low ceiling from the half-landing.  The open underside keeps the
    // turn bright and the two flights legible.
    for (const xEdge of [x0 - 0.07, x1 + 0.07]) {
      const stringer = this.addBox(this.scene, 0.16, 0.28, Math.hypot(zLen, rise), this.mats.woodDark, ax(xEdge), midY - 0.2, midZ, false);
      stringer.rotation.x = slope;
      const rail = this.addBox(this.scene, 0.06, 0.07, Math.hypot(zLen, rise), this.mats.woodDark, ax(xEdge), midY + 0.62, midZ, false);
      rail.rotation.x = slope;
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        const pz = zStart + zLen * t;
        const py = base + (top - base) * t;
        this.addBox(this.scene, 0.06, 0.6, 0.06, this.mats.woodDark, ax(xEdge), py + 0.3, pz, false);
      }
    }
  }

  floorBaseAt(y) {
    let best = FLOOR_YS[0];
    for (const level of FLOOR_YS) {
      if (level <= y + 0.72) best = level;
    }
    return best;
  }

  stairHeightAt(x, z, y) {
    // U-stair: outer band climbs from a floor to the half-landing; inner band
    // is the return flight from the next floor down to the same half-landing.
    // The rear strip (z 6.65..9) is the full-width half-landing.
    const ax = Math.abs(x);
    if (ax < 22.15 || ax > 28.95) return null;
    if (z < 1.9 || z > 9.0) return null;
    let best = null;
    const consider = (h) => {
      if (h === null) return;
      if (best === null || Math.abs(h - y) < Math.abs(best - y)) best = h;
    };
    if (z <= 6.65) {
      const t = (z - 1.9) / 4.75;
      if (ax >= 22.3 && ax <= 25.45) {
        for (const base of FLOOR_YS) if (base < 8.4) consider(base + 4.2 - 2.1 * t);
      } else if (ax >= 25.7 && ax <= 28.85) {
        for (const base of FLOOR_YS) if (base < 8.4) consider(base + 2.1 * t);
      } else {
        return null;
      }
    } else {
      for (const base of FLOOR_YS) if (base < 8.4) consider(base + 2.1);
    }
    return best;
  }

  groundHeightAt(x, z, y) {
    const ax = Math.abs(x);
    if (ax > 22.0 && ax < 28.95 && z > 1.84 && z < 9.0) {
      // The corridor-side turn landing is the only guaranteed floor at the
      // stair end; it exists on every storey.
      if (z <= 1.9) {
        let landing = -Infinity;
        for (const level of FLOOR_YS) {
          if (level <= y + 0.62 && level > landing) landing = level;
        }
        return landing;
      }
      const stair = this.stairHeightAt(x, z, y);
      // Inside the open stairwell, a stair tread is the only support.  If the
      // player steps sideways into the stringer gap or over an open edge,
      // return no floor so gravity actually pulls them down.  Falling through
      // to the generic floor below was why the player could stand in mid-air.
      if (stair !== null && stair <= y + 0.62 && stair >= y - 1.2) return stair;
      return -Infinity;
    }
    let best = -Infinity;
    for (const level of FLOOR_YS) {
      if (level <= y + 0.62 && level > best) best = level;
    }
    // Furniture and stair steps count as walkable surfaces when they are
    // under the feet; this is what lets the player jump onto beds and rails.
    for (const box of this.colliders) {
      if (x > box.min.x - 0.02 && x < box.max.x + 0.02 && z > box.min.z - 0.02 && z < box.max.z + 0.02) {
        const top = box.max.y;
        if (top <= y + 0.45 && top > best) best = top;
      }
    }
    return best === -Infinity ? FLOOR_YS[0] : best;
  }

  buildCorridorProps() {
    // Sparse props per-floor would clutter the corridor; keep only a clock and
    // a couple of notices on the ground floor.
    const clock = new THREE.Group();
    clock.position.set(21.8, 0, -1.35);
    this.scene.add(clock);
    this.addBox(clock, 0.66, 2.4, 0.42, this.mats.woodDark, 0, 1.2, 0, true);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.24, 24), new THREE.MeshBasicMaterial({ color: 0xcbbf9f }));
    face.position.set(0, 1.88, 0.22);
    clock.add(face);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.2, 0.01), this.mats.black);
    hand.position.set(0, 1.94, 0.24);
    clock.add(hand);
    const pendulum = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), this.mats.brass);
    pendulum.position.set(0, 0.85, 0.24);
    clock.add(pendulum);
    this.clockPendulum = pendulum;
  }

  buildCorridor() {
    const carpet = this.carpetMat(10, 1.2);
    this.addBox(this.scene, 48.2, 0.1, 4.0, carpet, 0, -0.05, 0, false);
    this.addBox(this.scene, 48.2, 0.08, 4.0, this.ceilingMat(10, 1), 0, 3.22, 0, false);

    // Continuous corridor walls with door openings.
    for (const side of [1, -1]) {
      const z = side * 2.02;
      const gaps = ROOM_X.map((cx) => [cx - 0.68, cx + 0.68]);
      let cursor = -24;
      const segments = [];
      for (const [a, b] of gaps) {
        if (a > cursor) segments.push([cursor, a]);
        cursor = Math.max(cursor, b);
      }
      if (cursor < 24) segments.push([cursor, 24]);

      for (const [a, b] of segments) {
        const w = b - a;
        if (w <= 0.01) continue;
        this.addBox(this.scene, w, WALL_H, 0.18, this.wallMat(0x5a5749, w / 2.2, 1.25), (a + b) / 2, WALL_H / 2, z, true);
        this.addBox(this.scene, w, 0.16, 0.07, this.mats.woodDark, (a + b) / 2, 0.08, z - side * 0.1, false);
        this.addBox(this.scene, w, 0.05, 0.06, this.mats.woodDark, (a + b) / 2, 3.05, z - side * 0.1, false);
      }
      // Header above each door.
      for (const cx of ROOM_X) {
        this.addBox(this.scene, 1.36, 0.96, 0.18, this.wallMat(0x5a5749, 0.7, 0.5), cx, 2.72, z, false);
      }
    }

    // End wall / elevator.  Stone rather than wallpaper: this wall is the
// threshold between the carpeted corridor and the open stairwell.
    this.addBox(this.scene, 0.2, WALL_H, 4.1, this.stoneMat(2, 1.25, 0xd2c8b5), 24.1, WALL_H / 2, 0, true);
    const elevatorMat = new THREE.MeshStandardMaterial({ color: 0x343a3c, metalness: 0.75, roughness: 0.35 });
    this.addBox(this.scene, 0.1, 2.4, 2.0, elevatorMat, 23.98, 1.2, 0, false);
    this.addBox(this.scene, 0.04, 2.3, 0.06, this.mats.black, 23.92, 1.17, 0, false);
    const elevatorSign = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.3), new THREE.MeshBasicMaterial({ map: makeSign('EXIT'), transparent: true }));
    elevatorSign.position.set(23.88, 2.7, 0);
    elevatorSign.rotation.y = -Math.PI / 2;
    this.scene.add(elevatorSign);

    // Corridor lamps.
    this.corridorLights = [];
    for (const x of [-20, -12, -4, 4, 12, 20]) {
      const fixture = this.addBox(this.scene, 0.34, 0.08, 0.34, this.mats.brass, x, 3.05, 0, false);
      fixture.castShadow = false;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xffe1b0, emissive: 0xffc77d, emissiveIntensity: 1.8, roughness: 0.4 })
      );
      bulb.position.set(x, 3.0, 0);
      this.scene.add(bulb);
      const light = new THREE.PointLight(0xffc785, 28, 14, 1.8);
      light.position.set(x, 2.86, 0);
      this.scene.add(light);
      this.corridorLights.push({ light, base: 28, bulb, seed: x * 0.7 });
    }
  }

  buildLobby() {
    const carpet = this.carpetMat(4, 6);
    this.addBox(this.scene, 8.2, 0.1, 12.2, carpet, -28, -0.05, 0, false);
    this.addBox(this.scene, 8.2, 0.08, 12.2, this.ceilingMat(3, 4), -28, 3.22, 0, false);

    // Side walls of the lobby.
    for (const side of [1, -1]) {
      this.addBox(this.scene, 8.2, WALL_H, 0.18, this.wallMat(0x5c584c, 3.5, 1.25), -28, WALL_H / 2, side * 6.02, true);
      this.addBox(this.scene, 8.2, 0.18, 0.08, this.mats.woodDark, -28, 0.09, side * 5.93, false);
    }

    // Rear wall with the front door opening.
    const rearZ = [-6, -0.96, 0.96, 6];
    for (let i = 0; i < 3; i += 2) {
      const a = rearZ[i], b = rearZ[i + 1];
      this.addBox(this.scene, 0.2, WALL_H, b - a, this.wallMat(0x5c584c, (b - a) / 2, 1.25), -32.02, WALL_H / 2, (a + b) / 2, true);
    }
    this.addBox(this.scene, 0.2, 0.9, 1.92, this.wallMat(0x5c584c, 0.8, 0.4), -32.02, 2.75, 0, true);

    // Lobby opening to corridor.
    for (const side of [1, -1]) {
      this.addBox(this.scene, 0.2, WALL_H, 4.0, this.wallMat(0x5c584c, 2, 1.25), -23.98, WALL_H / 2, side * 4.0, true);
    }
    this.addBox(this.scene, 0.2, 0.78, 4.0, this.wallMat(0x5c584c, 2, 0.35), -23.98, 2.81, 0, false);

    // Reception desk.
    this.addBox(this.scene, 3.2, 1.0, 0.92, this.mats.woodDark, -27.0, 0.5, 4.45, true);
    this.addBox(this.scene, 3.35, 0.09, 1.05, this.mats.woodLight, -27.0, 1.03, 4.45, false);
    this.addBox(this.scene, 3.3, 0.95, 0.1, this.mats.wood, -27.0, 0.52, 4.0, false);
    const ledger = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.75), new THREE.MeshStandardMaterial({ map: makePaper(), roughness: 0.9 }));
    ledger.position.set(-27.65, 1.1, 4.42);
    ledger.rotation.x = -Math.PI / 2;
    ledger.rotation.z = 0.13;
    this.scene.add(ledger);
    this.addInteractable(new THREE.Box3(new THREE.Vector3(-28.1, 0.8, 4.3), new THREE.Vector3(-27.2, 1.45, 4.6)), -27.6, 1.1, 4.43, { type: 'ledger' });
    this.addBox(this.scene, 0.24, 0.08, 0.24, this.mats.brass, -26.3, 1.12, 4.42, false);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), this.mats.brass);
    bell.position.set(-26.3, 1.18, 4.42);
    bell.castShadow = true;
    this.scene.add(bell);

    // Exit door.
    this.exitDoor = this.createDoor({
      parent: this.scene,
      x: -31.88, y: 0, z: 0,
      width: 1.84, rotY: Math.PI / 2,
      isExit: true,
      sign: 'EXIT',
      label: '前门',
    });
    this.exitDoor.open = false;

    // Lobby decor.
    this.addSofa(-28.6, -4.2);
    this.addPlant(-31.0, -5.2);
    this.addPlant(-24.9, 5.3);
    const chandelierMat = new THREE.MeshStandardMaterial({ color: 0x2b2015, roughness: 0.6, metalness: 0.4 });
    const chandelier = new THREE.Group();
    chandelier.position.set(-28, 2.68, 0);
    this.scene.add(chandelier);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 8, 24), chandelierMat);
    ring.rotation.x = Math.PI / 2;
    chandelier.add(ring);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.22, 8), new THREE.MeshStandardMaterial({ color: 0xd6c9aa, roughness: 0.8 }));
      candle.position.set(Math.cos(a) * 0.55, 0.16, Math.sin(a) * 0.55);
      chandelier.add(candle);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd18a }));
      flame.position.set(Math.cos(a) * 0.55, 0.31, Math.sin(a) * 0.55);
      chandelier.add(flame);
    }
    const lobbyLight = new THREE.PointLight(0xffbf7a, 22, 12, 1.8);
    lobbyLight.position.set(-28, 2.45, 0);
    this.scene.add(lobbyLight);
    this.lobbyLight = { light: lobbyLight, base: 22 };

    // Front-door exit sign.
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.36), new THREE.MeshBasicMaterial({ map: makeSign('EXIT'), transparent: true }));
    sign.position.set(-31.86, 2.75, 0);
    sign.rotation.y = Math.PI / 2;
    this.scene.add(sign);
  }

  buildRooms() {
    ROOM_DESIGNS.forEach((design, index) => {
      const cx = ROOM_X[index % 5];
      const group = new THREE.Group();
      group.position.set(cx, 0, design.side * 2.0);
      if (design.side < 0) group.rotation.y = Math.PI;
      this.scene.add(group);

      const room = {
        index,
        id: design.number,
        name: design.name,
        en: design.en,
        side: design.side,
        cx,
        group,
        design,
        door: null,
        wardrobe: null,
        key: null,
        lamp: null,
        light: null,
        baseLight: 4,
        center: new THREE.Vector3(cx, 1.2, design.side * 6.6),
        entered: false,
        lastFlicker: 0,
      };

      const floor = this.addBox(group, ROOM_W, 0.1, ROOM_D, this.floorMat(3.8, 4.1), 0, -0.05, ROOM_CENTER_Z, false);
      floor.receiveShadow = true;
      this.addBox(group, ROOM_W, 0.08, ROOM_D, this.ceilingMat(3.2, 3.4), 0, 3.22, ROOM_CENTER_Z, false);

      // Room shell: wider and deeper than the old cubicles.
      const wall = this.wallMat(design.wall, 3.1, 1.9);
      this.addBox(group, 0.18, WALL_H, ROOM_D, wall, -ROOM_HALF_W, WALL_H / 2, ROOM_CENTER_Z, true);
      this.addBox(group, 0.18, WALL_H, ROOM_D, wall, ROOM_HALF_W, WALL_H / 2, ROOM_CENTER_Z, true);
      this.addBox(group, ROOM_W, WALL_H, 0.18, wall, 0, WALL_H / 2, ROOM_D + 0.03, true);
      this.addBox(group, ROOM_W - 0.2, 0.15, 0.08, this.mats.woodDark, 0, 0.075, 0.12, false);
      this.addBox(group, ROOM_W - 0.2, 0.15, 0.08, this.mats.woodDark, 0, 0.075, ROOM_D - 0.1, false);

      // Door frame + door.
      const frameMat = this.mats.woodDark;
      this.addBox(group, 0.12, 2.28, 0.2, frameMat, -0.69, 1.14, 0.06, false);
      this.addBox(group, 0.12, 2.28, 0.2, frameMat, 0.69, 1.14, 0.06, false);
      this.addBox(group, 1.5, 0.13, 0.2, frameMat, 0, 2.3, 0.06, false);

      room.door = this.createDoor({
        parent: group,
        x: 0, y: 0, z: 0.04,
        width: 1.24, rotY: 0,
        isExit: false,
        sign: design.number,
        label: design.name,
        room,
      });

      // Wardrobe.
      room.wardrobe = this.createWardrobe(group, design, room);

      // Bed or bath.
      if (design.style === 'bath') {
        this.addBathtub(group);
        this.addBathNook(group);
      } else {
        this.addBed(group, design, room);
      }
      this.addDesk(group, design, room);
      this.addDresser(group, design);
      if (design.style !== 'bath') {
        this.addLounge(group, design);
        this.addTrunk(group, design);
        this.addRug(group, design);
      }

      this.addWindow(group, design);
      if (design.style !== 'bath') this.addPainting(group, design, index);
      this.addUniqueProp(group, design);
      this.addRoomLamp(group, design, room);

      // Key (hidden until chosen by resetRun).
      room.key = this.createKey(group, room);
      this.keys.push(room.key);

      // Door number plate facing the corridor.
      const plate = new THREE.Mesh(
        new THREE.PlaneGeometry(0.96, 0.42),
        new THREE.MeshBasicMaterial({ map: makeSign(design.number), transparent: true, side: THREE.DoubleSide })
      );
      plate.position.set(0, 2.56, -0.115);
      plate.rotation.y = Math.PI;
      group.add(plate);

      this.rooms.push(room);
    });
  }

  createDoor(opts) {
    const parent = opts.parent;
    const width = opts.width;
    const height = opts.height || 2.2;
    const group = new THREE.Group();
    group.position.set(opts.x, opts.y, opts.z);
    group.rotation.y = opts.rotY || 0;
    parent.add(group);

    const pivot = new THREE.Group();
    pivot.position.set(-width / 2, 0, 0);
    group.add(pivot);

    const mat = new THREE.MeshStandardMaterial({ map: this.tex.wood.clone(), color: 0x4d3221, roughness: 0.72 });
    mat.map.needsUpdate = true;
    mat.map.repeat.set(1, 2);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.065), mat);
    panel.position.set(width / 2, height / 2, 0);
    panel.castShadow = true;
    panel.receiveShadow = true;
    pivot.add(panel);

    // Recessed panels and a brass knob.
    const insetMat = new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.8 });
    for (const yy of [height * 0.28, height * 0.72]) {
      const inset = new THREE.Mesh(new THREE.BoxGeometry(width * 0.62, height * 0.32, 0.018), insetMat);
      inset.position.set(width / 2, yy, 0.04);
      pivot.add(inset);
    }
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), this.mats.brass);
    knob.position.set(width - 0.12, height * 0.47, 0.075);
    pivot.add(knob);

    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(width, height + 0.05, 0.24),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    );
    hit.position.set(width / 2, height / 2, 0);
    hit.layers.set(2);
    pivot.add(hit);
    this.hitboxes.push(hit);

    const door = {
      group, pivot, panel, hit,
      width,
      height,
      open: false,
      target: 0,
      isExit: !!opts.isExit,
      sign: opts.sign,
      label: opts.label,
      room: opts.room || null,
      box: null,
      hitRef: hit,
    };
    hit.userData.interact = { type: 'door', door, label: opts.label };
    this.doors.push(door);
    return door;
  }

  createWardrobe(group, design, room) {
    const side = room.layout && room.layout.bedSide === 'left' ? 1 : -1;
    const x = side * (room.width / 2 - 0.78);
    const z = 2.62;
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3a2417, roughness: 0.78 });
    const body = this.addBox(group, 1.52, 2.34, 0.76, bodyMat, x, 1.17, z, true);
    body.castShadow = true;
    const trim = this.addBox(group, 1.64, 0.08, 0.84, this.mats.woodDark, x, 2.36, z, false);
    trim.castShadow = true;
    this.addBox(group, 1.36, 0.05, 0.74, this.mats.black, x, 0.04, z, false);

    const doors = [];
    for (const sideDoor of [-1, 1]) {
      const dp = new THREE.Group();
      dp.position.set(x + sideDoor * 0.38, 1.17, z + 0.4);
      group.add(dp);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.69, 2.16, 0.055), bodyMat);
      panel.position.set(-sideDoor * 0.345, 0, 0);
      panel.castShadow = true;
      dp.add(panel);
      const handle = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), this.mats.brass);
      handle.position.set(-sideDoor * 0.6, 0, 0.05);
      dp.add(handle);
      doors.push({ pivot: dp, side: sideDoor, target: 0 });
    }

    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(1.64, 2.35, 0.3),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    );
    hit.position.set(x, 1.17, z + 0.4);
    hit.layers.set(2);
    group.add(hit);
    this.hitboxes.push(hit);

    const wardrobe = {
      group, body, x, z, doors, hit,
      room,
      monsterInside: false,
      hidePos: new THREE.Vector3(x, 1.55, z + 0.18),
      exitLocal: new THREE.Vector3(x, 0, z - 0.9),
      hideYaw: design.side > 0 ? Math.PI : 0,
      open: false,
    };
    hit.userData.interact = { type: 'wardrobe', wardrobe, room };
    return wardrobe;
  }

  addBed(group, design, room, layout = {}) {
    const bedW = layout.bedType === 'double' ? 1.86 : 1.3;
    const bedL = 2.35;
    const side = layout.bedSide === 'left' ? -1 : 1;
    // 床贴墙：外侧留 8cm 防止和墙穿插，床头贴着后墙。
    const bedX = side * (room.width / 2 - bedW / 2 - 0.08);
    const headZ = room.depth - 0.10;
    const bedZ = headZ - bedL / 2;
    const footZ = bedZ - bedL / 2;

    const bedMat = new THREE.MeshStandardMaterial({ color: 0xcfc6b4, roughness: 0.95 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b2418, roughness: 0.8 });
    this.addBox(group, bedW + 0.14, 0.3, bedL, frameMat, bedX, 0.15, bedZ, true);
    this.addBox(group, bedW, 0.22, bedL - 0.14, bedMat, bedX, 0.39, bedZ, false);
    this.addBox(group, bedW + 0.2, 1.08, 0.12, frameMat, bedX, 0.56, headZ, true);
    for (const dx of [-1, 1]) {
      for (const z of [headZ - 0.04, footZ + 0.04]) {
        this.addBox(group, 0.09, 1.16, 0.09, frameMat, bedX + dx * (bedW / 2 + 0.02), 0.58, z, true);
      }
    }
    this.addBox(group, bedW + 0.18, 0.55, 0.1, frameMat, bedX, 0.275, footZ + 0.03, true);
    const pillowMat = new THREE.MeshStandardMaterial({ color: 0xcfc4ad, roughness: 1 });
    this.addBox(group, bedW * 0.72, 0.14, 0.48, pillowMat, bedX, 0.57, headZ - 0.36, false);
    const blanketMat = new THREE.MeshStandardMaterial({ color: design.style === 'empty' ? 0x6c665b : design.accent, roughness: 1 });
    this.addBox(group, bedW - 0.06, 0.08, bedL * 0.62, blanketMat, bedX, 0.55, bedZ + bedL * 0.12, false);

    if (layout.nightstand) {
      const nsX = THREE.MathUtils.clamp(
        bedX - side * (bedW / 2 + 0.38),
        -room.width / 2 + 0.3,
        room.width / 2 - 0.3
      );
      this.addBox(group, 0.46, 0.52, 0.44, this.mats.woodDark, nsX, 0.26, headZ - 0.58, false);
      const shade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.2, 0.24, 12),
        new THREE.MeshStandardMaterial({ color: 0xc7b28c, emissive: 0x5a4024, emissiveIntensity: 0.3 })
      );
      shade.position.set(nsX, 0.76, headZ - 0.58);
      group.add(shade);
      room.surfaces.push({ kind: 'nightstand', x: nsX, z: headZ - 0.58, y: 0.54 });
    }

    const bed = {
      type: 'bedhide',
      room,
      x: bedX,
      z: bedZ,
      width: bedW,
      length: bedL,
      hidePos: new THREE.Vector3(bedX, 0.34, bedZ),
      exitLocal: new THREE.Vector3(bedX, 0, Math.max(0.5, footZ - 0.6)),
      hideYaw: 0,
    };
    room.bedHide = bed;
    room.bed = bed;
    room.surfaces.push({ kind: 'bed', x: bedX, z: bedZ + 0.15, y: 0.6 });
    const bedHit = new THREE.Mesh(
      new THREE.BoxGeometry(bedW * 0.84, 0.52, 0.4),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    );
    bedHit.position.set(bedX, 0.27, footZ - 0.05);
    bedHit.layers.set(2);
    group.add(bedHit);
    this.hitboxes.push(bedHit);
    bedHit.userData.interact = { type: 'bedhide', bed, room };
  }

  addBathtub(group) {
    const white = new THREE.MeshStandardMaterial({ color: 0xbebdb4, roughness: 0.35 });
    const inner = new THREE.MeshStandardMaterial({ color: 0x777d79, roughness: 0.5 });
    this.addBox(group, 2.5, 0.55, 2.5, white, 0.9, 0.28, 6.9, true);
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(2.14, 2.14),
      new THREE.MeshStandardMaterial({ color: 0x24383a, roughness: 0.16, metalness: 0.25 })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(0.9, 0.562, 6.9);
    group.add(water);
    // 白色卷边：让浴缸从上方看是“池子”，而不是一块床垫。
    this.addBox(group, 2.62, 0.12, 0.17, white, 0.9, 0.62, 6.07, false);
    this.addBox(group, 2.62, 0.12, 0.17, white, 0.9, 0.62, 7.73, false);
    this.addBox(group, 0.17, 0.12, 2.28, white, -0.41, 0.62, 6.9, false);
    this.addBox(group, 0.17, 0.12, 2.28, white, 2.21, 0.62, 6.9, false);
    this.addBox(group, 0.09, 2.4, 0.09, this.mats.brass, 2.25, 1.2, 8.15, false);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), this.mats.brass);
    head.position.set(2.25, 2.3, 8.05);
    group.add(head);
  }

  addBathNook(group) {
    // 把浴缸从一块白色台面变成真正的浴室角落：瓷砖地面、矮墙、毛巾杆和马桶。
    this.addBox(group, 3.3, 0.035, 3.35, this.mats.tile, 0.9, 0.018, 6.95, false);
    this.addBox(group, 2.45, 1.04, 0.12, this.mats.tile, 0.9, 0.52, 8.34, true);
    this.addBox(group, 2.49, 0.055, 0.17, this.mats.woodDark, 0.9, 1.065, 8.34, false);
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.1, 8), this.mats.brass);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0.9, 0.92, 8.26);
    group.add(rail);
    const towel = this.addBox(group, 0.74, 0.46, 0.05, new THREE.MeshStandardMaterial({ color: 0xd8d2c2, roughness: 0.95 }), 1.02, 0.69, 8.25, false);
    towel.rotation.z = 0.03;

    const porcelain = new THREE.MeshStandardMaterial({ color: 0xc9c7bc, roughness: 0.32 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.26, 0.42, 14), porcelain);
    base.position.set(-3.72, 0.21, 8.12);
    group.add(base);
    this.addBox(group, 0.52, 0.16, 0.62, porcelain, -3.66, 0.47, 8.12, true);
    this.addBox(group, 0.2, 0.52, 0.56, porcelain, -4.02, 0.52, 8.12, true);
    this.addBox(group, 0.46, 0.035, 0.5, new THREE.MeshStandardMaterial({ color: 0x9d9a8f, roughness: 0.5 }), -3.64, 0.56, 8.1, false);

    // 地漏与一小块防滑垫，增强“这里是浴室”的暗示。
    const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.012, 12), this.mats.brass);
    drain.position.set(2.0, 0.04, 6.1);
    group.add(drain);
    this.addBox(group, 1.05, 0.018, 0.62, new THREE.MeshStandardMaterial({ color: 0x6e766e, roughness: 1 }), 2.95, 0.03, 5.55, false);
    this.addBox(group, 1.9, 0.02, 0.78, new THREE.MeshStandardMaterial({ color: 0xb9b3a2, roughness: 1 }), 0.9, 0.04, 5.06, false);

    // 龙头、把手与瓶罐：让浴缸不再像一张床。
    const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 10), this.mats.brass);
    tap.rotation.x = Math.PI / 2;
    tap.position.set(0.9, 0.82, 8.14);
    group.add(tap);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.22, 10), this.mats.brass);
    spout.position.set(0.9, 0.72, 7.9);
    group.add(spout);
    for (const dx of [-0.2, 0.2]) {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.07, 10), this.mats.brass);
      knob.rotation.x = Math.PI / 2;
      knob.position.set(0.9 + dx, 0.9, 8.1);
      group.add(knob);
    }
    const bottleMat = [0x6d7a55, 0x7b5a45, 0x4d5f63];
    for (let i = 0; i < 3; i++) {
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.18 + i * 0.03, 8), new THREE.MeshStandardMaterial({ color: bottleMat[i], roughness: 0.75 }));
      bottle.position.set(1.95 + i * 0.16, 0.62, 8.12);
      group.add(bottle);
    }

    // 半墙上方挂一面浴室镜，补足“这里确实是浴室”的读法。
    const mFrame = this.addBox(group, 1.0, 1.3, 0.07, this.mats.brass, 0.9, 1.95, 9.12, false);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.16), new THREE.MeshStandardMaterial({ color: 0xaeb8b3, metalness: 0.55, roughness: 0.22 }));
    glass.position.set(0.9, 1.95, 9.07);
    group.add(glass);
  }

  addDesk(group, design, room) {
    const side = room.layout.bedSide === 'left' ? -1 : 1;
    const x = side * (room.width / 2 - 0.44);
    const z = 6.9;
    const top = 0.84;
    this.addBox(group, 1.38, 0.08, 0.66, this.mats.woodLight, x, top, z, false);
    this.addBox(group, 0.08, 0.72, 0.08, this.mats.woodDark, x - 0.58, 0.39, z + 0.24, false);
    this.addBox(group, 0.08, 0.72, 0.08, this.mats.woodDark, x + 0.58, 0.39, z + 0.24, false);
    this.addBox(group, 0.08, 0.72, 0.08, this.mats.woodDark, x - 0.58, 0.39, z - 0.24, false);
    this.addBox(group, 0.08, 0.72, 0.08, this.mats.woodDark, x + 0.58, 0.39, z - 0.24, false);
    this.addBox(group, 1.28, 0.4, 0.58, this.mats.woodDark, x, 0.36, z, true);
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.48), this.mats.paper);
    paper.rotation.x = -Math.PI / 2;
    paper.position.set(x - 0.3, top + 0.02, z + 0.05);
    paper.rotation.z = 0.18;
    group.add(paper);
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.35, 10), this.mats.brass);
    lampBase.position.set(x + 0.42, top + 0.18, z - 0.1);
    group.add(lampBase);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 0.22, 12), new THREE.MeshStandardMaterial({ color: 0xc5a26c, emissive: 0x5a3f1f, emissiveIntensity: 0.55 }));
    shade.position.set(x + 0.42, top + 0.34, z - 0.1);
    group.add(shade);
    // Simple chair tucked under the desk.
    this.addBox(group, 0.48, 0.07, 0.44, this.mats.woodDark, x, 0.48, z - 0.62, true);
    for (const [dx, dz] of [[-0.18, -0.16], [0.18, -0.16], [-0.18, 0.16], [0.18, 0.16]]) {
      this.addBox(group, 0.05, 0.46, 0.05, this.mats.woodDark, x + dx, 0.23, z - 0.62 + dz, false);
    }
    const desk = { x, z, top };
    room.surfaces.push({ kind: 'desk', x, z, y: top });
    return desk;
  }

  createKey(parent, room) {
    const group = new THREE.Group();
    const anchor = room.desk || { x: 0.8, z: 6.9, top: 0.84 };
    const pos = new THREE.Vector3(anchor.x + 0.18, anchor.top + 0.06, anchor.z - 0.1);
    group.position.copy(pos);
    parent.add(group);

    const gold = new THREE.MeshStandardMaterial({ color: 0xd1a84e, metalness: 0.85, roughness: 0.25, emissive: 0x3a2608, emissiveIntensity: 0.7 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 8, 18), gold);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.02, 0.26), gold);
    shaft.position.z = 0.16;
    group.add(shaft);
    for (const z of [0.22, 0.27]) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.018, 0.03), gold);
      tooth.position.set(0.035, 0, z);
      group.add(tooth);
    }
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.38, 0.44),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    );
    hit.layers.set(2);
    hit.position.y = 0.02;
    group.add(hit);
    this.hitboxes.push(hit);

    const key = {
      group, hit, room,
      visible: false,
      taken: false,
      baseY: 0.9,
      phase: Math.random() * Math.PI * 2,
    };
    hit.userData.interact = { type: 'key', key, room };
    hit.userData.active = false;
    group.visible = false;
    return key;
  }

  addRug(group, design, room = null) {
    const map = this.tex.carpet.clone();
    map.needsUpdate = true;
    map.repeat.set(1.5, 1.0);
    const mat = new THREE.MeshStandardMaterial({ map, color: design.accent, roughness: 1 });
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(5.3, 3.7), mat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0.15, 0.011, room ? room.depth - 5.7 : 3.85);
    rug.receiveShadow = true;
    group.add(rug);
  }

  addWindow(group, design, room = null) {
    const cx = 0;
    const z = (room ? room.depth : ROOM_D) - 0.12;
    const frameMat = this.mats.woodDark;
    this.addBox(group, 2.12, 0.1, 0.16, frameMat, cx, 2.83, z, false);
    this.addBox(group, 2.12, 0.1, 0.16, frameMat, cx, 1.03, z, false);
    this.addBox(group, 0.1, 1.9, 0.16, frameMat, cx - 1.01, 1.93, z, false);
    this.addBox(group, 0.1, 1.9, 0.16, frameMat, cx + 1.01, 1.93, z, false);
    this.addBox(group, 0.07, 1.8, 0.1, frameMat, cx, 1.93, z, false);
    this.addBox(group, 2.3, 0.08, 0.28, this.mats.woodDark, cx, 0.99, z - 0.1, false);

    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.92, 1.72),
      new THREE.MeshStandardMaterial({
        color: 0x0a1218,
        emissive: 0x0c1820,
        emissiveIntensity: 0.55,
        roughness: 0.22,
        metalness: 0.15,
      })
    );
    glass.position.set(cx, 1.94, z - 0.07);
    glass.rotation.y = Math.PI;
    group.add(glass);

    // Curtains: two heavy folds on either side of the window.
    const curtainMat = new THREE.MeshStandardMaterial({
      color: design.accent,
      roughness: 1,
      metalness: 0,
    });
    for (const side of [-1, 1]) {
      const curtain = this.addBox(group, 0.34, 2.2, 0.14, curtainMat, cx + side * 1.26, 1.83, z - 0.17, true);
      curtain.rotation.z = side * 0.025;
      this.addBox(group, 0.1, 2.16, 0.05, this.mats.black, cx + side * 1.38, 1.8, z - 0.23, false);
    }
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.9, 8), this.mats.brass);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(cx, 2.98, z - 0.18);
    group.add(rod);
  }

  addPainting(group, design, index, room = null) {
    const tex = makePainting(31 + index * 7, index % 2 === 0);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
    const halfW = room ? room.width / 2 : ROOM_HALF_W;
    const z = room ? room.depth - 2.65 : 6.55;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.24, 1.0), this.mats.woodDark);
    frame.position.set(-halfW + 0.12, 2.02, z);
    group.add(frame);
    const art = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.08), mat);
    art.position.set(-halfW + 0.17, 2.02, z);
    art.rotation.y = Math.PI / 2;
    group.add(art);
  }

  addRoomLamp(group, design, room) {
    const centerZ = room.depth / 2;
    const fixture = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.18, 12), new THREE.MeshStandardMaterial({ color: 0x2c2117, roughness: 0.7 }));
    fixture.position.set(0, 3.03, centerZ);
    group.add(fixture);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xffe6bd, emissive: design.light, emissiveIntensity: 2.0, roughness: 0.3 })
    );
    bulb.position.set(0, 2.94, centerZ);
    group.add(bulb);

    const baseIntensity = room.baseLight ?? 38;
    const light = new THREE.PointLight(design.light, baseIntensity, 19, 1.8);
    light.position.set(0, 2.78, centerZ);
    group.add(light);
    room.light = light;
    room.bulb = bulb;
    room.baseLight = baseIntensity;

    // 大开间刻意不再放靠墙边桌/台灯：床、衣柜、书桌之外留出完整地面。
    if (room.layout && room.layout.sideTable) {
      const sideTableTop = 0.86;
      this.addSideTableLocal(group, -3.99, 6.4, 0.46, 1.15, sideTableTop);
      const sideLamp = new THREE.Group();
      sideLamp.position.set(-3.99, 0, 6.4);
      group.add(sideLamp);
      const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.04, 12), this.mats.brass);
      lampBase.position.y = sideTableTop + 0.05;
      sideLamp.add(lampBase);
      const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.24, 8), this.mats.brass);
      lampStem.position.y = sideTableTop + 0.18;
      sideLamp.add(lampStem);
      const lampShade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.21, 0.27, 12, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xc7ae82, emissive: 0x3a2814, emissiveIntensity: 0.55, roughness: 0.85, side: THREE.DoubleSide })
      );
      lampShade.position.y = sideTableTop + 0.41;
      sideLamp.add(lampShade);
    }
  }

  addLounge(group, design) {
    const fabric = new THREE.MeshStandardMaterial({ color: design.accent, roughness: 1 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2e241b, roughness: 0.9 });
    // A deep armchair in the window corner, turned toward the bed.
    this.addBox(group, 0.86, 0.34, 0.82, fabric, -3.02, 0.42, 7.85, true);
    this.addBox(group, 0.18, 1.02, 0.82, dark, -3.4, 0.72, 7.85, true);
    this.addBox(group, 0.78, 0.62, 0.18, dark, -3.02, 0.74, 8.22, true);
    this.addBox(group, 0.78, 0.62, 0.18, dark, -3.02, 0.74, 7.48, true);
    this.addBox(group, 0.7, 0.09, 0.64, new THREE.MeshStandardMaterial({ color: 0x8d7860, roughness: 1 }), -3.0, 0.62, 7.85, false);
    // Low round table and a dead reading lamp.
    const table = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.34, 0.06, 18), this.mats.woodDark);
    table.position.set(-2.25, 0.55, 8.05);
    group.add(table);
    this.addBox(group, 0.12, 0.54, 0.12, this.mats.woodDark, -2.25, 0.27, 8.05, true);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.24, 12), new THREE.MeshStandardMaterial({ color: 0xb9a37b, emissive: 0x1c1208, emissiveIntensity: 0.35 }));
    shade.position.set(-2.25, 0.72, 8.05);
    group.add(shade);
  }

  addDresser(group, design) {
    const wood = new THREE.MeshStandardMaterial({ color: 0x3c2a1d, roughness: 0.82 });
    this.addBox(group, 0.62, 1.02, 1.34, wood, 3.88, 0.51, 8.42, true);
    this.addBox(group, 0.7, 0.05, 1.42, this.mats.woodDark, 3.86, 1.04, 8.42, false);
    for (let i = 0; i < 3; i++) {
      this.addBox(group, 0.03, 0.24, 1.12, new THREE.MeshStandardMaterial({ color: 0x20160e, roughness: 0.9 }), 3.55, 0.26 + i * 0.3, 8.42, false);
      this.addBox(group, 0.04, 0.035, 0.2, this.mats.brass, 3.53, 0.34 + i * 0.3, 8.42, false);
    }
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.28, 10), new THREE.MeshStandardMaterial({ color: 0x6f6151, roughness: 0.6 }));
    vase.position.set(3.88, 1.18, 8.0);
    group.add(vase);
  }

  addTrunk(group, design) {
    const leather = new THREE.MeshStandardMaterial({ color: 0x34251a, roughness: 0.88 });
    this.addBox(group, 1.32, 0.5, 0.55, leather, 1.25, 0.27, 5.78, true);
    this.addBox(group, 1.36, 0.08, 0.58, this.mats.woodDark, 1.25, 0.54, 5.78, false);
    for (const dx of [-0.42, 0.42]) this.addBox(group, 0.06, 0.07, 0.62, this.mats.brass, 1.25 + dx, 0.34, 5.78, false);
    this.addBox(group, 0.1, 0.1, 0.1, this.mats.brass, 1.25, 0.48, 6.08, false);
  }

  addUniqueProp(group, design) {
    switch (design.style) {
      case 'pine': {
        this.addPlantOnTable(group, 1.9, 0.22);
        this.addBox(group, 0.65, 0.45, 0.9, new THREE.MeshStandardMaterial({ color: 0x5b3c27, roughness: 0.9 }), -1.1, 0.23, 4.9, false);
        break;
      }
      case 'mirror': {
        const frame = this.addBox(group, 0.96, 1.9, 0.09, this.mats.woodDark, 2.55, 1.3, 8.98, true);
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.72), this.mats.mirror);
        glass.position.set(2.55, 1.3, 8.92);
        glass.rotation.y = Math.PI;
        group.add(glass);
        break;
      }
      case 'child': {
        const blockMat = [0x8c3a32, 0x355a6b, 0xb08a46].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
        for (let i = 0; i < 7; i++) {
          const b = this.addBox(group, 0.18, 0.18, 0.18, blockMat[i % 3], -1.0 + (i % 3) * 0.3, 0.1 + Math.floor(i / 3) * 0.2, 1.8 + (i % 4) * 0.2, false);
          b.rotation.y = i * 0.7;
        }
        this.addBox(group, 0.9, 0.32, 0.5, blockMat[0], 2.1, 0.16, 8.55, true);
        break;
      }
      case 'clock': {
        for (let i = 0; i < 4; i++) {
          const c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 20), this.mats.woodDark);
          c.rotation.x = Math.PI / 2;
          c.position.set(-1.4 + i * 0.9, 2.1 + (i % 2) * 0.32, 9.05);
          group.add(c);
          const face = new THREE.Mesh(new THREE.CircleGeometry(0.18, 20), new THREE.MeshBasicMaterial({ color: 0xcfc4ae }));
          face.position.set(c.position.x, c.position.y, 9.02);
          face.rotation.y = Math.PI;
          group.add(face);
        }
        break;
      }
      case 'storage': {
        this.addBox(group, 1.8, 1.9, 0.45, this.mats.woodDark, -2.1, 0.95, 8.95, true);
        for (let i = 0; i < 3; i++) {
          this.addBox(group, 1.65, 0.05, 0.4, this.mats.wood, -2.1, 0.45 + i * 0.55, 8.95, false);
        }
        for (let i = 0; i < 4; i++) {
          const b = this.addBox(group, 0.55 + (i % 2) * 0.15, 0.42, 0.55, new THREE.MeshStandardMaterial({ color: 0x7b6547, roughness: 1 }), 1.1 + (i % 2) * 0.55, 0.21, 4.9 + Math.floor(i / 2) * 0.7, false);
          b.rotation.y = i * 0.3;
        }
        break;
      }
      case 'blue': {
        this.addBox(group, 0.6, 0.75, 0.4, this.mats.woodDark, 2.15, 0.38, 8.95, true);
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 20), this.mats.black);
        disc.rotation.x = Math.PI / 2;
        disc.position.set(2.15, 0.82, 8.95);
        group.add(disc);
        this.addSofa(2.6, 3.3, 1.7, 0.7, design.accent, group);
        break;
      }
      case 'bath': {
        this.addBox(group, 1.8, 0.06, 1.2, this.mats.tile, 2.2, 0.04, 8.8, false);
        break;
      }
      case 'study': {
        this.addBox(group, 1.85, 2.05, 0.4, this.mats.woodDark, -2.1, 1.02, 8.95, true);
        for (let i = 0; i < 4; i++) this.addBox(group, 1.7, 0.04, 0.36, this.mats.wood, -2.1, 0.28 + i * 0.45, 8.95, false);
        for (let i = 0; i < 16; i++) {
          const b = this.addBox(group, 0.1, 0.25 + (i % 3) * 0.05, 0.22, new THREE.MeshStandardMaterial({ color: [0x6b3c31, 0x3c5260, 0x8a764e][i % 3], roughness: 0.9 }), -2.75 + (i % 8) * 0.18, 0.55 + Math.floor(i / 8) * 0.45, 8.76, false);
          b.rotation.z = i % 2 ? 0.06 : -0.04;
        }
        break;
      }
      case 'empty': {
        this.addBox(group, 0.5, 0.5, 0.5, this.mats.woodDark, -1.4, 0.25, 1.4, false);
        break;
      }
      case 'attic': {
        this.addBox(group, 1.2, 0.65, 0.7, new THREE.MeshStandardMaterial({ color: 0x4b3826, roughness: 0.9 }), 1.1, 0.33, 1.9, true);
        this.addPlantOnTable(group, -1.8, 0.22);
        break;
      }
      default: break;
    }
  }

  addSofa(x, z, w = 2.3, h = 0.8, color = 0x3c4b52, parent = null) {
    const p = parent || this.scene;
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 1 });
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    p.add(group);
    this.addBox(group, w, 0.38, 0.9, mat, 0, 0.19, 0, true);
    this.addBox(group, w, 0.6, 0.18, mat, 0, 0.55, -0.4, true);
    for (const sx of [-1, 1]) {
      this.addBox(group, 0.18, 0.62, 0.9, mat, sx * (w / 2 - 0.09), 0.42, 0, true);
    }
    for (let i = 0; i < 3; i++) {
      this.addBox(group, w / 3.4, 0.14, 0.64, new THREE.MeshStandardMaterial({ color: 0x2a363b, roughness: 1 }), -w / 3 + i * (w / 3), 0.46, 0.04, false);
    }
    return group;
  }

  addSideTableLocal(group, x, z, width, depth, topY = 0.8) {
    const table = new THREE.Group();
    table.position.set(x, 0, z);
    group.add(table);
    const topT = 0.055;
    this.addBox(table, width + 0.05, topT, depth + 0.05, this.mats.woodDark, 0, topY, 0, true);
    this.addBox(table, width - 0.1, 0.1, depth - 0.1, this.mats.woodDark, 0, topY - 0.08, 0, false);
    const lx = width / 2 - 0.07;
    const lz = depth / 2 - 0.07;
    for (const sx of [-lx, lx]) {
      for (const sz of [-lz, lz]) {
        this.addBox(table, 0.055, topY - 0.05, 0.055, this.mats.woodDark, sx, (topY - 0.05) / 2, sz, true);
      }
    }
    this.addBox(table, width - 0.2, 0.04, 0.04, this.mats.woodDark, 0, 0.2, -depth / 2 + 0.07, false);
    return table;
  }

  addPlantOnTable(group, x, z, topY = 0.78) {
    this.addSideTableLocal(group, x, z, 1.15, 0.42, topY);
    const plants = new THREE.Group();
    plants.position.set(x, topY + 0.03, z);
    group.add(plants);
    this.addPlant(0, 0, plants);
  }

  addConsoleTable(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    this.scene.add(group);
    // Narrow console table against the foyer wall.
    this.addBox(group, 1.9, 0.1, 0.5, this.mats.woodDark, 0, 0.82, 0, true);
    this.addBox(group, 1.72, 0.06, 0.38, this.mats.woodLight, 0, 0.3, 0, false);
    for (const lx of [-0.78, 0.78]) {
      for (const lz of [-0.17, 0.17]) {
        this.addBox(group, 0.08, 0.8, 0.08, this.mats.woodDark, lx, 0.4, lz, true);
      }
    }
    const plants = new THREE.Group();
    plants.position.y = 0.87;
    group.add(plants);
    this.addPlant(-0.5, 0, plants);
    this.addPlant(0.5, 0, plants);
    return group;
  }

  addPlant(x, z, parent = null) {
    const p = parent || this.scene;
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.36, 10), new THREE.MeshStandardMaterial({ color: 0x4a3021, roughness: 0.9 }));
    pot.position.set(x, 0.18, z);
    pot.castShadow = true;
    p.add(pot);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x263b2a, roughness: 1 });
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.75, 5), leafMat);
      leaf.position.set(x + Math.cos(i * 2.4) * 0.1, 0.62, z + Math.sin(i * 2.4) * 0.1);
      leaf.rotation.z = Math.cos(i) * 0.6;
      leaf.rotation.x = Math.sin(i) * 0.45;
      p.add(leaf);
    }
  }

  buildLegacyCorridorProps_unused() {
    // Runner.
    const runnerMap = this.tex.carpet.clone();
    runnerMap.needsUpdate = true;
    runnerMap.repeat.set(16, 0.6);
    const runner = new THREE.Mesh(
      new THREE.PlaneGeometry(45, 1.55),
      new THREE.MeshStandardMaterial({ map: runnerMap, color: 0x7d4b39, roughness: 1 })
    );
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, 0.008, 0);
    this.scene.add(runner);

    // Luggage cart near the lobby.
    const cart = new THREE.Group();
    cart.position.set(-21.8, 0, 1.2);
    this.scene.add(cart);
    this.addBox(cart, 0.9, 0.06, 1.5, this.mats.brass, 0, 0.7, 0, false);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 12), this.mats.black);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx * 0.4, 0.1, sz * 0.65);
      cart.add(wheel);
    }
    for (let i = 0; i < 3; i++) {
      const suitcase = this.addBox(cart, 0.55, 0.4, 0.3, new THREE.MeshStandardMaterial({ color: [0x4b2f22, 0x2e3a34, 0x5a4a32][i], roughness: 0.9 }), 0, 0.9 + i * 0.28, 0, false);
      suitcase.rotation.y = 0.2;
    }

    // Grandfather clock near the far end.
    const clock = new THREE.Group();
    clock.position.set(21.8, 0, -1.35);
    this.scene.add(clock);
    this.addBox(clock, 0.66, 2.4, 0.42, this.mats.woodDark, 0, 1.2, 0, true);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.24, 24), new THREE.MeshBasicMaterial({ color: 0xcbbf9f }));
    face.position.set(0, 1.88, 0.22);
    clock.add(face);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.2, 0.01), this.mats.black);
    hand.position.set(0, 1.94, 0.24);
    clock.add(hand);
    const pendulum = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), this.mats.brass);
    pendulum.position.set(0, 0.85, 0.24);
    clock.add(pendulum);
    this.clockPendulum = pendulum;

    // A few framed notices.
    for (const x of [-17.9, 17.9]) {
      const frame = this.addBox(this.scene, 0.55, 0.75, 0.04, this.mats.woodDark, x, 1.75, 1.9, false);
      frame.rotation.y = Math.PI;
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.64), this.mats.paper);
      paper.position.set(x, 1.75, 1.875);
      paper.rotation.y = Math.PI;
      this.scene.add(paper);
    }
  }

  addInteractable(box, x, y, z, data) {
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    );
    hit.position.set(x, y, z);
    hit.layers.set(2);
    hit.userData.interact = data;
    this.scene.add(hit);
    this.hitboxes.push(hit);
    return hit;
  }

  bake() {
    this.scene.updateMatrixWorld(true);
    for (const mesh of this.solidMeshes) {
      const box = new THREE.Box3().setFromObject(mesh);
      this.colliders.push(box);
    }
    for (const door of this.doors) {
      door.box = new THREE.Box3().setFromObject(door.panel);
    }
  }

  resetRun(rng = Math.random) {
    // Keys are legacy content.  The night contract now uses clue notes and a
    // door code, so every brass key stays hidden and cannot be picked up.
    this.keyRooms = [];

    for (const room of this.rooms) {
      room.door.open = false;
      room.door.pivot.rotation.y = 0;
      room.wardrobe.monsterInside = false;
      room.wardrobe.open = false;
      room.wardrobe.doors.forEach((d) => { d.target = 0; d.pivot.rotation.y = 0; });
      room.entered = false;
      room.light.intensity = room.baseLight;
      room.key.group.visible = false;
      room.key.visible = false;
      room.key.taken = false;
      room.key.hit.userData.active = false;
      for (const pickup of room.pickups || []) {
        pickup.active = true;
        pickup.hit.userData.active = true;
        pickup.group.visible = true;
      }
      if (room.roomMonster) room.roomMonster.group.visible = false;
    }
    for (const door of this.doors) door.open = false;
    this.exitDoor.open = false;
    this.exitDoor.pivot.rotation.y = 0;

    const monsterRoom = this.rooms[Math.floor(rng() * this.rooms.length)] || this.rooms[0];
    monsterRoom.wardrobe.monsterInside = true;
    this.monsterRoom = monsterRoom;

    this.flickerAll();
    return { keyRooms: this.keyRooms, monsterRoom };
  }

  flickerAll() {
    for (const room of this.rooms) {
      room.light.intensity = room.baseLight;
      room.flickerUntil = 0;
    }
    if (this.lobbyLight) this.lobbyLight.light.intensity = this.lobbyLight.base || 0.4;
  }

  getRoomAt(pos) {
    if (Math.abs(pos.z) <= 2.05) return null;
    const side = pos.z > 0 ? 1 : -1;
    const localZ = side > 0 ? pos.z - 2.0 : -2.0 - pos.z;
    if (localZ < 1.9) return null;
    const floor = this.floorBaseAt(pos.y || 0);
    for (const room of this.rooms) {
      if (room.side !== side || Math.abs(room.y - floor) > 0.6) continue;
      if (localZ > room.depth + 0.1) continue;
      if (Math.abs(pos.x - room.cx) <= room.width / 2 + 0.15) return room;
    }
    return null;
  }

  getRoomById(id) {
    return this.rooms.find((r) => r.id === id) || null;
  }

  roomDoorWorld(room) {
    return new THREE.Vector3(room.cx, room.y || 0, room.groupZ);
  }

  roomCenterWorld(room) {
    return new THREE.Vector3(room.cx, room.y || 0, room.centerZ);
  }

  wardrobeWorld(room) {
    return room.group.localToWorld(room.wardrobe.hidePos.clone());
  }

  hideWorld(room, spot) {
    return room.group.localToWorld(spot.hidePos.clone());
  }

  hideExitWorld(room, spot) {
    return room.group.localToWorld((spot.exitLocal || new THREE.Vector3(-3.48, 0, 3.55)).clone());
  }

  keyWorld(room) {
    return room.key.group.getWorldPosition(new THREE.Vector3());
  }

  isHitboxActive(hit) {
    if (hit.userData.active === false) return false;
    const data = hit.userData.interact;
    if (!data) return false;
    if (data.type === 'key') return data.key.visible && !data.key.taken;
    return true;
  }

  collides(x, z, radius = 0.3, y = 0) {
    const feet = y;
    const head = y + 1.55;
    for (const b of this.colliders) {
      if (b.max.y <= feet + 0.12 || b.min.y >= head) continue;
      if (x + radius > b.min.x && x - radius < b.max.x && z + radius > b.min.z && z - radius < b.max.z) return true;
    }
    for (const door of this.doors) {
      if (door.open || !door.box) continue;
      const b = door.box;
      if (b.max.y <= feet + 0.12 || b.min.y >= head) continue;
      if (x + radius > b.min.x && x - radius < b.max.x && z + radius > b.min.z && z - radius < b.max.z) return true;
    }
    return false;
  }

  openDoor(door, silent = false) {
    if (door.open) return;
    door.open = true;
    if (!silent && this.audio) this.audio.door(true);
  }

  closeDoor(door, silent = false) {
    if (!door.open) return;
    door.open = false;
    if (!silent && this.audio) this.audio.door(false);
  }

  update(dt) {
    this.time += dt;

    for (const door of this.doors) {
      const target = door.open ? -1.36 : 0;
      door.pivot.rotation.y += (target - door.pivot.rotation.y) * Math.min(1, dt * 7);
    }

    for (const room of this.rooms) {
      const w = room.wardrobe;
      for (const d of w.doors) {
        const target = w.open ? d.side * 1.32 : 0;
        d.pivot.rotation.y += (target - d.pivot.rotation.y) * Math.min(1, dt * 6);
      }

      if (room.key.visible && !room.key.taken) {
        const t = this.time * 1.7 + room.key.phase;
        room.key.group.rotation.y = t * 0.9;
        room.key.group.position.y = room.key.baseY + Math.sin(t) * 0.025;
      }

      if (room.light) {
        // No random strobing: a faint breathing keeps the bulbs alive without
        // flashing the whole screen.
        const target = room.baseLight * (0.985 + Math.sin(this.time * 1.7 + room.index) * 0.015);
        room.light.intensity += (target - room.light.intensity) * Math.min(1, dt * 12);
        if (room.bulb) room.bulb.material.emissiveIntensity = Math.min(3.4, 0.7 + room.light.intensity * 0.08);
      }
    }

    for (const c of this.corridorLights) {
      c.light.intensity = c.base * (0.985 + Math.sin(this.time * 1.1 + c.seed) * 0.015);
      c.bulb.material.emissiveIntensity = Math.min(3.2, 0.9 + c.light.intensity * 0.07);
    }

    if (this.lobbyLight) {
      const l = this.lobbyLight;
      l.light.intensity += (l.base - l.light.intensity) * Math.min(1, dt * 0.7);
      l.light.intensity *= 0.998;
    }

    if (this.clockPendulum) {
      this.clockPendulum.position.x = Math.sin(this.time * 2.2) * 0.09;
      this.clockPendulum.position.y = 0.85 + Math.abs(Math.cos(this.time * 2.2)) * 0.03;
    }
  }
}