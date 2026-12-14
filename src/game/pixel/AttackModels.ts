import {
  hexToLinear,
  liveStyle,
  Z,
} from '../../pixelcore/pixelcore.js';
import { CHARACTERS } from '../characters/registry';
import { hasCharacterSpriteSheet } from '../sprites/GojoSpriteRenderer';
import { DomainState, FighterState, MatchSnapshot, ProjectileEntity } from '../types';
import {
  JIN_BLADE,
  OUTLINE_INK,
  RENJI_GLOW,
  SORA_GLOW,
  rigVariantOf,
  sorcererRampsFor,
  YUZUHA_GOLD,
  YUZUHA_GLOW,
} from './SorcererPalettes';
import { ARENA_GROUND_Y } from './PixelStages';

const S_PROJ = liveStyle({ z: Z.HERO - 0.02, occ: 0, emis: 170, emisGI: 80, outline: OUTLINE_INK, shade: 'round' });
const S_CORE = liveStyle({ z: Z.HERO - 0.03, occ: 0, emis: 230, emisGI: 100, outline: null, shade: 'flat' });
const S_SPIKE = liveStyle({ z: Z.ACTOR, occ: 0, emis: 90, emisGI: 40, outline: OUTLINE_INK, shade: 'round' });

const TMP_LIGHT = { x: 0, y: 0, color: [1, 1, 1], intensity: 1, radius: 70, kind: 'point' };

function hexNum(s: string): number {
  return parseInt(s.replace('#', ''), 16);
}

/**
 * Renders melee swing slash models, guard barriers, projectiles, Domain sigils,
 * and dynamic 2D point lights using pixelcore's batch + fx + light system.
 */
export function drawCombatModelsAndLights(
  r: any,
  snap: MatchSnapshot,
  time: number
): void {
  const b = r.batch;
  const fx = r.fx;

  // 1. Domain Expansion geometric cursed floor sigils & energy pillars
  if (snap.domain) {
    drawDomainVisuals(fx, r, snap.domain, snap.fighters[snap.domain.casterSlot], time);
  }

  // 2. Fighter attack slash arcs, guard barriers, and active technique lights
  for (const f of snap.fighters) {
    drawFighterAttackEffects(b, fx, r, f, time);
  }

  // 3. Pixel-modeled projectiles & beams
  for (const p of snap.projectiles) {
    drawProjectileModel(b, fx, r, p, time);
  }

  fx.style({ blend: 'alpha', lit: false, gain: 1, z: 0, on: null, absorb: 1 });
}

function drawDomainVisuals(
  fx: any,
  r: any,
  domain: DomainState,
  caster: FighterState,
  time: number
): void {
  const spec = CHARACTERS[domain.characterId];
  const accHex = hexNum(spec.colors.domainAccent);
  const cx = Math.round(caster.x);
  const cy = ARENA_GROUND_Y;
  const pulse = 58 + Math.sin(time * 5) * 6;

  fx.style({ blend: 'add', lit: false, gain: 1.4, z: 0, on: null });
  fx.ring(cx, cy + 1, pulse, 2, accHex, 0.85, 0.22);
  fx.ring(cx, cy + 1, pulse * 0.7, 1, 0xffffff, 0.7, 0.22);

  // Rotating cursed sigil spokes
  for (let i = 0; i < 6; i++) {
    const a = time * 1.4 + (i * Math.PI) / 3;
    const x1 = cx + Math.cos(a) * pulse;
    const y1 = cy + 1 + Math.sin(a) * pulse * 0.22;
    fx.line(cx, cy + 1, x1, y1, 1, accHex, 0.65);
    fx.star(x1, y1, 4, 0xffffff, 0.85, 1);
  }

  // Domain flash veil
  if (domain.flashTimer > 0) {
    const alpha = Math.min(0.65, (domain.flashTimer / 0.48) * 0.65);
    fx.rect(0, 0, 720, 270, accHex, alpha);
  }

  TMP_LIGHT.x = cx;
  TMP_LIGHT.y = cy - 28;
  TMP_LIGHT.color = hexToLinear(accHex);
  TMP_LIGHT.intensity = 1.45;
  TMP_LIGHT.radius = 160;
  r.addLight(TMP_LIGHT);
}

function drawFighterAttackEffects(
  _b: any,
  fx: any,
  r: any,
  f: FighterState,
  time: number
): void {
  const ramps = sorcererRampsFor(f.characterId);
  const variant = rigVariantOf(f.characterId);
  const eColor = ramps.glow[ramps.glow.length - 1];
  const midColor = ramps.glow[1];
  const dur = Math.max(0.01, f.actionDuration);
  const t = f.actionTimer / dur;
  const usesSpriteSheet = hasCharacterSpriteSheet(f.characterId);

  // Guard / Block Barrier
  if (f.action === 'block') {
    const bx = Math.round(f.x + f.facing * 12);
    const by = Math.round(f.y - 24);
    if (!usesSpriteSheet) {
      fx.style({ blend: 'add', lit: false, gain: 1.35, z: 0 });
      fx.ring(bx, by, 16, 2, 0x6ce8ff, 0.85, 1.25);
      fx.ellipse(bx, by, 10, 14, 0x1ca8e8, 0.25);
    }
    TMP_LIGHT.x = bx;
    TMP_LIGHT.y = by;
    TMP_LIGHT.color = hexToLinear(0x5ce2ff);
    TMP_LIGHT.intensity = 0.85;
    TMP_LIGHT.radius = 60;
    r.addLight(TMP_LIGHT);
    return;
  }

  // Counter Stance (Yuji Black Spark Parry / Maki Dragon-Bone Parry)
  if (f.counterWindowTimer > 0 && !usesSpriteSheet) {
    fx.style({ blend: 'add', lit: false, gain: 1.5, z: 0 });
    const rPulse = 18 + Math.sin(time * 24) * 3;
    fx.ring(f.x, f.y - 22, rPulse, 2, 0xffaa2b, 0.9, 1);
    fx.star(f.x + f.facing * 10, f.y - 24, 6, 0xfff2a6, 0.9, 1);
  }

  // Domain Expansion windup hand-sign aura (t < 0.40)
  if (f.action === 'ult' && t < 0.4) {
    if (!usesSpriteSheet) {
      fx.style({ blend: 'add', lit: false, gain: 1.55, z: 0 });
      const p = t / 0.4;
      const rad = Math.max(6, Math.round(28 * (1 - p * 0.65)));
      fx.ring(f.x, f.y - 22, rad, 2, midColor, 0.9, 1);
      fx.ring(f.x, f.y - 22, Math.max(4, rad * 0.55), 1, 0xffffff, 0.85, 1);
      fx.star(f.x + f.facing * 6, f.y - 24, 7, eColor, 0.95, 1);
    }
    TMP_LIGHT.x = f.x;
    TMP_LIGHT.y = f.y - 24;
    TMP_LIGHT.color = hexToLinear(midColor);
    TMP_LIGHT.intensity = 1.25;
    TMP_LIGHT.radius = 95;
    r.addLight(TMP_LIGHT);
    return;
  }

  // Active Melee / Skill Slash Arcs (during active window ~ 0.22..0.72, or 0.40..0.92 for ult)
  const inActive = f.action === 'ult' ? t >= 0.4 && t <= 0.92 : t >= 0.2 && t <= 0.72;
  if (!inActive) return;

  const dir = f.facing;
  const cx = f.x + dir * 22;
  const cy = f.y - 22;
  if (usesSpriteSheet) {
    // Sprite sheet carries its own hand-drawn melee arcs & beams; keep dynamic stage lighting
    TMP_LIGHT.x = cx;
    TMP_LIGHT.y = cy;
    TMP_LIGHT.color = hexToLinear(f.action === 'skill2' ? 0xff4858 : f.action === 'ult' ? 0xb85cff : midColor);
    TMP_LIGHT.intensity = f.action === 'ult' || f.action === 'atk3' ? 1.4 : 0.95;
    TMP_LIGHT.radius = f.action === 'ult' ? 120 : 75;
    r.addLight(TMP_LIGHT);
    return;
  }
  fx.style({ blend: 'add', lit: false, gain: 1.55, z: 0 });

  if (variant === 'yuzuha' && (f.action === 'atk1' || f.action === 'atk3' || f.action === 'skill1' || f.action === 'skill2')) {
    // Golden cursed-tool muzzle flash & floating ofuda seal sigil
    const mx = f.x + dir * 18;
    const my = f.y - 23;
    fx.ring(mx, my, f.action === 'atk3' ? 14 : 9, 2, YUZUHA_GOLD[2], 0.95, 1);
    fx.star(mx + dir * 4, my, f.action === 'atk3' ? 9 : 6, 0xffffff, 0.95, 1);
    if (f.action === 'atk3' || f.action === 'skill1') {
      fx.band(mx, my, mx + dir * 24, my, 5, 1, YUZUHA_GLOW[2], 0.85);
    }
  } else if (f.action === 'atk1') {
    fx.band(f.x + dir * 10, cy, f.x + dir * 34, cy - 1, 6, 1, midColor, 0.9);
    fx.band(f.x + dir * 14, cy, f.x + dir * 32, cy - 1, 3, 1, 0xffffff, 0.95);
  } else if (f.action === 'atk2') {
    // Rising crescent slash arc
    for (let i = 0; i < 4; i++) {
      const a0 = -0.9 + i * 0.45;
      const a1 = a0 + 0.45;
      const rad = variant === 'jin' ? 26 : 22;
      fx.band(
        f.x + dir * (10 + Math.cos(a0) * rad),
        f.y - 18 + Math.sin(a0) * rad,
        f.x + dir * (10 + Math.cos(a1) * rad),
        f.y - 18 + Math.sin(a1) * rad,
        5 - i,
        3 - i * 0.5,
        i % 2 === 0 ? eColor : midColor,
        0.9
      );
    }
  } else if (f.action === 'atk3') {
    const rad = variant === 'jin' ? 29 : 25;
    for (let i = 0; i < 5; i++) {
      const a0 = -1.1 + i * 0.42;
      const a1 = a0 + 0.42;
      fx.band(
        f.x + dir * (12 + Math.cos(a0) * rad),
        f.y - 20 + Math.sin(a0) * rad,
        f.x + dir * (12 + Math.cos(a1) * rad),
        f.y - 20 + Math.sin(a1) * rad,
        7 - i * 0.8,
        5 - i * 0.8,
        i === 2 ? 0xffffff : midColor,
        0.95
      );
    }
    fx.star(cx + dir * 8, cy, 9, 0xffffff, 0.9, 2);
  } else if (f.action === 'ult') {
    if (variant === 'renji') {
      // Black Sun Barrage: dark-core solar flare orb + shock ring + rapid punch streaks
      const bx = f.x + dir * 24;
      const by = f.y - 22;
      fx.circle(bx, by, 13, RENJI_GLOW[1], 0.85);
      fx.circle(bx, by, 6, 0x160a22, 0.95);
      fx.ring(bx, by, 18 + Math.sin(time * 40) * 3, 2, 0xfff2a6, 0.95, 1);
      fx.band(f.x + dir * 10, by - 7, f.x + dir * 44, by - 4, 4, 1, RENJI_GLOW[2], 0.9);
      fx.band(f.x + dir * 10, by + 6, f.x + dir * 46, by + 4, 4, 1, 0xffffff, 0.9);
    } else if (variant === 'jin') {
      // Shrine of Severed Night: twin diagonal cursed cross-slash X-cuts
      const sx = f.x + dir * 28;
      const sy = f.y - 22;
      fx.band(sx - 20, sy - 18, sx + 20, sy + 18, 6, 2, midColor, 0.95);
      fx.band(sx - 20, sy + 18, sx + 20, sy - 18, 6, 2, 0xffffff, 0.95);
      fx.star(sx, sy, 12, eColor, 0.95, 2);
    } else {
      // Sora / Yuzuha: spatial/seal vortex ring around caster hand
      fx.ring(cx + dir * 4, cy, 16, 2, midColor, 0.95, 1);
      fx.star(cx + dir * 4, cy, 10, 0xffffff, 0.95, 2);
    }
  } else if (f.action === 'skill1' && variant === 'renji') {
    // Ember Drive fiery fist cone
    fx.band(f.x + dir * 8, cy, f.x + dir * 42, cy, 14, 2, RENJI_GLOW[1], 0.9);
    fx.band(f.x + dir * 12, cy, f.x + dir * 38, cy, 7, 1, 0xfff2a6, 0.95);
  } else if (f.action === 'skill2' && variant === 'sora') {
    // Null Pulse expanding cyan shockwave
    const pr = 16 + ((t - 0.2) / 0.52) * 34;
    fx.ring(f.x, f.y - 20, pr, 3, SORA_GLOW[2], 0.9, 0.85);
    fx.ring(f.x, f.y - 20, pr * 0.72, 1, 0xffffff, 0.8, 0.85);
  }

  // Real dynamic point light on active strikes
  TMP_LIGHT.x = cx;
  TMP_LIGHT.y = cy;
  TMP_LIGHT.color = hexToLinear(midColor);
  TMP_LIGHT.intensity = f.action === 'ult' || f.action === 'atk3' ? 1.4 : 0.95;
  TMP_LIGHT.radius = f.action === 'ult' ? 120 : 75;
  r.addLight(TMP_LIGHT);
}

function drawProjectileModel(
  b: any,
  fx: any,
  r: any,
  p: ProjectileEntity,
  time: number
): void {
  const px = Math.round(p.x);
  const py = Math.round(p.y);
  const dir = p.vx >= 0 ? 1 : -1;
  const variant = rigVariantOf(p.characterId);
  const usesSpriteSheet = hasCharacterSpriteSheet(p.characterId);

  if (p.kind === 'hollow_lance' || p.kind === 'spirit_cannon') {
    const outerCol = p.kind === 'hollow_lance' ? (usesSpriteSheet ? 0xb85cff : SORA_GLOW[1]) : YUZUHA_GLOW[1];
    const hiCol = p.kind === 'hollow_lance' ? SORA_GLOW[2] : YUZUHA_GLOW[2];
    const skipProceduralBeam = p.kind === 'hollow_lance' && p.characterId === 'satoru_gojo';
    if (!skipProceduralBeam) {
      const x0 = Math.round(p.x - p.width / 2);
      const x1 = Math.round(p.x + p.width / 2);

      fx.style({ blend: 'add', lit: false, gain: 1.7, z: 0 });
      fx.band(x0, py, x1, py, p.height, p.height * 0.85, outerCol, 0.75);
      fx.band(x0, py, x1, py, p.height * 0.55, p.height * 0.5, hiCol, 0.9);
      fx.band(x0, py, x1, py, 7, 6, 0xffffff, 1.0);

      // Crackling sparks along beam
      for (let i = 0; i < 5; i++) {
        const sx = x0 + ((i + 0.5) / 5) * p.width;
        const sy = py + Math.sin(time * 35 + i * 2.1) * (p.height * 0.45);
        fx.star(sx, sy, 5, 0xffffff, 0.9, 1);
      }
    }

    TMP_LIGHT.x = px;
    TMP_LIGHT.y = py;
    TMP_LIGHT.color = hexToLinear(outerCol);
    TMP_LIGHT.intensity = 1.65;
    TMP_LIGHT.radius = 150;
    r.addLight(TMP_LIGHT);
    return;
  }

  if (p.kind === 'singularity') {
    if (!usesSpriteSheet) {
      // Azure Singularity rotating gravity orb
      b.style(S_PROJ);
      b.circle(px, py, 9, SORA_GLOW[1]);
      b.style(S_CORE);
      b.circle(px, py, 5, SORA_GLOW[3]);

      fx.style({ blend: 'add', lit: false, gain: 1.5, z: 0 });
      fx.ring(px, py, 14 + Math.sin(time * 18) * 2, 2, SORA_GLOW[2], 0.85, 1);
      for (let i = 0; i < 4; i++) {
        const a = time * 8 + (i * Math.PI) / 2;
        fx.point(px + Math.cos(a) * 14, py + Math.sin(a) * 14, 2, 0xffffff, 0.9);
      }
    }
    TMP_LIGHT.x = px;
    TMP_LIGHT.y = py;
    TMP_LIGHT.color = hexToLinear(SORA_GLOW[2]);
    TMP_LIGHT.intensity = 1.15;
    TMP_LIGHT.radius = 85;
    r.addLight(TMP_LIGHT);
  } else if (p.kind === 'crescent') {
    if (p.characterId !== 'megumi_fushiguro') {
      // Rift / Cursed Speech crescent blade wave
      b.style(S_PROJ);
      b.capsule(px - dir * 4, py - 12, px + dir * 5, py, 3, 4, sorcererRampsFor(p.characterId).accent[2]);
      b.capsule(px + dir * 5, py, px - dir * 4, py + 12, 4, 3, sorcererRampsFor(p.characterId).accent[2]);
      b.style(S_CORE);
      b.capsule(px + dir * 1, py - 8, px + dir * 6, py, 1.5, 2, 0xffffff);
      b.capsule(px + dir * 6, py, px + dir * 1, py + 8, 2, 1.5, 0xffffff);

      fx.style({ blend: 'add', lit: false, gain: 1.4, z: 0 });
      fx.band(px - dir * 14, py, px + dir * 6, py, 18, 2, sorcererRampsFor(p.characterId).accent[1], 0.45);
    }
    TMP_LIGHT.x = px;
    TMP_LIGHT.y = py;
    TMP_LIGHT.color = hexToLinear(sorcererRampsFor(p.characterId).accent[2]);
    TMP_LIGHT.intensity = 1.05;
    TMP_LIGHT.radius = 80;
    r.addLight(TMP_LIGHT);
  } else if (p.kind === 'kunai') {
    if (p.characterId !== 'nobara_kugisaki') {
      // Sleek cursed kunai + glowing paper ribbon
      b.style(S_PROJ);
      b.capsule(px - dir * 7, py, px + dir * 3, py, 1.5, 1.5, YUZUHA_GOLD[2]);
      b.tri(px + dir * 2, py - 3, px + dir * 9, py, px + dir * 2, py + 3, JIN_BLADE[4]);
      fx.style({ blend: 'add', lit: false, gain: 1.4, z: 0 });
      fx.band(px - dir * 16, py, px - dir * 4, py, 1, 3, YUZUHA_GLOW[2], 0.8);
    }
    TMP_LIGHT.x = px;
    TMP_LIGHT.y = py;
    TMP_LIGHT.color = hexToLinear(p.characterId === 'nobara_kugisaki' ? 0x5ce8ff : YUZUHA_GLOW[2]);
    TMP_LIGHT.intensity = 0.7;
    TMP_LIGHT.radius = 52;
    r.addLight(TMP_LIGHT);
  } else if (p.kind === 'shadow_spike') {
    const baseY = ARENA_GROUND_Y;
    if (p.characterId !== 'megumi_fushiguro') {
      // 3D-faceted obsidian shadow / rubble spike erupting from ground
      const h = 34;
      b.style(S_SPIKE);
      b.tri(px - 8, baseY, px, baseY - h, px + 8, baseY, JIN_BLADE[1]);
      b.style(S_CORE);
      b.tri(px - 2, baseY - 2, px, baseY - h + 2, px + 3, baseY - 2, sorcererRampsFor(p.characterId).accent[2]);
      fx.style({ blend: 'add', lit: false, gain: 1.35, z: 0 });
      fx.star(px, baseY - h, 5, 0xffffff, 0.85, 1);
    }
    TMP_LIGHT.x = px;
    TMP_LIGHT.y = baseY - 16;
    TMP_LIGHT.color = hexToLinear(sorcererRampsFor(p.characterId).accent[2]);
    TMP_LIGHT.intensity = 0.9;
    TMP_LIGHT.radius = 65;
    r.addLight(TMP_LIGHT);
  } else if (p.kind === 'seal_trap') {
    if (p.characterId !== 'nobara_kugisaki') {
      if (p.detonated) {
        fx.style({ blend: 'add', lit: false, gain: 1.7, z: 0 });
        fx.band(px, ARENA_GROUND_Y, px, ARENA_GROUND_Y - 64, 22, 6, YUZUHA_GLOW[2], 0.9);
        fx.band(px, ARENA_GROUND_Y, px, ARENA_GROUND_Y - 64, 8, 2, 0xffffff, 1.0);
        fx.star(px, ARENA_GROUND_Y - 32, 12, YUZUHA_GOLD[3], 0.95, 2);
      } else {
        const bob = Math.round(Math.sin(time * 9) * 2);
        b.style(S_PROJ);
        b.rect(px - 5, py - 8 + bob, 10, 16, 0xfff4cc);
        b.style(S_CORE);
        b.line(px, py - 5 + bob, px, py + 5 + bob, 1, YUZUHA_GLOW[1]);
        b.line(px - 3, py - 2 + bob, px + 3, py - 2 + bob, 1, YUZUHA_GLOW[1]);
        fx.style({ blend: 'add', lit: false, gain: 1.2, z: 0 });
        fx.ring(px, py + bob, 11, 1, YUZUHA_GOLD[2], 0.75, 1);
      }
    }
    if (p.detonated) {
      TMP_LIGHT.x = px;
      TMP_LIGHT.y = ARENA_GROUND_Y - 28;
      TMP_LIGHT.color = hexToLinear(p.characterId === 'nobara_kugisaki' ? 0xff9648 : YUZUHA_GLOW[2]);
      TMP_LIGHT.intensity = 1.5;
      TMP_LIGHT.radius = 110;
      r.addLight(TMP_LIGHT);
    }
  } else if (p.kind === 'spirit_seal_rain') {
    fx.style({ blend: 'add', lit: false, gain: 1.4, z: 0 });
    const col = variant === 'jin' ? sorcererRampsFor(p.characterId).accent[2] : YUZUHA_GOLD[2];
    fx.band(px, py - 14, px, py + 6, 2, 6, col, 0.95);
    fx.point(px, py + 6, 3, 0xffffff, 1);
  }
}
