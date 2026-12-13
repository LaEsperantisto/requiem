import * as THREE from 'three';
import { terrainHeight } from '../world/terrain';
import type { Game } from '../core/game';

export interface EnemyDef {
  type: string;
  name: string;
  hp: number;
  speed: number;
  damage: number;
  range: number;
  attackCd: number;
  ranged: boolean;
  projSpeed: number;
  color: number;
  emissive: number;
  scale: number;
  radius: number;
  aggroRange: number;
  offers: string[];
}

export const ENEMY_DEFS: Record<string, EnemyDef> = {
  crawler: {
    type: 'crawler', name: 'Thorn Crawler', hp: 30, speed: 5.2, damage: 8,
    range: 2.2, attackCd: 1.4, ranged: false, projSpeed: 0,
    color: 0x6a8f4e, emissive: 0x000000, scale: 1, radius: 0.9, aggroRange: 20,
    offers: ['bite', 'snare', 'frenzy'],
  },
  wisp: {
    type: 'wisp', name: 'Grave Wisp', hp: 22, speed: 4.0, damage: 6,
    range: 16, attackCd: 2.2, ranged: true, projSpeed: 14,
    color: 0x9fb8ff, emissive: 0x3355cc, scale: 0.8, radius: 0.7, aggroRange: 22,
    offers: ['volley', 'dash', 'static'],
  },
  mossling: {
    type: 'mossling', name: 'Mossling', hp: 44, speed: 2.2, damage: 6,
    range: 2.0, attackCd: 1.8, ranged: false, projSpeed: 0,
    color: 0x5d7a4a, emissive: 0x000000, scale: 1.15, radius: 1.0, aggroRange: 16,
    offers: ['spore', 'acid', 'regrowth'],
  },
  sentry: {
    type: 'sentry', name: 'Rust Sentry', hp: 36, speed: 3.6, damage: 10,
    range: 2.4, attackCd: 1.6, ranged: false, projSpeed: 0,
    color: 0x8a6a4a, emissive: 0x993300, scale: 1, radius: 0.9, aggroRange: 20,
    offers: ['ember', 'harden', 'overload'],
  },
};

function stdMat(color: number, emissive = 0x000000, emissiveIntensity = 1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color, emissive, emissiveIntensity, flatShading: true, roughness: 0.9,
  });
}

function buildModel(def: EnemyDef, mats: THREE.MeshStandardMaterial[]): THREE.Group {
  const g = new THREE.Group();
  if (def.type === 'crawler') {
    const mat = stdMat(def.color);
    mats.push(mat);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), mat);
    body.scale.y = 0.7;
    body.position.y = 0.55;
    g.add(body);
    const spikeGeo = new THREE.ConeGeometry(0.14, 0.55, 4);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(spikeGeo, mat);
      spike.position.set(Math.cos(a) * 0.45, 0.95, Math.sin(a) * 0.45);
      spike.rotation.z = -Math.cos(a) * 0.5;
      spike.rotation.x = Math.sin(a) * 0.5;
      g.add(spike);
    }
  } else if (def.type === 'wisp') {
    const mat = stdMat(def.color, def.emissive, 1.6);
    mats.push(mat);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), mat);
    core.position.y = 1.3;
    g.add(core);
    const shardGeo = new THREE.TetrahedronGeometry(0.18, 0);
    for (let i = 0; i < 3; i++) {
      const shard = new THREE.Mesh(shardGeo, mat);
      shard.position.y = 1.3;
      shard.name = 'shard' + i;
      g.add(shard);
    }
  } else if (def.type === 'mossling') {
    const mat = stdMat(def.color);
    mats.push(mat);
    const mossMat = stdMat(0x3f5c33);
    mats.push(mossMat);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 6), mat);
    body.scale.y = 0.8;
    body.position.y = 0.7;
    g.add(body);
    const coneGeo = new THREE.ConeGeometry(0.2, 0.6, 5);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      const cone = new THREE.Mesh(coneGeo, mossMat);
      cone.position.set(Math.cos(a) * 0.6, 1.25 + Math.sin(i * 2.3) * 0.15, Math.sin(a) * 0.6);
      cone.rotation.z = -Math.cos(a) * 0.4;
      g.add(cone);
    }
  } else {
    // sentry
    const mat = stdMat(def.color);
    mats.push(mat);
    const coreMat = stdMat(0x552200, 0xff5a1e, 2.2);
    mats.push(coreMat);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.7), mat);
    torso.position.y = 1.35;
    g.add(torso);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.5), mat);
    head.position.y = 2.15;
    g.add(head);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6), coreMat);
    core.position.set(0, 1.45, 0.38);
    g.add(core);
    const legGeo = new THREE.BoxGeometry(0.28, 0.8, 0.3);
    const legL = new THREE.Mesh(legGeo, mat);
    const legR = new THREE.Mesh(legGeo, mat);
    legL.position.set(-0.28, 0.4, 0);
    legR.position.set(0.28, 0.4, 0);
    g.add(legL, legR);
  }
  g.scale.setScalar(def.scale);
  return g;
}

let uidCounter = 0;

export class Enemy {
  group = new THREE.Group();
  def: EnemyDef;
  uid: string;
  hp: number;
  maxHp: number;
  home = new THREE.Vector3();
  wanderTarget: THREE.Vector3 | null = null;
  wanderCd = 0;
  attackTimer = 0;
  hitFlash = 0;
  knock = new THREE.Vector3();
  rootTime = 0;
  dot = 0;
  dotTime = 0;
  lastHitBy = 'the wasteland';
  dead = false;
  deathT = 0;
  aggro = false;

  mats: THREE.MeshStandardMaterial[] = [];
  baseEmissive: number[] = [];
  hpBar: THREE.Group;
  hpFg: THREE.Mesh;
  model: THREE.Group;

  constructor(def: EnemyDef, x: number, z: number) {
    this.def = def;
    this.uid = `${def.type}-${uidCounter++}`;
    this.hp = def.hp;
    this.maxHp = def.hp;
    this.model = buildModel(def, this.mats);
    this.group.add(this.model);
    this.home.set(x, 0, z);
    this.group.position.set(x, terrainHeight(x, z), z);
    for (const m of this.mats) this.baseEmissive.push(m.emissive.getHex());

    // HP bar (billboard)
    this.hpBar = new THREE.Group();
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.3, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x1a1d1a, depthTest: false })
    );
    this.hpFg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.26, 0.1),
      new THREE.MeshBasicMaterial({ color: 0x86c06a, depthTest: false })
    );
    this.hpFg.position.z = 0.01;
    bg.renderOrder = 10;
    this.hpFg.renderOrder = 11;
    this.hpBar.add(bg, this.hpFg);
    this.hpBar.position.y = 2.6 * def.scale;
    this.hpBar.visible = false;
    this.group.add(this.hpBar);
  }

  takeDamage(d: number, g: Game, byType: string): void {
    if (this.dead) return;
    this.hp -= d;
    this.hitFlash = 0.15;
    this.aggro = true;
    this.lastHitBy = byType;
    const dir = new THREE.Vector3().subVectors(this.group.position, g.player.position);
    dir.y = 0;
    if (dir.lengthSq() > 0.001) {
      dir.normalize().multiplyScalar(5);
      this.knock.add(dir);
    }
    if (this.hp <= 0) {
      this.dead = true;
      g.onEnemyDeath(this);
    }
  }

  applyDot(rate: number, dur: number, g: Game, byType: string): void {
    this.dot = Math.max(this.dot, rate);
    this.dotTime = Math.max(this.dotTime, dur);
    this.lastHitBy = byType;
  }

  update(g: Game, dt: number): void {
    if (this.dead) {
      this.deathT += dt;
      const k = Math.max(0, 1 - this.deathT / 0.6);
      this.group.scale.setScalar(k);
      this.group.position.y -= dt * 1.2;
      return;
    }

    // damage over time
    if (this.dotTime > 0) {
      this.dotTime -= dt;
      this.hp -= this.dot * dt;
      if (this.hp <= 0) {
        this.dead = true;
        g.onEnemyDeath(this);
        return;
      }
    }

    this.rootTime = Math.max(0, this.rootTime - dt);
    this.attackTimer = Math.max(0, this.attackTimer - dt);

    const p = g.player.position;
    const self = this.group.position;
    const dist = Math.hypot(p.x - self.x, p.z - self.z);
    if (dist < this.def.aggroRange) this.aggro = true;

    let moveX = 0;
    let moveZ = 0;
    let speed = this.def.speed;
    if (this.rootTime > 0) speed = 0;

    if (this.aggro && speed > 0) {
      const stopAt = this.def.range * 0.75;
      if (dist > stopAt) {
        moveX = (p.x - self.x) / dist;
        moveZ = (p.z - self.z) / dist;
      }
      // attack
      if (dist < this.def.range + 0.5 && this.attackTimer <= 0) {
        this.attackTimer = this.def.attackCd;
        if (this.def.ranged) {
          const origin = new THREE.Vector3(self.x, self.y + 1.3 * this.def.scale, self.z);
          const target = new THREE.Vector3(p.x, p.y + 0.7, p.z);
          g.spawnEnemyProjectile(origin, target, this.def.projSpeed, this.def.damage, this.def.type);
          g.audio.enemyShot();
        } else {
          this.knock.x += moveX * 3;
          this.knock.z += moveZ * 3;
          if (dist < this.def.range + 0.8) g.player.takeDamage(this.def.damage, g, this.def.type);
        }
      }
    } else if (speed > 0) {
      // wander near home
      this.wanderCd -= dt;
      if (!this.wanderTarget || this.wanderCd <= 0) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 10;
        this.wanderTarget = new THREE.Vector3(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
        this.wanderCd = 3 + Math.random() * 4;
      }
      const wd = new THREE.Vector2(this.wanderTarget.x - self.x, this.wanderTarget.z - self.z);
      if (wd.length() > 0.5) {
        wd.normalize();
        moveX = wd.x * 0.35;
        moveZ = wd.y * 0.35;
      } else {
        this.wanderTarget = null;
      }
    }

    // knockback decay
    self.x += (moveX * speed + this.knock.x) * dt;
    self.z += (moveZ * speed + this.knock.z) * dt;
    this.knock.multiplyScalar(Math.max(0, 1 - dt * 8));
    self.y = terrainHeight(self.x, self.z);

    // face movement / player
    if (this.aggro) {
      this.group.rotation.y = Math.atan2(p.x - self.x, p.z - self.z);
    } else if (moveX !== 0 || moveZ !== 0) {
      this.group.rotation.y = Math.atan2(moveX, moveZ);
    }

    // per-type idle animation
    const t = g.elapsed;
    if (this.def.type === 'wisp') {
      this.model.position.y = Math.sin(t * 2 + self.x) * 0.25;
      for (let i = 0; i < 3; i++) {
        const shard = this.model.getObjectByName('shard' + i);
        if (shard) {
          const a = t * 1.6 + (i / 3) * Math.PI * 2;
          shard.position.set(Math.cos(a) * 0.9, 1.3 + Math.sin(a * 1.3) * 0.2, Math.sin(a) * 0.9);
        }
      }
    }

    // hit flash
    if (this.hitFlash > 0) {
      this.hitFlash -= dt;
      for (const m of this.mats) m.emissive.setHex(0xffffff);
    } else {
      for (let i = 0; i < this.mats.length; i++) this.mats[i].emissive.setHex(this.baseEmissive[i]);
    }

    // HP bar
    const pct = Math.max(0, this.hp / this.maxHp);
    this.hpBar.visible = this.aggro && pct < 1;
    if (this.hpBar.visible) {
      this.hpFg.scale.x = pct;
      this.hpFg.position.x = -(1 - pct) * 0.63;
      this.hpBar.quaternion.copy(g.camera.quaternion);
    }
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
  }
}

export class BossEnemy extends Enemy {
  slamTimer = 4;
  volleyTimer = 6;
  phase2 = false;

  constructor(x: number, z: number) {
    super(
      {
        type: 'boss', name: 'The Hollow Crown', hp: 340, speed: 3.0, damage: 16,
        range: 4.5, attackCd: 2.2, ranged: false, projSpeed: 16,
        color: 0x6e6252, emissive: 0x993300, scale: 2.6, radius: 2.2, aggroRange: 34,
        offers: [],
      },
      x, z
    );
    // crown of spikes on the head
    const crownMat = stdMat(0x8a7a5a, 0x552200, 0.8);
    this.mats.push(crownMat);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.8, 4), crownMat);
      spike.position.set(Math.cos(a) * 0.55, 2.6, Math.sin(a) * 0.55);
      spike.rotation.z = -Math.cos(a) * 0.4;
      spike.rotation.x = Math.sin(a) * 0.4;
      this.model.add(spike);
    }
    this.hpBar.position.y = 4.2;
  }

  override update(g: Game, dt: number): void {
    if (this.dead) {
      super.update(g, dt);
      return;
    }
    if (!this.phase2 && this.hp < this.maxHp * 0.5) {
      this.phase2 = true;
      this.def = { ...this.def, speed: 4.4 };
      g.ui.toast('The Hollow Crown splits its silence. It is faster now.', 3);
      g.audio.bossSting();
    }
    super.update(g, dt);
    if (this.dead || this.rootTime > 0 || !this.aggro) return;

    const p = g.player.position;
    const self = this.group.position;
    const dist = Math.hypot(p.x - self.x, p.z - self.z);
    this.slamTimer -= dt;
    this.volleyTimer -= dt;

    if (this.slamTimer <= 0 && dist < this.def.range + 2) {
      this.slamTimer = this.phase2 ? 1.7 : 2.4;
      g.bossSlam(self, this.def.damage, g);
    }
    if (this.volleyTimer <= 0 && dist < 26) {
      this.volleyTimer = this.phase2 ? 4 : 5.5;
      const n = this.phase2 ? 12 : 8;
      const origin = new THREE.Vector3(self.x, self.y + 3, self.z);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + g.elapsed;
        const target = new THREE.Vector3(
          p.x + Math.cos(a) * 6, origin.y, p.z + Math.sin(a) * 6
        );
        g.spawnEnemyProjectile(origin, target, 12, 10, 'boss');
      }
      g.audio.enemyShot();
    }
  }
}

export { stdMat };