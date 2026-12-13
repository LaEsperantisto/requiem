import * as THREE from 'three';
import { terrainHeight } from '../world/terrain';
import type { Game } from '../core/game';

export interface ProjOpts {
  damage: number;
  dot?: number; // damage per second
  dur?: number; // dot duration
  fromPlayer?: boolean;
  color?: number;
  size?: number;
}

export class Projectile {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  damage: number;
  fromPlayer: boolean;
  dot = 0;
  dotTime = 0;
  hitRadius: number;

  constructor(pos: THREE.Vector3, vel: THREE.Vector3, opts: ProjOpts) {
    const size = opts.size ?? 0.22;
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(size, 6, 6),
      new THREE.MeshStandardMaterial({
        color: opts.color ?? 0xcfd8c0,
        emissive: opts.color ?? 0xcfd8c0,
        emissiveIntensity: 1.4,
        flatShading: true,
      })
    );
    this.mesh.position.copy(pos);
    this.vel = vel.clone();
    this.life = 3;
    this.damage = opts.damage;
    this.fromPlayer = !!opts.fromPlayer;
    this.dot = opts.dot ?? 0;
    this.dotTime = opts.dur ?? 0;
    this.hitRadius = 0.5 + size;
  }

  update(g: Game, dt: number): boolean {
    // returns false when the projectile should be removed
    this.life -= dt;
    if (this.life <= 0) return false;

    this.mesh.position.addScaledVector(this.vel, dt);
    const p = this.mesh.position;

    if (p.y < terrainHeight(p.x, p.z)) return false;

    if (this.fromPlayer) {
      for (const e of g.enemies) {
        if (e.dead) continue;
        const c = e.group.position;
        const d = Math.hypot(p.x - c.x, p.y - (c.y + e.def.scale), p.z - c.z);
        if (d < this.hitRadius + e.def.radius) {
          e.takeDamage(this.damage, g, 'ability');
          if (this.dot > 0) e.applyDot(this.dot, this.dotTime, g, 'ability');
          return false;
        }
      }
    } else {
      const pl = g.player.position;
      const d = Math.hypot(p.x - pl.x, p.y - (pl.y + 0.8), p.z - pl.z);
      if (d < this.hitRadius + 0.9) {
        g.player.takeDamage(this.damage, g, this.dot > 0 ? 'spore' : 'projectile');
        return false;
      }
    }
    return true;
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}