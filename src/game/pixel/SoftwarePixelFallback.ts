import { CHARACTERS } from '../characters/registry';
import { hasCharacterSpriteSheet } from '../sprites/GojoSpriteRenderer';
import { DomainState, FighterState, MatchSnapshot, ProjectileEntity, StageId } from '../types';
import { ARENA_GROUND_Y, BakedStageBundle } from './PixelStages';
import {
  JIN_BLADE,
  OUTLINE_INK,
  RENJI_GLOW,
  rigVariantOf,
  SORA_GLOW,
  sorcererRampsFor,
  YUZUHA_GOLD,
  YUZUHA_GLOW,
} from './SorcererPalettes';
import { SorcererRigInstance } from './SorcererRig';

function hexCss(n: number, alpha = 1): string {
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}

const layerCanvasCache = new WeakMap<object, HTMLCanvasElement>();

function getBakedLayerCanvas(layer: any): HTMLCanvasElement {
  let c = layerCanvasCache.get(layer);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = layer.width;
  c.height = layer.height;
  const g = c.getContext('2d')!;
  const img = new ImageData(
    new Uint8ClampedArray(layer.albedo.buffer, layer.albedo.byteOffset, layer.albedo.byteLength),
    layer.width,
    layer.height
  );
  // Baked layers encode occlusion in alpha; keep non-empty pixels opaque (alpha 255) for 2D blitting
  const d = img.data;
  const aux = layer.aux as Uint8Array;
  for (let i = 0; i < d.length; i += 4) {
    d[i + 3] = aux[i] === 0 ? 0 : 255;
  }
  g.putImageData(img, 0, 0);
  layerCanvasCache.set(layer, c);
  return c;
}

export function renderStage2D(
  ctx: CanvasRenderingContext2D,
  bundle: BakedStageBundle,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  domain: DomainState | null
): void {
  const stageId: StageId = bundle.stageId;
  const skyTop =
    stageId === 'malevolent_shrine'
      ? '#16060d'
      : stageId === 'shrine' || stageId === 'cursed_courtyard'
      ? '#0b0a1a'
      : stageId === 'overpass'
      ? '#08101c'
      : '#0c0f17';
  const skyBot =
    stageId === 'malevolent_shrine'
      ? '#3a1020'
      : stageId === 'shrine' || stageId === 'cursed_courtyard'
      ? '#261d45'
      : stageId === 'overpass'
      ? '#162b3d'
      : '#1b2333';

  const grad = ctx.createLinearGradient(0, 0, 0, viewH);
  grad.addColorStop(0, skyTop);
  grad.addColorStop(1, skyBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, viewW, viewH);

  // Subtle sky atmospheric glow
  const glowCol =
    stageId === 'malevolent_shrine'
      ? 'rgba(180, 32, 54, 0.32)'
      : stageId === 'shrine' || stageId === 'cursed_courtyard'
      ? 'rgba(90, 72, 150, 0.28)'
      : 'rgba(38, 104, 138, 0.25)';
  const rg = ctx.createRadialGradient(viewW * 0.72, viewH * 0.25, 4, viewW * 0.72, viewH * 0.25, viewH * 0.55);
  rg.addColorStop(0, glowCol);
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.imageSmoothingEnabled = false;
  for (const layer of bundle.layers) {
    const px = Array.isArray(layer.parallax) ? layer.parallax[0] : (layer.parallax ?? 1);
    const py = Array.isArray(layer.parallax) ? layer.parallax[1] : (layer.parallax ?? 1);
    const sx = Math.round((layer.x ?? 0) - camX * px);
    const sy = Math.round((layer.y ?? 0) - camY * py);
    ctx.drawImage(getBakedLayerCanvas(layer), sx, sy);
  }

  // Stage lamp warm/cyan radial halos
  for (const lamp of bundle.lamps) {
    const lx = Math.round(lamp.x - camX);
    const ly = Math.round(lamp.y - camY);
    const r = Math.round((lamp.radius ?? 90) * 0.7);
    const c = lamp.color ?? [1, 0.7, 0.3];
    const cr = Math.round(Math.min(1, Math.sqrt(Math.max(0, c[0]))) * 255);
    const cg = Math.round(Math.min(1, Math.sqrt(Math.max(0, c[1]))) * 255);
    const cb = Math.round(Math.min(1, Math.sqrt(Math.max(0, c[2]))) * 255);
    const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, r);
    lg.addColorStop(0, `rgba(${cr},${cg},${cb},0.34)`);
    lg.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = lg;
    ctx.fillRect(lx - r, ly - r, r * 2, r * 2);
  }

  // Domain Expansion atmospheric tint
  if (domain) {
    const spec = CHARACTERS[domain.characterId];
    ctx.save();
    ctx.globalAlpha = domain.flashTimer > 0 ? 0.55 : 0.34;
    ctx.fillStyle = spec.colors.domainBg;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.restore();
  }
}

function drawCapsule2D(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r0: number,
  r1: number,
  color: string,
  outlineColor?: string
): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  if (outlineColor) {
    ctx.fillStyle = outlineColor;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = Math.round(x0 + (x1 - x0) * t);
      const y = Math.round(y0 + (y1 - y0) * t);
      const r = Math.max(1, Math.round(r0 + (r1 - r0) * t) + 1);
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
  ctx.fillStyle = color;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t);
    const r = Math.max(1, Math.round(r0 + (r1 - r0) * t));
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

export function drawSorcererRig2D(
  ctx: CanvasRenderingContext2D,
  inst: SorcererRigInstance,
  f: FighterState,
  camX: number,
  camY: number
): void {
  const J = inst.R.J;
  const H = inst.H;
  const ramps = sorcererRampsFor(inst.characterId);
  const variant = rigVariantOf(inst.characterId);
  const ink = hexCss(OUTLINE_INK);
  const ox = Math.round(f.x - camX);
  const oy = Math.round(f.y - camY);
  const dir = f.facing;
  const px = (u: number) => Math.round(ox + u * dir);
  const py = (v: number) => Math.round(oy - v);

  const skin = hexCss(ramps.skin[3]);
  const top = hexCss(ramps.top[2]);
  const topHi = hexCss(ramps.top[3]);
  const legs = hexCss(ramps.legs[1]);
  const hair = hexCss(ramps.hair[2]);
  const accent = hexCss(ramps.accent[2]);
  const glow = hexCss(ramps.glow[ramps.glow.length - 1]);

  // Back halo / charm
  if (variant === 'sora') {
    ctx.strokeStyle = glow;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(px(J.chestU - 0.08 * H), py(J.chestV + 0.06 * H), Math.round(0.16 * H), 0, Math.PI * 2);
    ctx.stroke();
  }

  // Far arm & leg
  const kneeU1 = (J.hipU + J.footU[1]) * 0.5 + 0.04 * H;
  const kneeV1 = (J.hipV + J.footV[1]) * 0.5 + 0.02 * H;
  drawCapsule2D(ctx, px(J.shU[1]), py(J.shV[1]), px(J.elU[1]), py(J.elV[1]), 0.04 * H, 0.035 * H, top, ink);
  drawCapsule2D(ctx, px(J.elU[1]), py(J.elV[1]), px(J.handU[1]), py(J.handV[1]), 0.035 * H, 0.03 * H, skin, ink);
  drawCapsule2D(ctx, px(J.hipU), py(J.hipV), px(kneeU1), py(kneeV1), 0.05 * H, 0.04 * H, legs, ink);
  drawCapsule2D(ctx, px(kneeU1), py(kneeV1), px(J.footU[1]), py(J.footV[1]), 0.04 * H, 0.035 * H, legs, ink);

  // Torso + collar
  drawCapsule2D(ctx, px(J.hipU), py(J.hipV), px(J.chestU), py(J.chestV), 0.1 * H, 0.11 * H, top, ink);
  drawCapsule2D(ctx, px(J.chestU), py(J.chestV), px(J.neckU), py(J.neckV), 0.08 * H, 0.06 * H, topHi, ink);
  drawCapsule2D(ctx, px(J.neckU - 0.08 * H), py(J.neckV - 0.02 * H), px(J.neckU + 0.09 * H), py(J.neckV + 0.02 * H), 0.04 * H, 0.04 * H, accent, ink);

  // Near leg
  const kneeU0 = (J.hipU + J.footU[0]) * 0.5 + 0.05 * H;
  const kneeV0 = (J.hipV + J.footV[0]) * 0.5 + 0.02 * H;
  drawCapsule2D(ctx, px(J.hipU), py(J.hipV), px(kneeU0), py(kneeV0), 0.055 * H, 0.042 * H, legs, ink);
  drawCapsule2D(ctx, px(kneeU0), py(kneeV0), px(J.footU[0]), py(J.footV[0]), 0.042 * H, 0.038 * H, legs, ink);

  // Head + hair + character details
  const hx = px(J.headU);
  const hy = py(J.headV);
  const hr = Math.max(3, Math.round(J.headR));
  drawCapsule2D(ctx, hx, hy, hx, hy, hr, hr, skin, ink);

  // Hair crown
  drawCapsule2D(ctx, hx - hr * dir, hy - hr * 0.4, hx + hr * 0.6 * dir, hy - hr * 0.8, hr * 0.35, hr * 0.35, hair, ink);
  drawCapsule2D(ctx, hx - hr * 0.4 * dir, hy - hr * 0.6, hx - hr * 0.7 * dir, hy - hr * 1.45, hr * 0.25, hr * 0.08, hair, ink);
  drawCapsule2D(ctx, hx + hr * 0.1 * dir, hy - hr * 0.7, hx + hr * 0.2 * dir, hy - hr * 1.55, hr * 0.25, hr * 0.08, hair, ink);

  if (variant === 'sora') {
    drawCapsule2D(ctx, hx - hr * 0.8 * dir, hy - hr * 0.1, hx + hr * 0.9 * dir, hy - hr * 0.1, hr * 0.35, hr * 0.35, hexCss(ramps.legs[1]), ink);
    ctx.fillStyle = glow;
    ctx.fillRect(hx + Math.round(hr * 0.45 * dir) - 1, hy - Math.round(hr * 0.15) - 1, Math.max(2, Math.round(hr * 0.4)), Math.max(1, Math.round(hr * 0.22)));
  } else {
    ctx.fillStyle = ink;
    const eyeX = hx + Math.round(hr * 0.48 * dir);
    const eyeY = hy - Math.round(hr * 0.1);
    ctx.fillRect(eyeX, eyeY, Math.max(1, Math.round(hr * 0.2)), Math.max(2, Math.round(hr * 0.26)));
  }

  if (variant === 'jin') {
    drawCapsule2D(ctx, hx + hr * 0.15 * dir, hy - hr * 0.65, hx + hr * 0.55 * dir, hy - hr * 1.75, hr * 0.18, hr * 0.06, accent, ink);
  } else if (variant === 'yuzuha') {
    drawCapsule2D(ctx, hx - hr * 0.6 * dir, hy - hr * 0.5, hx - hr * 1.2 * dir, hy + hr * 0.8, hr * 0.3, hr * 0.12, hair, ink);
    ctx.fillStyle = accent;
    ctx.fillRect(hx - Math.round(hr * 0.4 * dir), hy - Math.round(hr * 0.6), Math.max(2, Math.round(hr * 0.3)), Math.max(2, Math.round(hr * 0.3)));
  }

  // Near arm + weapon
  drawCapsule2D(ctx, px(J.shU[0]), py(J.shV[0]), px(J.elU[0]), py(J.elV[0]), 0.045 * H, 0.038 * H, topHi, ink);
  drawCapsule2D(ctx, px(J.elU[0]), py(J.elV[0]), px(J.handU[0]), py(J.handV[0]), 0.038 * H, 0.032 * H, skin, ink);

  if (variant === 'renji') {
    const gr = (0.052 + inst.attackEnergy * 0.03) * H;
    drawCapsule2D(ctx, px(J.handU[0]), py(J.handV[0]), px(J.handU[0] + 0.04 * H), py(J.handV[0]), gr, gr * 0.85, hexCss(RENJI_GLOW[2]), ink);
  } else if (variant === 'jin') {
    const du = J.handU[0] - J.elU[0];
    const dv = J.handV[0] - J.elV[0];
    const len = Math.hypot(du, dv) || 1;
    const dirU = f.action === 'idle' ? 0.85 : du / len;
    const dirV = f.action === 'idle' ? 0.52 : dv / len;
    const tipU = J.handU[0] + dirU * 0.44 * H;
    const tipV = J.handV[0] + dirV * 0.44 * H;
    drawCapsule2D(ctx, px(J.handU[0]), py(J.handV[0]), px(tipU), py(tipV), 0.038 * H, 0.065 * H, hexCss(JIN_BLADE[3]), ink);
    drawCapsule2D(ctx, px(J.handU[0] + dirU * 0.08 * H), py(J.handV[0] + dirV * 0.08 * H), px(tipU), py(tipV), 0.014 * H, 0.022 * H, accent);
  } else if (variant === 'yuzuha') {
    const du = J.handU[0] - J.elU[0];
    const dv = J.handV[0] - J.elV[0];
    const len = Math.hypot(du, dv) || 1;
    const dirU = f.action === 'idle' ? 0.96 : du / len;
    const dirV = f.action === 'idle' ? 0.1 : dv / len;
    drawCapsule2D(ctx, px(J.handU[0]), py(J.handV[0]), px(J.handU[0] + dirU * 0.16 * H), py(J.handV[0] + dirV * 0.16 * H), 0.028 * H, 0.022 * H, hexCss(JIN_BLADE[3]), ink);
  }
}

export function drawCombatVfx2D(
  ctx: CanvasRenderingContext2D,
  snap: MatchSnapshot,
  time: number,
  camX: number,
  camY: number
): void {
  const ox = (wx: number) => Math.round(wx - camX);
  const oy = (wy: number) => Math.round(wy - camY);

  // Ground shadows
  ctx.fillStyle = 'rgba(5, 3, 10, 0.48)';
  for (const f of snap.fighters) {
    const h = Math.max(0, ARENA_GROUND_Y - f.y);
    const rx = Math.max(6, Math.round(13 * (1 - h / 160)));
    ctx.fillRect(ox(f.x) - rx, oy(ARENA_GROUND_Y) - 1, rx * 2, 3);
  }

  // Domain floor sigil
  if (snap.domain) {
    const caster = snap.fighters[snap.domain.casterSlot];
    const spec = CHARACTERS[snap.domain.characterId];
    ctx.save();
    ctx.strokeStyle = spec.colors.domainAccent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(ox(caster.x), oy(ARENA_GROUND_Y), 54, 12, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Fighter attack visuals
  for (const f of snap.fighters) {
    if (hasCharacterSpriteSheet(f.characterId)) continue;
    const spec = CHARACTERS[f.characterId];
    if (f.action === 'block') {
      ctx.save();
      ctx.strokeStyle = '#6ce8ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(ox(f.x + f.facing * 12), oy(f.y - 24), 10, 14, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      continue;
    }
    const dur = Math.max(0.01, f.actionDuration);
    const t = f.actionTimer / dur;
    const inActive = f.action === 'ult' ? t >= 0.4 && t <= 0.92 : t >= 0.2 && t <= 0.72;
    if (inActive && (f.action.startsWith('atk') || f.action.startsWith('skill') || f.action === 'ult')) {
      ctx.save();
      ctx.strokeStyle = spec.colors.energy;
      ctx.lineWidth = f.action === 'atk3' || f.action === 'ult' ? 4 : 3;
      ctx.beginPath();
      const cx = ox(f.x + f.facing * 18);
      const cy = oy(f.y - 22);
      ctx.arc(cx, cy, f.action === 'ult' ? 24 : 16, f.facing > 0 ? -1.1 : Math.PI - 1.1, f.facing > 0 ? 1.1 : Math.PI + 1.1);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Projectiles
  for (const p of snap.projectiles) {
    if (p.characterId === 'satoru_gojo' && (p.kind === 'singularity' || p.kind === 'hollow_lance')) {
      continue;
    }
    if (p.characterId === 'megumi_fushiguro' && (p.kind === 'crescent' || p.kind === 'shadow_spike')) {
      continue;
    }
    if (p.characterId === 'nobara_kugisaki' && (p.kind === 'kunai' || p.kind === 'seal_trap')) {
      continue;
    }
    drawProjectile2D(ctx, p, time, camX, camY);
  }
}

function drawProjectile2D(
  ctx: CanvasRenderingContext2D,
  p: ProjectileEntity,
  time: number,
  camX: number,
  camY: number
): void {
  const px = Math.round(p.x - camX);
  const py = Math.round(p.y - camY);
  const dir = p.vx >= 0 ? 1 : -1;

  if (p.kind === 'hollow_lance' || p.kind === 'spirit_cannon') {
    const col = p.kind === 'hollow_lance' ? hexCss(SORA_GLOW[2]) : hexCss(YUZUHA_GLOW[2]);
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(px - p.width / 2), Math.round(py - p.height / 2), Math.round(p.width), Math.round(p.height));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(px - p.width / 2), py - 3, Math.round(p.width), 6);
  } else if (p.kind === 'singularity') {
    ctx.fillStyle = hexCss(SORA_GLOW[1]);
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.kind === 'crescent') {
    ctx.strokeStyle = hexCss(sorcererRampsFor(p.characterId).accent[2]);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(px - dir * 4, py, 12, dir > 0 ? -1.1 : Math.PI - 1.1, dir > 0 ? 1.1 : Math.PI + 1.1);
    ctx.stroke();
  } else if (p.kind === 'kunai') {
    ctx.fillStyle = hexCss(YUZUHA_GOLD[2]);
    ctx.fillRect(px - 6, py - 1, 12, 3);
  } else if (p.kind === 'shadow_spike') {
    const by = Math.round(ARENA_GROUND_Y - camY);
    ctx.fillStyle = hexCss(sorcererRampsFor(p.characterId).accent[2]);
    ctx.beginPath();
    ctx.moveTo(px - 7, by);
    ctx.lineTo(px, by - 32);
    ctx.lineTo(px + 7, by);
    ctx.closePath();
    ctx.fill();
  } else if (p.kind === 'seal_trap') {
    if (p.detonated) {
      const by = Math.round(ARENA_GROUND_Y - camY);
      ctx.fillStyle = hexCss(YUZUHA_GLOW[2]);
      ctx.fillRect(px - 8, by - 64, 16, 64);
    } else {
      const bob = Math.round(Math.sin(time * 9) * 2);
      ctx.fillStyle = '#fff4cc';
      ctx.fillRect(px - 5, py - 8 + bob, 10, 16);
    }
  } else if (p.kind === 'spirit_seal_rain') {
    ctx.fillStyle = hexCss(YUZUHA_GOLD[2]);
    ctx.fillRect(px - 2, py - 10, 4, 16);
  }
}
