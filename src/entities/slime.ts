import * as THREE from 'three';
import { terrainHeight, WORLD_RADIUS } from '../world/terrain';
import type { Game } from '../core/game';
import type { Enemy } from './enemy';

export class Slime {
  group = new THREE.Group();
  body: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;

  hp = 100;
  maxHp = 100;

  vel = new THREE.Vector3();
  facing = 0; // radians, atan2(x, z)
  hopT = 0;
  idleT = 0;

  slamCd = 0;
  slamT = 0;

  dashTime = 0;
  dashSpeed = 0;
  dashDamage = 0;
  dashDot = 0;
  dashDotTime = 0;
  dashHit = new Set<Enemy>();

  shieldTime = 0; // Harden
  invuln = 0;

  speedBase = 8;

  constructor() {
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: 0x6fc7d6,
      transparent: true,
      opacity: 0.92,
      roughness: 0.25,
      metalness: 0,
      emissive: 0x1a4a52,
      emissiveIntensity: 0.35,
      flatShading: true,
    });
    this.body = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 10), this.bodyMat);
    this.body.position.y = 0.62;
    this.group.add(this.body);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x14222a });
    const eyeGeo = new THREE.SphereGeometry(0.11, 6, 6);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.28, 0.78, 0.68);
    eyeR.position.set(0.28, 0.78, 0.68);
    this.group.add(eyeL, eyeR);
  }

  get position(): THREE.Vector3 {
    return this.group.position;
  }

  /** Move direction in world space, or null when idle. */
  update(g: Game, dt: number, moveDir: THREE.Vector3 | null): void {
    this.slamCd = Math.max(0, this.slamCd - dt);
    this.slamT = Math.max(0, this.slamT - dt);
    this.shieldTime = Math.max(0, this.shieldTime - dt);
    this.invuln = Math.max(0, this.invuln - dt);

    const speed = this.speedBase * g.speedMultiplier();

    if (this.dashTime > 0) {
      this.dashTime -= dt;
      this.vel.set(Math.sin(this.facing) * this.dashSpeed, 0, Math.cos(this.facing) * this.dashSpeed);
      for (const e of g.enemies) {
        if (e.dead || this.dashHit.has(e)) continue;
        if (e.group.position.distanceTo(this.group.position) < 1.6 + e.def.scale) {
          this.dashHit.add(e);
          e.takeDamage(this.dashDamage, g, 'dash');
          if (this.dashDot > 0) e.applyDot(this.dashDot, this.dashDotTime, g, 'ember');
        }
      }
    } else if (moveDir) {
      this.vel.x = moveDir.x * speed;
      this.vel.z = moveDir.z * speed;
      const target = Math.atan2(moveDir.x, moveDir.z);
      let diff = target - this.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facing += diff * Math.min(1, dt * 14);
    } else {
      this.vel.x *= Math.max(0, 1 - dt * 10);
      this.vel.z *= Math.max(0, 1 - dt * 10);
    }

    const p = this.group.position;
    p.x += this.vel.x * dt;
    p.z += this.vel.z * dt;

    // world edge
    const dEdge = Math.hypot(p.x, p.z);
    if (dEdge > WORLD_RADIUS) {
      p.x *= WORLD_RADIUS / dEdge;
      p.z *= WORLD_RADIUS / dEdge;
    }

    // hop animation (squash & stretch)
    const moving = Math.hypot(this.vel.x, this.vel.z) > 0.5;
    if (moving) {
      this.hopT += dt * (2.2 + speed * 0.12);
      this.idleT = 0;
    } else {
      this.idleT += dt;
    }
    const hop = moving ? Math.abs(Math.sin(this.hopT * Math.PI)) : 0;
    const breathe = moving ? 0 : Math.sin(this.idleT * 2.2) * 0.04;
    const slamSquash = this.slamT > 0 ? -0.25 * (this.slamT / 0.25) : 0;

    const sy = 0.62 + hop * 0.3 + breathe + slamSquash;
    const sxz = 1.28 - hop * 0.32 - breathe * 0.5 - slamSquash * 0.6;
    this.body.scale.set(sxz, Math.max(0.25, this.dashTime > 0 ? sy * 0.75 : sy), sxz);
    this.body.position.y = 0.55 * sy + hop * 0.42;
    p.y = terrainHeight(p.x, p.z);
    this.group.rotation.y = this.facing;

    // shield visual
    this.bodyMat.emissiveIntensity = this.shieldTime > 0 ? 1.2 : 0.35;
    this.bodyMat.emissive.setHex(this.shieldTime > 0 ? 0xd9cbb8 : 0x1a4a52);
  }

  slam(g: Game): void {
    if (this.slamCd > 0 || this.dashTime > 0) return;
    this.slamCd = 0.55;
    this.slamT = 0.25;
    g.playerMelee(10, 3.2, 0.1, 0);
    g.ringEffect(this.group.position.clone(), 0x9fe8ff, 3.2, 0.3);
    g.audio.slam();
  }

  dash(speed: number, damage: number, color: number, g: Game, dot = 0, dotTime = 0): void {
    this.dashTime = 0.28;
    this.dashSpeed = speed;
    this.dashDamage = damage;
    this.dashDot = dot;
    this.dashDotTime = dotTime;
    this.dashHit.clear();
    g.ringEffect(this.group.position.clone(), color, 1.6, 0.25);
  }

  takeDamage(d: number, g: Game, byType: string): void {
    if (this.invuln > 0 || g.state !== 'play') return;
    let dmg = d;
    if (this.shieldTime > 0) dmg *= 0.4;
    if (g.slottedPassive('static')) dmg *= 0.85;
    this.hp -= dmg;
    this.invuln = 0.35;
    this.bodyMat.emissive.setHex(0x8a1a10);
    this.bodyMat.emissiveIntensity = 1.5;
    g.audio.hurt();
    g.ui.vignette();
    if (this.hp <= 0) {
      this.hp = 0;
      g.onPlayerDeath(byType);
    }
  }

  heal(amount: number): void {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }
}