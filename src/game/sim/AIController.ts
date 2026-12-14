import { CHARACTERS } from '../characters/registry';
import { Difficulty, FighterState, InputSnapshot, MatchSnapshot } from '../types';

const EMPTY_INPUT: InputSnapshot = {
  left: false,
  right: false,
  jumpPressed: false,
  dashPressed: false,
  lightPressed: false,
  skill1Pressed: false,
  skill2Pressed: false,
  ultPressed: false,
};

export type TrainingDummyBehavior = 'idle' | 'guard' | 'cpu';

export class AIController {
  private decisionTimer = 0;
  private comboStepTimer = 0;
  private blockHoldTimer = 0;
  private strafeDir: -1 | 0 | 1 = 0;
  private rng = 4242;
  private trainingBehavior: TrainingDummyBehavior = 'idle';

  constructor(private difficulty: Difficulty = 'normal') {}

  public setDifficulty(d: Difficulty): void {
    this.difficulty = d;
  }

  public setTrainingBehavior(b: TrainingDummyBehavior): void {
    this.trainingBehavior = b;
  }

  private nextRand(): number {
    this.rng = (this.rng * 1664525 + 1013904223) >>> 0;
    return this.rng / 4294967296;
  }

  private isAttacking(f: FighterState): boolean {
    return (
      f.action === 'atk1' ||
      f.action === 'atk2' ||
      f.action === 'atk3' ||
      f.action === 'skill1' ||
      f.action === 'skill2' ||
      f.action === 'ult'
    );
  }

  private isInRecovery(f: FighterState): boolean {
    if (!this.isAttacking(f)) return false;
    return f.actionTimer > f.actionDuration * 0.55;
  }

  public sample(snapshot: MatchSnapshot, slot: 0 | 1, dt: number): InputSnapshot {
    if (snapshot.phase !== 'fighting') {
      return { ...EMPTY_INPUT };
    }

    const self = snapshot.fighters[slot];
    const opp = snapshot.fighters[slot === 0 ? 1 : 0];
    const spec = CHARACTERS[self.characterId];
    const inp: InputSnapshot = { ...EMPTY_INPUT };

    // Training mode dummy modes
    if (snapshot.mode === 'training') {
      if (this.trainingBehavior === 'idle') return inp;
      if (this.trainingBehavior === 'guard') {
        const awayLeft = opp.x >= self.x;
        inp.left = awayLeft;
        inp.right = !awayLeft;
        return inp;
      }
    }

    const dx = opp.x - self.x;
    const dist = Math.abs(dx);
    const oppIsLeft = dx < 0;
    const towardLeft = oppIsLeft;
    const awayLeft = !oppIsLeft;

    const reactionScale = this.difficulty === 'hard' ? 0.65 : this.difficulty === 'easy' ? 1.65 : 1.05;
    this.decisionTimer -= dt;
    this.comboStepTimer -= dt;
    this.blockHoldTimer = Math.max(0, this.blockHoldTimer - dt);

    // 1. Reactive combo chain (and recovery-cancel into Ultimate on confirmed hits)
    if ((self.action === 'atk1' || self.action === 'atk2') && this.comboStepTimer <= 0 && dist < 58) {
      if (self.action === 'atk2' && self.ult >= self.maxUlt && this.difficulty !== 'easy') {
        inp.ultPressed = true;
        return inp;
      }
      const chainChance = this.difficulty === 'easy' ? 0.38 : this.difficulty === 'hard' ? 0.92 : 0.72;
      if (this.nextRand() < chainChance) {
        inp.lightPressed = true;
        this.comboStepTimer = 0.14;
      }
    }

    // 2. Immediate threat detection (incoming projectile or close attack startup)
    const incomingProj = snapshot.projectiles.some(
      (p) =>
        p.ownerSlot !== slot &&
        Math.abs(p.x - self.x) < 76 &&
        Math.abs(p.y - (self.y - 20)) < 38
    );
    const oppAttackingClose = dist < 64 && this.isAttacking(opp) && !this.isInRecovery(opp);
    const oppWhiffedClose = dist < 82 && this.isInRecovery(opp);

    // Continue active block hold if mid-threat
    if (this.blockHoldTimer > 0 && (incomingProj || oppAttackingClose)) {
      inp.left = awayLeft;
      inp.right = !awayLeft;
      return inp;
    }

    // 3. Whiff punish opportunity!
    if (oppWhiffedClose && self.action === 'idle' && this.difficulty !== 'easy') {
      if (dist > 50 && self.dashCooldownTimer <= 0 && this.nextRand() < 0.55) {
        inp.dashPressed = true;
        inp.left = towardLeft;
        inp.right = !towardLeft;
        return inp;
      }
      if (dist <= 52) {
        inp.lightPressed = true;
        this.comboStepTimer = 0.14;
        return inp;
      }
    }

    if (this.decisionTimer <= 0) {
      this.decisionTimer = (0.11 + this.nextRand() * 0.15) * reactionScale;
      const roll = this.nextRand();
      const lowHp = self.hp / self.maxHp < 0.35;
      const base = spec.spriteBase;
      const isZoner = base === 'gojo' || base === 'nobara';
      const canCounter = base === 'yuji' || base === 'gojo';
      const isGapCloser = base === 'yuji';
      const isBruiser = base === 'megumi' || base === 'nobara' || base === 'sukuna';

      // Clutch or mid-range Ultimate activation
      if (self.ult >= self.maxUlt && dist < 210 && roll < (this.difficulty === 'easy' ? 0.35 : 0.78)) {
        inp.ultPressed = true;
        return inp;
      }

      // Defensive reaction: active Back-to-Block, Skill 2 counter/repel, or backdash
      if (incomingProj || oppAttackingClose) {
        const blockRate = this.difficulty === 'hard' ? 0.72 : this.difficulty === 'normal' ? 0.44 : 0.18;
        if (roll < blockRate) {
          if (self.ce >= spec.skill2.ceCost && canCounter && roll < 0.32) {
            inp.skill2Pressed = true;
            return inp;
          }
          this.blockHoldTimer = 0.24;
          inp.left = awayLeft;
          inp.right = !awayLeft;
          return inp;
        }
        if (self.dashCooldownTimer <= 0 && (lowHp || roll < 0.6)) {
          inp.dashPressed = true;
          inp.left = awayLeft;
          inp.right = !awayLeft;
          return inp;
        }
      }

      // Archetype spacing & footsies
      
      const preferredMin = isZoner ? 84 : 24;
      const preferredMax = isZoner ? 175 : 46;

      if (dist > preferredMax) {
        this.strafeDir = towardLeft ? -1 : 1;
        // Dash-in or Renji gap-closer
        if (dist > 105 && isGapCloser && self.ce >= spec.skill1.ceCost && roll < 0.45) {
          inp.skill1Pressed = true;
        } else if (dist > 115 && self.dashCooldownTimer <= 0 && roll < (this.difficulty === 'hard' ? 0.48 : 0.28)) {
          inp.dashPressed = true;
          inp.left = towardLeft;
          inp.right = !towardLeft;
          return inp;
        }
      } else if (dist < preferredMin) {
        // Zoner creates space with backdash / micro-backstep
        this.strafeDir = awayLeft ? -1 : 1;
        if (isZoner && self.dashCooldownTimer <= 0 && roll < 0.42) {
          inp.dashPressed = true;
          inp.left = awayLeft;
          inp.right = !awayLeft;
          return inp;
        }
      } else {
        // Footsies micro-strafe in and out of threat range
        this.strafeDir = roll < 0.28 ? 0 : roll < 0.65 ? (towardLeft ? -1 : 1) : (awayLeft ? -1 : 1);
      }

      // Offensive mixups based on distance & CE
      const reserveCe = lowHp ? 30 : 0;
      if (dist < 48 && roll < (this.difficulty === 'easy' ? 0.48 : 0.80)) {
        inp.lightPressed = true;
        this.comboStepTimer = 0.14;
      } else if (
        dist >= 44 &&
        dist < 220 &&
        self.ce >= spec.skill1.ceCost + reserveCe &&
        roll < 0.48
      ) {
        inp.skill1Pressed = true;
      } else if (
        dist < 95 &&
        self.ce >= spec.skill2.ceCost &&
        isBruiser &&
        roll < 0.36
      ) {
        inp.skill2Pressed = true;
      }

      // Anti-air or aerial approach
      if (opp.y < self.y - 30 && self.grounded && roll < 0.45) {
        inp.jumpPressed = true;
      } else if (dist > 70 && dist < 130 && self.grounded && roll < 0.12) {
        inp.jumpPressed = true;
      }
    }

    if (this.strafeDir < 0) inp.left = true;
    if (this.strafeDir > 0) inp.right = true;

    return inp;
  }
}
