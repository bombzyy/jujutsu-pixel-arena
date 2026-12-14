import {
  createParticles,
  createRenderer,
  setFrame,
  Z,
} from '../../pixelcore/pixelcore.js';
import { CHARACTERS, CORE_FEATURED_IDS } from '../characters/registry';
import { STAGES } from '../stages/registry';
import { SoundEngine } from '../audio/SoundEngine';
import { InputManager } from '../input/InputManager';
import { OnlineClient } from '../net/OnlineClient';
import { AIController, TrainingDummyBehavior } from '../sim/AIController';
import { CombatSimulation } from '../sim/CombatSimulation';
import {
  CharacterId,
  DisplayMode,
  FighterState,
  InputSnapshot,
  MatchConfig,
  MatchSnapshot,
  StageId,
} from '../types';
import { drawCombatModelsAndLights } from './AttackModels';
import {
  ARENA_GROUND_Y,
  ARENA_VIEW_H,
  ARENA_VIEW_W,
  ARENA_WORLD_W,
  BakedStageBundle,
  buildBakedStage,
  computeDynamicLightEnv,
} from './PixelStages';
import { drawCombatVfx2D, drawSorcererRig2D, renderStage2D } from './SoftwarePixelFallback';
import { ensurePixelcorePalette } from './SorcererPalettes';
import {
  createSorcererRig,
  drawSorcererRig,
  SorcererRigInstance,
  updateSorcererRig,
} from './SorcererRig';
import {
  FighterSpriteRenderer,
  hasCharacterSpriteSheet,
  selectFighterFrame,
  SPRITE_LAYER_SCALE,
  SpriteAfterimage,
} from '../sprites/FighterSpriteRenderer';
import { StageBackdropRenderer } from './StageBackdropRenderer';

export type { MatchConfig };

export interface ArenaCallbacks {
  onSnapshot: (snap: MatchSnapshot) => void;
}

interface AfterimagePose {
  color: number;
  life: number;
  maxLife: number;
  headX: number;
  headY: number;
  hipX: number;
  hipY: number;
  handLX: number;
  handLY: number;
  handRX: number;
  handRY: number;
  footLX: number;
  footLY: number;
  footRX: number;
  footRY: number;
}

export class PixelcoreArena {
  private container: HTMLElement;
  private stageWrap: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private spriteCanvas: HTMLCanvasElement;
  private spriteCtx: CanvasRenderingContext2D;
  private spriteRenderer: FighterSpriteRenderer;
  private stageBackdrop = new StageBackdropRenderer();
  private r: any = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private palette: string;

  private sim: CombatSimulation;
  private ai = new AIController('normal');
  private inputMgr: InputManager;
  private sfx: SoundEngine;
  private callbacks?: ArenaCallbacks;
  private onlineClient: OnlineClient | null = null;
  private onlineFrame = 0;
  private remoteOnlineInput: InputSnapshot | null = null;

  private config: MatchConfig = {
    mode: 'versus_cpu',
    p1Char: CORE_FEATURED_IDS[0],
    p2Char: CORE_FEATURED_IDS[1],
    stageId: 'shrine',
    difficulty: 'normal',
    roundsToWin: 2,
  };

  private paused = false;
  private activeMatch = false;
  private screenShakeEnabled = true;
  private displayMode: DisplayMode = 'fill_snap';

  private stageCache = new Map<StageId, BakedStageBundle>();
  private currentStageId: StageId = 'shrine';
  private rigs: [SorcererRigInstance, SorcererRigInstance];
  private rigChars: [CharacterId, CharacterId] = [CORE_FEATURED_IDS[0], CORE_FEATURED_IDS[1]];

  private ps: any;
  private ptDust: number;
  private ptSpark: number;
  private ptHeavy: number;
  private ptBlock: number;
  private ptDomain: number;

  private afterimages: AfterimagePose[] = [];
  private spriteAfterimages: SpriteAfterimage[] = [];
  private camX = Math.round((ARENA_WORLD_W - ARENA_VIEW_W) * 0.5);
  private camY = 30;
  private simTime = 0;
  private rafId = 0;
  private lastFrameMs = 0;
  private zoomActive = false;

  private onResizeBound = () => this.applyCanvasDisplayMode();

  constructor(
    container: HTMLElement,
    inputMgr: InputManager,
    sfx: SoundEngine,
    callbacks?: ArenaCallbacks
  ) {
    this.container = container;
    this.inputMgr = inputMgr;
    this.sfx = sfx;
    this.callbacks = callbacks;

    this.palette = ensurePixelcorePalette();
    setFrame(ARENA_VIEW_W, ARENA_VIEW_H);

    this.stageWrap = document.createElement('div');
    this.stageWrap.className = 'arena-stage-wrap';
    this.container.appendChild(this.stageWrap);

    this.canvas = document.createElement('canvas');
    this.canvas.width = ARENA_VIEW_W;
    this.canvas.height = ARENA_VIEW_H;
    this.stageWrap.appendChild(this.canvas);

    this.spriteCanvas = document.createElement('canvas');
    this.spriteCanvas.width = ARENA_VIEW_W * SPRITE_LAYER_SCALE;
    this.spriteCanvas.height = ARENA_VIEW_H * SPRITE_LAYER_SCALE;
    this.spriteCanvas.className = 'arena-sprite-layer';
    this.stageWrap.appendChild(this.spriteCanvas);
    this.spriteCtx = this.spriteCanvas.getContext('2d')!;
    this.spriteRenderer = new FighterSpriteRenderer();

    this.applyCanvasDisplayMode();
    window.addEventListener('resize', this.onResizeBound);

    try {
      this.r = createRenderer(this.canvas, {
        width: ARENA_VIEW_W,
        height: ARENA_VIEW_H,
        quality: 'low',
        nopasses: 'gi,shafts',
      });
      this.r.preloadPalette(this.palette);
      this.r.onContextRestored = () => {
        this.stageCache.clear();
        this.applyStage(this.config.stageId);
      };
    } catch {
      // Fresh canvas for 2D fallback when WebGL2 is unavailable
      this.r = null;
      this.canvas.remove();
      this.canvas = document.createElement('canvas');
      this.canvas.width = ARENA_VIEW_W;
      this.canvas.height = ARENA_VIEW_H;
      this.stageWrap.insertBefore(this.canvas, this.spriteCanvas);
      this.applyCanvasDisplayMode();
      this.ctx2d = this.canvas.getContext('2d');
    }

    this.sim = new CombatSimulation(this.config.p1Char, this.config.p2Char, this.config.stageId, {
      mode: this.config.mode,
      roundsToWin: this.config.roundsToWin,
    });

    this.rigs = [
      createSorcererRig(this.config.p1Char, 46, { z: Z.HERO }),
      createSorcererRig(this.config.p2Char, 46, { z: Z.HERO + 1 }),
    ];

    this.ps = createParticles({ capacity: 1024, seed: 77 });
    this.ptDust = this.ps.define({
      burst: 6,
      angle: -90,
      spread: 150,
      speed: [18, 52],
      life: [0.22, 0.42],
      gravity: 90,
      drag: 4,
      size: [3, 1.5],
      colors: [0xdcd6ec, 0x867c9c],
      alpha: [0.85, 0],
      blend: 'alpha',
    });
    this.ptSpark = this.ps.define({
      burst: 8,
      angle: 0,
      spread: 360,
      speed: [55, 130],
      life: [0.14, 0.28],
      drag: 5,
      size: [3, 1],
      colors: [0xfff6dd, 0xffaa33],
      alpha: [1, 0.15],
      emissive: [1, 0.4],
      blend: 'add',
    });
    this.ptHeavy = this.ps.define({
      burst: 16,
      angle: 0,
      spread: 360,
      speed: [75, 190],
      life: [0.18, 0.36],
      drag: 4,
      size: [4, 1.5],
      colors: [0xff3b6b, 0xffd44d, 0x160a22],
      alpha: [1, 0.2],
      emissive: [1, 0.5],
      blend: 'add',
    });
    this.ptBlock = this.ps.define({
      burst: 9,
      angle: 0,
      spread: 360,
      speed: [45, 110],
      life: [0.14, 0.26],
      drag: 6,
      size: [3, 1],
      colors: [0xffffff, 0x2ce6ff],
      alpha: [1, 0],
      emissive: [1, 0.6],
      blend: 'add',
    });
    this.ptDomain = this.ps.define({
      burst: 2,
      angle: -90,
      spread: 32,
      speed: [26, 68],
      life: [0.55, 1.1],
      gravity: -16,
      drag: 1.5,
      size: [3, 1],
      colors: [0xffffff, 0xff6b8b],
      alpha: [0, 0.85, 0],
      emissive: [1, 0.5],
      blend: 'add',
    });

    this.applyStage(this.config.stageId);
    this.warmupIdleRigs();
    this.renderFrame(0.016);
    this.callbacks?.onSnapshot(this.sim.getSnapshot());
    this.startLoop();
  }

  public setDisplayMode(mode: DisplayMode): void {
    this.displayMode = mode;
    this.applyCanvasDisplayMode();
  }

  public setScreenShake(enabled: boolean): void {
    this.screenShakeEnabled = enabled;
  }

  public setTrainingDummyBehavior(behavior: TrainingDummyBehavior): void {
    this.ai.setTrainingBehavior(behavior);
  }

  public refillTrainingMeters(): void {
    this.sim.refillTrainingMeters();
  }

  public previewStageAndFighters(stageId: StageId, p1Char?: CharacterId, p2Char?: CharacterId): void {
    this.config.stageId = stageId;
    if (p1Char) this.config.p1Char = p1Char;
    if (p2Char) this.config.p2Char = p2Char;
    this.applyStage(stageId);
    this.ensureFighterRigs(this.config.p1Char, this.config.p2Char);
    if (!this.activeMatch) {
      this.sim.reset(this.config.p1Char, this.config.p2Char, stageId, {
        mode: this.config.mode,
        roundsToWin: this.config.roundsToWin,
      });
      this.afterimages = [];
      this.spriteAfterimages = [];
      this.warmupIdleRigs();
    }
  }

  public setOnlineClient(client: OnlineClient | null): void {
    this.onlineClient = client;
  }

  public pushRemoteInput(snap: InputSnapshot): void {
    this.remoteOnlineInput = { ...snap };
  }

  public startMatch(cfg: MatchConfig): void {
    this.config = { ...cfg };
    this.ai.setDifficulty(cfg.difficulty);
    this.paused = false;
    this.activeMatch = true;
    this.onlineFrame = 0;
    this.remoteOnlineInput = null;

    this.sim.reset(cfg.p1Char, cfg.p2Char, cfg.stageId, {
      mode: cfg.mode,
      roundsToWin: cfg.roundsToWin,
      seed: cfg.onlineSeed,
    });
    this.applyStage(cfg.stageId);
    this.ensureFighterRigs(cfg.p1Char, cfg.p2Char);
    this.afterimages = [];
    this.spriteAfterimages = [];
    this.ps.clear?.();
    this.warmupIdleRigs();
    this.camX = Math.round((ARENA_WORLD_W - ARENA_VIEW_W) * 0.5);
    this.camY = 30;

    this.inputMgr.setEnabled(true);
    this.sfx.startBattleMusic();
    this.callbacks?.onSnapshot(this.sim.getSnapshot());
  }

  public stopMatchToMenu(): void {
    this.activeMatch = false;
    this.paused = false;
    this.inputMgr.setEnabled(false);
    this.sfx.stopBattleMusic();
    if (this.zoomActive && this.r) {
      this.r.setZoom(1);
      this.zoomActive = false;
    }
    if (this.r) this.r.setScreenShake(0, 0);
    this.sim.reset(this.config.p1Char, this.config.p2Char, this.config.stageId, {
      mode: this.config.mode,
      roundsToWin: this.config.roundsToWin,
    });
    this.afterimages = [];
    this.spriteAfterimages = [];
    this.warmupIdleRigs();
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    this.inputMgr.setEnabled(this.activeMatch && !p);
  }

  public getSnapshot(): MatchSnapshot {
    return this.sim.getSnapshot();
  }

  public resetForTest(): void {
    this.startMatch(this.config);
  }

  public setSeed(seed: number): void {
    this.sim.setSeed(seed);
  }

  public stepDeterministic(ms: number): MatchSnapshot {
    const dt = Math.max(0.001, ms / 1000);
    const stepSize = 1 / 60;
    let remaining = dt;
    while (remaining > 0.0001) {
      const slice = Math.min(stepSize, remaining);
      const inputs = this.sampleTurnInputs(slice);
      this.sim.step(slice, inputs);
      remaining -= slice;
    }
    const snap = this.sim.getSnapshot();
    this.syncEventsAndParticles(snap, dt);
    this.renderFrame(dt);
    this.callbacks?.onSnapshot(snap);
    return snap;
  }

  public destroy(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResizeBound);
    if (this.r) this.r.dispose();
    this.stageWrap.remove();
  }

  private applyCanvasDisplayMode(): void {
    const cw = Math.max(320, this.container.clientWidth || window.innerWidth);
    const ch = Math.max(180, this.container.clientHeight || window.innerHeight);

    if (this.displayMode === 'pixel_fit') {
      const intScale = Math.max(1, Math.floor(Math.min(cw / ARENA_VIEW_W, ch / ARENA_VIEW_H)));
      const w = ARENA_VIEW_W * intScale;
      const h = ARENA_VIEW_H * intScale;
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
      this.canvas.style.objectFit = 'contain';
    } else {
      // Fit the 16:9 arena inside the frame without distorting the pixel grid.
      const scale = Math.min(cw / ARENA_VIEW_W, ch / ARENA_VIEW_H);
      this.canvas.style.width = `${Math.max(1, Math.floor(ARENA_VIEW_W * scale))}px`;
      this.canvas.style.height = `${Math.max(1, Math.floor(ARENA_VIEW_H * scale))}px`;
      this.canvas.style.objectFit = 'contain';
    }
  }

  private getOrBuildStage(stageId: StageId): BakedStageBundle {
    let bundle = this.stageCache.get(stageId);
    if (!bundle) {
      bundle = buildBakedStage(stageId, this.palette);
      this.stageCache.set(stageId, bundle);
    }
    return bundle;
  }

  private applyStage(stageId: StageId): void {
    this.currentStageId = stageId;
    const bundle = this.getOrBuildStage(stageId);
    if (this.r) {
      this.r.setLayers(bundle.layers);
      this.r.setEnvironment(bundle.baseEnv);
    }
  }

  private ensureFighterRigs(p1Char: CharacterId, p2Char: CharacterId): void {
    if (this.rigChars[0] !== p1Char) {
      this.rigs[0] = createSorcererRig(p1Char, 46, { z: Z.HERO });
      this.rigChars[0] = p1Char;
    }
    if (this.rigChars[1] !== p2Char) {
      this.rigs[1] = createSorcererRig(p2Char, 46, { z: Z.HERO + 1 });
      this.rigChars[1] = p2Char;
    }
  }

  private warmupIdleRigs(): void {
    const snap = this.sim.getSnapshot();
    for (let s = 0; s < 8; s++) {
      updateSorcererRig(this.rigs[0], snap.fighters[0], s * 0.02, 0.02);
      updateSorcererRig(this.rigs[1], snap.fighters[1], s * 0.02, 0.02);
    }
  }

  private startLoop(): void {
    this.lastFrameMs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - this.lastFrameMs) / 1000, 0.05);
      this.lastFrameMs = now;

      if (this.activeMatch && !this.paused) {
        const inputs = this.sampleTurnInputs(dt);
        const snap = this.sim.step(dt, inputs);
        this.sfx.handleSimEvents(snap.events);
        if (snap.phase === 'finished') {
          this.sfx.stopBattleMusic();
        }
        this.syncEventsAndParticles(snap, dt);
        this.renderFrame(dt);
        this.callbacks?.onSnapshot(snap);
      } else {
        this.renderFrame(dt);
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private sampleTurnInputs(dt: number): [InputSnapshot, InputSnapshot] {
    if (this.config.mode === 'online') {
      const localIn = this.inputMgr.consumeSnapshot();
      const frame = this.onlineFrame++;
      this.onlineClient?.sendInput(frame, localIn);
      const remoteIn: InputSnapshot = this.remoteOnlineInput
        ? { ...this.remoteOnlineInput }
        : {
            left: false,
            right: false,
            up: false,
            down: false,
            jumpPressed: false,
            dashPressed: false,
            lightPressed: false,
            skill1Pressed: false,
            skill2Pressed: false,
            ultPressed: false,
          };
      if (this.remoteOnlineInput) {
        this.remoteOnlineInput.jumpPressed = false;
        this.remoteOnlineInput.dashPressed = false;
        this.remoteOnlineInput.lightPressed = false;
        this.remoteOnlineInput.skill1Pressed = false;
        this.remoteOnlineInput.skill2Pressed = false;
        this.remoteOnlineInput.ultPressed = false;
      }
      return this.config.onlineSlot === 1 ? [remoteIn, localIn] : [localIn, remoteIn];
    }
    if (this.config.mode === 'local_versus') {
      return this.inputMgr.consumeLocalPair();
    }
    const p1In = this.inputMgr.consumeSnapshot();
    const p2In = this.ai.sample(this.sim.getSnapshot(), 1, dt);
    return [p1In, p2In];
  }

  private captureAfterimage(
    rig: SorcererRigInstance,
    f: FighterState,
    snap: MatchSnapshot,
    colorHex: string
  ): void {
    if (hasCharacterSpriteSheet(f.characterId)) {
      this.spriteAfterimages.push({
        characterId: f.characterId,
        frameId: selectFighterFrame(f.characterId, f, snap, this.simTime),
        x: f.x,
        y: f.y,
        facing: f.facing,
        life: 0.17,
        maxLife: 0.17,
      });
      return;
    }

    const J = rig.R.J;
    const xformX = (u: number) => Math.round(f.x + u * f.facing);
    const xformY = (v: number) => Math.round(f.y - v);
    const color = parseInt(colorHex.replace('#', ''), 16);

    this.afterimages.push({
      color,
      life: 0.17,
      maxLife: 0.17,
      headX: xformX(J.headU),
      headY: xformY(J.headV),
      hipX: xformX(J.hipU),
      hipY: xformY(J.hipV),
      handLX: xformX(J.handU[0]),
      handLY: xformY(J.handV[0]),
      handRX: xformX(J.handU[1]),
      handRY: xformY(J.handV[1]),
      footLX: xformX(J.footU[0]),
      footLY: xformY(J.footV[0]),
      footRX: xformX(J.footU[1]),
      footRY: xformY(J.footV[1]),
    });
  }

  private syncEventsAndParticles(snap: MatchSnapshot, dt: number): void {
    this.stageBackdrop.ingestEvents(snap);
    for (const ev of snap.events) {
      if (ev.type === 'afterimage') {
        const f = snap.fighters[ev.slot];
        this.captureAfterimage(this.rigs[ev.slot], f, snap, ev.color);
      } else if (ev.type === 'hit') {
        this.ps.burst(this.ptSpark, ev.x, ev.y, 9);
      } else if (ev.type === 'heavy_hit' || ev.type === 'counter' || ev.type === 'deflect') {
        this.ps.burst(this.ptHeavy, ev.x, ev.y, 16);
      } else if (ev.type === 'block') {
        this.ps.burst(this.ptBlock, ev.x, ev.y, 9);
      } else if (ev.type === 'dash' || ev.type === 'jump') {
        this.ps.burst(this.ptDust, ev.x, ev.y - 2, 6);
      } else if (ev.type === 'domain_start') {
        this.ps.burst(this.ptHeavy, ev.x, ev.y - 22, 20);
      }
    }

    if (snap.domain && Math.random() < 0.42) {
      const stage = STAGES[snap.stageId];
      this.ps.burst(
        this.ptDomain,
        this.camX + Math.random() * ARENA_VIEW_W,
        stage.groundY - 4,
        1
      );
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) {
        this.afterimages.splice(i, 1);
      }
    }
    for (let i = this.spriteAfterimages.length - 1; i >= 0; i--) {
      this.spriteAfterimages[i].life -= dt;
      if (this.spriteAfterimages[i].life <= 0) {
        this.spriteAfterimages.splice(i, 1);
      }
    }

    this.ps.update(dt, null, null);
  }

  private renderFrame(dt: number): void {
    const snap = this.sim.getSnapshot();
    const frozen = snap.hitStopTimer > 0 && this.activeMatch;
    if (!frozen && !this.paused) {
      this.simTime += dt;
    }

    const bundle = this.getOrBuildStage(this.currentStageId);

    // Camera follows midpoint of both fighters cleanly within [0, worldWidth - viewWidth]
    const f0 = snap.fighters[0];
    const f1 = snap.fighters[1];
    const midX = (f0.x + f1.x) * 0.5;
    const midY = Math.min(f0.y, f1.y);
    const targetCamX = Math.max(0, Math.min(ARENA_WORLD_W - ARENA_VIEW_W, midX - ARENA_VIEW_W * 0.5));
    const maxCamY = Math.max(0, 270 - ARENA_VIEW_H);
    const targetCamY = Math.max(0, Math.min(maxCamY, midY - ARENA_VIEW_H * 0.78));
    const lerp = Math.min(1, dt * 8.5);
    this.camX += (targetCamX - this.camX) * lerp;
    this.camY += (targetCamY - this.camY) * lerp;

    // Update fighter IK rigs (even during pause/menu attract we gently animate idle breathing)
    const rigDt = frozen || this.paused ? 0 : Math.max(0.001, dt);
    this.stageBackdrop.update(rigDt, this.currentStageId);
    if (!hasCharacterSpriteSheet(f0.characterId)) {
      updateSorcererRig(this.rigs[0], f0, this.simTime, rigDt);
    }
    if (!hasCharacterSpriteSheet(f1.characterId)) {
      updateSorcererRig(this.rigs[1], f1, this.simTime, rigDt);
    }

    const shake =
      this.screenShakeEnabled && snap.shakeIntensity > 0.2
        ? Math.round(snap.shakeIntensity)
        : 0;
    const sx = shake ? Math.round((Math.random() - 0.5) * 2 * shake) : 0;
    const sy = shake ? Math.round((Math.random() - 0.5) * 2 * shake) : 0;

    if (!this.r) {
      if (!this.ctx2d) return;
      const g = this.ctx2d;
      const cx = Math.round(this.camX) + sx;
      const cy = Math.round(this.camY) + sy;
      renderStage2D(g, bundle, cx, cy, ARENA_VIEW_W, ARENA_VIEW_H, snap.domain);
      if (!hasCharacterSpriteSheet(f0.characterId)) drawSorcererRig2D(g, this.rigs[0], f0, cx, cy);
      if (!hasCharacterSpriteSheet(f1.characterId)) drawSorcererRig2D(g, this.rigs[1], f1, cx, cy);
      drawCombatVfx2D(g, snap, this.simTime, cx, cy);
      this.spriteCanvas.style.left = '0';
      this.spriteCanvas.style.top = '0';
      this.spriteCanvas.style.width = '100%';
      this.spriteCanvas.style.height = '100%';
      const xf2d = { camX: cx, camY: cy, zoomX: 0, zoomY: 0, zoomK: 1, shakeX: 0, shakeY: 0 };
      this.stageBackdrop.render(
        this.spriteCtx,
        this.spriteCanvas.width,
        this.spriteCanvas.height,
        snap,
        this.simTime,
        xf2d
      );
      this.spriteRenderer.render(
        this.spriteCtx,
        this.spriteCanvas.width,
        this.spriteCanvas.height,
        snap,
        this.simTime,
        xf2d,
        this.spriteAfterimages,
        true
      );
      return;
    }

    const dynEnv = computeDynamicLightEnv(bundle, snap.domain);
    this.r.setEnvironment(dynEnv);

    // Brief dramatic zoom punch-in on initial Domain Expansion flash
    let zoomK = 1;
    let zoomX = 0;
    let zoomY = 0;
    if (snap.domain && snap.domain.flashTimer > 0.22) {
      const caster = snap.fighters[snap.domain.casterSlot];
      const cx = Math.round(caster.x - this.camX);
      const cy = Math.round(caster.y - 24 - this.camY);
      const zw = ARENA_VIEW_W / 2;
      const zh = ARENA_VIEW_H / 2;
      zoomK = 2;
      zoomX = Math.min(Math.floor(ARENA_VIEW_W - zw), Math.max(0, Math.round(cx - zw / 2)));
      zoomY = Math.min(Math.floor(ARENA_VIEW_H - zh), Math.max(0, Math.round(cy - zh / 2)));
      this.r.setZoom(2, cx, cy);
      this.zoomActive = true;
    } else if (this.zoomActive) {
      this.r.setZoom(1);
      this.zoomActive = false;
    }

    // Screen shake via pixelcore present engine (snapped to device pixels cleanly)
    this.r.setScreenShake(sx, sy);

    this.r.begin({ x: this.camX, y: this.camY }, this.simTime);

    // Stage baked lamps
    for (const lamp of bundle.lamps) {
      this.r.addLight(lamp);
    }

    // Ground contact shadows + dash afterimage ghosts
    this.drawShadowsAndAfterimages(snap);

    // Articulated pixelcore sorcerer rigs (skipped for sprite-sheet fighters)
    if (!hasCharacterSpriteSheet(f0.characterId)) drawSorcererRig(this.rigs[0], this.r, f0);
    if (!hasCharacterSpriteSheet(f1.characterId)) drawSorcererRig(this.rigs[1], this.r, f1);

    // Attack VFX, pixel-modeled projectiles, guard shields, Domain Expansion sigils & combat point lights
    drawCombatModelsAndLights(this.r, snap, this.simTime);

    // Stepped pixelcore particles
    this.ps.drawInto(this.r.batch, this.r.fx, {
      alpha: { z: 0, blend: 'alpha', lit: true },
      add: { z: 0, blend: 'add', lit: false, gain: 1.4 },
    });

    // Subtle Sorcerer energy rim aura around fighters
    for (let i = 0; i < 2; i++) {
      const f = snap.fighters[i];
      if (f.action === 'ko') continue;
      const spec = CHARACTERS[f.characterId];
      const hex = parseInt(spec.colors.energy.replace('#', ''), 16);
      const rCol = ((hex >> 16) & 255) / 255;
      const gCol = ((hex >> 8) & 255) / 255;
      const bCol = (hex & 255) / 255;
      const boosted = f.action === 'ult' || f.action === 'skill1' || f.action === 'skill2';
      this.r.addLight({
        name: `fighter_aura_${i}`,
        x: f.x,
        y: f.y - 26,
        radius: boosted ? 76 : 48,
        intensity: boosted ? 0.95 : 0.42,
        color: [rCol * rCol, gCol * gCol, bCol * bCol],
        kind: 'spark',
      });
    }

    this.r.end();

    const layout = this.r.layout;
    if (layout && layout.canvasW > 0 && layout.canvasH > 0) {
      this.spriteCanvas.style.left = `${(layout.x / layout.canvasW) * 100}%`;
      this.spriteCanvas.style.top = `${(layout.y / layout.canvasH) * 100}%`;
      this.spriteCanvas.style.width = `${(layout.w / layout.canvasW) * 100}%`;
      this.spriteCanvas.style.height = `${(layout.h / layout.canvasH) * 100}%`;
    }
    const xf = {
      camX: this.camX,
      camY: this.camY,
      zoomX,
      zoomY,
      zoomK,
      shakeX: sx,
      shakeY: sy,
    };
    this.stageBackdrop.render(
      this.spriteCtx,
      this.spriteCanvas.width,
      this.spriteCanvas.height,
      snap,
      this.simTime,
      xf
    );
    this.spriteRenderer.render(
      this.spriteCtx,
      this.spriteCanvas.width,
      this.spriteCanvas.height,
      snap,
      this.simTime,
      xf,
      this.spriteAfterimages,
      true
    );
  }

  private drawShadowsAndAfterimages(snap: MatchSnapshot): void {
    this.r.fx.resetStyle();
    this.r.fx.style({ z: 0, blend: 'alpha', lit: false, gain: 1 });
    for (let i = 0; i < 2; i++) {
      const f = snap.fighters[i];
      const heightOff = Math.max(0, ARENA_GROUND_Y - f.y);
      const rx = Math.max(6, Math.round(13 * (1 - heightOff / 160)));
      const ry = Math.max(2, Math.round(3 * (1 - heightOff / 160)));
      for (let dy = -ry; dy <= ry; dy++) {
        const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry + 0.5))));
        this.r.fx.rect(Math.round(f.x - span), ARENA_GROUND_Y + dy, span * 2, 1, 0x05030a, 0.48);
      }
    }

    // Articulated dash afterimage silhouettes
    for (const g of this.afterimages) {
      const a = Math.max(0.08, (g.life / g.maxLife) * 0.52);
      this.r.fx.style({ z: 0, blend: 'add', lit: false, gain: 1.15 });
      this.r.fx.circle(g.headX, g.headY, 4.5, g.color, a);
      this.r.fx.band(g.headX, g.headY + 3, g.hipX, g.hipY, 8, 6, g.color, a);
      this.r.fx.band(g.hipX, g.hipY - 7, g.handLX, g.handLY, 3, 2, g.color, a * 0.85);
      this.r.fx.band(g.hipX, g.hipY - 7, g.handRX, g.handRY, 3, 2, g.color, a * 0.75);
      this.r.fx.band(g.hipX, g.hipY, g.footLX, g.footLY, 4, 2, g.color, a * 0.85);
      this.r.fx.band(g.hipX, g.hipY, g.footRX, g.footRY, 4, 2, g.color, a * 0.75);
    }
    this.r.fx.resetStyle();
  }
}
