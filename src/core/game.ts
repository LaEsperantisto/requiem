import * as THREE from 'three';
import {
  buildTerrain, terrainHeight, SPAWN_POINT, BOSS_POINT, STONE_SITES, WORLD_RADIUS,
} from '../world/terrain';
import { buildProps, type StoneSite } from '../world/props';
import { Input } from './input';
import { Slime } from '../entities/slime';
import { Enemy, BossEnemy, ENEMY_DEFS } from '../entities/enemy';
import { Projectile } from '../entities/projectile';
import { ABILITIES } from '../abilities';
import { FRAGMENTS, STONE_TEXT, RECLAIM_TEXT } from '../story';
import {
  loadGame, saveGame, clearSave, DEFAULT_SETTINGS, type Settings, type SaveData,
} from '../save';
import { AudioMan } from '../audio';
import { UI } from '../ui';

type State = 'intro' | 'play' | 'paused' | 'absorb' | 'ending';

interface Essence {
  mesh: THREE.Mesh;
  baseY: number;
  type: string;
  name: string;
  offers: string[];
}

interface Effect {
  mesh: THREE.Mesh;
  t: number;
  dur: number;
  tick?: (k: number, dt: number) => void;
}

// Deterministic spawn table - uid is derived from the index so saves survive reloads.
const SPAWN_TABLE: Array<[keyof typeof ENEMY_DEFS, number, number]> = [
  ['crawler', -30, 90], ['crawler', 40, 70], ['crawler', -70, 40], ['crawler', 60, -10],
  ['wisp', -100, -10], ['wisp', 120, 20], ['wisp', -60, -90], ['wisp', 30, -60],
  ['mossling', -90, 20], ['mossling', 100, -30], ['mossling', -110, -60], ['mossling', 10, 100],
  ['sentry', 80, -80], ['sentry', -40, -100], ['sentry', 130, -60], ['sentry', -130, 10],
];

export class Game {
  state: State = 'intro';
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  input: Input;
  audio = new AudioMan();
  ui = new UI();

  player = new Slime();
  enemies: Enemy[] = [];
  boss: BossEnemy | null = null;
  projectiles: Projectile[] = [];
  essences: Essence[] = [];
  effects: Effect[] = [];
  stones: StoneSite[] = [];

  slots: (string | null)[] = [null, null, null];
  storage: (string | null)[] = [null, null, null, null, null];
  owned: string[] = [];
  slotCd = [0, 0, 0];
  selectedSlot = 0;

  defeated = new Set<string>();
  bossKilled = false;
  checkpoint = -1;
  settings: Settings = { ...DEFAULT_SETTINGS };

  elapsed = 0;
  endingTimer = -1;
  private clock = new THREE.Clock();
  private camTarget = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 600);

    this.scene.background = new THREE.Color(0x8f8a7a);
    this.scene.fog = new THREE.Fog(0x8f8a7a, 70, 240);

    const hemi = new THREE.HemisphereLight(0xcfc8b0, 0x3a3a30, 0.9);
    const sun = new THREE.DirectionalLight(0xffe8c0, 1.3);
    sun.position.set(60, 100, 40);
    this.scene.add(hemi, sun);

    this.scene.add(buildTerrain());
    this.stones = buildProps(this.scene);

    this.scene.add(this.player.group);
    this.input = new Input(canvas);

    this.ui.buildSlots(3);
    this.ui.bindPause({
      onSelectSlot: (i) => { this.selectedSlot = i; this.audio.ui(); },
      onSwapStorage: (i) => this.swapStorage(i),
      render: () => ({ slots: this.slots, storage: this.storage, selected: this.selectedSlot }),
    });
    this.ui.onSettingsChange = (s) => {
      this.settings = s;
      this.audio.applySettings(s);
      this.persist();
    };

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  start(): void {
    const save = loadGame();
    this.ui.showIntro(!!save, () => this.newGame(), () => this.continueGame(save!));
    this.renderer.setAnimationLoop(() => this.frame());
  }

  // ---------- lifecycle ----------

  private newGame(): void {
    clearSave();
    this.slots = [null, null, null];
    this.storage = [null, null, null, null, null];
    this.owned = [];
    this.defeated = new Set();
    this.bossKilled = false;
    this.checkpoint = -1;
    this.slotCd = [0, 0, 0];
    this.endingTimer = -1;
    this.audio.ensure();
    this.resetWorld(SPAWN_POINT.x, SPAWN_POINT.z);
    this.persist();
    this.enterPlay();
    this.ui.toast('The wasteland is quiet. Too quiet.', 4);
  }

  private continueGame(save: SaveData): void {
    this.audio.ensure();
    this.audio.applySettings(save.settings);
    this.settings = save.settings;
    this.ui.applySettings(save.settings);

    this.slots = [...save.slots];
    this.storage = [...save.storage];
    this.owned = [...save.owned];
    this.defeated = new Set(save.defeated);
    this.bossKilled = save.bossKilled;
    this.checkpoint = save.checkpoint;

    this.resetWorld(save.pos[0], save.pos[1]);
    if (this.bossKilled) {
      this.state = 'ending';
      this.ui.showHud(false);
      this.ui.showEnding(() => { clearSave(); location.reload(); });
      return;
    }
    this.enterPlay();
    this.ui.toast('You reform where you left yourself.', 3);
  }

  private enterPlay(): void {
    this.ui.hideIntro();
    this.ui.showHud(true);
    this.state = 'play';
    this.snapCamera();
  }

  private resetWorld(x: number, z: number): void {
    for (const e of this.enemies) this.scene.remove(e.group);
    if (this.boss) this.scene.remove(this.boss.group);
    for (const p of this.projectiles) p.dispose(this.scene);
    for (const es of this.essences) this.scene.remove(es.mesh);
    this.enemies = [];
    this.boss = null;
    this.projectiles = [];
    this.essences = [];

    this.player.group.position.set(x, terrainHeight(x, z), z);
    this.player.hp = this.player.maxHp;
    this.player.invuln = 1.5;

    SPAWN_TABLE.forEach(([type, ex, ez], i) => {
      if (this.defeated.has(`${type}-${i}`)) return;
      const e = new Enemy(ENEMY_DEFS[type], ex, ez);
      e.uid = `${type}-${i}`; // deterministic, matches the defeated set in saves
      this.enemies.push(e);
      this.scene.add(e.group);
    });

    if (!this.bossKilled) {
      this.boss = new BossEnemy(BOSS_POINT.x, BOSS_POINT.z);
      this.boss.uid = 'boss-0';
      this.scene.add(this.boss.group);
    }
  }

  private frame(): void {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (this.state === 'play') {
      this.elapsed += dt;
      this.updatePlay(dt);
    }
    // stones keep pulsing even behind menus - the world feels alive
    for (const s of this.stones) {
      s.light.intensity = 4 + Math.sin(this.elapsed * 2 + s.pulse) * 1.5;
    }
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
    this.input.endFrame();
  }

  // ---------- per-frame gameplay ----------

  private updatePlay(dt: number): void {
    const inp = this.input;

    if (inp.pressed.has('Escape')) { this.togglePause(); return; }

    // movement (camera looks down -Z, so W = -Z)
    let mx = 0;
    let mz = 0;
    if (inp.keys.has('KeyW') || inp.keys.has('ArrowUp')) mz -= 1;
    if (inp.keys.has('KeyS') || inp.keys.has('ArrowDown')) mz += 1;
    if (inp.keys.has('KeyA') || inp.keys.has('ArrowLeft')) mx -= 1;
    if (inp.keys.has('KeyD') || inp.keys.has('ArrowRight')) mx += 1;
    const moveDir = mx !== 0 || mz !== 0
      ? new THREE.Vector3(mx, 0, mz).normalize()
      : null;

    if (inp.pressed.has('KeyJ') || inp.mousePressed) this.player.slam(this);
    if (inp.pressed.has('Digit1')) this.useSlot(0);
    if (inp.pressed.has('Digit2')) this.useSlot(1);
    if (inp.pressed.has('Digit3')) this.useSlot(2);
    if (inp.pressed.has('KeyE')) this.interact();

    for (let i = 0; i < 3; i++) this.slotCd[i] = Math.max(0, this.slotCd[i] - dt);
    if (this.slottedPassive('regrowth')) this.player.heal(2 * dt);

    this.player.update(this, dt, moveDir);

    // keep the slime inside the dead mountains
    const p = this.player.position;
    const dEdge = Math.hypot(p.x, p.z);
    if (dEdge > WORLD_RADIUS) {
      const k = WORLD_RADIUS / dEdge;
      p.x *= k;
      p.z *= k;
    }

    for (const e of this.enemies) e.update(this, dt);
    this.boss?.update(this, dt);

    // cleanup finished death animations
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.dead && e.deathT > 0.7) {
        this.scene.remove(e.group);
        this.enemies.splice(i, 1);
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      if (!pr.update(this, dt)) {
        pr.dispose(this.scene);
        this.projectiles.splice(i, 1);
      }
    }

    this.updateEssences(dt);
    this.updateEffects(dt);

    // boss music intensity
    if (this.boss && !this.boss.dead) {
      const dist = this.boss.group.position.distanceTo(this.player.position);
      this.audio.setBossTension(Math.max(0, Math.min(1, 1 - dist / 80)));
    } else {
      this.audio.setBossTension(0);
    }

    if (this.endingTimer > 0) {
      this.endingTimer -= dt;
      if (this.endingTimer <= 0) this.showEnding();
    }

    this.ui.setHp(this.player.hp, this.player.maxHp);
    this.ui.updateSlots(this.slots, this.slotCd, this.selectedSlot);
  }

  private updateEssences(dt: number): void {
    let hint: string | null = null;

    let nearest: Essence | null = null;
    let nearestD = Infinity;
    for (const es of this.essences) {
      es.mesh.rotation.y += dt * 2;
      es.mesh.position.y = es.baseY + Math.sin(this.elapsed * 3) * 0.15;
      const d = es.mesh.position.distanceTo(this.player.position);
      if (d < nearestD) { nearestD = d; nearest = es; }
    }

    let nearestStone = -1;
    let stoneD = Infinity;
    this.stones.forEach((s, i) => {
      const d = Math.hypot(s.x - this.player.position.x, s.z - this.player.position.z);
      if (d < stoneD) { stoneD = d; nearestStone = i; }
    });

    if (nearest && nearestD < 2.6) {
      hint = `Press E to absorb the ${nearest.name}`;
    } else if (nearestStone >= 0 && stoneD < 3.5) {
      hint = 'Press E to attune to the memory stone';
    }
    this.ui.hint(hint);
  }

  private updateEffects(dt: number): void {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.t += dt;
      const k = Math.min(1, fx.t / fx.dur);
      fx.tick?.(k, dt);
      if (fx.t >= fx.dur) {
        this.scene.remove(fx.mesh);
        fx.mesh.geometry.dispose();
        (fx.mesh.material as THREE.Material).dispose();
        this.effects.splice(i, 1);
      }
    }
  }

  // ---------- interaction ----------

  private interact(): void {
    // essence first, then stone
    let nearest: Essence | null = null;
    let nearestD = Infinity;
    for (const es of this.essences) {
      const d = es.mesh.position.distanceTo(this.player.position);
      if (d < nearestD) { nearestD = d; nearest = es; }
    }
    if (nearest && nearestD < 2.6) {
      this.openAbsorb(nearest);
      return;
    }
    this.stones.forEach((s, i) => {
      const d = Math.hypot(s.x - this.player.position.x, s.z - this.player.position.z);
      if (d < 3.5) {
        this.checkpoint = i;
        this.audio.stone();
        this.ui.toast(STONE_TEXT, 5);
        this.persist();
      }
    });
  }

  private openAbsorb(es: Essence): void {
    this.state = 'absorb';
    const frags = FRAGMENTS[es.type];
    const fragment = frags ? frags[Math.floor(Math.random() * frags.length)] : '';
    this.ui.showAbsorb(es.name, fragment, es.offers, (id) => {
      const consumed = this.addAbility(id);
      this.audio.absorb();
      if (consumed) {
        this.scene.remove(es.mesh);
        this.essences = this.essences.filter((x) => x !== es);
        this.ui.toast(`Absorbed: ${ABILITIES[id].name}`, 3);
      }
      this.persist();
      this.state = 'play';
    });
  }

  private addAbility(id: string): boolean {
    if (!this.owned.includes(id)) this.owned.push(id);
    const freeSlot = this.slots.indexOf(null);
    if (freeSlot >= 0) { this.slots[freeSlot] = id; return true; }
    const freeStore = this.storage.indexOf(null);
    if (freeStore >= 0) { this.storage[freeStore] = id; return true; }
    this.ui.toast('Your essence is full - the orb waits for room. Swap in the pause menu.', 4);
    return false;
  }

  private swapStorage(i: number): void {
    const a = this.slots[this.selectedSlot];
    const b = this.storage[i];
    if (a && b) { this.slots[this.selectedSlot] = b; this.storage[i] = a; }
    else if (b) { this.slots[this.selectedSlot] = b; this.storage[i] = null; }
    else if (a) { this.storage[i] = a; this.slots[this.selectedSlot] = null; }
    else return;
    this.audio.ui();
    this.persist();
  }

  private useSlot(i: number): void {
    const id = this.slots[i];
    if (!id || this.slotCd[i] > 0) return;
    const def = ABILITIES[id];
    if (def.kind === 'passive') {
      this.ui.toast(`${def.name} is passive - it works while slotted.`, 2.5);
      return;
    }
    def.use?.(this);
    this.slotCd[i] = def.cd;
    this.audio.ability(id);
  }

  private togglePause(): void {
    if (this.state === 'play') {
      this.state = 'paused';
      this.ui.showPause();
      this.audio.ui();
    } else if (this.state === 'paused') {
      this.state = 'play';
      this.ui.hidePause();
      this.audio.ui();
    }
  }

  // ---------- combat helpers (called by abilities / entities) ----------

  slottedPassive(id: string): boolean {
    return this.slots.includes(id);
  }

  speedMultiplier(): number {
    return this.slottedPassive('frenzy') ? 1.25 : 1;
  }

  playerMelee(dmg: number, radius: number, coneDot: number, lifesteal: number): void {
    const dir = new THREE.Vector3(Math.sin(this.player.facing), 0, Math.cos(this.player.facing));
    for (const e of this.enemies) {
      if (e.dead) continue;
      const to = e.group.position.clone().sub(this.player.position);
      to.y = 0;
      const dist = to.length();
      if (dist > radius + e.def.radius) continue;
      if (dist > 0.5 && to.normalize().dot(dir) < coneDot) continue;
      e.takeDamage(dmg, this, 'ability');
      if (lifesteal > 0) this.player.heal(dmg * lifesteal);
    }
  }

  aoeAt(pos: THREE.Vector3, radius: number, dmg: number): void {
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.group.position.x - pos.x, e.group.position.z - pos.z);
      if (d < radius + e.def.radius) e.takeDamage(dmg, this, 'ability');
    }
  }

  spawnPlayerProj(pos: THREE.Vector3, dir: THREE.Vector3, speed: number, damage: number, opts: Record<string, unknown> = {}): void {
    const pr = new Projectile(pos, dir.clone().normalize().multiplyScalar(speed), {
      damage, fromPlayer: true, ...opts,
    });
    this.projectiles.push(pr);
    this.scene.add(pr.mesh);
  }

  spawnEnemyProjectile(origin: THREE.Vector3, target: THREE.Vector3, speed: number, damage: number, fromType: string): void {
    const dir = target.clone().sub(origin).normalize().multiplyScalar(speed);
    const color = fromType === 'boss' ? 0xd8b060 : 0x9fb8ff;
    const pr = new Projectile(origin, dir, { damage, fromPlayer: false, color });
    this.projectiles.push(pr);
    this.scene.add(pr.mesh);
  }

  bossSlam(pos: THREE.Vector3, dmg: number, g: Game): void {
    this.ringEffect(new THREE.Vector3(pos.x, terrainHeight(pos.x, pos.z) + 0.3, pos.z), 0xd8b060, 5, 0.5);
    this.audio.slam();
    const pl = this.player.position;
    if (Math.hypot(pl.x - pos.x, pl.z - pos.z) < 6) {
      g.player.takeDamage(dmg, g, 'boss');
    }
  }

  ringEffect(pos: THREE.Vector3, color: number, maxR: number, dur: number): void {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 1, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.effects.push({
      mesh, t: 0, dur,
      tick: (k) => {
        mesh.scale.setScalar(0.3 + k * maxR);
        (mesh.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
      },
    });
  }

  cloudEffect(pos: THREE.Vector3, radius: number, dur: number, dotRate: number, byType: string): void {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0x7ba05b, transparent: true, opacity: 0.35, depthWrite: false }),
    );
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.effects.push({
      mesh, t: 0, dur,
      tick: (_k, dt) => {
        for (const e of this.enemies) {
          if (e.dead) continue;
          const d = Math.hypot(e.group.position.x - pos.x, e.group.position.z - pos.z);
          if (d < radius + e.def.radius) e.applyDot(dotRate, 0.5, this, byType);
        }
      },
    });
  }

  // ---------- death / ending ----------

  onEnemyDeath(e: Enemy): void {
    this.audio.hit();
    this.defeated.add(e.uid);
    if (e.def.type === 'boss') {
      this.bossKilled = true;
      this.endingTimer = 3;
      this.audio.bossSting();
    } else if (e.def.offers.length > 0) {
      const def = e.def;
      const orb = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.35, 0),
        new THREE.MeshStandardMaterial({
          color: def.color, emissive: def.color, emissiveIntensity: 1.2, flatShading: true,
        }),
      );
      const px = e.group.position.x;
      const pz = e.group.position.z;
      const baseY = terrainHeight(px, pz) + 0.9;
      orb.position.set(px, baseY, pz);
      this.scene.add(orb);
      this.essences.push({ mesh: orb, baseY, type: def.type, name: def.name, offers: def.offers });
    }
    this.persist();
  }

  onPlayerDeath(byType: string): void {
    this.audio.death();
    const [rx, rz] = this.checkpoint >= 0
      ? STONE_SITES[this.checkpoint]
      : [SPAWN_POINT.x, SPAWN_POINT.z];

    if (this.settings.deathMode === 'reclaim') {
      // powers scatter with the wind - re-absorb to reclaim them
      this.slots = [null, null, null];
      this.storage = [null, null, null, null, null];
      this.owned = [];
      this.defeated.clear();
      this.resetWorld(rx, rz);
      this.ui.deathNotice(`${RECLAIM_TEXT} (Taken by: ${byType}.)`, 6);
    } else {
      this.player.hp = this.player.maxHp;
      this.player.invuln = 2;
      this.player.group.position.set(rx, terrainHeight(rx, rz), rz);
      this.ui.deathNotice('The stone pulls you back together. What you absorbed stays with you.', 4);
    }
    this.persist();
  }

  private showEnding(): void {
    this.state = 'ending';
    this.ui.showHud(false);
    this.ui.showEnding(() => { clearSave(); location.reload(); });
    this.audio.ending();
    this.persist();
  }

  // ---------- persistence ----------

  private persist(): void {
    saveGame({
      v: 1,
      pos: [this.player.group.position.x, this.player.group.position.z],
      checkpoint: this.checkpoint,
      slots: [...this.slots],
      storage: [...this.storage],
      owned: [...this.owned],
      defeated: [...this.defeated],
      bossKilled: this.bossKilled,
      introSeen: true,
      fragmentsSeen: [],
      settings: { ...this.settings },
    });
  }

  // ---------- camera ----------

  private snapCamera(): void {
    const p = this.player.position;
    this.camera.position.set(p.x, p.y + 16, p.z + 14);
    this.camera.lookAt(p.x, p.y + 1, p.z);
  }

  private updateCamera(dt: number): void {
    const p = this.player.position;
    this.camTarget.set(p.x, p.y + 16, p.z + 14);
    const k = Math.min(1, dt * 4);
    this.camera.position.lerp(this.camTarget, k);
    this.camera.lookAt(p.x, p.y + 1.5, p.z);
  }
}