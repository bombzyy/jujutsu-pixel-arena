import { CHARACTERS, resolveCharacterSpec } from '../characters/registry';
import { STAGES } from '../stages/registry';
import {
  AttackSpec,
  AttackVariant,
  CharacterId,
  CharacterSpec,
  DomainState,
  FighterState,
  GameMode,
  InputSnapshot,
  MatchPhase,
  MatchSnapshot,
  ProjectileEntity,
  SimEvent,
  StageId,
  StageSpec,
} from '../types';

const GRAVITY = 880;
const CE_PASSIVE_REGEN = 8.5;
const ULT_PASSIVE_REGEN = 2.4;
const COMBO_DECAY_TIME = 1.6;
const MATCH_DURATION = 99;

interface AABB {
  x: number;
  y: number;
  w: number;
  h: number;
}

function rectsOverlap(a: AABB, b: AABB): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export interface SimulationOptions {
  mode?: GameMode;
  roundsToWin?: 1 | 2 | 3;
  seed?: number;
}

export class CombatSimulation {
  private stage: StageSpec;
  private mode: GameMode;
  private roundsToWin: 1 | 2 | 3;
  private roundNumber = 1;
  private roundWins: [number, number] = [0, 0];
  private roundWinnerSlot: 0 | 1 | 'draw' | null = null;
  private fighters: [FighterState, FighterState];
  private projectiles: ProjectileEntity[] = [];
  private domain: DomainState | null = null;
  private phase: MatchPhase = 'intro';
  private timer: number = MATCH_DURATION;
  private introTimer: number = 0.75;
  private roundOverTimer: number = 0;
  private koTimer: number = 0;
  private hitStopTimer: number = 0;
  private shakeIntensity: number = 0;
  private winnerSlot: 0 | 1 | 'draw' | null = null;
  private nextProjectileId = 1;
  private events: SimEvent[] = [];
  private rngState = 1337;

  constructor(
    p1Char: CharacterId,
    p2Char: CharacterId,
    stageId: StageId,
    optionsOrSeed: SimulationOptions | number = {}
  ) {
    const opts: SimulationOptions =
      typeof optionsOrSeed === 'number' ? { seed: optionsOrSeed } : optionsOrSeed;
    this.stage = STAGES[stageId] ?? STAGES.shrine;
    this.mode = opts.mode ?? 'versus_cpu';
    this.roundsToWin = this.mode === 'training' ? 1 : (opts.roundsToWin ?? 1);
    this.rngState = opts.seed || 1337;
    this.fighters = [
      this.createFighter(0, p1Char, 220, 1),
      this.createFighter(1, p2Char, 500, -1),
    ];
  }

  private rand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  private createFighter(
    slot: 0 | 1,
    characterId: CharacterId,
    x: number,
    facing: 1 | -1
  ): FighterState {
    const spec = resolveCharacterSpec(characterId);
    return {
      slot,
      characterId: spec.id,
      x,
      y: this.stage.groundY,
      vx: 0,
      vy: 0,
      facing,
      grounded: true,
      jumpsLeft: 2,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      ce: this.mode === 'training' ? 100 : 50,
      maxCe: 100,
      ult: 0,
      maxUlt: 100,
      action: 'idle',
      attackVariant: 'neutral',
      actionTimer: 0,
      actionDuration: 0,
      actionHitIds: [],
      invulnTimer: 0,
      counterWindowTimer: 0,
      dashCooldownTimer: 0,
      holdingBack: false,
      comboQueued: false,
      comboCount: 0,
      comboDamage: 0,
      comboResetTimer: 0,
      maxComboAchieved: 0,
      damageDealt: 0,
      domainsCast: 0,
      afterimageTimer: 0,
    };
  }

  public setSeed(seed: number): void {
    this.rngState = seed >>> 0 || 1;
  }

  public refillTrainingMeters(): void {
    for (const f of this.fighters) {
      f.hp = f.maxHp;
      f.ce = f.maxCe;
      f.ult = f.maxUlt;
    }
  }

  public reset(
    p1Char?: CharacterId,
    p2Char?: CharacterId,
    stageId?: StageId,
    opts?: SimulationOptions
  ): void {
    const c1 = p1Char ?? this.fighters[0].characterId;
    const c2 = p2Char ?? this.fighters[1].characterId;
    if (stageId) this.stage = STAGES[stageId];
    if (opts?.mode) this.mode = opts.mode;
    if (opts?.roundsToWin) this.roundsToWin = this.mode === 'training' ? 1 : opts.roundsToWin;
    if (opts?.seed !== undefined) this.rngState = opts.seed || 1337;
    if (this.mode === 'training') this.roundsToWin = 1;

    this.roundNumber = 1;
    this.roundWins = [0, 0];
    this.roundWinnerSlot = null;
    this.fighters = [
      this.createFighter(0, c1, 220, 1),
      this.createFighter(1, c2, 500, -1),
    ];
    this.projectiles = [];
    this.domain = null;
    this.phase = this.mode === 'training' ? 'fighting' : 'intro';
    this.timer = MATCH_DURATION;
    this.introTimer = this.mode === 'training' ? 0 : 0.75;
    this.roundOverTimer = 0;
    this.koTimer = 0;
    this.hitStopTimer = 0;
    this.shakeIntensity = 0;
    this.winnerSlot = null;
    this.events = [];
  }

  private startNextRound(): void {
    this.roundNumber += 1;
    this.roundWinnerSlot = null;
    const prev0 = this.fighters[0];
    const prev1 = this.fighters[1];
    const f0 = this.createFighter(0, prev0.characterId, 220, 1);
    const f1 = this.createFighter(1, prev1.characterId, 500, -1);

    // Carry over cumulative stats + 35% Ult meter between rounds
    f0.ult = Math.min(f0.maxUlt, Math.round(prev0.ult * 0.35));
    f1.ult = Math.min(f1.maxUlt, Math.round(prev1.ult * 0.35));
    f0.damageDealt = prev0.damageDealt;
    f1.damageDealt = prev1.damageDealt;
    f0.maxComboAchieved = prev0.maxComboAchieved;
    f1.maxComboAchieved = prev1.maxComboAchieved;
    f0.domainsCast = prev0.domainsCast;
    f1.domainsCast = prev1.domainsCast;

    this.fighters = [f0, f1];
    this.projectiles = [];
    this.domain = null;
    this.timer = MATCH_DURATION;
    this.phase = 'intro';
    this.introTimer = 0.75;
    this.roundOverTimer = 0;
    this.koTimer = 0;
    this.hitStopTimer = 0;
    this.shakeIntensity = 0;
  }

  public getSnapshot(): MatchSnapshot {
    return {
      phase: this.phase,
      mode: this.mode,
      stageId: this.stage.id,
      roundNumber: this.roundNumber,
      roundsToWin: this.roundsToWin,
      roundWins: [this.roundWins[0], this.roundWins[1]],
      roundWinnerSlot: this.roundWinnerSlot,
      timer: this.timer,
      introTimer: this.introTimer,
      hitStopTimer: this.hitStopTimer,
      shakeIntensity: this.shakeIntensity,
      fighters: [
        { ...this.fighters[0], actionHitIds: [...this.fighters[0].actionHitIds] },
        { ...this.fighters[1], actionHitIds: [...this.fighters[1].actionHitIds] },
      ],
      projectiles: this.projectiles.map((p) => ({ ...p })),
      domain: this.domain ? { ...this.domain } : null,
      winnerSlot: this.winnerSlot,
      events: [...this.events],
    };
  }

  public step(dt: number, inputs: [InputSnapshot, InputSnapshot]): MatchSnapshot {
    this.events = [];
    const clampedDt = Math.min(dt, 0.05);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - clampedDt * 24);

    if (this.phase === 'finished') {
      return this.getSnapshot();
    }

    if (this.phase === 'intro') {
      this.introTimer -= clampedDt;
      if (this.introTimer <= 0) {
        this.introTimer = 0;
        this.phase = 'fighting';
      }
      return this.getSnapshot();
    }

    if (this.phase === 'domain_flash' && this.domain) {
      this.domain.flashTimer -= clampedDt;
      if (this.domain.flashTimer <= 0) {
        this.domain.flashTimer = 0;
        this.phase = 'fighting';
      }
      return this.getSnapshot();
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - clampedDt);
      return this.getSnapshot();
    }

    if (this.phase === 'ko_slowmo') {
      const slowDt = clampedDt * 0.35;
      this.koTimer -= clampedDt;
      this.stepFighterPhysics(this.fighters[0], slowDt);
      this.stepFighterPhysics(this.fighters[1], slowDt);
      if (this.koTimer <= 0) {
        this.finalizeRoundOutcome();
      }
      return this.getSnapshot();
    }

    if (this.phase === 'round_over') {
      this.roundOverTimer -= clampedDt;
      if (this.roundOverTimer <= 0) {
        this.startNextRound();
      }
      return this.getSnapshot();
    }

    // Normal fighting tick
    if (this.mode !== 'training') {
      this.timer = Math.max(0, this.timer - clampedDt);
      if (this.timer <= 0) {
        this.resolveTimeOver();
        return this.getSnapshot();
      }
    }

    // Passive energy + timers
    for (const f of this.fighters) {
      const domainBonus = this.domain && this.domain.casterSlot === f.slot ? 4.5 : 0;
      const trainingCeMult = this.mode === 'training' ? 4.0 : 1.0;
      f.ce = Math.min(f.maxCe, f.ce + (CE_PASSIVE_REGEN * trainingCeMult + domainBonus) * clampedDt);
      f.ult = Math.min(f.maxUlt, f.ult + ULT_PASSIVE_REGEN * clampedDt);
      f.invulnTimer = Math.max(0, f.invulnTimer - clampedDt);
      f.counterWindowTimer = Math.max(0, f.counterWindowTimer - clampedDt);
      f.dashCooldownTimer = Math.max(0, f.dashCooldownTimer - clampedDt);
      if (f.comboResetTimer > 0) {
        f.comboResetTimer -= clampedDt;
        if (f.comboResetTimer <= 0) {
          f.comboCount = 0;
          f.comboDamage = 0;
        }
      }
    }

    // Training dummy auto-recovery when combo ends
    if (this.mode === 'training') {
      const dummy = this.fighters[1];
      if (
        dummy.action !== 'hitstun' &&
        dummy.action !== 'block' &&
        this.fighters[0].comboCount === 0 &&
        dummy.hp < dummy.maxHp
      ) {
        dummy.hp = Math.min(dummy.maxHp, dummy.hp + dummy.maxHp * 1.4 * clampedDt);
      }
    }

    // Update domain ambient ticks
    this.stepDomain(clampedDt);

    // Handle inputs & state transitions
    this.updateFighterAction(this.fighters[0], this.fighters[1], inputs[0], clampedDt);
    this.updateFighterAction(this.fighters[1], this.fighters[0], inputs[1], clampedDt);

    // Integrate physics
    this.stepFighterPhysics(this.fighters[0], clampedDt);
    this.stepFighterPhysics(this.fighters[1], clampedDt);

    // Soft pushbox separation
    this.resolvePushboxes();

    // Update projectiles & check hits
    this.stepProjectiles(clampedDt);

    // Check melee / skill active hitboxes
    this.checkAttackHitbox(this.fighters[0], this.fighters[1]);
    this.checkAttackHitbox(this.fighters[1], this.fighters[0]);

    // Check KO
    this.checkKO();

    return this.getSnapshot();
  }

  private getSpec(f: FighterState): CharacterSpec {
    return CHARACTERS[f.characterId] ?? CHARACTERS.yuji_itadori;
  }

  private isAttackState(action: FighterState['action']): boolean {
    return (
      action === 'atk1' ||
      action === 'atk2' ||
      action === 'atk3' ||
      action === 'skill1' ||
      action === 'skill2' ||
      action === 'ult'
    );
  }

  private canFreeAct(f: FighterState): boolean {
    return f.action === 'idle' || f.action === 'run' || f.action === 'jump' || f.action === 'fall';
  }

  private faceOpponent(f: FighterState, opp: FighterState): void {
    if (Math.abs(opp.x - f.x) > 2) {
      f.facing = opp.x >= f.x ? 1 : -1;
    }
  }

  private updateFighterAction(
    f: FighterState,
    opp: FighterState,
    inp: InputSnapshot,
    dt: number
  ): void {
    const spec = this.getSpec(f);
    const speedMult = this.domain && this.domain.casterSlot === f.slot ? 1.15 : 1.0;

    if (f.action === 'ko') {
      f.holdingBack = false;
      f.attackVariant = 'neutral';
      f.vx *= Math.pow(0.08, dt);
      return;
    }

    // Track whether player is holding Back relative to opponent for active guard
    const moveDir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    f.holdingBack =
      f.grounded &&
      !this.isAttackState(f.action) &&
      f.action !== 'hitstun' &&
      f.action !== 'dash' &&
      ((f.facing === 1 && moveDir === -1) || (f.facing === -1 && moveDir === 1));

    // Blockstun countdown
    if (f.action === 'block') {
      f.attackVariant = 'neutral';
      f.actionTimer += dt;
      f.vx *= Math.pow(0.04, dt);
      if (f.actionTimer >= f.actionDuration) {
        f.action = f.grounded ? 'idle' : 'fall';
        f.actionTimer = 0;
      }
      return;
    }

    // Hitstun countdown
    if (f.action === 'hitstun') {
      f.attackVariant = 'neutral';
      f.actionTimer += dt;
      f.vx *= Math.pow(0.18, dt);
      if (f.actionTimer >= f.actionDuration) {
        f.action = f.grounded ? 'idle' : 'fall';
        f.actionTimer = 0;
      }
      return;
    }

    // Dash state (supports dash-canceling into directional/air attacks!)
    if (f.action === 'dash') {
      if (inp.ultPressed && f.ult >= f.maxUlt) {
        this.startUltimate(f, opp, spec);
        return;
      }
      if (inp.skill2Pressed) {
        const variant = this.resolveAttackVariant(f, opp, inp, spec, 'skill2');
        const atk = this.getAttackSpecForAction(spec, 'skill2', variant);
        if (atk && f.ce >= atk.ceCost) {
          f.ce -= atk.ceCost;
          this.startAttack(f, opp, 'skill2', atk, variant);
          return;
        }
      }
      if (inp.skill1Pressed) {
        const variant = this.resolveAttackVariant(f, opp, inp, spec, 'skill1');
        const atk = this.getAttackSpecForAction(spec, 'skill1', variant);
        if (atk && f.ce >= atk.ceCost) {
          f.ce -= atk.ceCost;
          this.startAttack(f, opp, 'skill1', atk, variant);
          return;
        }
      }
      if (inp.lightPressed) {
        const variant = this.resolveAttackVariant(f, opp, inp, spec, 'atk1');
        const atk = this.getAttackSpecForAction(spec, 'atk1', variant) ?? spec.combo[0];
        this.startAttack(f, opp, 'atk1', atk, variant);
        return;
      }

      f.actionTimer += dt;
      f.afterimageTimer -= dt;
      if (f.afterimageTimer <= 0) {
        f.afterimageTimer = 0.045;
        this.events.push({
          type: 'afterimage',
          slot: f.slot,
          x: f.x,
          y: f.y,
          color: spec.colors.energy,
        });
      }
      if (f.actionTimer >= f.actionDuration) {
        f.action = f.grounded ? 'idle' : 'fall';
        f.vx *= 0.45;
        f.actionTimer = 0;
      }
      return;
    }

    // Active attack / skill / ult
    if (this.isAttackState(f.action)) {
      const atk = this.getAttackSpecForAction(spec, f.action, f.attackVariant);
      const prevTimer = f.actionTimer;
      f.actionTimer += dt;

      if (inp.lightPressed && (f.action === 'atk1' || f.action === 'atk2')) {
        f.comboQueued = true;
      }

      if (atk && prevTimer < atk.startup && f.actionTimer >= atk.startup) {
        this.onAttackActiveStart(f, opp, spec, atk);
      }

      if (atk && atk.lungeX && Math.abs(atk.lungeX) > 150) {
        f.afterimageTimer -= dt;
        if (f.afterimageTimer <= 0) {
          f.afterimageTimer = 0.045;
          this.events.push({
            type: 'afterimage',
            slot: f.slot,
            x: f.x,
            y: f.y,
            color: spec.colors.energy,
          });
        }
      }

      if (
        atk &&
        f.actionTimer >= atk.startup + atk.active &&
        inp.ultPressed &&
        f.ult >= f.maxUlt &&
        f.action !== 'ult'
      ) {
        this.startUltimate(f, opp, spec);
        return;
      }

      if (
        atk &&
        f.actionTimer >= atk.startup + atk.active &&
        inp.dashPressed &&
        f.dashCooldownTimer <= 0 &&
        f.action !== 'ult'
      ) {
        this.startDash(f, opp, inp, spec);
        return;
      }

      if (atk && f.actionTimer >= atk.startup + atk.active && f.comboQueued) {
        if (f.action === 'atk1') {
          this.startAttack(f, opp, 'atk2', spec.combo[1], 'neutral');
          return;
        }
        if (f.action === 'atk2') {
          this.startAttack(f, opp, 'atk3', spec.combo[2], 'neutral');
          return;
        }
      }

      if (f.grounded && (!atk?.lungeX || f.actionTimer > atk.startup + atk.active)) {
        f.vx *= Math.pow(0.005, dt);
      }

      if (f.actionTimer >= f.actionDuration) {
        f.action = f.grounded ? 'idle' : 'fall';
        f.attackVariant = 'neutral';
        f.actionTimer = 0;
        f.comboQueued = false;
      }
      return;
    }

    // Free movement / action triggers
    if (this.canFreeAct(f)) {
      if (inp.ultPressed && f.ult >= f.maxUlt) {
        this.startUltimate(f, opp, spec);
        return;
      }

      if (inp.skill2Pressed) {
        const variant = this.resolveAttackVariant(f, opp, inp, spec, 'skill2');
        const atk = this.getAttackSpecForAction(spec, 'skill2', variant);
        if (atk && f.ce >= atk.ceCost) {
          f.ce -= atk.ceCost;
          this.startAttack(f, opp, 'skill2', atk, variant);
          return;
        }
      }

      if (inp.skill1Pressed) {
        const variant = this.resolveAttackVariant(f, opp, inp, spec, 'skill1');
        const atk = this.getAttackSpecForAction(spec, 'skill1', variant);
        if (atk && f.ce >= atk.ceCost) {
          f.ce -= atk.ceCost;
          this.startAttack(f, opp, 'skill1', atk, variant);
          return;
        }
      }

      if (inp.lightPressed) {
        const variant = this.resolveAttackVariant(f, opp, inp, spec, 'atk1');
        const atk = this.getAttackSpecForAction(spec, 'atk1', variant) ?? spec.combo[0];
        this.startAttack(f, opp, 'atk1', atk, variant);
        return;
      }

      if (inp.dashPressed && f.dashCooldownTimer <= 0) {
        this.startDash(f, opp, inp, spec);
        return;
      }

      if (moveDir !== 0) {
        // Walking backward is slightly more measured (85%) for crisp spacing
        this.faceOpponent(f, opp);
        const backMult = f.holdingBack ? 0.85 : 1.0;
        f.vx = moveDir * spec.moveSpeed * speedMult * backMult;
        if (f.grounded) f.action = 'run';
      } else {
        f.vx = 0;
        this.faceOpponent(f, opp);
        if (f.grounded) f.action = 'idle';
      }

      if (inp.jumpPressed) {
        if (f.grounded) {
          f.vy = spec.jumpVelocity;
          f.grounded = false;
          f.jumpsLeft = 1;
          f.action = 'jump';
          this.events.push({
            type: 'jump',
            slot: f.slot,
            x: f.x,
            y: f.y,
            color: spec.colors.energy,
          });
        } else if (f.jumpsLeft > 0) {
          f.vy = spec.doubleJumpVelocity;
          f.jumpsLeft = 0;
          f.action = 'jump';
          this.events.push({
            type: 'jump',
            slot: f.slot,
            x: f.x,
            y: f.y,
            color: spec.colors.energy,
            text: 'AIR JUMP',
          });
        }
      }

      if (!f.grounded) {
        f.action = f.vy < 0 ? 'jump' : 'fall';
      }
    }
  }

  private resolveAttackVariant(
    f: FighterState,
    opp: FighterState,
    inp: InputSnapshot,
    spec: CharacterSpec,
    action: 'atk1' | 'skill1' | 'skill2'
  ): AttackVariant {
    const map = spec.moveVariants?.[action];
    if (!map) return 'neutral';
    if (!f.grounded && map.air) return 'air';
    if (inp.down && map.down) return 'down';
    if (inp.up && map.up) return 'up';
    const moveDir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const toward: 1 | -1 = opp.x >= f.x ? 1 : -1;
    if (moveDir !== 0 && moveDir === toward && map.forward) return 'forward';
    return 'neutral';
  }

  private getAttackSpecForAction(
    spec: CharacterSpec,
    action: FighterState['action'],
    variant: AttackVariant = 'neutral'
  ): AttackSpec | null {
    if (
      (action === 'atk1' || action === 'skill1' || action === 'skill2') &&
      variant !== 'neutral' &&
      spec.moveVariants?.[action]?.[variant]
    ) {
      return spec.moveVariants[action]![variant]!;
    }
    switch (action) {
      case 'atk1':
        return spec.combo[0];
      case 'atk2':
        return spec.combo[1];
      case 'atk3':
        return spec.combo[2];
      case 'skill1':
        return spec.skill1;
      case 'skill2':
        return spec.skill2;
      case 'ult':
        return spec.ult;
      default:
        return null;
    }
  }

  private startDash(
    f: FighterState,
    opp: FighterState,
    inp: InputSnapshot,
    spec: CharacterSpec
  ): void {
    const dir: 1 | -1 = inp.left ? -1 : inp.right ? 1 : f.facing;
    f.action = 'dash';
    f.attackVariant = 'neutral';
    f.actionTimer = 0;
    f.actionDuration = spec.dashDuration;
    f.invulnTimer = spec.dashDuration + 0.04;
    f.dashCooldownTimer = spec.dashCooldown;
    f.vy = 0;
    f.comboQueued = false;
    this.faceOpponent(f, opp);
    f.vx = dir * spec.dashSpeed;
    this.events.push({
      type: 'dash',
      slot: f.slot,
      x: f.x,
      y: f.y,
      color: spec.colors.energy,
    });
  }

  private startAttack(
    f: FighterState,
    opp: FighterState,
    action: 'atk1' | 'atk2' | 'atk3' | 'skill1' | 'skill2' | 'ult',
    atk: AttackSpec,
    variant: AttackVariant = 'neutral'
  ): void {
    this.faceOpponent(f, opp);
    f.action = action;
    f.attackVariant = variant;
    f.actionTimer = 0;
    f.actionDuration = atk.startup + atk.active + atk.recovery;
    f.actionHitIds = [];
    f.comboQueued = false;
    if (atk.isCounterStance) {
      f.counterWindowTimer = atk.startup + atk.active;
    }
    if (action === 'skill1' || action === 'skill2' || (action === 'atk1' && variant !== 'neutral')) {
      this.events.push({
        type: 'cast',
        slot: f.slot,
        x: f.x,
        y: f.y - 24,
        color: this.getSpec(f).colors.energy,
        text: atk.name,
      });
    }
  }

  private startUltimate(f: FighterState, opp: FighterState, spec: CharacterSpec): void {
    f.ult = 0;
    f.domainsCast += 1;
    f.invulnTimer = 0.75;
    this.domain = {
      casterSlot: f.slot,
      characterId: f.characterId,
      name: spec.ult.domainName,
      timer: spec.ult.domainDuration,
      maxDuration: spec.ult.domainDuration,
      flashTimer: 0.48,
      tickTimer: 0.9,
      strikeCount: 0,
    };
    this.phase = 'domain_flash';
    this.shakeIntensity = 7;
    this.startAttack(f, opp, 'ult', spec.ult);
    this.events.push({
      type: 'domain_start',
      slot: f.slot,
      x: f.x,
      y: f.y - 30,
      color: spec.colors.domainAccent,
      text: spec.ult.domainName,
    });
  }

  private onAttackActiveStart(
    f: FighterState,
    opp: FighterState,
    spec: CharacterSpec,
    atk: AttackSpec
  ): void {
    if (atk.lungeX) {
      f.vx = f.facing * atk.lungeX;
    }
    if (atk.lungeY) {
      f.vy = atk.lungeY;
      f.grounded = false;
    }

    if (atk.isRepel) {
      for (const proj of this.projectiles) {
        if (proj.ownerSlot !== f.slot && Math.hypot(proj.x - f.x, proj.y - (f.y - 20)) < 85) {
          proj.ownerSlot = f.slot;
          proj.vx = -proj.vx * 1.25 || f.facing * 260;
          proj.ttl = Math.max(proj.ttl, 1.0);
          proj.damage = Math.round(proj.damage * 1.25);
          this.events.push({
            type: 'deflect',
            slot: f.slot,
            x: proj.x,
            y: proj.y,
            color: spec.colors.energy,
            text: 'DEFLECT!',
          });
        }
      }
    }

    if (!atk.projectileKind) return;

    const spawnX = f.x + f.facing * 22;
    const spawnY = f.y - 22;

    switch (atk.projectileKind) {
      case 'singularity':
        this.spawnProjectile({
          ownerSlot: f.slot,
          characterId: f.characterId,
          kind: 'singularity',
          x: spawnX,
          y: spawnY,
          vx: f.facing * 175,
          vy: 0,
          width: 24,
          height: 24,
          damage: atk.damage,
          hitstun: atk.hitstun,
          hitStop: atk.hitStop,
          knockbackX: -110,
          knockbackY: -85,
          ttl: 1.25,
          maxTtl: 1.25,
          frameIndex: 1,
          pullStrength: 195,
          hitOnce: true,
        });
        break;

      case 'crescent':
        this.spawnProjectile({
          ownerSlot: f.slot,
          characterId: f.characterId,
          kind: 'crescent',
          x: spawnX,
          y: f.y - 20,
          vx: f.facing * 270,
          vy: 0,
          width: 22,
          height: 30,
          damage: atk.damage,
          hitstun: atk.hitstun,
          hitStop: atk.hitStop,
          knockbackX: atk.knockbackX,
          knockbackY: atk.knockbackY,
          ttl: 1.15,
          maxTtl: 1.15,
          frameIndex: 2,
          hitOnce: true,
        });
        break;

      case 'kunai':
        for (const vyOff of [-48, 0, 48]) {
          this.spawnProjectile({
            ownerSlot: f.slot,
            characterId: f.characterId,
            kind: 'kunai',
            x: spawnX,
            y: spawnY + (vyOff === 0 ? 0 : vyOff * 0.08),
            vx: f.facing * 310,
            vy: vyOff,
            width: 16,
            height: 10,
            damage: atk.damage,
            hitstun: atk.hitstun,
            hitStop: atk.hitStop,
            knockbackX: atk.knockbackX,
            knockbackY: atk.knockbackY,
            ttl: 1.0,
            maxTtl: 1.0,
            frameIndex: 3,
            hitOnce: true,
          });
        }
        break;

      case 'shadow_spike':
        for (let i = 0; i < 3; i++) {
          this.spawnProjectile({
            ownerSlot: f.slot,
            characterId: f.characterId,
            kind: 'shadow_spike',
            x: Math.max(this.stage.leftBound, Math.min(this.stage.rightBound, f.x + f.facing * (38 + i * 28))),
            y: this.stage.groundY - 14,
            vx: 0,
            vy: 0,
            width: 20,
            height: 34,
            damage: Math.round(atk.damage * 0.45),
            hitstun: atk.hitstun,
            hitStop: atk.hitStop,
            knockbackX: 85,
            knockbackY: -185,
            ttl: 0.42 + i * 0.12,
            maxTtl: 0.42 + i * 0.12,
            frameIndex: 4,
            hitOnce: true,
          });
        }
        break;

      case 'seal_trap':
        this.spawnProjectile({
          ownerSlot: f.slot,
          characterId: f.characterId,
          kind: 'seal_trap',
          x: Math.max(this.stage.leftBound + 20, Math.min(this.stage.rightBound - 20, f.x + f.facing * 56)),
          y: f.y - 24,
          vx: 0,
          vy: 0,
          width: 24,
          height: 28,
          damage: atk.damage,
          hitstun: atk.hitstun,
          hitStop: atk.hitStop,
          knockbackX: atk.knockbackX,
          knockbackY: atk.knockbackY,
          ttl: 1.4,
          maxTtl: 1.4,
          frameIndex: 5,
          detonateAfter: 0.65,
          detonated: false,
          hitOnce: true,
        });
        break;

      case 'hollow_lance':
      case 'spirit_cannon': {
        const dir = opp.x >= f.x ? 1 : -1;
        f.facing = dir;
        this.spawnProjectile({
          ownerSlot: f.slot,
          characterId: f.characterId,
          kind: atk.projectileKind,
          x: f.x + dir * 135,
          y: f.y - 22,
          vx: dir * 60,
          vy: 0,
          width: 240,
          height: 36,
          damage: atk.damage,
          hitstun: atk.hitstun,
          hitStop: atk.hitStop,
          knockbackX: atk.knockbackX,
          knockbackY: atk.knockbackY,
          ttl: 0.38,
          maxTtl: 0.38,
          frameIndex: atk.projectileKind === 'hollow_lance' ? 1 : 3,
          hitOnce: true,
          piercing: true,
        });
        this.shakeIntensity = 9;
        break;
      }
    }
  }

  private spawnProjectile(partial: Omit<ProjectileEntity, 'id'>): void {
    this.projectiles.push({
      ...partial,
      id: this.nextProjectileId++,
    });
  }

  private stepDomain(dt: number): void {
    if (!this.domain) return;
    this.domain.timer -= dt;
    this.domain.tickTimer -= dt;

    if (this.domain.tickTimer <= 0) {
      this.domain.tickTimer = 1.1;
      this.domain.strikeCount += 1;
      const caster = this.fighters[this.domain.casterSlot];
      const target = this.fighters[this.domain.casterSlot === 0 ? 1 : 0];
      const spec = CHARACTERS[caster.characterId];

      if (spec.skill1.projectileKind === 'kunai' || spec.skill1.projectileKind === 'crescent') {
        this.spawnProjectile({
          ownerSlot: caster.slot,
          characterId: caster.characterId,
          kind: 'spirit_seal_rain',
          x: target.x + (this.rand() - 0.5) * 40,
          y: 45,
          vx: 0,
          vy: 290,
          width: 20,
          height: 24,
          damage: 24,
          hitstun: 0.2,
          hitStop: 0.03,
          knockbackX: 40,
          knockbackY: -60,
          ttl: 0.85,
          maxTtl: 0.85,
          frameIndex: spec.skill1.projectileKind === 'kunai' ? 5 : 2,
          hitOnce: true,
        });
      } else {
        this.events.push({
          type: 'cast',
          slot: caster.slot,
          x: target.x,
          y: target.y - 30,
          color: spec.colors.domainAccent,
        });
      }
    }

    if (this.domain.timer <= 0) {
      this.domain = null;
    }
  }

  private stepFighterPhysics(f: FighterState, dt: number): void {
    if (!f.grounded && f.action !== 'dash') {
      f.vy += GRAVITY * dt;
    }

    f.x += f.vx * dt;
    f.y += f.vy * dt;

    if (f.x < this.stage.leftBound) {
      f.x = this.stage.leftBound;
      if (f.vx < 0) f.vx = 0;
    } else if (f.x > this.stage.rightBound) {
      f.x = this.stage.rightBound;
      if (f.vx > 0) f.vx = 0;
    }

    if (f.y >= this.stage.groundY) {
      f.y = this.stage.groundY;
      f.vy = 0;
      if (!f.grounded) {
        f.grounded = true;
        f.jumpsLeft = 2;
        if (f.action === 'jump' || f.action === 'fall') {
          f.action = 'idle';
        }
      }
    } else {
      f.grounded = false;
    }
  }

  private resolvePushboxes(): void {
    const a = this.fighters[0];
    const b = this.fighters[1];
    if (a.action === 'ko' || b.action === 'ko') return;
    if (Math.abs(a.y - b.y) > 30) return;

    const minDist = 18;
    const dx = b.x - a.x;
    const dist = Math.abs(dx);
    if (dist < minDist) {
      const push = (minDist - dist) * 0.5;
      const sign = dx >= 0 ? 1 : -1;
      a.x = Math.max(this.stage.leftBound, a.x - sign * push);
      b.x = Math.min(this.stage.rightBound, b.x + sign * push);
    }
  }

  private getHurtbox(f: FighterState): AABB {
    const spec = this.getSpec(f);
    return {
      x: f.x - spec.hurtboxW / 2,
      y: f.y - spec.hurtboxH,
      w: spec.hurtboxW,
      h: spec.hurtboxH,
    };
  }

  private checkAttackHitbox(attacker: FighterState, defender: FighterState): void {
    if (!this.isAttackState(attacker.action)) return;
    const spec = this.getSpec(attacker);
    const atk = this.getAttackSpecForAction(spec, attacker.action, attacker.attackVariant);
    if (!atk) return;

    if (atk.projectileKind && !atk.lungeX && !atk.isRepel) return;

    if (
      attacker.actionTimer < atk.startup ||
      attacker.actionTimer > atk.startup + atk.active
    ) {
      return;
    }

    if (attacker.actionHitIds.includes(defender.slot)) return;

    const box: AABB = {
      x: attacker.x + attacker.facing * atk.hitboxOffsetX - atk.hitboxW / 2,
      y: attacker.y + atk.hitboxOffsetY - atk.hitboxH / 2,
      w: atk.hitboxW,
      h: atk.hitboxH,
    };

    if (rectsOverlap(box, this.getHurtbox(defender))) {
      attacker.actionHitIds.push(defender.slot);
      const dir: 1 | -1 = defender.x >= attacker.x ? 1 : -1;
      this.applyHit(
        attacker,
        defender,
        attacker.x,
        atk.damage,
        atk.hitstun,
        atk.hitStop,
        dir * atk.knockbackX,
        atk.knockbackY,
        atk.ceGainOnHit,
        atk.ultGainOnHit,
        !!atk.isHeavy
      );
    }
  }

  private stepProjectiles(dt: number): void {
    const remaining: ProjectileEntity[] = [];

    for (const p of this.projectiles) {
      p.ttl -= dt;
      if (p.ttl <= 0) continue;

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.x < this.stage.leftBound - 60 || p.x > this.stage.rightBound + 60) {
        continue;
      }

      const attacker = this.fighters[p.ownerSlot];
      const defender = this.fighters[p.ownerSlot === 0 ? 1 : 0];

      if (p.kind === 'singularity' && p.pullStrength) {
        const dist = Math.hypot(p.x - defender.x, p.y - (defender.y - 20));
        if (dist < 115 && dist > 6 && defender.invulnTimer <= 0) {
          const pullDir = p.x >= defender.x ? 1 : -1;
          defender.x += pullDir * p.pullStrength * dt;
        }
      }

      if (p.kind === 'seal_trap' && p.detonateAfter !== undefined && !p.detonated) {
        p.detonateAfter -= dt;
        const pBox: AABB = { x: p.x - p.width / 2, y: p.y - p.height / 2, w: p.width, h: p.height };
        if (p.detonateAfter <= 0 || rectsOverlap(pBox, this.getHurtbox(defender))) {
          p.detonated = true;
          p.width = 42;
          p.height = 56;
          p.ttl = Math.min(p.ttl, 0.14);
        } else {
          remaining.push(p);
          continue;
        }
      }

      if (!p.alreadyHit) {
        const pBox: AABB = { x: p.x - p.width / 2, y: p.y - p.height / 2, w: p.width, h: p.height };
        if (rectsOverlap(pBox, this.getHurtbox(defender))) {
          const dir: 1 | -1 = p.vx !== 0 ? (p.vx > 0 ? 1 : -1) : defender.x >= attacker.x ? 1 : -1;
          const kbX = p.kind === 'singularity' ? -dir * 95 : dir * p.knockbackX;
          this.applyHit(
            attacker,
            defender,
            p.x,
            p.damage,
            p.hitstun,
            p.hitStop,
            kbX,
            p.knockbackY,
            4,
            10,
            p.damage >= 70
          );
          p.alreadyHit = true;
          if (!p.piercing && p.hitOnce) {
            continue;
          }
        }
      }

      remaining.push(p);
    }

    this.projectiles = remaining;
  }

  private applyHit(
    attacker: FighterState,
    defender: FighterState,
    sourceX: number,
    damage: number,
    hitstun: number,
    hitStop: number,
    knockbackX: number,
    knockbackY: number,
    ceGain: number,
    ultGain: number,
    isHeavy: boolean
  ): void {
    if (defender.action === 'ko' || defender.invulnTimer > 0) return;

    // Counter stance (Renji Black Spark Guard)
    if (defender.counterWindowTimer > 0) {
      defender.counterWindowTimer = 0;
      defender.invulnTimer = 0.28;
      defender.ult = Math.min(defender.maxUlt, defender.ult + 16);
      this.hitStopTimer = 0.11;
      this.shakeIntensity = 6;
      const spec = this.getSpec(defender);
      this.events.push({
        type: 'counter',
        slot: defender.slot,
        x: defender.x,
        y: defender.y - 24,
        color: spec.colors.energy,
        text: 'BLACK SPARK!',
      });
      if (Math.abs(attacker.x - defender.x) < 75) {
        const dir: 1 | -1 = attacker.x >= defender.x ? 1 : -1;
        this.applyHit(defender, attacker, defender.x, 130, 0.42, 0.12, dir * 215, -165, 10, 18, true);
      }
      return;
    }

    // Active Back-to-Block guard
    const attackedFromFront =
      Math.abs(sourceX - defender.x) < 4 ||
      (sourceX >= defender.x ? 1 : -1) === defender.facing;
    if ((defender.holdingBack || defender.action === 'block') && attackedFromFront && defender.grounded) {
      const chip = Math.max(1, Math.round(damage * 0.2));
      defender.hp = damage < 65 ? Math.max(1, defender.hp - chip) : Math.max(0, defender.hp - chip);
      defender.action = 'block';
      defender.actionTimer = 0;
      defender.actionDuration = isHeavy ? 0.19 : 0.13;
      defender.vx = knockbackX * 0.38;
      attacker.ce = Math.min(attacker.maxCe, attacker.ce + Math.round(ceGain * 0.4));
      defender.ult = Math.min(defender.maxUlt, defender.ult + 4);
      this.hitStopTimer = Math.max(this.hitStopTimer, hitStop * 0.5);
      this.shakeIntensity = Math.max(this.shakeIntensity, 1.5);
      this.events.push({
        type: 'block',
        slot: defender.slot,
        x: defender.x + defender.facing * 8,
        y: defender.y - 22,
        color: '#8ce8ff',
        damage: chip,
        text: 'GUARD',
      });
      return;
    }

    const finalDamage = Math.max(1, Math.round(damage));
    defender.hp = Math.max(0, defender.hp - finalDamage);
    defender.action = 'hitstun';
    defender.actionTimer = 0;
    defender.actionDuration = hitstun;
    defender.comboQueued = false;
    defender.vx = knockbackX;
    if (knockbackY !== 0) {
      defender.vy = knockbackY;
      defender.grounded = false;
    }

    attacker.ce = Math.min(attacker.maxCe, attacker.ce + ceGain);
    attacker.ult = Math.min(attacker.maxUlt, attacker.ult + ultGain);
    defender.ult = Math.min(defender.maxUlt, defender.ult + Math.max(4, Math.round(ultGain * 0.65)));

    attacker.damageDealt += finalDamage;
    attacker.comboCount += 1;
    attacker.comboDamage += finalDamage;
    attacker.comboResetTimer = COMBO_DECAY_TIME;
    if (attacker.comboCount > attacker.maxComboAchieved) {
      attacker.maxComboAchieved = attacker.comboCount;
    }

    this.hitStopTimer = Math.max(this.hitStopTimer, hitStop);
    this.shakeIntensity = Math.max(this.shakeIntensity, isHeavy ? 6.5 : 2.5);

    const attackerSpec = this.getSpec(attacker);
    this.events.push({
      type: isHeavy ? 'heavy_hit' : 'hit',
      slot: defender.slot,
      x: defender.x,
      y: defender.y - 24,
      color: attackerSpec.colors.energy,
      damage: finalDamage,
      text: isHeavy ? 'BLACK FLASH!' : undefined,
    });
  }

  private checkKO(): void {
    if (this.mode === 'training') {
      this.fighters[0].hp = Math.max(1, this.fighters[0].hp);
      this.fighters[1].hp = Math.max(1, this.fighters[1].hp);
      return;
    }

    const p1Dead = this.fighters[0].hp <= 0;
    const p2Dead = this.fighters[1].hp <= 0;
    if (!p1Dead && !p2Dead) return;

    for (const f of this.fighters) {
      if (f.hp <= 0) {
        f.action = 'ko';
        f.actionTimer = 0;
        this.events.push({
          type: 'ko',
          slot: f.slot,
          x: f.x,
          y: f.y - 24,
          color: '#ff3355',
          text: 'K.O.!',
        });
      }
    }

    this.roundWinnerSlot = p1Dead && p2Dead ? 'draw' : p1Dead ? 1 : 0;
    this.phase = 'ko_slowmo';
    this.koTimer = 0.85;
    this.shakeIntensity = 9;
  }

  private finalizeRoundOutcome(): void {
    if (this.roundWinnerSlot === 0) this.roundWins[0] += 1;
    else if (this.roundWinnerSlot === 1) this.roundWins[1] += 1;

    if (this.roundWins[0] >= this.roundsToWin || this.roundWins[1] >= this.roundsToWin) {
      this.winnerSlot = this.roundWins[0] > this.roundWins[1] ? 0 : 1;
      this.phase = 'finished';
    } else {
      this.phase = 'round_over';
      this.roundOverTimer = 1.25;
    }
  }

  private resolveTimeOver(): void {
    const r1 = this.fighters[0].hp / this.fighters[0].maxHp;
    const r2 = this.fighters[1].hp / this.fighters[1].maxHp;
    if (Math.abs(r1 - r2) < 0.001) {
      this.roundWinnerSlot = 'draw';
      this.winnerSlot = 'draw';
      this.phase = 'finished';
    } else {
      this.roundWinnerSlot = r1 > r2 ? 0 : 1;
      this.finalizeRoundOutcome();
    }
  }
}
