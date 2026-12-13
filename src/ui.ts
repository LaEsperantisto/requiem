import { ABILITIES } from './abilities';
import { INTRO_PARAGRAPHS, ENDING_PARAGRAPHS } from './story';
import type { Settings } from './save';

// All UI is a DOM overlay on top of the canvas - modals, HUD, toasts.

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing #${id}`);
  return node as T;
}

function hex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

export interface PauseHandlers {
  onSelectSlot: (i: number) => void;
  onSwapStorage: (i: number) => void;
  render: () => { slots: (string | null)[]; storage: (string | null)[]; selected: number };
}

export class UI {
  private hud = el('hud');
  private hpbar = el('hpbar');
  private hptext = el('hptext');
  private slotsRow = el('slots');
  private hintEl = el('hint');
  private toastEl = el('toast');
  private vignetteEl = el('vignette');
  private intro = el('modal-intro');
  private absorb = el('modal-absorb');
  private pause = el('modal-pause');
  private ending = el('modal-ending');
  private deathnotice = el('deathnotice');

  private toastTimer = 0;
  private slotNodes: HTMLDivElement[] = [];
  private pauseHandlers: PauseHandlers | null = null;

  onSettingsChange: ((s: Settings) => void) | null = null;

  constructor() {
    el('btn-resume').addEventListener('click', () => this.hidePause());
    el('tab-abilities').addEventListener('click', () => this.showTab('abilities'));
    el('tab-settings').addEventListener('click', () => this.showTab('settings'));

    for (const input of document.querySelectorAll('#pane-settings input')) {
      input.addEventListener('change', () => this.onSettingsChange?.(this.collectSettings()));
    }
  }

  private collectSettings(): Settings {
    const checked = document.querySelector('input[name="deathmode"]:checked') as HTMLInputElement | null;
    return {
      deathMode: checked?.value === 'checkpoint' ? 'checkpoint' : 'reclaim',
      volume: Number(el<HTMLInputElement>('opt-volume').value) / 100,
      muted: el<HTMLInputElement>('opt-mute').checked,
    };
  }

  // ---------- intro / ending ----------

  showIntro(hasSave: boolean, onNew: () => void, onContinue: () => void): void {
    el('intro-text').innerHTML = INTRO_PARAGRAPHS.map((p) => `<p>${p}</p>`).join('');
    el('btn-new').classList.toggle('hidden', hasSave);
    el('btn-continue').classList.toggle('hidden', !hasSave);
    el('btn-new').onclick = onNew;
    el('btn-continue').onclick = onContinue;
    this.intro.classList.remove('hidden');
  }

  hideIntro(): void {
    this.intro.classList.add('hidden');
  }

  showEnding(onRestart: () => void): void {
    el('ending-text').innerHTML = ENDING_PARAGRAPHS.map((p) => `<p>${p}</p>`).join('');
    el('btn-restart').onclick = onRestart;
    this.ending.classList.remove('hidden');
  }

  // ---------- HUD ----------

  showHud(show: boolean): void {
    this.hud.classList.toggle('hidden', !show);
  }

  setHp(cur: number, max: number): void {
    const pct = Math.max(0, Math.min(1, cur / max));
    this.hpbar.style.width = `${pct * 100}%`;
    this.hptext.textContent = `${Math.ceil(cur)} / ${max}`;
  }

  buildSlots(count: number): void {
    this.slotsRow.innerHTML = '';
    this.slotNodes = [];
    for (let i = 0; i < count; i++) {
      const div = document.createElement('div');
      div.className = 'slot empty';
      div.innerHTML = `<span class="key">${i + 1}</span><span class="aname"></span><div class="cdmask"></div>`;
      this.slotsRow.appendChild(div);
      this.slotNodes.push(div);
    }
  }

  updateSlots(slots: (string | null)[], cds: number[], selected: number): void {
    for (let i = 0; i < this.slotNodes.length; i++) {
      const node = this.slotNodes[i];
      const id = slots[i];
      const name = node.querySelector('.aname') as HTMLSpanElement;
      const mask = node.querySelector('.cdmask') as HTMLDivElement;
      name.textContent = id ? ABILITIES[id].name : '\u00b7';
      node.classList.toggle('empty', !id);
      node.style.borderColor = i === selected ? '#a8d8c8' : '';
      const max = id ? ABILITIES[id].cd : 0;
      mask.style.height = id && max > 0 ? `${Math.min(1, cds[i] / max) * 100}%` : '0%';
    }
  }

  hint(text: string | null): void {
    if (text) {
      this.hintEl.textContent = text;
      this.hintEl.classList.remove('hidden');
    } else {
      this.hintEl.classList.add('hidden');
    }
  }

  toast(msg: string, dur = 3): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    this.toastEl.style.opacity = '1';
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.style.opacity = '0';
    }, dur * 1000);
  }

  vignette(): void {
    this.vignetteEl.style.transition = 'none';
    this.vignetteEl.style.opacity = '1';
    window.setTimeout(() => {
      this.vignetteEl.style.transition = 'opacity 0.4s';
      this.vignetteEl.style.opacity = '0';
    }, 40);
  }

  deathNotice(text: string, dur = 4): void {
    el('deathnotice-text').textContent = text;
    this.deathnotice.classList.remove('hidden');
    window.setTimeout(() => this.deathnotice.classList.add('hidden'), dur * 1000);
  }

  // ---------- absorption ----------

  showAbsorb(enemyName: string, fragment: string, offers: string[], onPick: (id: string) => void): void {
    el('absorb-title').textContent = enemyName;
    const box = el('absorb-choices');
    box.innerHTML = '';
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:12px;';
    for (const id of offers) {
      const a = ABILITIES[id];
      const card = document.createElement('div');
      card.className = 'choice';
      card.innerHTML =
        `<div class="cname" style="color:${hex(a.color)}">${a.name}</div>` +
        `<div class="ckind">${a.kind === 'passive' ? 'passive' : `active · ${a.cd}s cooldown`}</div>` +
        `<div class="cdesc">${a.desc}</div>`;
      card.addEventListener('click', () => {
        this.absorb.classList.add('hidden');
        onPick(id);
      });
      row.appendChild(card);
    }
    box.appendChild(row);
    if (fragment) {
      const frag = document.createElement('p');
      frag.style.cssText = 'margin-top:14px;font-style:italic;color:#9aa68c;font-size:13px;';
      frag.textContent = fragment;
      box.appendChild(frag);
    }
    this.absorb.classList.remove('hidden');
  }

  hideAbsorb(): void {
    this.absorb.classList.add('hidden');
  }

  // ---------- pause ----------

  bindPause(handlers: PauseHandlers): void {
    this.pauseHandlers = handlers;
  }

  showPause(): void {
    this.renderPausePane();
    this.showTab('abilities');
    this.pause.classList.remove('hidden');
  }

  hidePause(): void {
    this.pause.classList.add('hidden');
  }

  private renderPausePane(): void {
    if (!this.pauseHandlers) return;
    const { slots, storage, selected } = this.pauseHandlers.render();

    const active = el('active-slots');
    active.innerHTML = '';
    slots.forEach((id, i) => {
      const div = document.createElement('div');
      div.className = 'aslot' + (i === selected ? ' selected' : '');
      const label = id ? ABILITIES[id].name : 'empty';
      const desc = id ? ABILITIES[id].desc : 'Absorb an enemy to fill this.';
      div.innerHTML = `<div class="akey">slot ${i + 1}</div><div class="aname">${label}</div><p style="margin:4px 0 0;font-size:11px;color:#8b947f;">${desc}</p>`;
      div.addEventListener('click', () => {
        this.pauseHandlers?.onSelectSlot(i);
        this.renderPausePane();
      });
      active.appendChild(div);
    });

    const store = el('storage-slots');
    store.innerHTML = '';
    storage.forEach((id, i) => {
      const div = document.createElement('div');
      div.className = 'sslot' + (id ? '' : ' empty');
      if (id) {
        const a = ABILITIES[id];
        div.innerHTML = `<div style="color:${hex(a.color)}">${a.name}</div><p style="margin:4px 0 0;font-size:11px;color:#8b947f;">${a.desc}</p>`;
        div.addEventListener('click', () => {
          this.pauseHandlers?.onSwapStorage(i);
          this.renderPausePane();
        });
      } else {
        div.textContent = 'empty';
      }
      store.appendChild(div);
    });
  }

  private showTab(tab: 'abilities' | 'settings'): void {
    el('tab-abilities').classList.toggle('active', tab === 'abilities');
    el('tab-settings').classList.toggle('active', tab === 'settings');
    el('pane-abilities').classList.toggle('hidden', tab !== 'abilities');
    el('pane-settings').classList.toggle('hidden', tab !== 'settings');
  }

  applySettings(settings: Settings): void {
    const radio = document.querySelector(`input[name="deathmode"][value="${settings.deathMode}"]`) as HTMLInputElement | null;
    if (radio) radio.checked = true;
    el<HTMLInputElement>('opt-mute').checked = settings.muted;
    el<HTMLInputElement>('opt-volume').value = String(Math.round(settings.volume * 100));
  }
}