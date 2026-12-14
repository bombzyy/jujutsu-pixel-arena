import {
  createBiped,
  createClothTail,
  liveStyle,
  Z,
} from '../../pixelcore/pixelcore.js';
import { CharacterId, FighterState } from '../types';
import {
  JIN_BLADE,
  OUTLINE_INK,
  RENJI_GLOW,
  rigVariantOf,
  SORA_TOP,
  sorcererRampsFor,
  YUZUHA_GLOW,
} from './SorcererPalettes';

export interface SorcererRigInstance {
  characterId: CharacterId;
  H: number;
  R: any;
  cloth: any;
  attackEnergy: number; // 0..1 active glow intensity
  actionProgress: number;
  actionName: string;
  poseVec: Float64Array;
}

const TAU = Math.PI * 2;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * Builds an articulated pixelcore biped rig + flowing cloth tail + custom hair/weapon parts
 * for one of our 4 JJK-inspired sorcerers.
 */
export function createSorcererRig(
  characterId: CharacterId,
  H = 44,
  opts: { isPortrait?: boolean; z?: number } = {}
): SorcererRigInstance {
  const ramps = sorcererRampsFor(characterId);
  const variant = rigVariantOf(characterId);
  const isPortrait = !!opts.isPortrait;
  const zDepth = opts.z ?? Z.HERO;

  const extraParts: Record<string, any> = {
    hairCrown: { ramp: ramps.hair, layer: 'head', join: 'hair' },
    collar: { ramp: ramps.accent, layer: 'body' },
  };

  if (variant === 'renji') {
    extraParts.gauntlet = { ramp: RENJI_GLOW, layer: 'front', flat: false };
    extraParts.gauntletFar = { ramp: RENJI_GLOW, layer: 'back', dim: 1 };
  } else if (variant === 'sora') {
    extraParts.blindfold = { ramp: SORA_TOP, layer: 'head' };
    extraParts.eyeSlit = { ramp: ramps.glow, layer: 'head', flat: true };
    extraParts.halo = { ramp: ramps.glow, layer: 'back', flat: true };
  } else if (variant === 'jin') {
    extraParts.horns = { ramp: ramps.accent, layer: 'head', flat: false };
    extraParts.cleaver = { ramp: JIN_BLADE, layer: 'front', finish: 'metal' };
    extraParts.bladeEdge = { ramp: ramps.accent, layer: 'front', flat: true };
  } else if (variant === 'yuzuha') {
    extraParts.hairpin = { ramp: ramps.accent, layer: 'head', flat: true };
    extraParts.pistol = { ramp: JIN_BLADE, layer: 'front', finish: 'metal' };
    extraParts.charmBack = { ramp: YUZUHA_GLOW, layer: 'back', flat: true };
    extraParts.charmFront = { ramp: YUZUHA_GLOW, layer: 'front', flat: true };
  }

  let currentEnergy = 0;
  let currentAction = 'idle';

  const R = createBiped({
    H,
    skin: ramps.skin,
    top: ramps.top,
    legs: ramps.legs,
    hair: ramps.hair,
    over: variant === 'yuzuha' || variant === 'jin' ? ramps.accent : undefined,
    overSpan: [0.56, 0.36],
    outline: OUTLINE_INK,
    head: isPortrait ? 0.31 : 0.31,
    build: variant === 'jin' ? 1.18 : variant === 'sora' ? 0.94 : variant === 'yuzuha' ? 0.92 : 1.04,
    hem: variant === 'sora' ? 0.22 : variant === 'jin' ? 0.27 : 0.38,
    hairLen: variant === 'yuzuha' ? 0.26 : variant === 'jin' ? 0.14 : 0.06,
    belt: true,
    folds: 3,
    brow: ramps.hair[0],
    face: {
      lift: 1,
      eye: OUTLINE_INK,
      white: ramps.skin[ramps.skin.length - 1],
      mouth: ramps.skin[1],
    },
    eyes: characterId !== 'sora',
    z: zDepth,
    smooth: isPortrait,
    shadow: isPortrait ? false : true,
    parts: extraParts,
    add(fig: any, J: any, layer: string) {
      const hr = J.headR;
      const hu = J.headU;
      const hv = J.headV;

      if (layer === 'head') {
        if (variant === 'renji') {
          // Spiky anime hair crown + messy forehead bangs
          const spikes = [
            [-0.8, 0.5, -1.45, 1.15],
            [-0.4, 0.7, -0.75, 1.55],
            [0.05, 0.8, 0.0, 1.68],
            [0.45, 0.7, 0.78, 1.5],
            [0.75, 0.45, 1.35, 1.05],
          ];
          for (const [u0, v0, u1, v1] of spikes) {
            fig.capsule(hu + u0 * hr, hv + v0 * hr, hu + u1 * hr, hv + v1 * hr, 0.28 * hr, 0.09 * hr, fig.part.hairCrown);
          }
          fig.capsule(hu + 0.55 * hr, hv + 0.5 * hr, hu + 0.85 * hr, hv + 0.05 * hr, 0.22 * hr, 0.08 * hr, fig.part.hairCrown);
        } else if (variant === 'sora') {
          // Tall swept silver spikes + dark blindfold + glowing cyan Six-Eyes slit
          const spikes = [
            [-0.7, 0.5, -1.2, 1.35],
            [-0.3, 0.75, -0.45, 1.85],
            [0.15, 0.8, 0.2, 1.95],
            [0.55, 0.7, 0.85, 1.65],
            [0.8, 0.4, 1.25, 1.15],
          ];
          for (const [u0, v0, u1, v1] of spikes) {
            fig.capsule(hu + u0 * hr, hv + v0 * hr, hu + u1 * hr, hv + v1 * hr, 0.3 * hr, 0.09 * hr, fig.part.hairCrown);
          }
          fig.z(0);
          fig.solid(1.05);
          fig.capsule(hu - 0.85 * hr, hv + 0.05 * hr, hu + 0.92 * hr, hv + 0.1 * hr, 0.38 * hr, 0.36 * hr, fig.part.blindfold);
          fig.solid(0);
          if (fig.front > -0.25) {
            fig.z(hr * 0.42);
            fig.capsule(hu + 0.55 * hr, hv + 0.08 * hr, hu + 0.85 * hr, hv + 0.12 * hr, 0.14 * hr, 0.1 * hr, fig.part.eyeSlit);
            fig.z(0);
          }
        } else if (variant === 'jin') {
          // Swept dark spikes + twin curved violet cursed horns
          const spikes = [
            [-0.8, 0.45, -1.3, 1.1],
            [-0.35, 0.7, -0.5, 1.45],
            [0.2, 0.75, 0.35, 1.45],
            [0.65, 0.5, 1.1, 1.15],
          ];
          for (const [u0, v0, u1, v1] of spikes) {
            fig.capsule(hu + u0 * hr, hv + v0 * hr, hu + u1 * hr, hv + v1 * hr, 0.28 * hr, 0.1 * hr, fig.part.hairCrown);
          }
          fig.z(hr * 0.58);
          fig.capsule(hu + 0.15 * hr, hv + 0.65 * hr, hu + 0.55 * hr, hv + 1.85 * hr, 0.22 * hr, 0.07 * hr, fig.part.horns);
          fig.z(-hr * 0.58);
          fig.capsule(hu - 0.1 * hr, hv + 0.65 * hr, hu - 0.5 * hr, hv + 1.8 * hr, 0.2 * hr, 0.07 * hr, fig.part.horns);
          fig.z(0);
        } else if (variant === 'yuzuha') {
          // Side ponytail + gold hairpin
          fig.capsule(hu - 0.65 * hr, hv + 0.55 * hr, hu - 1.35 * hr, hv - 0.9 * hr, 0.34 * hr, 0.14 * hr, fig.part.hairCrown);
          fig.capsule(hu + 0.2 * hr, hv + 0.7 * hr, hu + 0.85 * hr, hv + 0.35 * hr, 0.26 * hr, 0.12 * hr, fig.part.hairCrown);
          fig.z(hr * 0.65);
          fig.ellipse(hu - 0.35 * hr, hv + 0.48 * hr, 0.24 * hr, 0.24 * hr, fig.part.hairpin);
          fig.z(0);
        }
      } else if (layer === 'body') {
        // Stylized high jujutsu collar
        fig.capsule(J.neckU - 0.09 * H, J.neckV - 0.03 * H, J.neckU + 0.1 * H, J.neckV + 0.02 * H, 0.045 * H, 0.045 * H, fig.part.collar);
      } else if (layer === 'back') {
        if (variant === 'sora') {
          // Orbital Infinity halo ring behind shoulders
          const cx = J.chestU - 0.08 * H;
          const cy = J.chestV + 0.06 * H;
          const rad = 0.17 * H;
          for (let i = 0; i < 6; i++) {
            const a0 = (i / 6) * TAU;
            const a1 = ((i + 0.7) / 6) * TAU;
            fig.capsule(
              cx + Math.cos(a0) * rad,
              cy + Math.sin(a0) * rad,
              cx + Math.cos(a1) * rad,
              cy + Math.sin(a1) * rad,
              0.022 * H,
              0.022 * H,
              fig.part.halo
            );
          }
        } else if (variant === 'yuzuha') {
          // Orbiting shikigami talisman card behind shoulder
          fig.capsule(J.chestU - 0.18 * H, J.chestV + 0.08 * H, J.chestU - 0.18 * H, J.chestV + 0.19 * H, 0.045 * H, 0.045 * H, fig.part.charmBack);
        } else if (variant === 'renji' && currentEnergy > 0.2) {
          fig.capsule(J.handU[1], J.handV[1], J.handU[1] + 0.03 * H, J.handV[1], 0.06 * H, 0.05 * H, fig.part.gauntletFar);
        }
      } else if (layer === 'front') {
        if (variant === 'renji') {
          const gr = (0.052 + currentEnergy * 0.032) * H;
          fig.capsule(J.handU[0], J.handV[0], J.handU[0] + 0.04 * H, J.handV[0], gr, gr * 0.85, fig.part.gauntlet);
        } else if (variant === 'jin') {
          // Heavy serrated Obsidian Cursed Cleaver extending from near hand along forearm vector
          const du = J.handU[0] - J.elU[0];
          const dv = J.handV[0] - J.elV[0];
          const len = Math.hypot(du, dv) || 1;
          const dirU = currentAction === 'idle' ? 0.85 : du / len;
          const dirV = currentAction === 'idle' ? 0.52 : dv / len;
          const bLen = 0.44 * H;
          const tipU = J.handU[0] + dirU * bLen;
          const tipV = J.handV[0] + dirV * bLen;
          fig.capsule(J.handU[0], J.handV[0], tipU, tipV, 0.038 * H, 0.068 * H, fig.part.cleaver);
          fig.capsule(J.handU[0] + dirU * 0.08 * H, J.handV[0] + dirV * 0.08 * H, tipU, tipV, 0.015 * H, 0.025 * H, fig.part.bladeEdge);
        } else if (variant === 'yuzuha') {
          const du = J.handU[0] - J.elU[0];
          const dv = J.handV[0] - J.elV[0];
          const len = Math.hypot(du, dv) || 1;
          const dirU = currentAction === 'idle' ? 0.96 : du / len;
          const dirV = currentAction === 'idle' ? 0.1 : dv / len;
          fig.capsule(
            J.handU[0],
            J.handV[0],
            J.handU[0] + dirU * 0.16 * H,
            J.handV[0] + dirV * 0.16 * H,
            0.03 * H,
            0.024 * H,
            fig.part.pistol
          );
          fig.capsule(J.handU[0] + 0.08 * H, J.handV[0] + 0.12 * H, J.handU[0] + 0.08 * H, J.handV[0] + 0.21 * H, 0.032 * H, 0.032 * H, fig.part.charmFront);
        }
      }
    },
  });

  const cloth = isPortrait
    ? null
    : createClothTail({
        joint: 'neck',
        ramp: ramps.accent,
        n: 6,
        w0: Math.max(2, Math.round(0.08 * H)),
        w1: 1,
        breeze: 28,
        carry: 0.45,
        z: zDepth + 0.01,
      });

  const instance: SorcererRigInstance = {
    characterId,
    H,
    R,
    cloth,
    attackEnergy: 0,
    actionProgress: 0,
    actionName: 'idle',
    poseVec: new Float64Array(16),
  };

  // Expose live state to the add() closure safely without allocation
  const origBuild = R.build.bind(R);
  R.build = () => {
    currentEnergy = instance.attackEnergy;
    currentAction = instance.actionName;
    origBuild();
  };

  return instance;
}

/**
 * Drives the articulated pixelcore biped rig from CombatSimulation's FighterState.
 * Every movement and attack has its own distinct IK hand/foot targets, torso bow, lean, and squash.
 */
export function updateSorcererRig(
  inst: SorcererRigInstance,
  f: FighterState,
  time: number,
  dt: number
): void {
  const { R, H, cloth } = inst;
  const variant = rigVariantOf(inst.characterId);
  const p = R.pose;
  const dur = Math.max(0.01, f.actionDuration);
  const t = clamp(f.actionTimer / dur, 0, 1);

  inst.actionName = f.action;
  inst.actionProgress = t;
  inst.attackEnergy =
    f.action === 'atk1' || f.action === 'atk2' || f.action === 'atk3' || f.action === 'skill1' || f.action === 'skill2' || f.action === 'ult'
      ? Math.sin(t * Math.PI)
      : f.counterWindowTimer > 0
      ? 1
      : 0;

  p.turn = f.facing;
  p.yaw = NaN;
  p.dx = f.x - Math.round(f.x);
  p.sy = 1;
  p.crouch = 0;
  p.bow = 0;
  p.lean = 0;
  p.bob = 0;
  p.nod = 0;
  p.toe = 0;
  p.breath = 0;
  p.blink = 0;
  p.feet[0] = NaN;
  p.feet[1] = NaN;
  p.feet[2] = NaN;
  p.feet[3] = NaN;

  const shV = R.dims.shV;

  switch (f.action) {
    case 'idle': {
      p.legs = 'free';
      p.feet[0] = 0.14 * H;
      p.feet[1] = 0;
      p.feet[2] = -0.14 * H;
      p.feet[3] = 0;
      const sway = Math.sin(time * 4.2 + f.slot * 1.4);
      p.breath = Math.round(Math.sin(time * 2.3 + f.slot));
      p.blink = Math.floor(time * 60) % 210 < 5 ? 1 : 0;
      p.bow = 0.08 + sway * 0.03;
      p.crouch = 0.04 * H;
      p.hands[0] = 0.25 * H;
      p.hands[1] = shV - 0.08 * H + sway * 1.2;
      p.hands[2] = 0.12 * H;
      p.hands[3] = shV - 0.12 * H - sway * 1.2;
      break;
    }

    case 'run': {
      p.legs = 'walk';
      p.halfStride = 0.24 * H;
      p.stride = (time * 3.1) % 1;
      p.bow = 0.22;
      p.lean = 0.14;
      p.crouch = 0.05 * H;
      const a0 = 0.35 + 0.9 * Math.cos(TAU * p.stride + Math.PI);
      const a1 = 0.35 + 0.9 * Math.cos(TAU * p.stride);
      const r = R.dims.la * 1.5;
      p.hands[0] = R.dims.shNear + Math.sin(a0) * r;
      p.hands[1] = shV - Math.cos(a0) * r;
      p.hands[2] = R.dims.shFar + Math.sin(a1) * r;
      p.hands[3] = shV - Math.cos(a1) * r;
      break;
    }

    case 'jump': {
      p.legs = 'free';
      p.sy = 1.06;
      p.toe = 1;
      p.bow = -0.05;
      p.feet[0] = 0.18 * H;
      p.feet[1] = 0.24 * H;
      p.feet[2] = -0.18 * H;
      p.feet[3] = 0.1 * H;
      p.hands[0] = 0.22 * H;
      p.hands[1] = shV + 0.18 * H;
      p.hands[2] = -0.14 * H;
      p.hands[3] = shV + 0.12 * H;
      break;
    }

    case 'fall': {
      p.legs = 'free';
      p.toe = 0.75;
      p.bow = 0.1;
      p.feet[0] = 0.12 * H;
      p.feet[1] = 0.08 * H;
      p.feet[2] = -0.1 * H;
      p.feet[3] = 0.14 * H;
      p.hands[0] = 0.24 * H;
      p.hands[1] = shV + 0.14 * H;
      p.hands[2] = -0.2 * H;
      p.hands[3] = shV + 0.16 * H;
      break;
    }

    case 'dash': {
      p.legs = 'free';
      p.sy = 0.92;
      p.bow = 0.56;
      p.lean = 0.26;
      p.crouch = 0.18 * H;
      p.toe = 0.9;
      p.feet[0] = 0.12 * H;
      p.feet[1] = 0.08 * H;
      p.feet[2] = -0.32 * H;
      p.feet[3] = 0.16 * H;
      p.hands[0] = 0.34 * H;
      p.hands[1] = shV - 0.12 * H;
      p.hands[2] = -0.28 * H;
      p.hands[3] = shV - 0.08 * H;
      break;
    }

    case 'block': {
      p.legs = 'free';
      p.crouch = 0.12 * H;
      p.bow = -0.06;
      p.feet[0] = 0.16 * H;
      p.feet[1] = 0;
      p.feet[2] = -0.18 * H;
      p.feet[3] = 0;
      p.hands[0] = 0.24 * H;
      p.hands[1] = shV + 0.08 * H;
      p.hands[2] = 0.18 * H;
      p.hands[3] = shV + 0.02 * H;
      break;
    }

    case 'atk1': {
      // Quick jab / horizontal cleave: windup -> full extension -> retract
      p.legs = 'free';
      const thrust = t < 0.28 ? -t / 0.28 : t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
      p.bow = lerp(0, 0.28, Math.max(0, thrust));
      p.lean = Math.max(0, thrust) * 0.14;
      p.crouch = 0.06 * H;
      p.feet[0] = (0.14 + Math.max(0, thrust) * 0.12) * H;
      p.feet[1] = 0;
      p.feet[2] = -0.18 * H;
      p.feet[3] = 0;
      p.hands[0] = (0.16 + thrust * 0.32) * H;
      p.hands[1] = shV - 0.02 * H;
      p.hands[2] = (-0.06 - thrust * 0.12) * H;
      p.hands[3] = shV - 0.1 * H;
      break;
    }

    case 'atk2': {
      // Rising uppercut / upward crescent slash
      p.legs = 'free';
      const swing = t < 0.25 ? 0 : Math.min(1, (t - 0.25) / 0.35);
      p.crouch = lerp(0.14 * H, 0.02 * H, swing);
      p.bow = lerp(0.24, -0.14, swing);
      p.sy = lerp(0.92, 1.07, swing);
      p.feet[0] = 0.2 * H;
      p.feet[1] = swing > 0.3 && swing < 0.8 ? 0.1 * H : 0;
      p.feet[2] = -0.18 * H;
      p.feet[3] = 0;
      p.hands[0] = lerp(0.08 * H, 0.36 * H, swing);
      p.hands[1] = lerp(shV - 0.22 * H, shV + 0.28 * H, swing);
      p.hands[2] = -0.12 * H;
      p.hands[3] = shV - 0.08 * H;
      break;
    }

    case 'atk3': {
      // Heavy combo finisher: overhead coil -> explosive smash / kick / shot
      p.legs = 'free';
      const phase = t < 0.28 ? 0 : Math.min(1, (t - 0.28) / 0.32);
      p.crouch = lerp(0.04 * H, 0.14 * H, phase);
      p.bow = lerp(-0.22, 0.46, phase);
      p.lean = phase * 0.22;
      p.feet[0] = lerp(0.1 * H, 0.28 * H, phase);
      p.feet[1] = 0;
      p.feet[2] = -0.22 * H;
      p.feet[3] = 0;
      if (variant === 'renji') {
        // High flying ember kick + follow-through
        p.feet[0] = lerp(0.06 * H, 0.42 * H, phase);
        p.feet[1] = lerp(0.06 * H, 0.32 * H, phase);
        p.bow = lerp(0.1, -0.28, phase);
      }
      p.hands[0] = lerp(-0.08 * H, 0.48 * H, phase);
      p.hands[1] = lerp(shV + 0.3 * H, shV - 0.1 * H, phase);
      p.hands[2] = lerp(0.12 * H, -0.22 * H, phase);
      p.hands[3] = shV + 0.06 * H;
      break;
    }

    case 'skill1': {
      // Signature Technique 1 (lunge punch / singularity orb / rift slash / spirit volley)
      p.legs = 'free';
      const k = clamp(t * 2.2, 0, 1);
      p.crouch = 0.1 * H;
      p.bow = variant === 'renji' ? 0.5 : 0.22 * k;
      p.lean = variant === 'renji' ? 0.28 : 0.12;
      p.feet[0] = 0.22 * H;
      p.feet[1] = 0;
      p.feet[2] = -0.24 * H;
      p.feet[3] = 0;
      p.hands[0] = lerp(0.04 * H, 0.48 * H, k);
      p.hands[1] = shV - 0.01 * H;
      p.hands[2] = lerp(0.06 * H, 0.34 * H, k);
      p.hands[3] = shV - 0.05 * H;
      break;
    }

    case 'skill2': {
      // Signature Technique 2 (Black Spark guard / Null Pulse repel / Shadow Eruption / Seal Trap)
      p.legs = 'free';
      const k = Math.sin(t * Math.PI);
      p.crouch = 0.12 * H;
      p.bow = variant === 'jin' ? 0.45 * k : -0.06;
      p.feet[0] = 0.2 * H;
      p.feet[1] = 0;
      p.feet[2] = -0.2 * H;
      p.feet[3] = 0;
      if (variant === 'sora') {
        // Arms flung wide outward for Null Pulse
        p.hands[0] = (0.2 + 0.26 * k) * H;
        p.hands[1] = shV + 0.08 * H;
        p.hands[2] = (-0.18 - 0.22 * k) * H;
        p.hands[3] = shV + 0.08 * H;
      } else if (variant === 'jin') {
        // Ground slam summoning spikes
        p.hands[0] = 0.32 * H;
        p.hands[1] = lerp(shV + 0.24 * H, 0.12 * H, Math.min(1, t * 2));
        p.hands[2] = -0.1 * H;
        p.hands[3] = shV;
      } else {
        p.hands[0] = 0.26 * H;
        p.hands[1] = shV + 0.06 * H;
        p.hands[2] = 0.18 * H;
        p.hands[3] = shV + 0.04 * H;
      }
      break;
    }

    case 'ult': {
      // Domain Expansion: 0..0.4 Domain Hand-Sign -> 0.4..1.0 Explosive Unleash!
      p.legs = 'free';
      if (t < 0.4) {
        p.crouch = 0.06 * H;
        p.bow = -0.05;
        p.feet[0] = 0.14 * H;
        p.feet[1] = 0;
        p.feet[2] = -0.14 * H;
        p.feet[3] = 0;
        // Hands clasped in center for Domain Hand-Sign
        p.hands[0] = 0.22 * H;
        p.hands[1] = shV + 0.08 * H;
        p.hands[2] = 0.2 * H;
        p.hands[3] = shV + 0.07 * H;
      } else {
        const u = Math.min(1, (t - 0.4) / 0.35);
        p.bow = 0.36 * u;
        p.lean = 0.22 * u;
        p.feet[0] = 0.26 * H;
        p.feet[1] = 0;
        p.feet[2] = -0.24 * H;
        p.feet[3] = 0;
        p.hands[0] = lerp(0.1 * H, 0.5 * H, u);
        p.hands[1] = shV + 0.02 * H;
        p.hands[2] = -0.22 * H;
        p.hands[3] = shV + 0.12 * H;
      }
      break;
    }

    case 'hitstun': {
      p.legs = 'free';
      p.bow = -0.32;
      p.nod = -0.25;
      p.crouch = 0.08 * H;
      p.feet[0] = 0.16 * H;
      p.feet[1] = 0;
      p.feet[2] = -0.12 * H;
      p.feet[3] = 0;
      p.hands[0] = -0.18 * H;
      p.hands[1] = shV + 0.15 * H;
      p.hands[2] = 0.22 * H;
      p.hands[3] = shV + 0.12 * H;
      break;
    }

    case 'ko': {
      p.legs = 'free';
      const fallT = Math.min(1, f.actionTimer * 3.5);
      p.crouch = lerp(0.1 * H, 0.56 * H, fallT);
      p.bow = lerp(-0.3, 1.32, fallT);
      p.feet[0] = -0.1 * H;
      p.feet[1] = 0.04 * H;
      p.feet[2] = -0.26 * H;
      p.feet[3] = 0.06 * H;
      p.hands[0] = -0.22 * H;
      p.hands[1] = shV - 0.18 * H;
      p.hands[2] = -0.12 * H;
      p.hands[3] = shV - 0.24 * H;
      break;
    }
  }

  R.build();

  if (cloth) {
    cloth.follow(R, f.x, f.y, dt, f.vx, f.vy);
  }
}

const S_GLOW_AURA = liveStyle({ z: Z.HERO - 0.01, occ: 0, emis: 190, emisGI: 90, outline: null, shade: 'flat' });

export function drawSorcererRig(
  inst: SorcererRigInstance,
  r: any,
  f: FighterState
): void {
  const rx = Math.round(f.x);
  const ry = Math.round(f.y);

  // Flowing scarf/ribbon behind the body
  if (inst.cloth) {
    inst.cloth.draw(r, Z.HERO + 0.02);
  }

  inst.R.draw(r, rx, ry, Z.HERO, f.slot === 0 ? 'p1' : 'p2');

  if (inst.cloth) {
    inst.cloth.drawFront(r, Z.HERO - 0.01);
  }

  // Subtle emissive energy dot on active hand / counter stance so the bloom & light respond
  if (inst.attackEnergy > 0.25) {
    const out = new Float64Array(2);
    inst.R.at(inst.R.J.handU[0], inst.R.J.handV[0], out);
    const ramps = sorcererRampsFor(inst.characterId);
    r.batch.style(S_GLOW_AURA);
    r.batch.circle(rx + out[0], ry + out[1], 2.5, ramps.glow[ramps.glow.length - 1]);
  }
}
