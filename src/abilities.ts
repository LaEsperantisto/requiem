import * as THREE from 'three';
import type { Game } from './core/game';

export interface AbilityDef {
  id: string;
  name: string;
  desc: string;
  kind: 'active' | 'passive';
  cd: number;
  color: number;
  use?: (g: Game) => void;
}

export const ABILITIES: Record<string, AbilityDef> = {
  bite: {
    id: 'bite', name: 'Voracious Bite', kind: 'active', cd: 2, color: 0x7fb069,
    desc: 'A savaging melee blow. Heals you for half the damage dealt.',
    use: (g) => {
      g.playerMelee(18, 3.4, 0.1, 0.5);
      g.ringEffect(g.player.position.clone(), 0x7fb069, 3.4, 0.3);
      g.audio.slam();
    },
  },
  snare: {
    id: 'snare', name: 'Sticky Snare', kind: 'active', cd: 8, color: 0xc9a86a,
    desc: 'Root every enemy near you for 3 seconds.',
    use: (g) => {
      for (const e of g.enemies) {
        if (!e.dead && e.group.position.distanceTo(g.player.position) < 6) e.rootTime = 3;
      }
      g.ringEffect(g.player.position.clone(), 0xc9a86a, 6, 0.5);
      g.audio.whoosh();
    },
  },
  frenzy: {
    id: 'frenzy', name: 'Frenzy', kind: 'passive', cd: 0, color: 0xe0a458,
    desc: '+25% movement speed while slotted.',
  },
  volley: {
    id: 'volley', name: 'Shard Volley', kind: 'active', cd: 4, color: 0x9fb8ff,
    desc: 'Fire five bone shards in a spread.',
    use: (g) => {
      for (let i = -2; i <= 2; i++) {
        const a = g.player.facing + i * 0.16;
        const d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
        g.spawnPlayerProj(g.player.position.clone().add(new THREE.Vector3(0, 1, 0)), d, 22, 8, { color: 0x9fb8ff, size: 0.16 });
      }
      g.audio.whoosh();
    },
  },
  dash: {
    id: 'dash', name: 'Gale Dash', kind: 'active', cd: 6, color: 0xbfe3ff,
    desc: 'Burst forward, damaging anything you touch.',
    use: (g) => g.player.dash(20, 12, 0xbfe3ff, g),
  },
  static: {
    id: 'static', name: 'Static Veil', kind: 'passive', cd: 0, color: 0xcfcfe4,
    desc: 'Take 15% less damage while slotted.',
  },
  spore: {
    id: 'spore', name: 'Spore Cloud', kind: 'active', cd: 7, color: 0x86a04f,
    desc: 'A toxic cloud around you. Poisons enemies for 4 seconds.',
    use: (g) => {
      g.cloudEffect(g.player.position.clone(), 5, 4, 3, 'ability');
      g.audio.whoosh();
    },
  },
  acid: {
    id: 'acid', name: 'Acid Spit', kind: 'active', cd: 3.5, color: 0xa7c957,
    desc: 'A ranged glob of acid. Corrodes for damage over time.',
    use: (g) => {
      const dir = new THREE.Vector3(Math.sin(g.player.facing), 0.12, Math.cos(g.player.facing)).normalize();
      g.spawnPlayerProj(g.player.position.clone().add(new THREE.Vector3(0, 1.1, 0)), dir, 20, 6, {
        dot: 2, dur: 3, color: 0xa7c957, size: 0.3,
      });
      g.audio.whoosh();
    },
  },
  regrowth: {
    id: 'regrowth', name: 'Regrowth', kind: 'passive', cd: 0, color: 0x6bbf59,
    desc: 'Regenerate 2 HP per second while slotted.',
  },
  ember: {
    id: 'ember', name: 'Ember Core', kind: 'active', cd: 6, color: 0xff7b47,
    desc: 'A fiery dash that leaves enemies burning.',
    use: (g) => g.player.dash(18, 10, 0xff7b47, g, 4, 3),
  },
  harden: {
    id: 'harden', name: 'Harden', kind: 'active', cd: 10, color: 0xd9cbb8,
    desc: 'Take 60% less damage for 4 seconds.',
    use: (g) => {
      g.player.shieldTime = 4;
      g.ringEffect(g.player.position.clone(), 0xd9cbb8, 2, 0.4);
      g.audio.whoosh();
    },
  },
  overload: {
    id: 'overload', name: 'Overload', kind: 'active', cd: 12, color: 0xff5d5d,
    desc: 'An explosive burst. 30 damage to everything around you.',
    use: (g) => {
      g.aoeAt(g.player.position.clone(), 6, 30);
      g.ringEffect(g.player.position.clone(), 0xff5d5d, 6, 0.45);
      g.audio.explode();
    },
  },
};