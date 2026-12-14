import { CHARACTERS, CHARACTER_LIST, CORE_FEATURED_IDS, resolveCharacterSpec } from '../game/characters/registry';
import { STAGE_LIST } from '../game/stages/registry';
import { SoundEngine } from '../game/audio/SoundEngine';
import { InputManager, VirtualButton } from '../game/input/InputManager';
import { PixelcoreAssetPack } from '../game/pixel/PixelcorePortraits';
import { TrainingDummyBehavior } from '../game/sim/AIController';
import { TitleScreenFX } from './TitleScreenFX';
import { MenuScreenFX } from './MenuScreenFX';
import { FighterSelectFX } from './FighterSelectFX';
import {
  OnlineClient,
  fetchOnlineStats,
  requestQuickMatch,
} from '../game/net/OnlineClient';
import {
  CharacterId,
  Difficulty,
  GameMode,
  GameOptions,
  InputSnapshot,
  MatchConfig,
  MatchSnapshot,
  StageId,
} from '../game/types';

export type ScreenName =
  | 'title'
  | 'main_menu'
  | 'online_lobby'
  | 'fighter_select'
  | 'stage_select'
  | 'vs_screen'
  | 'controls'
  | 'options'
  | 'battle'
  | 'pause'
  | 'move_list'
  | 'result';

export interface UICallbacks {
  onStartMatch: (cfg: MatchConfig) => void;
  onRematch: () => void;
  onBackToMenu: () => void;
  onPreviewScene: (stageId: StageId, p1Char?: CharacterId, p2Char?: CharacterId) => void;
  onTogglePause: (paused: boolean) => void;
  onOptionsChanged: (opts: GameOptions) => void;
  onTrainingDummyChange: (behavior: TrainingDummyBehavior) => void;
  onTrainingRefill: () => void;
  onRemoteInput?: (snap: InputSnapshot) => void;
}

const DEFAULT_OPTIONS: GameOptions = {
  masterVolume: 80,
  musicVolume: 80,
  sfxVolume: 80,
  voiceVolume: 80,
  roundsToWin: 2,
  difficulty: 'normal',
  screenShake: true,
  displayMode: 'fill_snap',
};

const OPTIONS_STORAGE_KEY = 'jujutsu_pixel_arena_options_v1';

interface MenuEntry {
  id: string;
  label: string;
  desc: string;
}

const MAIN_MENU_ITEMS: MenuEntry[] = [
  { id: 'online', label: 'PLAY ONLINE', desc: 'CREATE OR JOIN A ROOM WITH A CODE, OR FIND A 1V1 QUICK MATCH.' },
  { id: 'arcade', label: 'ARCADE', desc: 'BATTLE A LADDER OF SORCERERS WITH RISING CURSED INTENSITY.' },
  { id: 'versus_cpu', label: 'VERSUS COMPUTER', desc: 'CUSTOM 1V1 DUEL AGAINST THE REACTIVE CPU SORCERER.' },
  { id: 'local_versus', label: 'LOCAL VERSUS', desc: '2-PLAYER SHARED KEYBOARD DUEL ON ONE SCREEN.' },
  { id: 'training', label: 'TRAINING', desc: 'PRACTICE COMBOS, BLOCKING, AND DOMAIN EXPANSIONS.' },
  { id: 'controls', label: 'CONTROLS', desc: 'VIEW 1P, 2P, AND COMBAT TECHNIQUE KEYBINDINGS.' },
  { id: 'options', label: 'OPTIONS', desc: 'ADJUST VOLUME CHANNELS, ROUNDS, DIFFICULTY, AND DISPLAY.' },
];

const PAUSE_ITEMS: MenuEntry[] = [
  { id: 'resume', label: 'RESUME', desc: 'RETURN TO COMBAT.' },
  { id: 'move_list', label: 'MOVE LIST', desc: 'INSPECT YOUR SORCERER COMBOS AND CURSED SKILLS.' },
  { id: 'restart', label: 'RESTART', desc: 'RESTART THE CURRENT MATCH FROM ROUND 1.' },
  { id: 'options', label: 'OPTIONS', desc: 'OPEN SOUND AND MATCH SETTINGS.' },
  { id: 'main_menu', label: 'MAIN MENU', desc: 'LEAVE MATCH AND RETURN TO THE MAIN MENU.' },
];

export class GameUI {
  private screen: ScreenName = 'title';
  private returnScreenFromOptions: ScreenName = 'main_menu';
  private activeMode: GameMode = 'versus_cpu';
  private options: GameOptions = this.loadOptions();

  private mainMenuIndex = 2; // Highlight VERSUS COMPUTER by default
  private pauseMenuIndex = 0;
  private optionsIndex = 0;
  private controlsTab: 'keyboard' | 'combos' | 'mechanics' = 'keyboard';

  private selectedP1: CharacterId = CORE_FEATURED_IDS[0];
  private selectedP2: CharacterId = CORE_FEATURED_IDS[1];
  private pickingSlot: 0 | 1 = 0;
  private selectCursor = 0; // 0..3 characters, 4 = random '?'
  private stageIndex = 0;
  private roomCodeInput = 'CURSE-77';
  private onlineClient = new OnlineClient();
  private onlineStats: { online: number; inQueue: number } | null = null;
  private onlineReady = false;
  private onlineQuickSearching = false;
  private onlineSeed?: number;
  private onlineSlot?: 0 | 1;

  private arcadeStageIdx = 0;
  private arcadeLadder: CharacterId[] = ['megumi_fushiguro', 'nobara_kugisaki', 'satoru_gojo'];
  private dummyBehavior: TrainingDummyBehavior = 'idle';

  private vsTimeout: number | null = null;
  private titleFx: TitleScreenFX | null = null;
  private menuFx: MenuScreenFX | null = null;
  private selectFx: FighterSelectFX | null = null;
  private showTouch = false;
  private hpTrails: [number, number] = [100, 100];

  // Battle HUD DOM references
  private hudTop!: HTMLElement;
  private hudBottom!: HTMLElement;
  private p1Portrait!: HTMLImageElement;
  private p2Portrait!: HTMLImageElement;
  private p1TagEl!: HTMLElement;
  private p2TagEl!: HTMLElement;
  private p1PipsEl!: HTMLElement;
  private p2PipsEl!: HTMLElement;
  private p1HpFill!: HTMLElement;
  private p1HpTrail!: HTMLElement;
  private p2HpFill!: HTMLElement;
  private p2HpTrail!: HTMLElement;
  private p1CeFill!: HTMLElement;
  private p2CeFill!: HTMLElement;
  private p1UltFill!: HTMLElement;
  private p2UltFill!: HTMLElement;
  private p1UltNum!: HTMLElement;
  private p2UltNum!: HTMLElement;
  private p1BotCeFill!: HTMLElement;
  private p2BotCeFill!: HTMLElement;
  private timerEl!: HTMLElement;
  private roundPillEl!: HTMLElement;
  private calloutEl!: HTMLElement;
  private p1ComboEl!: HTMLElement;
  private p2ComboEl!: HTMLElement;
  private trainingBarEl!: HTMLElement;
  private touchLayer!: HTMLElement;
  private modalLayer!: HTMLElement;
  private muteBtn!: HTMLButtonElement;

  constructor(
    private root: HTMLElement,
    private inputMgr: InputManager,
    private sound: SoundEngine,
    private assets: PixelcoreAssetPack,
    private callbacks: UICallbacks
  ) {
    this.showTouch =
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760);

    this.sound.applyOptions(this.options);
    this.callbacks.onOptionsChanged(this.options);

    this.onlineClient.setHandlers({
      onLobbyChange: () => {
        if (this.screen === 'online_lobby') {
          this.renderOnlineLobby();
        }
      },
      onMatchStart: (payload) => {
        const st = this.onlineClient.getState();
        this.activeMode = 'online';
        this.selectedP1 = payload.p1Char;
        this.selectedP2 = payload.p2Char;
        const sIdx = STAGE_LIST.findIndex((s) => s.id === payload.stageId);
        if (sIdx >= 0) this.stageIndex = sIdx;
        this.onlineSeed = payload.seed;
        this.onlineSlot = st.localSlot ?? 0;
        this.onlineReady = false;
        this.sound.playUiConfirm();
        this.enterVsScreen();
      },
      onRemoteInput: (_slot, _frame, snap) => {
        this.callbacks.onRemoteInput?.(snap);
      },
      onPeerLeft: () => {
        if (this.screen === 'battle' && this.activeMode === 'online') {
          this.onlineClient.disconnect();
          this.callbacks.onBackToMenu();
          this.screen = 'online_lobby';
          this.renderScreen();
        }
      },
    });

    this.preloadUiBackdrops();
    this.buildShell();
    this.renderScreen();
    window.addEventListener('keydown', this.onGlobalKey);
    window.addEventListener('resize', this.onResize);
  }

  public getOnlineClient(): OnlineClient {
    return this.onlineClient;
  }

  private preloadUiBackdrops(): void {
    if (typeof Image === 'undefined') return;
    for (const src of ['./assets/ui/title_bg.webp', './assets/ui/menu_bg.webp', './assets/ui/select_bg.webp']) {
      const img = new Image();
      img.decoding = 'sync';
      img.src = src;
    }
  }

  private loadOptions(): GameOptions {
    try {
      const raw = localStorage.getItem(OPTIONS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<GameOptions>;
        return { ...DEFAULT_OPTIONS, ...parsed };
      }
    } catch {
      // Ignore invalid local storage
    }
    return { ...DEFAULT_OPTIONS };
  }

  private saveOptions(): void {
    try {
      localStorage.setItem(OPTIONS_STORAGE_KEY, JSON.stringify(this.options));
    } catch {
      // Ignore storage failures
    }
    this.sound.applyOptions(this.options);
    this.callbacks.onOptionsChanged(this.options);
  }

  public getOptions(): GameOptions {
    return { ...this.options };
  }

  private onResize = (): void => {
    const shouldShow =
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
    if (shouldShow !== this.showTouch) {
      this.showTouch = shouldShow;
      this.syncTouchVisibility();
    }
  };

  private buildShell(): void {
    const p1BoltSvg = `
      <svg class="hud-bolt p1" viewBox="0 0 260 36" preserveAspectRatio="none" aria-hidden="true">
        <polyline points="8,24 44,12 68,20 112,8 148,18 196,6 244,16" fill="none" stroke="#8ff6ff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline points="28,28 74,15 98,24 142,12 184,22" fill="none" stroke="#32d6ff" stroke-width="1.3" stroke-opacity="0.8"/>
      </svg>`;
    const p2BoltSvg = `
      <svg class="hud-bolt p2" viewBox="0 0 260 36" preserveAspectRatio="none" aria-hidden="true">
        <polyline points="252,24 216,12 192,20 148,8 112,18 64,6 16,16" fill="none" stroke="#ff96a4" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline points="232,28 186,15 162,24 118,12 76,22" fill="none" stroke="#ff3c52" stroke-width="1.3" stroke-opacity="0.8"/>
      </svg>`;
    const burstBoltLeft = `
      <svg class="burst-bolt p1" viewBox="0 0 220 34" preserveAspectRatio="none" aria-hidden="true">
        <polyline points="4,10 18,22 36,18 62,26 112,24 166,27 212,24" fill="none" stroke="#78f2ff" stroke-width="1.7"/>
        <polyline points="8,4 22,15 48,11 94,16" fill="none" stroke="#34dcff" stroke-width="1.2" stroke-opacity="0.85"/>
      </svg>`;
    const burstBoltRight = `
      <svg class="burst-bolt p2" viewBox="0 0 220 34" preserveAspectRatio="none" aria-hidden="true">
        <polyline points="216,10 202,22 184,18 158,26 108,24 54,27 8,24" fill="none" stroke="#ff9468" stroke-width="1.7"/>
        <polyline points="212,4 198,15 172,11 126,16" fill="none" stroke="#ff4b3e" stroke-width="1.2" stroke-opacity="0.85"/>
      </svg>`;

    this.root.innerHTML = `
      <div class="hud-top" style="display:none">
        <div class="fighter-hud p1">
          <div class="hud-wing-col p1">
            <div class="hud-portrait-wing p1">
              <img class="hud-portrait" id="hud-p1-img" alt="P1" />
            </div>
            <div class="hud-wing-subs p1"><span></span><span></span></div>
          </div>
          <div class="hud-bars">
            <div class="hud-meta-row">
              <span class="hud-player-name" id="hud-p1-tag">PLAYER 1</span>
            </div>
            <div class="bar-frame-wrap p1">
              <div class="bar-frame">
                <div class="bar-trail" id="hud-p1-trail" style="width:100%"></div>
                <div class="bar-fill" id="hud-p1-hp" style="width:100%"></div>
              </div>
              ${p1BoltSvg}
            </div>
            <div class="ce-thin"><div class="ce-thin-fill" id="hud-p1-ce" style="width:50%"></div></div>
          </div>
        </div>

        <div class="hud-center">
          <div class="timer-orb">
            <svg class="timer-swirl-svg" viewBox="0 0 80 80" aria-hidden="true">
              <path d="M40 6 A34 34 0 0 1 73 34" fill="none" stroke="#d868ff" stroke-width="4" stroke-linecap="round"/>
              <path d="M40 74 A34 34 0 0 1 7 46" fill="none" stroke="#9e38ff" stroke-width="4" stroke-linecap="round"/>
              <path d="M18 16 A30 30 0 0 1 64 18" fill="none" stroke="#f2b8ff" stroke-width="2" stroke-linecap="round" stroke-opacity="0.8"/>
              <path d="M62 64 A30 30 0 0 1 16 62" fill="none" stroke="#c04dff" stroke-width="2" stroke-linecap="round" stroke-opacity="0.8"/>
            </svg>
            <div class="timer-box" id="hud-timer">99</div>
          </div>
          <div class="round-banner-row">
            <div class="round-pips" id="hud-p1-pips"></div>
            <div class="round-pill" id="hud-round-pill">ROUND 1</div>
            <div class="round-pips" id="hud-p2-pips"></div>
          </div>
          <div class="hud-actions">
            <button class="icon-btn" id="btn-mute" title="Toggle Sound (M)">SFX</button>
            <button class="icon-btn" id="btn-touch" title="Toggle Touch Pad">PAD</button>
            <button class="icon-btn" id="btn-pause" title="Pause (Esc)">II</button>
          </div>
        </div>

        <div class="fighter-hud p2">
          <div class="hud-wing-col p2">
            <div class="hud-portrait-wing p2">
              <img class="hud-portrait" id="hud-p2-img" alt="P2" />
            </div>
            <div class="hud-wing-subs p2"><span></span><span></span></div>
          </div>
          <div class="hud-bars">
            <div class="hud-meta-row">
              <span class="hud-player-name" id="hud-p2-tag">PLAYER 2</span>
            </div>
            <div class="bar-frame-wrap p2">
              <div class="bar-frame">
                <div class="bar-trail" id="hud-p2-trail" style="width:100%"></div>
                <div class="bar-fill" id="hud-p2-hp" style="width:100%"></div>
              </div>
              ${p2BoltSvg}
            </div>
            <div class="ce-thin"><div class="ce-thin-fill" id="hud-p2-ce" style="width:50%"></div></div>
          </div>
        </div>
      </div>

      <div class="center-callout" id="hud-callout" style="display:none"></div>
      <div class="combo-badge p1" id="hud-p1-combo" style="display:none"></div>
      <div class="combo-badge p2" id="hud-p2-combo" style="display:none"></div>

      <div class="hud-bottom" style="display:none">
        <div class="training-bar" id="training-bar" style="display:none">
          <button class="pixel-btn" id="btn-tr-refill" type="button">REFILL METERS</button>
          <button class="pixel-btn" id="btn-tr-dummy" type="button">DUMMY: IDLE</button>
        </div>

        <div class="ult-meters-row">
          <div class="ult-meter-box p1">
            <div class="meter-row-line spec">
              <span class="meter-lbl">SPECIAL</span>
              <div class="bot-ce-frame"><div class="bot-ce-fill p1" id="hud-p1-bot-ce" style="width:50%"></div></div>
            </div>
            <div class="meter-row-line burst-line">
              <span class="meter-lbl burst">BURST</span>
              <div class="ult-frame p1">
                <div class="ult-fill" id="hud-p1-ult" style="width:0%"></div>
                <span class="ult-seg-div d1"></span><span class="ult-seg-div d2"></span>
              </div>
              <span class="ult-num" id="hud-p1-ult-num">0%</span>
              ${burstBoltLeft}
            </div>
          </div>

          <div class="ult-meter-box p2">
            <div class="meter-row-line spec">
              <div class="bot-ce-frame"><div class="bot-ce-fill p2" id="hud-p2-bot-ce" style="width:50%"></div></div>
              <span class="meter-lbl">SPECIAL</span>
            </div>
            <div class="meter-row-line burst-line">
              <span class="ult-num" id="hud-p2-ult-num">0%</span>
              <div class="ult-frame p2">
                <div class="ult-fill" id="hud-p2-ult" style="width:0%"></div>
                <span class="ult-seg-div d1"></span><span class="ult-seg-div d2"></span>
              </div>
              <span class="meter-lbl burst">BURST</span>
              ${burstBoltRight}
            </div>
          </div>
        </div>

        <div class="touch-controls" id="touch-layer">
          <div class="touch-pad">
            <button class="t-btn" data-vbtn="left">◀</button>
            <button class="t-btn" data-vbtn="jump">▲</button>
            <button class="t-btn" data-vbtn="right">▶</button>
          </div>
          <div class="touch-actions">
            <button class="t-btn" data-vbtn="dash">DASH</button>
            <button class="t-btn" data-vbtn="light">ATK</button>
            <button class="t-btn" data-vbtn="skill1">SK1</button>
            <button class="t-btn" data-vbtn="skill2">SK2</button>
            <button class="t-btn ult-btn" data-vbtn="ult">ULT</button>
          </div>
        </div>
      </div>

      <div id="modal-layer"></div>
    `;

    this.hudTop = this.root.querySelector('.hud-top')!;
    this.hudBottom = this.root.querySelector('.hud-bottom')!;
    this.p1Portrait = this.root.querySelector('#hud-p1-img')!;
    this.p2Portrait = this.root.querySelector('#hud-p2-img')!;
    this.p1TagEl = this.root.querySelector('#hud-p1-tag')!;
    this.p2TagEl = this.root.querySelector('#hud-p2-tag')!;
    this.p1PipsEl = this.root.querySelector('#hud-p1-pips')!;
    this.p2PipsEl = this.root.querySelector('#hud-p2-pips')!;
    this.p1HpFill = this.root.querySelector('#hud-p1-hp')!;
    this.p1HpTrail = this.root.querySelector('#hud-p1-trail')!;
    this.p2HpFill = this.root.querySelector('#hud-p2-hp')!;
    this.p2HpTrail = this.root.querySelector('#hud-p2-trail')!;
    this.p1CeFill = this.root.querySelector('#hud-p1-ce')!;
    this.p2CeFill = this.root.querySelector('#hud-p2-ce')!;
    this.p1UltFill = this.root.querySelector('#hud-p1-ult')!;
    this.p2UltFill = this.root.querySelector('#hud-p2-ult')!;
    this.p1UltNum = this.root.querySelector('#hud-p1-ult-num')!;
    this.p2UltNum = this.root.querySelector('#hud-p2-ult-num')!;
    this.p1BotCeFill = this.root.querySelector('#hud-p1-bot-ce')!;
    this.p2BotCeFill = this.root.querySelector('#hud-p2-bot-ce')!;
    this.timerEl = this.root.querySelector('#hud-timer')!;
    this.roundPillEl = this.root.querySelector('#hud-round-pill')!;
    this.calloutEl = this.root.querySelector('#hud-callout')!;
    this.p1ComboEl = this.root.querySelector('#hud-p1-combo')!;
    this.p2ComboEl = this.root.querySelector('#hud-p2-combo')!;
    this.trainingBarEl = this.root.querySelector('#training-bar')!;
    this.touchLayer = this.root.querySelector('#touch-layer')!;
    this.modalLayer = this.root.querySelector('#modal-layer')!;
    this.muteBtn = this.root.querySelector('#btn-mute')!;

    this.muteBtn.addEventListener('click', () => {
      this.sound.toggleMute();
      this.muteBtn.textContent = this.sound.isMuted() ? 'MUTE' : 'SFX';
    });

    this.root.querySelector('#btn-touch')!.addEventListener('click', () => {
      this.showTouch = !this.showTouch;
      this.syncTouchVisibility();
    });

    this.root.querySelector('#btn-pause')!.addEventListener('click', () => {
      if (this.screen === 'battle') {
        this.openPause();
      }
    });

    this.root.querySelector('#btn-tr-refill')!.addEventListener('click', () => {
      this.callbacks.onTrainingRefill();
      this.sound.playUiConfirm();
    });

    const dummyBtn = this.root.querySelector('#btn-tr-dummy') as HTMLButtonElement;
    dummyBtn.addEventListener('click', () => {
      const order: TrainingDummyBehavior[] = ['idle', 'guard', 'cpu'];
      this.dummyBehavior = order[(order.indexOf(this.dummyBehavior) + 1) % order.length];
      dummyBtn.textContent = `DUMMY: ${this.dummyBehavior.toUpperCase()}`;
      this.callbacks.onTrainingDummyChange(this.dummyBehavior);
      this.sound.playUiSelect();
    });

    this.touchLayer.querySelectorAll<HTMLButtonElement>('[data-vbtn]').forEach((btn) => {
      const action = btn.dataset.vbtn as VirtualButton;
      const setDown = (down: boolean) => {
        btn.classList.toggle('down', down);
        this.inputMgr.setVirtualButton(action, down);
      };
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        setDown(true);
      });
      btn.addEventListener('pointerup', () => setDown(false));
      btn.addEventListener('pointercancel', () => setDown(false));
      btn.addEventListener('pointerleave', () => setDown(false));
    });

    this.syncTouchVisibility();
  }

  private syncTouchVisibility(): void {
    this.touchLayer.classList.toggle('visible', this.showTouch);
  }

  private setBattleHudVisible(visible: boolean): void {
    this.hudTop.style.display = visible ? 'grid' : 'none';
    this.hudBottom.style.display = visible ? 'flex' : 'none';
    this.trainingBarEl.style.display =
      visible && this.activeMode === 'training' ? 'flex' : 'none';
  }

  private onGlobalKey = (e: KeyboardEvent): void => {
    const code = e.code;

    if (code === 'KeyM' && this.screen === 'battle') {
      this.sound.toggleMute();
      this.muteBtn.textContent = this.sound.isMuted() ? 'MUTE' : 'SFX';
      return;
    }

    if (this.screen === 'title') {
      if (code === 'Enter' || code === 'Space' || code === 'KeyC') {
        e.preventDefault();
        this.sound.playUiConfirm();
        this.screen = 'main_menu';
        this.renderScreen();
      }
      return;
    }

    if (this.screen === 'main_menu') {
      if (code === 'ArrowUp' || code === 'KeyW') {
        e.preventDefault();
        this.mainMenuIndex = (this.mainMenuIndex + MAIN_MENU_ITEMS.length - 1) % MAIN_MENU_ITEMS.length;
        this.sound.playUiSelect();
        this.updateMenuFocusDOM();
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        e.preventDefault();
        this.mainMenuIndex = (this.mainMenuIndex + 1) % MAIN_MENU_ITEMS.length;
        this.sound.playUiSelect();
        this.updateMenuFocusDOM();
      } else if (code === 'Enter' || code === 'KeyC' || code === 'Space') {
        e.preventDefault();
        this.activateMainMenuItem(MAIN_MENU_ITEMS[this.mainMenuIndex].id);
      } else if (code === 'Escape' || code === 'KeyV') {
        this.sound.playUiBack();
        this.screen = 'title';
        this.renderScreen();
      }
      return;
    }

    if (this.screen === 'online_lobby') {
      if (code === 'Escape' || code === 'KeyV' || code === 'KeyK') {
        this.sound.playUiBack();
        this.screen = 'main_menu';
        this.renderScreen();
      }
      return;
    }

    if (this.screen === 'controls') {
      if (code === 'Escape') {
        this.sound.playUiBack();
        this.screen = 'main_menu';
        this.renderScreen();
        return;
      }
      const tabs: Array<'keyboard' | 'combos' | 'mechanics'> = ['keyboard', 'combos', 'mechanics'];
      if (code === 'ArrowLeft' || code === 'ArrowRight') {
        const cur = tabs.indexOf(this.controlsTab);
        const next = code === 'ArrowLeft' ? (cur + tabs.length - 1) % tabs.length : (cur + 1) % tabs.length;
        this.controlsTab = tabs[next];
        this.sound.playUiSelect();
        this.renderScreen();
        return;
      }
      this.highlightControlsKey(code);
      return;
    }

    if (this.screen === 'fighter_select') {
      const totalSlots = CHARACTER_LIST.length + 1;
      if (code === 'ArrowLeft' || code === 'KeyA') {
        this.selectCursor = (this.selectCursor + totalSlots - 1) % totalSlots;
        this.applyFighterCursor();
        this.sound.playUiSelect();
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        this.selectCursor = (this.selectCursor + 1) % totalSlots;
        this.applyFighterCursor();
        this.sound.playUiSelect();
      } else if (code === 'Enter' || code === 'KeyC' || code === 'Space') {
        e.preventDefault();
        this.confirmFighterStep();
      } else if (code === 'Escape' || code === 'KeyV') {
        this.sound.playUiBack();
        if (this.pickingSlot === 1) {
          this.pickingSlot = 0;
          this.renderScreen();
        } else {
          this.screen = 'main_menu';
          this.renderScreen();
        }
      }
      return;
    }

    if (this.screen === 'stage_select') {
      if (code === 'ArrowLeft' || code === 'KeyA') {
        this.stageIndex = (this.stageIndex + STAGE_LIST.length - 1) % STAGE_LIST.length;
        this.sound.playUiSelect();
        this.callbacks.onPreviewScene(STAGE_LIST[this.stageIndex].id, this.selectedP1, this.selectedP2);
        this.renderScreen();
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        this.stageIndex = (this.stageIndex + 1) % STAGE_LIST.length;
        this.sound.playUiSelect();
        this.callbacks.onPreviewScene(STAGE_LIST[this.stageIndex].id, this.selectedP1, this.selectedP2);
        this.renderScreen();
      } else if (code === 'Enter' || code === 'KeyJ' || code === 'KeyC' || code === 'Space') {
        e.preventDefault();
        this.enterVsScreen();
      } else if (code === 'Escape' || code === 'KeyK' || code === 'KeyV') {
        this.sound.playUiBack();
        this.screen = 'fighter_select';
        this.renderScreen();
      }
      return;
    }

    if (this.screen === 'vs_screen') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.beginMatchNow();
      }
      return;
    }

    if (this.screen === 'battle') {
      if (code === 'Escape') {
        e.preventDefault();
        this.openPause();
      }
      return;
    }

    if (this.screen === 'pause') {
      if (code === 'Escape' || code === 'KeyV') {
        e.preventDefault();
        this.resumeFromPause();
      } else if (code === 'ArrowUp' || code === 'KeyW') {
        this.pauseMenuIndex = (this.pauseMenuIndex + PAUSE_ITEMS.length - 1) % PAUSE_ITEMS.length;
        this.sound.playUiSelect();
        this.updatePauseFocusDOM();
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        this.pauseMenuIndex = (this.pauseMenuIndex + 1) % PAUSE_ITEMS.length;
        this.sound.playUiSelect();
        this.updatePauseFocusDOM();
      } else if (code === 'Enter' || code === 'KeyC' || code === 'Space') {
        e.preventDefault();
        this.activatePauseItem(PAUSE_ITEMS[this.pauseMenuIndex].id);
      }
      return;
    }

    if (this.screen === 'move_list') {
      if (code === 'Escape' || code === 'KeyV' || code === 'Enter') {
        this.sound.playUiBack();
        this.screen = 'pause';
        this.renderScreen();
      }
      return;
    }

    if (this.screen === 'options') {
      this.handleOptionsKey(code, e);
      return;
    }

    if (this.screen === 'result') {
      if (code === 'KeyR' || code === 'Enter') {
        this.triggerRematch();
      } else if (code === 'KeyC') {
        this.screen = 'fighter_select';
        this.pickingSlot = 0;
        this.callbacks.onBackToMenu();
        this.renderScreen();
      } else if (code === 'Escape') {
        this.returnToMainMenu();
      }
    }
  };

  private renderScreen(): void {
    this.titleFx?.destroy();
    this.titleFx = null;
    this.menuFx?.destroy();
    this.menuFx = null;
    this.selectFx?.destroy();
    this.selectFx = null;

    if (this.screen === 'battle') {
      this.modalLayer.innerHTML = '';
      this.setBattleHudVisible(true);
      return;
    }

    if (this.screen !== 'pause' && this.screen !== 'move_list' && this.screen !== 'result' && !(this.screen === 'options' && this.returnScreenFromOptions === 'pause')) {
      this.setBattleHudVisible(false);
      this.calloutEl.style.display = 'none';
      this.p1ComboEl.style.display = 'none';
      this.p2ComboEl.style.display = 'none';
    }

    switch (this.screen) {
      case 'title':
        this.renderTitleScreen();
        break;
      case 'main_menu':
        this.renderMainMenu();
        break;
      case 'online_lobby':
        this.renderOnlineLobby();
        break;
      case 'fighter_select':
        this.renderFighterSelect();
        break;
      case 'stage_select':
        this.renderStageSelect();
        break;
      case 'vs_screen':
        this.renderVsScreen();
        break;
      case 'controls':
        this.renderControlsScreen();
        break;
      case 'options':
        this.renderOptionsScreen();
        break;
      case 'pause':
        this.renderPauseScreen();
        break;
      case 'move_list':
        this.renderMoveListScreen();
        break;
    }
  }

  private renderTitleScreen(): void {
    this.modalLayer.innerHTML = `
      <div class="title-screen" id="title-tap">
        <img class="title-bg-img" src="./assets/ui/title_bg.webp" alt="Jujutsu Pixel Fighting Game" decoding="sync" />
        <canvas class="title-fx-canvas" id="title-fx-canvas"></canvas>
        <div class="title-prompt-wrap">
          <div class="title-prompt-badge">▶ PRESS ENTER ◀</div>
          <div class="title-credit">MADE BY BOMBZYY</div>
        </div>
      </div>
    `;
    const wrap = this.modalLayer.querySelector('#title-tap') as HTMLElement;
    const fxCanvas = this.modalLayer.querySelector('#title-fx-canvas') as HTMLCanvasElement;
    if (wrap && fxCanvas) {
      this.titleFx = new TitleScreenFX(wrap, fxCanvas);
    }
    wrap.addEventListener('click', () => {
      this.sound.playUiConfirm();
      this.screen = 'main_menu';
      this.renderScreen();
    });
  }

  private renderMainMenu(): void {
    const focusedEntry = MAIN_MENU_ITEMS[this.mainMenuIndex];
    const showcaseChar = CHARACTER_LIST[this.mainMenuIndex % CHARACTER_LIST.length];

    this.modalLayer.innerHTML = `
      <div class="main-menu-stage" id="main-menu-stage">
        <img class="menu-bg-img" id="menu-bg-img" src="./assets/ui/menu_bg.webp" alt="" decoding="sync" />
        <canvas class="menu-fx-canvas" id="menu-fx-canvas"></canvas>

        <div class="menu-user-pill" id="menu-user-pill" title="Active Sorcerer Preview">
          <img class="pixel-img" id="menu-pill-avatar" src="${this.assets.portraits[showcaseChar.id]}" alt="${showcaseChar.name}" />
          <div class="menu-pill-info">
            <span class="menu-pill-name" id="menu-pill-name">${showcaseChar.name.toUpperCase()}</span>
            <span class="menu-pill-sub" id="menu-pill-sub">${CHARACTER_LIST.length} SORCERERS READY</span>
          </div>
        </div>

        <div class="menu-foreground">
          <div class="menu-header-stack">
            <h2 class="two-tone-title menu-brand-title">JUJUTSU PIXEL</h2>
            <div class="red-subtitle menu-brand-sub">FIGHTING GAME</div>
            <div class="menu-status-pill" id="menu-status-pill">■ ${CHARACTER_LIST.length} PLAYABLE SORCERERS &nbsp;|&nbsp; ${STAGE_LIST.length} CURSED STAGES${this.onlineStats ? ` &nbsp;|&nbsp; ${this.onlineStats.online} ONLINE` : ''}</div>
          </div>

          <div class="menu-box-panel">
            <div class="menu-box">
              ${MAIN_MENU_ITEMS.map(
                (item, idx) => `
                <button class="menu-item ${idx === this.mainMenuIndex ? 'focused' : ''}" data-menu-idx="${idx}" type="button">
                  <span class="cursor">${idx === this.mainMenuIndex ? '▶' : ''}</span>
                  <span class="menu-item-label">${item.label}</span>
                </button>`
              ).join('')}
            </div>
          </div>

          <div class="menu-footer-stack">
            <div class="desc-strip menu-desc-card" id="menu-desc-card">${focusedEntry.desc}</div>
            <div class="footer-legend menu-footer-bar">WS / ↑↓ : SELECT &nbsp;·&nbsp; C / ENTER : CONFIRM &nbsp;·&nbsp; V / ESC : BACK</div>
          </div>
        </div>
      </div>
    `;

    const stageEl = this.modalLayer.querySelector('#main-menu-stage') as HTMLElement;
    const fxCanvas = this.modalLayer.querySelector('#menu-fx-canvas') as HTMLCanvasElement;
    const bgImg = this.modalLayer.querySelector('#menu-bg-img') as HTMLImageElement;
    if (stageEl && fxCanvas) {
      this.menuFx = new MenuScreenFX(stageEl, fxCanvas, bgImg);
    }

    void fetchOnlineStats().then((stats) => {
      if (!stats) return;
      this.onlineStats = stats;
      const pill = this.modalLayer.querySelector('#menu-status-pill');
      if (pill && this.screen === 'main_menu') {
        pill.innerHTML = `■ ${CHARACTER_LIST.length} PLAYABLE SORCERERS &nbsp;|&nbsp; ${STAGE_LIST.length} CURSED STAGES &nbsp;|&nbsp; <span style="color:#4df2ff">${stats.online} ONLINE</span>`;
      }
    });

    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-menu-idx]').forEach((btn) => {
      const idx = Number(btn.dataset.menuIdx);
      btn.addEventListener('mouseenter', () => {
        if (this.mainMenuIndex !== idx) {
          this.mainMenuIndex = idx;
          this.sound.playUiSelect();
          this.updateMenuFocusDOM();
        }
      });
      btn.addEventListener('click', () => {
        this.mainMenuIndex = idx;
        this.activateMainMenuItem(MAIN_MENU_ITEMS[idx].id);
      });
    });

    this.modalLayer.querySelector('#menu-user-pill')?.addEventListener('click', () => {
      this.sound.playUiConfirm();
      this.activateMainMenuItem('fighter_select_shortcut');
    });
  }

  private updateMenuFocusDOM(): void {
    const focusedEntry = MAIN_MENU_ITEMS[this.mainMenuIndex];
    const showcaseChar = CHARACTER_LIST[this.mainMenuIndex % CHARACTER_LIST.length];

    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-menu-idx]').forEach((btn) => {
      const idx = Number(btn.dataset.menuIdx);
      const isFocused = idx === this.mainMenuIndex;
      btn.classList.toggle('focused', isFocused);
      const cur = btn.querySelector('.cursor');
      if (cur) cur.textContent = isFocused ? '▶' : '';
    });

    const descEl = this.modalLayer.querySelector('#menu-desc-card');
    if (descEl) descEl.textContent = focusedEntry.desc;

    const pillImg = this.modalLayer.querySelector('#menu-pill-avatar') as HTMLImageElement | null;
    if (pillImg) {
      pillImg.src = this.assets.portraits[showcaseChar.id];
      pillImg.alt = showcaseChar.name;
    }
    const pillName = this.modalLayer.querySelector('#menu-pill-name');
    if (pillName) pillName.textContent = showcaseChar.name.toUpperCase();
  }

  private activateMainMenuItem(id: string): void {
    this.sound.playUiConfirm();
    switch (id) {
      case 'online':
        this.screen = 'online_lobby';
        break;
      case 'fighter_select_shortcut':
      case 'arcade':
        this.activeMode = 'arcade';
        this.pickingSlot = 0;
        this.screen = 'fighter_select';
        break;
      case 'versus_cpu':
        this.activeMode = 'versus_cpu';
        this.pickingSlot = 0;
        this.screen = 'fighter_select';
        break;
      case 'local_versus':
        this.activeMode = 'local_versus';
        this.pickingSlot = 0;
        this.screen = 'fighter_select';
        break;
      case 'training':
        this.activeMode = 'training';
        this.pickingSlot = 0;
        this.screen = 'fighter_select';
        break;
      case 'controls':
        this.screen = 'controls';
        break;
      case 'options':
        this.returnScreenFromOptions = 'main_menu';
        this.optionsIndex = 0;
        this.screen = 'options';
        break;
    }
    this.renderScreen();
  }

  private renderOnlineLobby(): void {
    const st = this.onlineClient.getState();
    const localPlayer = st.players.find((p) => p.slot === st.localSlot);
    const p1 = st.players.find((p) => p.slot === 0);
    const p2 = st.players.find((p) => p.slot === 1);
    const p1Spec = p1 ? resolveCharacterSpec(p1.charId) : null;
    const p2Spec = p2 ? resolveCharacterSpec(p2.charId) : null;
    const stageSpec = STAGE_LIST.find((s) => s.id === st.stageId) ?? STAGE_LIST[0];

    const renderSlotCard = (
      slotNum: 0 | 1,
      player: typeof p1,
      spec: typeof p1Spec
    ) => {
      const isYou = st.localSlot === slotNum;
      const badge = player
        ? player.ready
          ? '<span class="online-badge ready">READY</span>'
          : '<span class="online-badge waiting">PICKING</span>'
        : '<span class="online-badge empty">WAITING...</span>';
      return `
        <div class="online-slot-card ${slotNum === 0 ? 'p1' : 'p2'} ${isYou ? 'is-you' : ''}">
          <div class="online-slot-head">
            <span>PLAYER ${slotNum + 1}${isYou ? ' (YOU)' : ''}</span>
            ${badge}
          </div>
          ${
            spec
              ? `<div class="online-slot-body">
                   <img class="pixel-img online-slot-portrait" src="${this.assets.portraits[spec.id]}" alt="${spec.name}" />
                   <div class="online-slot-meta">
                     <div class="online-slot-name">${spec.name.toUpperCase()}</div>
                     <div class="online-slot-epithet">${spec.epithet.toUpperCase()}</div>
                   </div>
                 </div>`
              : `<div class="online-slot-body empty-slot">SHARE ROOM CODE <strong>${st.roomCode}</strong> TO INVITE CHALLENGER</div>`
          }
        </div>
      `;
    };

    this.modalLayer.innerHTML = `
      <div class="arcade-backdrop online-backdrop">
        <div class="online-header">
          <h2 class="two-tone-title" style="font-size:clamp(22px,3.4vw,34px)">ONLINE ARENA</h2>
          ${
            st.connected || (st.statusText && st.statusText !== 'DISCONNECTED')
              ? `<div class="online-status-bar">${st.statusText}</div>`
              : ''
          }
        </div>

        ${
          !st.connected
            ? `
          <div class="online-panel">
            <div class="online-section-title">ENTER ROOM CODE OR QUICK MATCH</div>
            <div class="online-join-row">
              <input id="room-code-in" class="online-input" value="${this.roomCodeInput}" maxlength="12" placeholder="CURSE-77" />
              <button class="pixel-btn" id="btn-room-random" type="button" title="Generate Room Code">RANDOM</button>
              <button class="pixel-btn primary" id="btn-room-connect" type="button">CREATE / JOIN</button>
            </div>

            <div class="online-divider"><span>OR</span></div>

            <div class="online-actions-row">
              <button class="pixel-btn gold-btn" id="btn-quickmatch" type="button" ${this.onlineQuickSearching ? 'disabled' : ''}>
                ${this.onlineQuickSearching ? 'SEARCHING MATCHMAKER...' : '⚡ QUICK MATCH (AUTO 1V1)'}
              </button>
              <button class="pixel-btn" id="btn-go-local" type="button">LOCAL 2P INSTEAD</button>
            </div>

            <div class="result-actions">
              <button class="pixel-btn" id="btn-online-back" type="button">BACK TO MENU</button>
            </div>
          </div>
        `
            : `
          <div class="online-panel connected">
            <div class="online-room-banner">
              <span>ROOM: <strong>${st.roomCode}</strong></span>
              <span>STAGE: <strong>${stageSpec.name.toUpperCase()}</strong></span>
              <div class="online-stage-btns">
                <button class="pixel-btn" id="btn-online-stage-prev" type="button">◀ STAGE</button>
                <button class="pixel-btn" id="btn-online-stage-next" type="button">STAGE ▶</button>
              </div>
            </div>

            <div class="online-slots-grid">
              ${renderSlotCard(0, p1, p1Spec)}
              ${renderSlotCard(1, p2, p2Spec)}
            </div>

            <div class="online-roster-row">
              ${CHARACTER_LIST.map((c) => {
                const active = localPlayer?.charId === c.id;
                return `
                  <button class="online-char-chip ${active ? 'active' : ''}" data-online-char="${c.id}" type="button">
                    <img class="pixel-img" src="${this.assets.portraits[c.id]}" alt="${c.name}" />
                    <span>${c.name.split(' ')[0].toUpperCase()}</span>
                  </button>
                `;
              }).join('')}
            </div>

            <div class="result-actions">
              <button class="pixel-btn ${this.onlineReady ? 'gold-btn' : 'primary'}" id="btn-online-ready" type="button">
                ${this.onlineReady ? '✓ READY (WAITING FOR OPPONENT)' : 'READY FOR BATTLE ▶'}
              </button>
              <button class="pixel-btn" id="btn-online-leave" type="button">LEAVE ROOM</button>
            </div>
          </div>
        `
        }

        <div class="footer-legend">ESC / BACK : RETURN TO MAIN MENU · 1V1 ONLINE DUEL</div>
      </div>
    `;

    if (!st.connected) {
      const input = this.modalLayer.querySelector('#room-code-in') as HTMLInputElement;
      input.addEventListener('input', () => {
        this.roomCodeInput = input.value.toUpperCase();
      });
      this.modalLayer.querySelector('#btn-room-random')!.addEventListener('click', () => {
        const code = `JJK-${Math.floor(1000 + Math.random() * 9000)}`;
        this.roomCodeInput = code;
        input.value = code;
        this.sound.playUiSelect();
      });
      this.modalLayer.querySelector('#btn-room-connect')!.addEventListener('click', () => {
        this.onlineReady = false;
        this.sound.playUiConfirm();
        this.onlineClient.connect(this.roomCodeInput, this.selectedP1);
      });
      this.modalLayer.querySelector('#btn-quickmatch')!.addEventListener('click', async () => {
        if (this.onlineQuickSearching) return;
        this.onlineQuickSearching = true;
        this.sound.playUiConfirm();
        this.renderOnlineLobby();
        const match = await requestQuickMatch();
        this.onlineQuickSearching = false;
        if (match) {
          this.roomCodeInput = match.roomCode;
          this.onlineReady = false;
          this.onlineClient.connect(match.roomCode, this.selectedP1);
        } else {
          this.renderOnlineLobby();
          const header = this.modalLayer.querySelector('.online-header');
          if (header && !header.querySelector('.online-status-bar')) {
            const bar = document.createElement('div');
            bar.className = 'online-status-bar';
            bar.textContent = 'MATCHMAKER UNAVAILABLE RIGHT NOW — TRY AGAIN OR PLAY LOCAL 2P';
            header.appendChild(bar);
          }
        }
      });
      this.modalLayer.querySelector('#btn-go-local')!.addEventListener('click', () => {
        this.activeMode = 'local_versus';
        this.pickingSlot = 0;
        this.screen = 'fighter_select';
        this.sound.playUiConfirm();
        this.renderScreen();
      });
      this.modalLayer.querySelector('#btn-online-back')!.addEventListener('click', () => {
        this.sound.playUiBack();
        this.screen = 'main_menu';
        this.renderScreen();
      });
      return;
    }

    this.modalLayer.querySelector('#btn-online-stage-prev')!.addEventListener('click', () => {
      const idx = STAGE_LIST.findIndex((s) => s.id === st.stageId);
      const nextIdx = ((idx >= 0 ? idx : 0) + STAGE_LIST.length - 1) % STAGE_LIST.length;
      this.sound.playUiSelect();
      this.onlineClient.selectStage(STAGE_LIST[nextIdx].id);
    });
    this.modalLayer.querySelector('#btn-online-stage-next')!.addEventListener('click', () => {
      const idx = STAGE_LIST.findIndex((s) => s.id === st.stageId);
      const nextIdx = ((idx >= 0 ? idx : 0) + 1) % STAGE_LIST.length;
      this.sound.playUiSelect();
      this.onlineClient.selectStage(STAGE_LIST[nextIdx].id);
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-online-char]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const charId = btn.dataset.onlineChar as CharacterId;
        this.sound.playUiSelect();
        this.onlineClient.selectCharacter(charId);
      });
    });
    this.modalLayer.querySelector('#btn-online-ready')!.addEventListener('click', () => {
      this.onlineReady = !this.onlineReady;
      this.sound.playUiConfirm();
      this.onlineClient.setReady(this.onlineReady);
      this.renderOnlineLobby();
    });
    this.modalLayer.querySelector('#btn-online-leave')!.addEventListener('click', () => {
      this.onlineReady = false;
      this.onlineClient.disconnect();
      this.sound.playUiBack();
      this.renderOnlineLobby();
    });
  }

  private applyFighterCursor(): void {
    const count = CHARACTER_LIST.length;
    const id: CharacterId =
      this.selectCursor < count
        ? CHARACTER_LIST[this.selectCursor].id
        : CHARACTER_LIST[Math.floor(Math.random() * count)].id;
    if (this.pickingSlot === 0) this.selectedP1 = id;
    else this.selectedP2 = id;
    this.callbacks.onPreviewScene(STAGE_LIST[this.stageIndex].id, this.selectedP1, this.selectedP2);
    if (this.modalLayer.querySelector('#select-stage')) {
      this.updateFighterSelectDOM();
      this.selectFx?.triggerPickFlash(this.pickingSlot === 0 ? 'p1' : 'p2');
    } else {
      this.renderScreen();
    }
  }

  private confirmFighterStep(): void {
    this.sound.playUiConfirm();
    const count = CHARACTER_LIST.length;
    if (this.selectCursor === count) {
      const randId = CHARACTER_LIST[Math.floor(Math.random() * count)].id;
      if (this.pickingSlot === 0) this.selectedP1 = randId;
      else this.selectedP2 = randId;
    }

    if ((this.activeMode === 'versus_cpu' || this.activeMode === 'local_versus') && this.pickingSlot === 0) {
      this.pickingSlot = 1;
      this.selectCursor = CHARACTER_LIST.findIndex((c) => c.id === this.selectedP2);
      this.renderScreen();
      return;
    }

    if (this.activeMode === 'arcade') {
      const others = CHARACTER_LIST.filter((c) => c.id !== this.selectedP1).map((c) => c.id);
      this.arcadeLadder = others;
      this.arcadeStageIdx = 0;
      this.selectedP2 = this.arcadeLadder[0];
      this.stageIndex = 0;
      this.enterVsScreen();
      return;
    }

    this.screen = 'stage_select';
    this.renderScreen();
  }

  private bustSrc(id: CharacterId): string {
    return `./assets/busts/${id}.png`;
  }

  private bustFlipped(id: CharacterId, side: 'p1' | 'p2'): boolean {
    const facesLeft = id === 'satoru_gojo';
    return side === 'p1' ? facesLeft : !facesLeft;
  }

  private getSelectModeLabel(): string {
    return this.activeMode === 'arcade'
      ? `ARCADE LADDER (${CHARACTER_LIST.length - 1} FIGHTS)`
      : this.activeMode === 'local_versus'
      ? 'LOCAL 2P VERSUS'
      : this.activeMode === 'training'
      ? 'TRAINING DOJO'
      : 'VS THE COMPUTER';
  }

  private renderFighterSelect(): void {
    const modeLabel = this.getSelectModeLabel();
    const p1 = resolveCharacterSpec(this.selectedP1);
    const p2 = resolveCharacterSpec(this.selectedP2);
    const p2Label = this.activeMode === 'local_versus' ? 'PLAYER 2' : 'CPU OPPONENT';

    const renderStats = (c: typeof p1, side: 'p1' | 'p2') => `
      <div class="select-stats" id="select-stats-${side}">
        <div class="select-stat-row">
          <span>HP</span>
          <div class="select-stat-track"><div class="select-stat-fill ${side}" id="stat-${side}-hp" style="width:${c.ratings.hp * 10}%"></div></div>
        </div>
        <div class="select-stat-row">
          <span>SPEED</span>
          <div class="select-stat-track"><div class="select-stat-fill ${side}" id="stat-${side}-spd" style="width:${c.ratings.speed * 10}%"></div></div>
        </div>
        <div class="select-stat-row">
          <span>POWER</span>
          <div class="select-stat-track"><div class="select-stat-fill ${side}" id="stat-${side}-pwr" style="width:${c.ratings.power * 10}%"></div></div>
        </div>
      </div>`;

    const renderBust = (c: typeof p1, side: 'p1' | 'p2') => `
      <div class="select-bust-wrap">
        <img class="pixel-img select-bust ${this.bustFlipped(c.id, side) ? 'flip' : ''}" id="select-bust-${side}" src="${this.bustSrc(c.id)}" alt="${c.name}" />
      </div>`;

    const renderInfo = (c: typeof p1, side: 'p1' | 'p2', title: string) => `
      <div class="select-card-info">
        <div class="select-card-role ${side}">${title}</div>
        <div class="select-card-name" id="select-name-${side}">${c.name.split(' ')[0].toUpperCase()}</div>
        <div class="select-card-epithet" id="select-ep-${side}">${c.epithet.toUpperCase()}</div>
        ${renderStats(c, side)}
      </div>`;

    this.modalLayer.innerHTML = `
      <div class="select-stage" id="select-stage">
        <img class="select-bg-img" id="select-bg-img" src="./assets/ui/select_bg.webp" alt="" decoding="sync" />
        <canvas class="select-fx-canvas" id="select-fx-canvas"></canvas>

        <div class="select-foreground">
          <div class="select-header">
            <h2 class="two-tone-title select-title">SELECT YOUR FIGHTER</h2>
            <div class="select-subtitle" id="select-subtitle">${modeLabel} — ${
      this.pickingSlot === 0 ? 'PICKING P1' : 'PICKING ' + p2Label
    }</div>
          </div>

          <div class="select-vs-stage">
            <div class="select-card p1 ${this.pickingSlot === 0 ? 'active-pick' : ''}" id="select-card-p1">
              <div class="select-card-inner p1">
                ${renderBust(p1, 'p1')}
                ${renderInfo(p1, 'p1', 'PLAYER 1')}
              </div>
            </div>

            <div class="select-vs-emblem" aria-hidden="true">
              <span class="vs-v">V</span><span class="vs-s">S</span>
            </div>

            <div class="select-card p2 ${this.pickingSlot === 1 ? 'active-pick' : ''}" id="select-card-p2">
              <div class="select-card-inner p2">
                ${renderInfo(p2, 'p2', p2Label)}
                ${renderBust(p2, 'p2')}
              </div>
            </div>
          </div>

          <div class="select-bottom-dock">
            <div class="portrait-grid">
              ${CHARACTER_LIST.map(
                (c, idx) => `
                <button class="portrait-slot ${c.id === this.selectedP1 ? 'p1-pick' : ''} ${
                  c.id === this.selectedP2 ? 'p2-pick' : ''
                } ${this.selectCursor === idx ? 'focused' : ''}" data-slot-idx="${idx}" type="button" title="${c.name}">
                  ${c.id === this.selectedP1 ? '<span class="slot-tag">P1</span>' : ''}
                  ${c.id === this.selectedP2 ? `<span class="slot-tag p2">${this.activeMode === 'local_versus' ? 'P2' : 'CPU'}</span>` : ''}
                  <img class="pixel-img" src="${this.assets.portraits[c.id]}" alt="${c.name}" />
                </button>`
              ).join('')}
              <button class="portrait-slot ${this.selectCursor === CHARACTER_LIST.length ? 'focused' : ''}" data-slot-idx="${CHARACTER_LIST.length}" type="button" title="Random Fighter">
                <span style="font-size:28px;font-weight:900;color:var(--panel-gold)">?</span>
              </button>
            </div>
            <div class="select-actions">
              <button class="pixel-btn select-btn-alt" id="btn-swap-slot" type="button">${this.pickingSlot === 0 ? 'EDIT P2 / CPU' : 'EDIT P1'}</button>
              <button class="pixel-btn primary select-btn-confirm" id="btn-confirm-fighter" type="button">${
                (this.activeMode === 'versus_cpu' || this.activeMode === 'local_versus') && this.pickingSlot === 0
                  ? 'NEXT: PICK OPPONENT ▶'
                  : 'CONFIRM ▶'
              }</button>
            </div>
          </div>

          <div class="footer-legend select-footer">A / D : SELECT &nbsp;·&nbsp; C / ENTER : CONFIRM &nbsp;·&nbsp; V / ESC : BACK</div>
        </div>
      </div>
    `;

    const stageEl = this.modalLayer.querySelector('#select-stage') as HTMLElement;
    const fxCanvas = this.modalLayer.querySelector('#select-fx-canvas') as HTMLCanvasElement;
    const bgImg = this.modalLayer.querySelector('#select-bg-img') as HTMLImageElement;
    if (stageEl && fxCanvas) {
      this.selectFx = new FighterSelectFX(stageEl, fxCanvas, bgImg);
    }

    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-slot-idx]').forEach((btn) => {
      const idx = Number(btn.dataset.slotIdx);
      btn.addEventListener('click', () => {
        this.selectCursor = idx;
        this.applyFighterCursor();
        this.sound.playUiSelect();
      });
    });

    this.modalLayer.querySelector('#btn-swap-slot')!.addEventListener('click', () => {
      this.pickingSlot = this.pickingSlot === 0 ? 1 : 0;
      this.sound.playUiSelect();
      this.updateFighterSelectDOM();
    });

    this.modalLayer.querySelector('#btn-confirm-fighter')!.addEventListener('click', () => {
      this.confirmFighterStep();
    });
  }

  private updateFighterSelectDOM(): void {
    const p1 = resolveCharacterSpec(this.selectedP1);
    const p2 = resolveCharacterSpec(this.selectedP2);
    const p2Label = this.activeMode === 'local_versus' ? 'PLAYER 2' : 'CPU OPPONENT';

    const sub = this.modalLayer.querySelector('#select-subtitle');
    if (sub) {
      sub.textContent = `${this.getSelectModeLabel()} — ${this.pickingSlot === 0 ? 'PICKING P1' : 'PICKING ' + p2Label}`;
    }

    const updateSide = (c: typeof p1, side: 'p1' | 'p2') => {
      const card = this.modalLayer.querySelector(`#select-card-${side}`);
      card?.classList.toggle('active-pick', (side === 'p1' && this.pickingSlot === 0) || (side === 'p2' && this.pickingSlot === 1));

      const bust = this.modalLayer.querySelector(`#select-bust-${side}`) as HTMLImageElement | null;
      if (bust) {
        const nextSrc = this.bustSrc(c.id);
        const changed = !bust.getAttribute('src')?.endsWith(c.id + '.png');
        bust.src = nextSrc;
        bust.alt = c.name;
        bust.classList.toggle('flip', this.bustFlipped(c.id, side));
        if (changed) {
          bust.classList.remove('swap-pop');
          void bust.offsetWidth;
          bust.classList.add('swap-pop');
        }
      }
      const nameEl = this.modalLayer.querySelector(`#select-name-${side}`);
      if (nameEl) nameEl.textContent = c.name.split(' ')[0].toUpperCase();
      const epEl = this.modalLayer.querySelector(`#select-ep-${side}`);
      if (epEl) epEl.textContent = c.epithet.toUpperCase();

      const hp = this.modalLayer.querySelector(`#stat-${side}-hp`) as HTMLElement | null;
      const spd = this.modalLayer.querySelector(`#stat-${side}-spd`) as HTMLElement | null;
      const pwr = this.modalLayer.querySelector(`#stat-${side}-pwr`) as HTMLElement | null;
      if (hp) hp.style.width = `${c.ratings.hp * 10}%`;
      if (spd) spd.style.width = `${c.ratings.speed * 10}%`;
      if (pwr) pwr.style.width = `${c.ratings.power * 10}%`;
    };

    updateSide(p1, 'p1');
    updateSide(p2, 'p2');

    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-slot-idx]').forEach((btn) => {
      const idx = Number(btn.dataset.slotIdx);
      btn.classList.toggle('focused', this.selectCursor === idx);
      const spec = CHARACTER_LIST[idx];
      if (!spec) return;
      btn.classList.toggle('p1-pick', spec.id === this.selectedP1);
      btn.classList.toggle('p2-pick', spec.id === this.selectedP2);
      btn.querySelectorAll('.slot-tag').forEach((t) => t.remove());
      if (spec.id === this.selectedP1) {
        const tag = document.createElement('span');
        tag.className = 'slot-tag';
        tag.textContent = 'P1';
        btn.prepend(tag);
      }
      if (spec.id === this.selectedP2) {
        const tag = document.createElement('span');
        tag.className = 'slot-tag p2';
        tag.textContent = this.activeMode === 'local_versus' ? 'P2' : 'CPU';
        btn.prepend(tag);
      }
    });

    const swapBtn = this.modalLayer.querySelector('#btn-swap-slot');
    if (swapBtn) swapBtn.textContent = this.pickingSlot === 0 ? 'EDIT P2 / CPU' : 'EDIT P1';
    const confirmBtn = this.modalLayer.querySelector('#btn-confirm-fighter');
    if (confirmBtn) {
      confirmBtn.textContent =
        (this.activeMode === 'versus_cpu' || this.activeMode === 'local_versus') && this.pickingSlot === 0
          ? 'NEXT: PICK OPPONENT ▶'
          : 'CONFIRM ▶';
    }
  }

  private renderStageSelect(): void {
    const stage = STAGE_LIST[this.stageIndex];
    this.modalLayer.innerHTML = `
      <div class="arcade-backdrop">
        <div style="text-align:center">
          <h2 class="two-tone-title" style="font-size:clamp(22px,3.6vw,38px)">SELECT STAGE</h2>
        </div>

        <div class="stage-select-center">
          <div class="stage-preview-frame">
            <img class="pixel-img" src="${this.assets.stagePreviews[stage.id]}" alt="${stage.name}" />
          </div>

          <div class="stage-cycle-row">
            <button class="pixel-btn" id="btn-stage-prev" type="button">←</button>
            <div style="text-align:center;min-width:210px">
              <div class="two-tone-title" style="font-size:clamp(18px,2.5vw,26px)">${stage.name.toUpperCase()}</div>
              <div style="font-size:11px;color:var(--text-dim)">${stage.subtitle.toUpperCase()}</div>
            </div>
            <button class="pixel-btn" id="btn-stage-next" type="button">→</button>
          </div>

          <div class="stage-dots">
            ${STAGE_LIST.map((_, idx) => `<div class="stage-dot ${idx === this.stageIndex ? 'active' : ''}"></div>`).join('')}
          </div>

          <button class="pixel-btn primary" id="btn-stage-fight" type="button">FIGHT ▶</button>
        </div>

        <div class="footer-legend">← → : SELECT · J / ENTER : FIGHT · K / ESC : BACK</div>
      </div>
    `;

    this.modalLayer.querySelector('#btn-stage-prev')!.addEventListener('click', () => {
      this.stageIndex = (this.stageIndex + STAGE_LIST.length - 1) % STAGE_LIST.length;
      this.sound.playUiSelect();
      this.callbacks.onPreviewScene(STAGE_LIST[this.stageIndex].id, this.selectedP1, this.selectedP2);
      this.renderScreen();
    });

    this.modalLayer.querySelector('#btn-stage-next')!.addEventListener('click', () => {
      this.stageIndex = (this.stageIndex + 1) % STAGE_LIST.length;
      this.sound.playUiSelect();
      this.callbacks.onPreviewScene(STAGE_LIST[this.stageIndex].id, this.selectedP1, this.selectedP2);
      this.renderScreen();
    });

    this.modalLayer.querySelector('#btn-stage-fight')!.addEventListener('click', () => {
      this.sound.playUiConfirm();
      this.enterVsScreen();
    });
  }

  private enterVsScreen(): void {
    this.screen = 'vs_screen';
    this.renderScreen();
    if (this.vsTimeout !== null) window.clearTimeout(this.vsTimeout);
    this.vsTimeout = window.setTimeout(() => {
      this.beginMatchNow();
    }, 1500);
  }

  private renderVsScreen(): void {
    const p1 = CHARACTERS[this.selectedP1];
    const p2 = CHARACTERS[this.selectedP2];
    const stage = STAGE_LIST[this.stageIndex];
    const arcadeTag =
      this.activeMode === 'arcade'
        ? `ARCADE MATCH ${this.arcadeStageIdx + 1}/${this.arcadeLadder.length} — ${stage.name.toUpperCase()}`
        : stage.name.toUpperCase();

    this.modalLayer.innerHTML = `
      <div class="vs-screen" id="vs-tap">
        <div class="vs-stage-top">${arcadeTag}</div>
        <div class="vs-half left" style="background:linear-gradient(135deg, ${p1.colors.primary}, #1c0c18)">
          <img class="pixel-img vs-art" src="${this.assets.showcases[p1.id]}" alt="${p1.name}" />
          <div class="vs-name-block left">
            <div class="two-tone-title" style="font-size:clamp(22px,3.6vw,40px)">${p1.name.split(' ')[0].toUpperCase()}</div>
            <div style="font-size:12px;color:#fff">${p1.epithet.toUpperCase()}</div>
          </div>
        </div>
        <div class="vs-half right" style="background:linear-gradient(135deg, #0b1824, ${p2.colors.primary})">
          <img class="pixel-img vs-art" src="${this.assets.showcases[p2.id]}" alt="${p2.name}" />
          <div class="vs-name-block right">
            <div class="two-tone-title" style="font-size:clamp(22px,3.6vw,40px)">${p2.name.split(' ')[0].toUpperCase()}</div>
            <div style="font-size:12px;color:#fff">${p2.epithet.toUpperCase()}</div>
          </div>
        </div>
        <div class="vs-divider"></div>
        <div class="vs-badge">VS</div>
      </div>
    `;

    this.modalLayer.querySelector('#vs-tap')!.addEventListener('click', () => {
      this.beginMatchNow();
    });
  }

  private beginMatchNow(): void {
    if (this.vsTimeout !== null) {
      window.clearTimeout(this.vsTimeout);
      this.vsTimeout = null;
    }
    this.screen = 'battle';
    this.hpTrails = [100, 100];
    this.modalLayer.innerHTML = '';

    const p1 = CHARACTERS[this.selectedP1];
    const p2 = CHARACTERS[this.selectedP2];
    const stage = STAGE_LIST[this.stageIndex];
    const diff: Difficulty =
      this.activeMode === 'arcade'
        ? this.arcadeStageIdx === 0
          ? 'easy'
          : this.arcadeStageIdx === 1
          ? 'normal'
          : 'hard'
        : this.options.difficulty;

    this.p1Portrait.src = this.assets.portraits[p1.id];
    this.p2Portrait.src = this.assets.portraits[p2.id];
    this.p1TagEl.textContent = `${p1.name.split(' ')[0].toUpperCase()} P1`;
    this.p2TagEl.textContent =
      this.activeMode === 'local_versus' || this.activeMode === 'online'
        ? `${p2.name.split(' ')[0].toUpperCase()} P2`
        : this.activeMode === 'training'
        ? `DUMMY ${p2.name.split(' ')[0].toUpperCase()}`
        : `CPU ${p2.name.split(' ')[0].toUpperCase()}`;

    this.setBattleHudVisible(true);
    this.sound.playVoiceCue('fight');
    this.callbacks.onStartMatch({
      mode: this.activeMode,
      p1Char: this.selectedP1,
      p2Char: this.selectedP2,
      stageId: stage.id,
      difficulty: diff,
      roundsToWin: this.activeMode === 'training' ? 1 : this.options.roundsToWin,
      onlineSeed: this.activeMode === 'online' ? this.onlineSeed : undefined,
      onlineSlot: this.activeMode === 'online' ? this.onlineSlot : undefined,
    });
  }

  private openPause(): void {
    this.pauseMenuIndex = 0;
    this.screen = 'pause';
    this.callbacks.onTogglePause(true);
    this.sound.playUiSelect();
    this.renderScreen();
  }

  private resumeFromPause(): void {
    this.screen = 'battle';
    this.modalLayer.innerHTML = '';
    this.callbacks.onTogglePause(false);
  }

  private renderPauseScreen(): void {
    this.modalLayer.innerHTML = `
      <div class="modal-backdrop">
        <div class="pause-card">
          <div class="pause-header">
            <span class="pause-rule"></span>
            <h2 class="two-tone-title pause-title">PAUSE</h2>
            <span class="pause-rule"></span>
          </div>
          <div class="pause-menu-list">
            ${PAUSE_ITEMS.map(
              (item, idx) => `
              <button class="pause-item ${idx === this.pauseMenuIndex ? 'focused' : ''}" data-pause-idx="${idx}" type="button">
                <span class="cursor">${idx === this.pauseMenuIndex ? '▶' : ''}</span>
                <span class="pause-item-label">${item.label}</span>
              </button>`
            ).join('')}
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-pause-idx]').forEach((btn) => {
      const idx = Number(btn.dataset.pauseIdx);
      btn.addEventListener('mouseenter', () => {
        if (this.pauseMenuIndex !== idx) {
          this.pauseMenuIndex = idx;
          this.sound.playUiSelect();
          this.updatePauseFocusDOM();
        }
      });
      btn.addEventListener('click', () => {
        this.pauseMenuIndex = idx;
        this.activatePauseItem(PAUSE_ITEMS[idx].id);
      });
    });
  }

  private updatePauseFocusDOM(): void {
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-pause-idx]').forEach((btn) => {
      const idx = Number(btn.dataset.pauseIdx);
      const isFocused = idx === this.pauseMenuIndex;
      btn.classList.toggle('focused', isFocused);
      const cur = btn.querySelector('.cursor');
      if (cur) cur.textContent = isFocused ? '▶' : '';
    });
  }

  private activatePauseItem(id: string): void {
    this.sound.playUiConfirm();
    switch (id) {
      case 'resume':
        this.resumeFromPause();
        break;
      case 'move_list':
        this.screen = 'move_list';
        this.renderScreen();
        break;
      case 'restart':
        this.triggerRematch();
        break;
      case 'options':
        this.returnScreenFromOptions = 'pause';
        this.optionsIndex = 0;
        this.screen = 'options';
        this.renderScreen();
        break;
      case 'main_menu':
        this.returnToMainMenu();
        break;
    }
  }

  private renderMoveListScreen(): void {
    const p1 = CHARACTERS[this.selectedP1];
    this.modalLayer.innerHTML = `
      <div class="modal-backdrop">
        <div class="result-card" style="text-align:left;max-width:540px">
          <div style="display:flex;align-items:center;gap:12px;border-bottom:2px solid var(--panel-border);padding-bottom:8px">
            <img class="pixel-img" src="${this.assets.portraits[p1.id]}" style="width:48px;height:48px;border:2px solid var(--panel-gold)" />
            <div>
              <div class="two-tone-title" style="font-size:20px">${p1.name.toUpperCase()}</div>
              <div style="font-size:11px;color:var(--panel-cyan)">${p1.archetype.toUpperCase()}</div>
            </div>
          </div>
          <div style="font-size:12px;line-height:1.65">
            <div><strong style="color:var(--panel-gold)">[J / Z] 3-HIT COMBO:</strong> ${p1.combo[0].name} → ${p1.combo[1].name} → ${p1.combo[2].name}</div>
            <div><strong style="color:var(--panel-gold)">[WASD + J] DIRECTIONAL:</strong>
              FWD: ${p1.moveVariants?.atk1?.forward?.name ?? p1.combo[0].name} ·
              W: ${p1.moveVariants?.atk1?.up?.name ?? p1.combo[1].name} ·
              S: ${p1.moveVariants?.atk1?.down?.name ?? p1.combo[2].name} ·
              AIR: ${p1.moveVariants?.atk1?.air?.name ?? p1.combo[1].name}
            </div>
            <div><strong style="color:var(--panel-cyan)">[K / X] SKILL 1 (${p1.skill1.ceCost} CE):</strong> ${p1.skill1.name}${p1.moveVariants?.skill1?.up ? ` <span style="color:#aaa">(W+K: ${p1.moveVariants.skill1.up.name})</span>` : ''}${p1.moveVariants?.skill1?.forward ? ` <span style="color:#aaa">(FWD+K: ${p1.moveVariants.skill1.forward.name})</span>` : ''}</div>
            <div><strong style="color:var(--panel-cyan)">[L / C] SKILL 2 (${p1.skill2.ceCost} CE):</strong> ${p1.skill2.name}${p1.moveVariants?.skill2?.down ? ` <span style="color:#aaa">(S+L: ${p1.moveVariants.skill2.down.name})</span>` : ''}${p1.moveVariants?.skill2?.forward ? ` <span style="color:#aaa">(FWD+L: ${p1.moveVariants.skill2.forward.name})</span>` : ''}</div>
            <div><strong style="color:#ff546d">[U / V] DOMAIN ULTIMATE (100%):</strong> ${p1.ult.domainName}</div>
            <div><strong style="color:#aaa">[HOLD BACK] GUARD:</strong> Blocks frontal strikes & projectiles (20% chip)</div>
            <div><strong style="color:#aaa">[SHIFT / S] DASH:</strong> Invulnerability frames (press J/K/L to Dash-Attack!)</div>
          </div>
          <button class="pixel-btn primary" id="btn-moves-back" type="button">BACK TO PAUSE</button>
        </div>
      </div>
    `;
    this.modalLayer.querySelector('#btn-moves-back')!.addEventListener('click', () => {
      this.sound.playUiBack();
      this.screen = 'pause';
      this.renderScreen();
    });
  }

  private renderControlsScreen(): void {
    const p1Rows = [
      { badge: '', color: '', label: 'MOVEMENT', solo: '↑ ← ↓ →', local: 'W A S D', codes: 'KeyW,KeyA,KeyS,KeyD,ArrowUp,ArrowLeft,ArrowDown,ArrowRight' },
      { badge: 'A', color: 'c-blue', label: 'LIGHT / 3-HIT', solo: 'J', local: 'F · Z', codes: 'KeyJ,KeyF,KeyZ' },
      { badge: 'B', color: 'c-red', label: 'SKILL 1', solo: 'K', local: 'G · X', codes: 'KeyK,KeyG,KeyX' },
      { badge: 'C', color: 'c-gold', label: 'SKILL 2', solo: 'L', local: 'H · C', codes: 'KeyL,KeyH,KeyC' },
      { badge: 'D', color: 'c-green', label: 'DASH / EVADE', solo: 'SHIFT', local: 'S · L-SHIFT', codes: 'ShiftLeft,ShiftRight,KeyS' },
      { badge: 'U', color: 'c-purple', label: 'DOMAIN ULT', solo: 'U', local: 'T · V', codes: 'KeyU,KeyT,KeyV' },
      { badge: '', color: '', label: 'PAUSE', solo: 'ESC', local: 'ESC', codes: 'Escape' },
    ];
    const p2Rows = [
      { badge: '', color: '', label: 'MOVEMENT', key: '↑ ← ↓ →', codes: 'ArrowUp,ArrowLeft,ArrowDown,ArrowRight' },
      { badge: 'A', color: 'c-blue', label: 'LIGHT / 3-HIT', key: 'J / NUM 1', codes: 'KeyJ,Numpad1' },
      { badge: 'B', color: 'c-red', label: 'SKILL 1', key: 'K / NUM 2', codes: 'KeyK,Numpad2' },
      { badge: 'C', color: 'c-gold', label: 'SKILL 2', key: 'L / NUM 3', codes: 'KeyL,Numpad3' },
      { badge: 'D', color: 'c-green', label: 'DASH / EVADE', key: '↓ / R-SHIFT', codes: 'ArrowDown,ShiftRight' },
      { badge: 'U', color: 'c-purple', label: 'DOMAIN ULT', key: 'U / NUM 0', codes: 'KeyU,Numpad0' },
      { badge: '', color: '', label: 'PAUSE', key: 'ESC', codes: 'Escape' },
    ];

    const bodyHtml =
      this.controlsTab === 'keyboard'
        ? `
          <div class="ctrl-subnote">P1 SOLO: ALL LISTED KEYS &nbsp;·&nbsp; <span class="ctrl-yellow">IN YELLOW: P1 VS P2 ON ONE KEYBOARD.</span></div>
          <div class="ctrl-panels-grid">
            <div class="ctrl-panel p1">
              <div class="ctrl-panel-head p1">P1 · KEYBOARD</div>
              <div class="ctrl-rows">
                ${p1Rows
                  .map(
                    (r) => `
                  <button class="ctrl-row" type="button" data-codes="${r.codes}" data-action-label="P1 ${r.label}">
                    <span class="ctrl-left">
                      ${r.badge ? `<span class="ctrl-badge ${r.color}">${r.badge}</span>` : ''}
                      <span class="ctrl-name">${r.label}</span>
                    </span>
                    <span class="ctrl-keys">
                      <span class="ctrl-solo">${r.solo}</span>
                      <span class="ctrl-sep">/</span>
                      <span class="ctrl-yellow">${r.local}</span>
                    </span>
                  </button>`
                  )
                  .join('')}
              </div>
            </div>

            <div class="ctrl-panel p2">
              <div class="ctrl-panel-head p2">P2 · KEYBOARD</div>
              <div class="ctrl-rows">
                ${p2Rows
                  .map(
                    (r) => `
                  <button class="ctrl-row" type="button" data-codes="${r.codes}" data-action-label="P2 ${r.label}">
                    <span class="ctrl-left">
                      ${r.badge ? `<span class="ctrl-badge ${r.color}">${r.badge}</span>` : ''}
                      <span class="ctrl-name">${r.label}</span>
                    </span>
                    <span class="ctrl-keys"><span class="ctrl-yellow">${r.key}</span></span>
                  </button>`
                  )
                  .join('')}
              </div>
            </div>
          </div>
          <div class="ctrl-tester-pill" id="ctrl-tester-pill">PRESS ANY KEY OR CLICK A ROW TO TEST INPUT</div>
        `
        : this.controlsTab === 'combos'
        ? `
          <div class="ctrl-subnote">EVERY FIGHTER HAS UNIQUE DIRECTIONAL TECHNIQUES &amp; DASH ATTACKS.</div>
          <div class="ctrl-panels-grid">
            <div class="ctrl-panel p1">
              <div class="ctrl-panel-head p1">DIRECTIONAL &amp; AIR COMBOS</div>
              <div class="ctrl-mech-list">
                <div class="ctrl-mech-item"><span class="ctrl-keycap">J · J · J</span><div><strong>3-HIT AUTO COMBO</strong><span>Chains jab → hook → heavy finisher</span></div></div>
                <div class="ctrl-mech-item"><span class="ctrl-keycap gold">FWD + J</span><div><strong>ADVANCING LUNGE</strong><span>Closes gap &amp; breaks passive spacing</span></div></div>
                <div class="ctrl-mech-item"><span class="ctrl-keycap gold">W + J</span><div><strong>ANTI-AIR LAUNCHER</strong><span>Juggles airborne opponents upward</span></div></div>
                <div class="ctrl-mech-item"><span class="ctrl-keycap gold">S + J</span><div><strong>LOW SWEEP</strong><span>Strikes low &amp; pops grounded foes</span></div></div>
                <div class="ctrl-mech-item"><span class="ctrl-keycap cyan">AIR + J</span><div><strong>AERIAL DIVE / SLASH</strong><span>Cross-up or downward air pressure</span></div></div>
              </div>
            </div>
            <div class="ctrl-panel p2">
              <div class="ctrl-panel-head p2">SKILLS &amp; DASH-CANCELS</div>
              <div class="ctrl-mech-list">
                <div class="ctrl-mech-item"><span class="ctrl-keycap cyan">SHIFT → J / K / L</span><div><strong>DASH-CANCEL ATTACK</strong><span>Cancel dash invuln straight into blitz strike</span></div></div>
                <div class="ctrl-mech-item"><span class="ctrl-keycap cyan">W / FWD + K</span><div><strong>TECHNIQUE VARIANT</strong><span>Alternate Skill 1 (e.g. Purple / Nue / Plummet)</span></div></div>
                <div class="ctrl-mech-item"><span class="ctrl-keycap cyan">S / FWD + L</span><div><strong>COUNTER / HEAVY SKILL 2</strong><span>Parry stance or wide-area shockwave</span></div></div>
                <div class="ctrl-mech-item"><span class="ctrl-keycap red">U / V (100% BURST)</span><div><strong>DOMAIN EXPANSION</strong><span>Cinematics + arena buff + massive damage</span></div></div>
              </div>
            </div>
          </div>
        `
        : `
          <div class="ctrl-subnote">CORE COMBAT SYSTEMS SHARED ACROSS ALL 8 SORCERERS.</div>
          <div class="ctrl-mech-grid">
            <div class="ctrl-panel p1">
              <div class="ctrl-panel-head p1">GUARD &amp; PARRY</div>
              <p class="ctrl-mech-copy">Hold <strong>BACK</strong> (away from opponent) to block frontal attacks and projectiles with 20% chip damage. Use Skill 2 parry stances to counter heavy aggression.</p>
            </div>
            <div class="ctrl-panel p2">
              <div class="ctrl-panel-head p2">DASH I-FRAMES</div>
              <p class="ctrl-mech-copy">Press <strong>SHIFT</strong> or <strong>S</strong> to dash with brief invulnerability frames and cursed afterimages. Tap <strong>J / K / L</strong> mid-dash to Dash-Attack.</p>
            </div>
            <div class="ctrl-panel p1">
              <div class="ctrl-panel-head p1">CURSED ENERGY (SPECIAL)</div>
              <p class="ctrl-mech-copy">Landing strikes and blocking builds <strong>SPECIAL</strong> gauge. Spend it on Skill 1 &amp; Skill 2 techniques to extend combos or control space.</p>
            </div>
            <div class="ctrl-panel p2">
              <div class="ctrl-panel-head p2">BURST &amp; DOMAIN EXPANSION</div>
              <p class="ctrl-mech-copy">Every clash fills your 3-segment <strong>BURST</strong> meter. At <strong>MAX</strong>, unleash your character’s Domain Expansion &amp; Signature Ultimate!</p>
            </div>
          </div>
        `;

    this.modalLayer.innerHTML = `
      <div class="arcade-backdrop">
        <div class="ctrl-header">
          <h2 class="two-tone-title ctrl-title">CONTROLS</h2>
          <div class="ctrl-tabs" role="tablist">
            <button class="ctrl-tab ${this.controlsTab === 'keyboard' ? 'active' : ''}" data-ctrl-tab="keyboard" type="button">KEYBOARD</button>
            <button class="ctrl-tab ${this.controlsTab === 'combos' ? 'active' : ''}" data-ctrl-tab="combos" type="button">COMBOS &amp; MOVES</button>
            <button class="ctrl-tab ${this.controlsTab === 'mechanics' ? 'active' : ''}" data-ctrl-tab="mechanics" type="button">MECHANICS</button>
          </div>
        </div>

        <div class="ctrl-body">${bodyHtml}</div>

        <div class="ctrl-bottom-actions">
          <button class="ctrl-back-wide" id="btn-ctrl-back" type="button">BACK TO MENU</button>
        </div>
        <div class="footer-legend">← → : SWITCH TAB &nbsp;·&nbsp; PRESS ANY KEY TO TEST &nbsp;·&nbsp; ESC : BACK</div>
      </div>
    `;

    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-ctrl-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.ctrlTab as 'keyboard' | 'combos' | 'mechanics';
        if (this.controlsTab !== next) {
          this.controlsTab = next;
          this.sound.playUiSelect();
          this.renderScreen();
        }
      });
    });

    this.modalLayer.querySelectorAll<HTMLButtonElement>('.ctrl-row').forEach((row) => {
      row.addEventListener('click', () => {
        this.sound.playUiSelect();
        row.classList.remove('key-hit');
        void row.offsetWidth;
        row.classList.add('key-hit');
        const pill = this.modalLayer.querySelector('#ctrl-tester-pill');
        if (pill) pill.textContent = `SELECTED: ${row.dataset.actionLabel ?? ''}`;
      });
    });

    this.modalLayer.querySelector('#btn-ctrl-back')!.addEventListener('click', () => {
      this.sound.playUiBack();
      this.screen = 'main_menu';
      this.renderScreen();
    });
  }

  private highlightControlsKey(code: string): void {
    const pill = this.modalLayer.querySelector('#ctrl-tester-pill');
    const matchedLabels: string[] = [];
    this.modalLayer.querySelectorAll<HTMLButtonElement>('.ctrl-row').forEach((row) => {
      const codes = (row.dataset.codes ?? '').split(',');
      if (codes.includes(code)) {
        row.classList.remove('key-hit');
        void row.offsetWidth;
        row.classList.add('key-hit');
        if (row.dataset.actionLabel) matchedLabels.push(row.dataset.actionLabel);
      }
    });
    if (matchedLabels.length > 0) {
      this.sound.playUiSelect();
    }
    if (pill) {
      pill.textContent =
        matchedLabels.length > 0
          ? `KEY [${code.replace('Key', '')}] → ${matchedLabels.join(' · ')}`
          : `KEY [${code.replace('Key', '')}] — UNBOUND`;
    }
  }

  private getOptionMeta(idx: number): { label: string; desc: string } {
    const list = [
      { label: 'MASTER VOLUME', desc: 'VOLUME OF THE WHOLE GAME: MUSIC, EFFECTS, VOICES.' },
      { label: 'MUSIC', desc: 'BACKGROUND BATTLE SYNTH VOLUME.' },
      { label: 'SOUND EFFECTS', desc: 'IMPACTS, DASHES, BLOCKS, AND CURSED SKILLS.' },
      { label: 'VOICES', desc: 'FIGHT, DOMAIN EXPANSION, AND KO CALLOUT CUES.' },
      { label: 'ROUNDS TO WIN', desc: 'ROUNDS REQUIRED TO WIN A VERSUS OR ARCADE MATCH.' },
      { label: 'ARCADE DIFFICULTY', desc: 'CPU REACTION SPEED, BLOCKING, AND PUNISH ACCURACY.' },
      { label: 'SCREEN SHAKE', desc: 'IMPACT CAMERA SHAKE ON HEAVY HITS AND DOMAINS.' },
      { label: 'DISPLAY', desc: 'PIXEL FIT KEEPS ASPECT; FILL SNAP FILLS VIEWPORT ON INTEGER GRID.' },
    ];
    return list[idx] ?? list[0];
  }

  private adjustOption(idx: number, dir: -1 | 1): void {
    switch (idx) {
      case 0:
        this.options.masterVolume = Math.max(0, Math.min(100, this.options.masterVolume + dir * 10));
        break;
      case 1:
        this.options.musicVolume = Math.max(0, Math.min(100, this.options.musicVolume + dir * 10));
        break;
      case 2:
        this.options.sfxVolume = Math.max(0, Math.min(100, this.options.sfxVolume + dir * 10));
        break;
      case 3:
        this.options.voiceVolume = Math.max(0, Math.min(100, this.options.voiceVolume + dir * 10));
        break;
      case 4: {
        const vals: (1 | 2 | 3)[] = [1, 2, 3];
        const next = vals[(vals.indexOf(this.options.roundsToWin) + (dir > 0 ? 1 : 2)) % 3];
        this.options.roundsToWin = next;
        break;
      }
      case 5: {
        const diffs: Difficulty[] = ['easy', 'normal', 'hard'];
        this.options.difficulty = diffs[(diffs.indexOf(this.options.difficulty) + (dir > 0 ? 1 : 2)) % 3];
        break;
      }
      case 6:
        this.options.screenShake = !this.options.screenShake;
        break;
      case 7:
        this.options.displayMode = this.options.displayMode === 'pixel_fit' ? 'fill_snap' : 'pixel_fit';
        break;
    }
    this.saveOptions();
    this.sound.playUiSelect();
    if (this.modalLayer.querySelector('#options-grid')) {
      this.updateOptionsDOM();
    } else {
      this.renderScreen();
    }
  }

  private handleOptionsKey(code: string, e: KeyboardEvent): void {
    if (code === 'ArrowUp' || code === 'KeyW') {
      e.preventDefault();
      this.optionsIndex = (this.optionsIndex + 7) % 8;
      this.sound.playUiSelect();
      if (this.modalLayer.querySelector('#options-grid')) this.updateOptionsDOM();
      else this.renderScreen();
    } else if (code === 'ArrowDown' || code === 'KeyS') {
      e.preventDefault();
      this.optionsIndex = (this.optionsIndex + 1) % 8;
      this.sound.playUiSelect();
      if (this.modalLayer.querySelector('#options-grid')) this.updateOptionsDOM();
      else this.renderScreen();
    } else if (code === 'ArrowLeft' || code === 'KeyA') {
      e.preventDefault();
      this.adjustOption(this.optionsIndex, -1);
    } else if (code === 'ArrowRight' || code === 'KeyD' || code === 'Enter') {
      e.preventDefault();
      this.adjustOption(this.optionsIndex, 1);
    } else if (code === 'Escape' || code === 'KeyV') {
      this.sound.playUiBack();
      this.screen = this.returnScreenFromOptions;
      this.renderScreen();
    }
  }

  private getVolByIdx(idx: number): number {
    if (idx === 0) return this.options.masterVolume;
    if (idx === 1) return this.options.musicVolume;
    if (idx === 2) return this.options.sfxVolume;
    return this.options.voiceVolume;
  }

  private setVolByIdx(idx: number, pct: number): void {
    if (idx === 0) this.options.masterVolume = pct;
    else if (idx === 1) this.options.musicVolume = pct;
    else if (idx === 2) this.options.sfxVolume = pct;
    else this.options.voiceVolume = pct;
  }

  private updateOptionsDOM(): void {
    this.modalLayer.querySelectorAll<HTMLElement>('[data-opt-idx]').forEach((row) => {
      const idx = Number(row.dataset.optIdx);
      const focused = this.optionsIndex === idx;
      row.classList.toggle('focused', focused);
      const cursor = row.querySelector('.opt-cursor');
      if (cursor) cursor.textContent = focused ? '▶' : '';

      if (idx <= 3) {
        const val = this.getVolByIdx(idx);
        const lit = Math.round(val / 10);
        const valEl = row.querySelector('.opt-val-pill');
        if (valEl) valEl.textContent = `${val}%`;
        row.querySelectorAll<HTMLElement>('.seg-cell').forEach((cell, i) => {
          cell.classList.toggle('on', i < lit);
        });
      }
    });

    const roundsPips = this.modalLayer.querySelectorAll<HTMLElement>('[data-round-pip]');
    roundsPips.forEach((pip) => {
      const n = Number(pip.dataset.roundPip);
      pip.classList.toggle('on', n <= this.options.roundsToWin);
    });
    const roundsVal = this.modalLayer.querySelector('#opt-rounds-val');
    if (roundsVal) {
      roundsVal.textContent = `${this.options.roundsToWin} ROUND${this.options.roundsToWin > 1 ? 'S' : ''}`;
    }

    const diffBadge = this.modalLayer.querySelector('#opt-diff-badge');
    if (diffBadge) {
      diffBadge.textContent =
        this.options.difficulty === 'easy'
          ? 'APPRENTICE'
          : this.options.difficulty === 'normal'
          ? 'GRADE 1'
          : 'SPECIAL GRADE';
      diffBadge.className = `opt-badge diff-${this.options.difficulty}`;
    }

    const shakePill = this.modalLayer.querySelector('#opt-shake-pill');
    if (shakePill) {
      shakePill.classList.toggle('on', this.options.screenShake);
      const txt = shakePill.querySelector('.opt-toggle-label');
      if (txt) txt.textContent = this.options.screenShake ? 'ON' : 'OFF';
    }

    const dispBadge = this.modalLayer.querySelector('#opt-disp-badge');
    if (dispBadge) {
      dispBadge.textContent = this.options.displayMode === 'pixel_fit' ? 'PIXEL FIT' : 'FILL SNAP';
    }

    const descEl = this.modalLayer.querySelector('#opt-desc-strip');
    if (descEl) {
      descEl.textContent = this.getOptionMeta(this.optionsIndex).desc;
    }
  }

  private renderOptionsScreen(): void {
    const renderVol = (idx: number, title: string, val: number) => {
      const lit = Math.round(val / 10);
      const focused = this.optionsIndex === idx;
      return `
        <div class="opt-row ${focused ? 'focused' : ''}" data-opt-idx="${idx}">
          <div class="opt-row-head">
            <span class="opt-title-wrap"><span class="opt-cursor">${focused ? '▶' : ''}</span>${title}</span>
            <div class="opt-vol-controls">
              <button class="opt-step-btn" data-opt-step="-1" data-step-idx="${idx}" type="button" aria-label="Decrease ${title}">−</button>
              <span class="opt-val-pill">${val}%</span>
              <button class="opt-step-btn" data-opt-step="1" data-step-idx="${idx}" type="button" aria-label="Increase ${title}">+</button>
            </div>
          </div>
          <div class="seg-bar" data-seg-idx="${idx}">
            ${Array.from({ length: 10 }, (_, i) => `<div class="seg-cell ${i < lit ? 'on' : ''}" data-seg-step="${i + 1}"></div>`).join('')}
          </div>
        </div>`;
    };

    const diffLabel =
      this.options.difficulty === 'easy'
        ? 'APPRENTICE'
        : this.options.difficulty === 'normal'
        ? 'GRADE 1'
        : 'SPECIAL GRADE';
    const dispLabel = this.options.displayMode === 'pixel_fit' ? 'PIXEL FIT' : 'FILL SNAP';

    this.modalLayer.innerHTML = `
      <div class="arcade-backdrop options-backdrop">
        <div class="options-header">
          <h2 class="two-tone-title" style="font-size:clamp(24px,3.6vw,38px)">OPTIONS</h2>
          <div class="options-sub-pill">AUDIO · GAMEPLAY · DISPLAY</div>
        </div>

        <div class="options-grid" id="options-grid">
          <div class="opt-panel sound">
            <div class="opt-panel-head">
              <span class="opt-panel-icon">♪</span>
              <span>SOUND CHANNELS</span>
            </div>
            ${renderVol(0, 'MASTER VOLUME', this.options.masterVolume)}
            ${renderVol(1, 'MUSIC', this.options.musicVolume)}
            ${renderVol(2, 'SOUND EFFECTS', this.options.sfxVolume)}
            ${renderVol(3, 'VOICES', this.options.voiceVolume)}
          </div>

          <div class="opt-panel game">
            <div class="opt-panel-head">
              <span class="opt-panel-icon">◈</span>
              <span>MATCH &amp; DISPLAY</span>
            </div>

            <div class="opt-row ${this.optionsIndex === 4 ? 'focused' : ''}" data-opt-idx="4">
              <div class="opt-row-head">
                <span class="opt-title-wrap"><span class="opt-cursor">${this.optionsIndex === 4 ? '▶' : ''}</span>ROUNDS TO WIN</span>
                <div class="opt-stepper">
                  <button class="opt-step-btn" data-opt-step="-1" data-step-idx="4" type="button">◀</button>
                  <span class="opt-round-pips">
                    ${[1, 2, 3].map((n) => `<span class="opt-round-orb ${n <= this.options.roundsToWin ? 'on' : ''}" data-round-pip="${n}"></span>`).join('')}
                  </span>
                  <span class="opt-val-pill" id="opt-rounds-val">${this.options.roundsToWin} ROUND${this.options.roundsToWin > 1 ? 'S' : ''}</span>
                  <button class="opt-step-btn" data-opt-step="1" data-step-idx="4" type="button">▶</button>
                </div>
              </div>
            </div>

            <div class="opt-row ${this.optionsIndex === 5 ? 'focused' : ''}" data-opt-idx="5">
              <div class="opt-row-head">
                <span class="opt-title-wrap"><span class="opt-cursor">${this.optionsIndex === 5 ? '▶' : ''}</span>ARCADE DIFFICULTY</span>
                <div class="opt-stepper">
                  <button class="opt-step-btn" data-opt-step="-1" data-step-idx="5" type="button">◀</button>
                  <span class="opt-badge diff-${this.options.difficulty}" id="opt-diff-badge">${diffLabel}</span>
                  <button class="opt-step-btn" data-opt-step="1" data-step-idx="5" type="button">▶</button>
                </div>
              </div>
            </div>

            <div class="opt-row ${this.optionsIndex === 6 ? 'focused' : ''}" data-opt-idx="6">
              <div class="opt-row-head">
                <span class="opt-title-wrap"><span class="opt-cursor">${this.optionsIndex === 6 ? '▶' : ''}</span>SCREEN SHAKE</span>
                <button class="opt-toggle-pill ${this.options.screenShake ? 'on' : ''}" id="opt-shake-pill" type="button">
                  <span class="opt-toggle-knob"></span>
                  <span class="opt-toggle-label">${this.options.screenShake ? 'ON' : 'OFF'}</span>
                </button>
              </div>
            </div>

            <div class="opt-row ${this.optionsIndex === 7 ? 'focused' : ''}" data-opt-idx="7">
              <div class="opt-row-head">
                <span class="opt-title-wrap"><span class="opt-cursor">${this.optionsIndex === 7 ? '▶' : ''}</span>DISPLAY MODE</span>
                <div class="opt-stepper">
                  <button class="opt-step-btn" data-opt-step="-1" data-step-idx="7" type="button">◀</button>
                  <span class="opt-badge disp" id="opt-disp-badge">${dispLabel}</span>
                  <button class="opt-step-btn" data-opt-step="1" data-step-idx="7" type="button">▶</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="options-actions-bar">
          <button class="pixel-btn" id="btn-opt-defaults" type="button">↺ RESET DEFAULTS</button>
          <button class="pixel-btn primary" id="btn-opt-back" type="button">BACK TO MENU</button>
        </div>

        <div class="desc-strip options-desc" id="opt-desc-strip">${this.getOptionMeta(this.optionsIndex).desc}</div>
        <div class="footer-legend">WS / ↑↓ : CHOOSE · AD / ←→ : ADJUST · CLICK BARS OR ARROWS · ESC : BACK</div>
      </div>
    `;

    this.modalLayer.querySelectorAll<HTMLElement>('[data-opt-idx]').forEach((row) => {
      const idx = Number(row.dataset.optIdx);
      row.addEventListener('mouseenter', () => {
        if (this.optionsIndex !== idx) {
          this.optionsIndex = idx;
          this.updateOptionsDOM();
        }
      });
      row.addEventListener('click', (ev) => {
        const target = ev.target as HTMLElement;
        if (target.closest('[data-opt-step]') || target.closest('#opt-shake-pill')) return;
        this.optionsIndex = idx;
        if (idx <= 3) {
          const segCell = target.closest<HTMLElement>('[data-seg-step]');
          if (segCell) {
            const pct = Math.max(0, Math.min(100, Number(segCell.dataset.segStep) * 10));
            this.setVolByIdx(idx, pct);
            this.saveOptions();
            this.sound.playUiSelect();
            this.updateOptionsDOM();
            return;
          }
          const bar = row.querySelector('.seg-bar');
          if (bar) {
            const rect = bar.getBoundingClientRect();
            const ratio = (ev.clientX - rect.left) / rect.width;
            const pct = Math.max(0, Math.min(100, Math.round(ratio * 10) * 10));
            this.setVolByIdx(idx, pct);
            this.saveOptions();
            this.sound.playUiSelect();
            this.updateOptionsDOM();
          }
        } else {
          this.adjustOption(idx, 1);
        }
      });
    });

    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-opt-step]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const idx = Number(btn.dataset.stepIdx);
        const dir = Number(btn.dataset.optStep) as -1 | 1;
        this.optionsIndex = idx;
        this.adjustOption(idx, dir);
      });
    });

    this.modalLayer.querySelector('#opt-shake-pill')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.optionsIndex = 6;
      this.adjustOption(6, 1);
    });

    this.modalLayer.querySelector('#btn-opt-defaults')!.addEventListener('click', () => {
      this.options = { ...DEFAULT_OPTIONS };
      this.saveOptions();
      this.sound.playUiConfirm();
      this.updateOptionsDOM();
    });

    this.modalLayer.querySelector('#btn-opt-back')!.addEventListener('click', () => {
      this.sound.playUiBack();
      this.screen = this.returnScreenFromOptions;
      this.renderScreen();
    });
  }

  private renderResultModal(snap: MatchSnapshot): void {
    if (this.screen === 'result') return;
    this.screen = 'result';
    this.calloutEl.style.display = 'none';

    const p1 = snap.fighters[0];
    const p2 = snap.fighters[1];
    const isArcadeWin =
      this.activeMode === 'arcade' && snap.winnerSlot === 0 && this.arcadeStageIdx < this.arcadeLadder.length - 1;
    const isArcadeChampion =
      this.activeMode === 'arcade' && snap.winnerSlot === 0 && this.arcadeStageIdx === this.arcadeLadder.length - 1;

    const title = isArcadeChampion
      ? 'ARCADE CHAMPION!'
      : snap.winnerSlot === 0
      ? this.activeMode === 'local_versus'
        ? 'PLAYER 1 WINS!'
        : 'VICTORY!'
      : snap.winnerSlot === 1
      ? this.activeMode === 'local_versus'
        ? 'PLAYER 2 WINS!'
        : 'DEFEAT'
      : 'TIME OVER — DRAW';

    this.modalLayer.innerHTML = `
      <div class="modal-backdrop">
        <div class="result-card">
          <h2 class="two-tone-title" style="font-size:28px">${title}</h2>
          <div class="stats-grid">
            <div>
              <strong>P1: ${resolveCharacterSpec(p1.characterId).name}</strong><br/>
              Rounds: ${snap.roundWins[0]}<br/>
              Damage: ${p1.damageDealt}<br/>
              Max Combo: ${p1.maxComboAchieved}<br/>
              Domains: ${p1.domainsCast}
            </div>
            <div>
              <strong>${this.activeMode === 'local_versus' ? 'P2' : 'CPU'}: ${resolveCharacterSpec(p2.characterId).name}</strong><br/>
              Rounds: ${snap.roundWins[1]}<br/>
              Damage: ${p2.damageDealt}<br/>
              Max Combo: ${p2.maxComboAchieved}<br/>
              Domains: ${p2.domainsCast}
            </div>
          </div>
          <div class="result-actions">
            ${
              isArcadeWin
                ? '<button class="pixel-btn primary" id="btn-arcade-next" type="button">NEXT OPPONENT ▶</button>'
                : '<button class="pixel-btn primary" id="btn-rematch" type="button">REMATCH (R)</button>'
            }
            <button class="pixel-btn" id="btn-char-select" type="button">FIGHTERS (C)</button>
            <button class="pixel-btn" id="btn-main-menu" type="button">MENU</button>
          </div>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#btn-arcade-next')?.addEventListener('click', () => {
      this.arcadeStageIdx += 1;
      this.selectedP2 = this.arcadeLadder[this.arcadeStageIdx];
      this.stageIndex = (this.stageIndex + 1) % STAGE_LIST.length;
      this.sound.playUiConfirm();
      this.enterVsScreen();
    });

    this.modalLayer.querySelector('#btn-rematch')?.addEventListener('click', () => this.triggerRematch());
    this.modalLayer.querySelector('#btn-char-select')!.addEventListener('click', () => {
      this.sound.playUiSelect();
      this.screen = 'fighter_select';
      this.pickingSlot = 0;
      this.callbacks.onBackToMenu();
      this.renderScreen();
    });
    this.modalLayer.querySelector('#btn-main-menu')!.addEventListener('click', () => {
      this.returnToMainMenu();
    });
  }

  private triggerRematch(): void {
    this.sound.playUiConfirm();
    this.screen = 'battle';
    this.hpTrails = [100, 100];
    this.modalLayer.innerHTML = '';
    this.callbacks.onRematch();
  }

  private returnToMainMenu(): void {
    this.sound.playUiBack();
    this.screen = 'main_menu';
    this.callbacks.onBackToMenu();
    this.renderScreen();
  }

  public updateFromSnapshot(snap: MatchSnapshot): void {
    if (this.screen !== 'battle' && this.screen !== 'pause' && this.screen !== 'move_list') return;

    const p1 = snap.fighters[0];
    const p2 = snap.fighters[1];

    const p1HpPct = Math.max(0, (p1.hp / p1.maxHp) * 100);
    const p2HpPct = Math.max(0, (p2.hp / p2.maxHp) * 100);
    this.hpTrails[0] = Math.max(p1HpPct, this.hpTrails[0] - 0.65);
    this.hpTrails[1] = Math.max(p2HpPct, this.hpTrails[1] - 0.65);

    this.p1HpFill.style.width = `${p1HpPct.toFixed(1)}%`;
    this.p1HpTrail.style.width = `${this.hpTrails[0].toFixed(1)}%`;
    this.p2HpFill.style.width = `${p2HpPct.toFixed(1)}%`;
    this.p2HpTrail.style.width = `${this.hpTrails[1].toFixed(1)}%`;

    const p1CePct = ((p1.ce / p1.maxCe) * 100).toFixed(1);
    const p2CePct = ((p2.ce / p2.maxCe) * 100).toFixed(1);
    this.p1CeFill.style.width = `${p1CePct}%`;
    this.p2CeFill.style.width = `${p2CePct}%`;
    this.p1BotCeFill.style.width = `${p1CePct}%`;
    this.p2BotCeFill.style.width = `${p2CePct}%`;

    const p1UltPct = Math.round((p1.ult / p1.maxUlt) * 100);
    const p2UltPct = Math.round((p2.ult / p2.maxUlt) * 100);
    this.p1UltFill.style.width = `${p1UltPct}%`;
    this.p2UltFill.style.width = `${p2UltPct}%`;
    this.p1UltFill.classList.toggle('ready', p1UltPct >= 100);
    this.p2UltFill.classList.toggle('ready', p2UltPct >= 100);
    this.p1UltNum.textContent = p1UltPct >= 100 ? 'MAX' : `${p1UltPct}%`;
    this.p2UltNum.textContent = p2UltPct >= 100 ? 'MAX' : `${p2UltPct}%`;
    this.p1UltNum.classList.toggle('ready', p1UltPct >= 100);
    this.p2UltNum.classList.toggle('ready', p2UltPct >= 100);

    // Round pips
    const renderPips = (won: number, total: number) =>
      Array.from({ length: total }, (_, i) => `<div class="round-pip ${i < won ? 'won' : ''}"></div>`).join('');
    this.p1PipsEl.innerHTML = snap.mode === 'training' ? '' : renderPips(snap.roundWins[0], snap.roundsToWin);
    this.p2PipsEl.innerHTML = snap.mode === 'training' ? '' : renderPips(snap.roundWins[1], snap.roundsToWin);

    this.timerEl.textContent = snap.mode === 'training' ? '∞' : String(Math.ceil(snap.timer)).padStart(2, '0');
    this.roundPillEl.textContent = snap.mode === 'training' ? 'TRAINING' : `ROUND ${snap.roundNumber}`;

    if (p1.comboCount >= 2) {
      this.p1ComboEl.style.display = 'flex';
      this.p1ComboEl.innerHTML = `<span class="combo-num">${p1.comboCount}</span><span class="combo-label">HIT COMBO</span>`;
    } else {
      this.p1ComboEl.style.display = 'none';
    }
    if (p2.comboCount >= 2) {
      this.p2ComboEl.style.display = 'flex';
      this.p2ComboEl.innerHTML = `<span class="combo-num">${p2.comboCount}</span><span class="combo-label">HIT COMBO</span>`;
    } else {
      this.p2ComboEl.style.display = 'none';
    }

    if (snap.phase === 'intro') {
      this.calloutEl.style.display = 'block';
      this.calloutEl.innerHTML = `<div class="callout-banner">${
        snap.introTimer > 0.3 ? `ROUND ${snap.roundNumber}` : 'FIGHT!'
      }</div>`;
    } else if (snap.phase === 'domain_flash' && snap.domain) {
      this.calloutEl.style.display = 'block';
      this.calloutEl.innerHTML = `<div class="callout-banner">${snap.domain.name}</div>`;
    } else if (snap.phase === 'ko_slowmo') {
      this.calloutEl.style.display = 'block';
      this.calloutEl.innerHTML = `<div class="callout-banner">K.O.!</div>`;
    } else if (snap.phase === 'round_over') {
      this.calloutEl.style.display = 'block';
      const rw = snap.roundWinnerSlot === 0 ? 'P1 TAKES ROUND!' : snap.roundWinnerSlot === 1 ? 'P2 TAKES ROUND!' : 'DRAW ROUND!';
      this.calloutEl.innerHTML = `<div class="callout-banner">${rw}</div>`;
    } else {
      this.calloutEl.style.display = 'none';
    }

    if (snap.phase === 'finished') {
      this.renderResultModal(snap);
    }
  }

  public destroy(): void {
    this.titleFx?.destroy();
    this.titleFx = null;
    this.menuFx?.destroy();
    this.menuFx = null;
    this.selectFx?.destroy();
    this.selectFx = null;
    window.removeEventListener('keydown', this.onGlobalKey);
    window.removeEventListener('resize', this.onResize);
  }
}
