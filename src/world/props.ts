import * as THREE from 'three';
import { mulberry32 } from '../core/noise';
import { terrainHeight, STONE_SITES, BOSS_POINT, WORLD_RADIUS } from './terrain';

export interface StoneSite {
  group: THREE.Group;
  x: number;
  z: number;
  y: number;
  light: THREE.PointLight;
  pulse: number;
}

const C_STONE = 0x55564e;
const C_DARKWOOD = 0x3a3128;
const C_MOSSY = 0x4c5c40;

function placeOnGround(obj: THREE.Object3D, x: number, z: number, sink = 0): void {
  obj.position.set(x, terrainHeight(x, z) - sink, z);
}

function buildStone(site: [number, number], rng: () => number): StoneSite {
  const [x, z] = site;
  const y = terrainHeight(x, z);
  const group = new THREE.Group();

  const base = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.5, 2.4),
    new THREE.MeshStandardMaterial({ color: C_STONE, flatShading: true, roughness: 1 })
  );
  base.position.y = 0.25;
  group.add(base);

  const monolith = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 4.2, 0.7),
    new THREE.MeshStandardMaterial({ color: 0x4a4b44, flatShading: true, roughness: 1 })
  );
  monolith.position.y = 2.6;
  monolith.rotation.z = 0.04;
  group.add(monolith);

  const rune = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 1.6, 0.1),
    new THREE.MeshStandardMaterial({
      color: 0x0e2a24,
      emissive: 0x57e0c0,
      emissiveIntensity: 1.4,
      flatShading: true,
    })
  );
  rune.position.set(0, 2.8, 0.38);
  group.add(rune);

  const light = new THREE.PointLight(0x57e0c0, 6, 14, 1.6);
  light.position.set(0, 3, 0.8);
  group.add(light);

  group.position.set(x, y, z);
  return { group, x, z, y, light, pulse: rng() * Math.PI * 2 };
}

function buildRuinCluster(group: THREE.Group, rng: () => number, cx: number, cz: number, spread: number): void {
  const wallMat = new THREE.MeshStandardMaterial({ color: C_STONE, flatShading: true, roughness: 1 });
  const mossMat = new THREE.MeshStandardMaterial({ color: C_MOSSY, flatShading: true, roughness: 1 });
  const n = 4 + Math.floor(rng() * 4);
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const r = 3 + rng() * spread;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    if (Math.hypot(x - cx, z - cz) < 4) continue; // keep the stone itself clear
    if (rng() < 0.55) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(4 + rng() * 8, 1.2 + rng() * 2.2, 0.6), rng() < 0.3 ? mossMat : wallMat);
      wall.rotation.y = rng() * Math.PI;
      wall.rotation.z = (rng() - 0.5) * 0.25;
      placeOnGround(wall, x, z, 0.3);
      group.add(wall);
    } else {
      const h = 2.5 + rng() * 3.5;
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, h, 6), wallMat);
      pillar.rotation.z = (rng() - 0.5) * 0.35;
      placeOnGround(pillar, x, z, 0.2);
      group.add(pillar);
    }
  }
}

function buildDeadTree(group: THREE.Group, rng: () => number, x: number, z: number): void {
  const mat = new THREE.MeshStandardMaterial({ color: C_DARKWOOD, flatShading: true, roughness: 1 });
  const h = 3.5 + rng() * 3.5;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.32, h, 5), mat);
  trunk.rotation.z = (rng() - 0.5) * 0.3;
  placeOnGround(trunk, x, z, 0.1);
  group.add(trunk);
  const branches = 2 + Math.floor(rng() * 2);
  for (let i = 0; i < branches; i++) {
    const bl = 1 + rng() * 1.6;
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, bl, 4), mat);
    br.position.set(x + (rng() - 0.5) * 0.4, terrainHeight(x, z) + h * (0.55 + rng() * 0.35), z + (rng() - 0.5) * 0.4);
    br.rotation.z = (rng() - 0.5) * 1.8;
    br.rotation.x = (rng() - 0.5) * 1.2;
    group.add(br);
  }
}

function buildCrown(group: THREE.Group, rng: () => number): void {
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x5a564c, flatShading: true, roughness: 1 });
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = BOSS_POINT.x + Math.cos(a) * 18;
    const z = BOSS_POINT.z + Math.sin(a) * 18;
    const h = 8 + rng() * 6;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.9 + rng() * 0.5, 1.3 + rng() * 0.5, h, 6), pillarMat);
    pillar.rotation.z = (rng() - 0.5) * 0.3;
    pillar.rotation.x = (rng() - 0.5) * 0.2;
    placeOnGround(pillar, x, z, 0.3);
    group.add(pillar);
  }
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(5, 6, 1, 8), pillarMat);
  placeOnGround(dais, BOSS_POINT.x, BOSS_POINT.z, 0.2);
  group.add(dais);
}

function buildGrassTufts(scene: THREE.Scene, rng: () => number): void {
  const count = 500;
  const geo = new THREE.ConeGeometry(0.16, 0.9, 4);
  const mat = new THREE.MeshStandardMaterial({ color: 0x5c5f3e, flatShading: true, roughness: 1 });
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  let placed = 0;
  for (let i = 0; i < count * 3 && placed < count; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * (WORLD_RADIUS - 15);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    p.set(x, terrainHeight(x, z) + 0.35, z);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI);
    const sc = 0.6 + rng() * 0.9;
    s.set(sc, sc, sc);
    m.compose(p, q, s);
    inst.setMatrixAt(placed, m);
    placed++;
  }
  inst.count = placed;
  scene.add(inst);
}

export function buildProps(scene: THREE.Scene): StoneSite[] {
  const rng = mulberry32(20261213);
  const group = new THREE.Group();
  group.name = 'props';

  // memory stones at every flat landmark
  const stones: StoneSite[] = [];
  for (const site of STONE_SITES) {
    const stone = buildStone(site, rng);
    stones.push(stone);
    scene.add(stone.group);
  }

  // ruin clusters around the four mid-world stones
  for (const site of STONE_SITES.slice(1, 5)) {
    buildRuinCluster(group, rng, site[0], site[1], 12);
  }
  buildRuinCluster(group, rng, 30, 60, 10);
  buildRuinCluster(group, rng, -40, -20, 10);

  // the Broken Crown
  buildCrown(group, rng);

  // scattered rocks
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6d6b60, flatShading: true, roughness: 1 });
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  for (let i = 0; i < 110; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * (WORLD_RADIUS - 10);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    let nearStone = false;
    for (const s of STONE_SITES) {
      if (Math.hypot(x - s[0], z - s[1]) < 5) nearStone = true;
    }
    if (nearStone) continue;
    const rock = new THREE.Mesh(rockGeo, rockMat);
    const sc = 0.4 + rng() * 1.8;
    rock.scale.set(sc, sc * (0.6 + rng() * 0.5), sc);
    rock.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    placeOnGround(rock, x, z, sc * 0.3);
    group.add(rock);
  }

  // dead trees
  for (let i = 0; i < 42; i++) {
    const a = rng() * Math.PI * 2;
    const r = 25 + Math.sqrt(rng()) * (WORLD_RADIUS - 45);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    let nearStone = false;
    for (const s of STONE_SITES) {
      if (Math.hypot(x - s[0], z - s[1]) < 6) nearStone = true;
    }
    if (nearStone || Math.hypot(x - BOSS_POINT.x, z - BOSS_POINT.z) < 22) continue;
    buildDeadTree(group, rng, x, z);
  }

  scene.add(group);
  buildGrassTufts(scene, rng);
  return stones;
}
