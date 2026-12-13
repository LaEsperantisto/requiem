import * as THREE from 'three';
import { fbm } from '../core/noise';

export const WORLD_SIZE = 420;
export const WORLD_RADIUS = 185;

// Landmarks: [x, z, flatRadius, targetHeight]
const FLATS: Array<[number, number, number, number]> = [
  [0, 130, 12, 1.0], // spawn glade (memory stone)
  [0, -120, 26, 2.0], // Broken Crown arena (boss)
  [-90, 20, 9, 1.5], // mossy ruins (memory stone)
  [100, -30, 9, 1.2], // east ruins (memory stone)
  [-110, -60, 9, 0.8], // sunken shrine (memory stone)
  [0, -78, 7, 1.6], // crown approach (memory stone)
];

export const STONE_SITES: Array<[number, number]> = FLATS.map((f) => [f[0], f[1]]);

export const SPAWN_POINT = new THREE.Vector3(0, 0, 140);
export const BOSS_POINT = new THREE.Vector3(0, 0, -120);

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

function smoothstep(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

export function terrainHeight(x: number, z: number): number {
  let h =
    (fbm(x * 0.012 + 100, z * 0.012 + 100, 4) - 0.5) * 13 +
    (fbm(x * 0.05 + 7, z * 0.05 + 7, 2) - 0.5) * 2;

  for (const [fx, fz, fr, fh] of FLATS) {
    const d = Math.hypot(x - fx, z - fz);
    if (d < fr * 2.2) {
      const t = smoothstep((d - fr * 0.8) / (fr * 1.2));
      h = fh + (h - fh) * t;
    }
  }

  // rim of dead mountains closing in on the world's edge
  const dEdge = Math.hypot(x, z);
  if (dEdge > WORLD_RADIUS * 0.75) {
    const t = (dEdge - WORLD_RADIUS * 0.75) / (WORLD_RADIUS * 0.25);
    h += t * t * 45;
  }
  return h;
}

const C_DRY = new THREE.Color('#6e6a4c');
const C_MOSS = new THREE.Color('#4f6146');
const C_DIRT = new THREE.Color('#6a5844');
const C_ROCK = new THREE.Color('#77756c');
const C_ASH = new THREE.Color('#8a8578');

export function buildTerrain(): THREE.Mesh {
  const seg = 150;
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = terrainHeight(x, z);
    pos.setY(i, y);

    // slope approximation
    const hx = terrainHeight(x + 1.5, z) - terrainHeight(x - 1.5, z);
    const hz = terrainHeight(x, z + 1.5) - terrainHeight(x, z - 1.5);
    const slope = Math.hypot(hx, hz) / 3;

    const v = fbm(x * 0.13 + 50, z * 0.13 + 50, 2);
    if (slope > 0.55 || y > 7) {
      c.copy(C_ROCK).lerp(C_ASH, v);
    } else if (y < -1.5) {
      c.copy(C_DIRT).lerp(C_ASH, v * 0.8);
    } else {
      c.copy(C_DRY).lerp(C_MOSS, v);
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 1,
    metalness: 0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'terrain';
  return mesh;
}