import { CHARACTERS } from '../characters/registry';
import { STAGES } from '../stages/registry';
import { MatchSnapshot, StageId } from '../types';
import { ARENA_GROUND_Y, ARENA_VIEW_H, ARENA_VIEW_W, ARENA_WORLD_W } from './PixelStages';
import { SPRITE_LAYER_SCALE, SpriteViewportTransform } from '../sprites/FighterSpriteRenderer';

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  alpha: number;
  kind: 'petal' | 'ember' | 'mist' | 'dust';
  color: string;
}

interface CombatParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
  add: boolean;
}

const STAGE_IDS: StageId[] = ['shrine', 'overpass', 'station', 'malevolent_shrine', 'cursed_courtyard'];

export class StageBackdropRenderer {
  private images = new Map<StageId, HTMLImageElement>();
  private motes = new Map<StageId, AmbientMote[]>();
  private combatParticles: CombatParticle[] = [];

  constructor() {
    if (typeof Image !== 'undefined') {
      for (const sid of STAGE_IDS) {
        const img = new Image();
        img.decoding = 'async';
        img.src = `./assets/stages/${sid}.png`;
        this.images.set(sid, img);
        this.motes.set(sid, this.seedMotes(sid));
      }
    }
  }

  private seedMotes(sid: StageId): AmbientMote[] {
    const out: AmbientMote[] = [];
    if (sid === 'shrine') {
      for (let i = 0; i < 24; i++) {
        out.push({
          x: Math.random(),
          y: Math.random(),
          vx: -(0.025 + Math.random() * 0.03),
          vy: 0.02 + Math.random() * 0.03,
          size: 3 + Math.random() * 3.5,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.5 + Math.random() * 0.4,
          kind: 'petal',
          color: i % 2 === 0 ? '#ffb7d4' : '#ff94be',
        });
      }
      for (let i = 0; i < 10; i++) {
        out.push({
          x: Math.random(),
          y: 0.56 + Math.random() * 0.22,
          vx: 0.012 + Math.random() * 0.014,
          vy: 0,
          size: 46 + Math.random() * 45,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.08 + Math.random() * 0.07,
          kind: 'mist',
          color: 'rgba(195, 220, 255, 1)',
        });
      }
    } else if (sid === 'overpass') {
      for (let i = 0; i < 14; i++) {
        out.push({
          x: Math.random(),
          y: 0.58 + Math.random() * 0.24,
          vx: (i % 2 === 0 ? 1 : -1) * (0.01 + Math.random() * 0.018),
          vy: -(0.008 + Math.random() * 0.012),
          size: 38 + Math.random() * 44,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.1 + Math.random() * 0.09,
          kind: 'mist',
          color: 'rgba(168, 92, 255, 1)',
        });
      }
      for (let i = 0; i < 20; i++) {
        out.push({
          x: Math.random(),
          y: Math.random(),
          vx: (Math.random() - 0.5) * 0.015,
          vy: 0.04 + Math.random() * 0.04,
          size: 1.5 + Math.random() * 1.8,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.35 + Math.random() * 0.35,
          kind: 'dust',
          color: i % 3 === 0 ? '#ffd088' : '#b894ff',
        });
      }
    } else if (sid === 'station') {
      for (let i = 0; i < 14; i++) {
        out.push({
          x: Math.random(),
          y: 0.62 + Math.random() * 0.22,
          vx: 0.015 + Math.random() * 0.02,
          vy: 0,
          size: 42 + Math.random() * 48,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.11 + Math.random() * 0.09,
          kind: 'mist',
          color: 'rgba(162, 104, 240, 1)',
        });
      }
      for (let i = 0; i < 18; i++) {
        out.push({
          x: Math.random(),
          y: Math.random(),
          vx: (Math.random() - 0.5) * 0.012,
          vy: -(0.01 + Math.random() * 0.018),
          size: 1.5 + Math.random() * 1.6,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.32 + Math.random() * 0.28,
          kind: 'dust',
          color: '#d8f6e8',
        });
      }
    } else if (sid === 'malevolent_shrine') {
      for (let i = 0; i < 32; i++) {
        out.push({
          x: Math.random(),
          y: Math.random(),
          vx: (Math.random() - 0.5) * 0.025,
          vy: -(0.045 + Math.random() * 0.075),
          size: 1.8 + Math.random() * 2.8,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.55 + Math.random() * 0.4,
          kind: 'ember',
          color: i % 4 === 0 ? '#ff9d5c' : '#ff2e4c',
        });
      }
    } else {
      // cursed_courtyard
      for (let i = 0; i < 12; i++) {
        out.push({
          x: Math.random(),
          y: 0.62 + Math.random() * 0.22,
          vx: (i % 2 === 0 ? 1 : -1) * (0.012 + Math.random() * 0.015),
          vy: 0,
          size: 48 + Math.random() * 44,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.1 + Math.random() * 0.08,
          kind: 'mist',
          color: 'rgba(130, 148, 255, 1)',
        });
      }
      for (let i = 0; i < 22; i++) {
        out.push({
          x: Math.random(),
          y: Math.random(),
          vx: (Math.random() - 0.5) * 0.02,
          vy: -(0.025 + Math.random() * 0.045),
          size: 1.6 + Math.random() * 2.2,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.45 + Math.random() * 0.4,
          kind: 'ember',
          color: i % 3 === 0 ? '#ffc85c' : '#94a8ff',
        });
      }
    }
    return out;
  }

  public ingestEvents(snap: MatchSnapshot): void {
    for (const ev of snap.events) {
      if (ev.type === 'hit') {
        this.spawnBurst(ev.x, ev.y, 10, ['#fff6dd', '#ffaa33', '#ff6428'], 110, 0.24, 0, true);
      } else if (ev.type === 'heavy_hit' || ev.type === 'counter' || ev.type === 'deflect') {
        this.spawnBurst(ev.x, ev.y, 18, ['#ffffff', '#ff3b6b', '#ffd44d'], 175, 0.34, 0, true);
      } else if (ev.type === 'block') {
        this.spawnBurst(ev.x, ev.y, 10, ['#e8ffff', '#4ce8ff'], 125, 0.22, 0, true);
      } else if (ev.type === 'dash' || ev.type === 'jump') {
        this.spawnBurst(ev.x, ev.y - 2, 7, ['#e4ddf2', '#9e94b8'], 46, 0.32, 95, false);
      } else if (ev.type === 'domain_start') {
        this.spawnBurst(ev.x, ev.y - 22, 24, ['#ffffff', '#ff4d6d', '#5ce8ff'], 210, 0.45, 0, true);
      }
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    count: number,
    colors: string[],
    maxSpeed: number,
    maxLife: number,
    gravity: number,
    add: boolean
  ): void {
    if (this.combatParticles.length > 260) {
      this.combatParticles.splice(0, count);
    }
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = maxSpeed * (0.35 + Math.random() * 0.65);
      this.combatParticles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (gravity > 0 ? 25 : 0),
        life: 0,
        maxLife: maxLife * (0.6 + Math.random() * 0.4),
        size: (add ? 2.4 : 2.8) + Math.random() * 2.4,
        color: colors[i % colors.length],
        gravity,
        add,
      });
    }
  }

  public update(dt: number, stageId: StageId): void {
    const list = this.motes.get(stageId);
    if (list) {
      for (const m of list) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.x < -0.1) m.x = 1.1;
        if (m.x > 1.1) m.x = -0.1;
        if (m.y < -0.08) m.y = 1.06;
        if (m.y > 1.08) m.y = -0.06;
      }
    }
    for (let i = this.combatParticles.length - 1; i >= 0; i--) {
      const p = this.combatParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.combatParticles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
    }
  }

  private drawGlow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c0: string, c1: string): void {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, c0);
    g.addColorStop(1, c1);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawLightCone(
    ctx: CanvasRenderingContext2D,
    x: number,
    topY: number,
    botY: number,
    topW: number,
    botW: number,
    cTop: string,
    cBot: string
  ): void {
    const g = ctx.createLinearGradient(x, topY, x, botY);
    g.addColorStop(0, cTop);
    g.addColorStop(1, cBot);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - topW * 0.5, topY);
    ctx.lineTo(x + topW * 0.5, topY);
    ctx.lineTo(x + botW * 0.5, botY);
    ctx.lineTo(x - botW * 0.5, botY);
    ctx.closePath();
    ctx.fill();
  }

  public render(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    snap: MatchSnapshot,
    time: number,
    xf: SpriteViewportTransform
  ): void {
    const sid = snap.stageId;
    const spec = STAGES[sid] ?? STAGES.shrine;

    ctx.clearRect(0, 0, viewW, viewH);
    ctx.fillStyle = spec.ambientHex;
    ctx.fillRect(0, 0, viewW, viewH);

    // Camera parallax mapping
    const maxCamX = Math.max(1, ARENA_WORLD_W - ARENA_VIEW_W);
    const camNorm = Math.max(0, Math.min(1, xf.camX / maxCamX));
    const overscanW = viewW * 1.14;
    const overscanH = viewH * 1.06;
    const baseOffX = -(overscanW - viewW) * camNorm;
    const baseOffY = -(xf.camY / Math.max(1, 270 - ARENA_VIEW_H)) * (overscanH - viewH);

    ctx.save();
    if (xf.zoomK > 1) {
      ctx.translate(-xf.zoomX * SPRITE_LAYER_SCALE * xf.zoomK, -xf.zoomY * SPRITE_LAYER_SCALE * xf.zoomK);
      ctx.scale(xf.zoomK, xf.zoomK);
    }

    // 1. Crisp Stage Artwork Backdrop
    const img = this.images.get(sid);
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, baseOffX, baseOffY, overscanW, overscanH);
    }

    // 2. Atmospheric Contrast & Depth Vignette (keeps fighters crisp against stage art)
    const contrastGrad = ctx.createLinearGradient(0, 0, 0, viewH);
    contrastGrad.addColorStop(0, 'rgba(6, 8, 18, 0.28)');
    contrastGrad.addColorStop(0.55, 'rgba(8, 10, 22, 0.14)');
    contrastGrad.addColorStop(0.86, 'rgba(6, 7, 16, 0.24)');
    contrastGrad.addColorStop(1, 'rgba(4, 4, 12, 0.45)');
    ctx.fillStyle = contrastGrad;
    ctx.fillRect(0, 0, viewW, viewH);

    // 3. Stage-specific Animated Lighting Cones & Halos
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const px = (nx: number) => baseOffX + nx * overscanW;
    const py = (ny: number) => baseOffY + ny * overscanH;
    const flicker = 0.85 + 0.15 * Math.sin(time * 7.4) * Math.sin(time * 3.1);

    if (sid === 'shrine') {
      const moonPulse = 0.22 + 0.06 * Math.sin(time * 1.5);
      this.drawGlow(ctx, px(0.67), py(0.19), viewW * 0.16, `rgba(195, 226, 255, ${moonPulse})`, 'rgba(120, 175, 240, 0)');
      for (const [lx, ly] of [[0.13, 0.61], [0.21, 0.63], [0.45, 0.61], [0.88, 0.60]]) {
        this.drawGlow(ctx, px(lx), py(ly), viewW * 0.09, `rgba(255, 195, 92, ${(0.34 * flicker).toFixed(3)})`, 'rgba(255, 120, 30, 0)');
      }
    } else if (sid === 'overpass') {
      for (const lx of [0.16, 0.85]) {
        this.drawGlow(ctx, px(lx), py(0.16), viewW * 0.11, `rgba(255, 200, 110, ${(0.36 * flicker).toFixed(3)})`, 'rgba(255, 140, 40, 0)');
        this.drawLightCone(ctx, px(lx), py(0.17), py(0.88), viewW * 0.03, viewW * 0.22, 'rgba(255, 195, 110, 0.14)', 'rgba(255, 170, 80, 0)');
      }
      const sigPulse = 0.22 + 0.18 * Math.sin(time * 2.8);
      this.drawGlow(ctx, px(0.78), py(0.42), viewW * 0.05, `rgba(255, 90, 90, ${sigPulse.toFixed(3)})`, 'rgba(255, 50, 50, 0)');
    } else if (sid === 'station') {
      for (const [idx, lx] of [0.32, 0.68].entries()) {
        const tubeFlicker = 0.9 + 0.1 * Math.sin(time * (13 + idx * 7));
        this.drawLightCone(ctx, px(lx), py(0.18), py(0.92), viewW * 0.12, viewW * 0.30, `rgba(215, 248, 225, ${(0.18 * tubeFlicker).toFixed(3)})`, 'rgba(180, 235, 205, 0)');
      }
      this.drawGlow(ctx, px(0.58), py(0.52), viewW * 0.18, 'rgba(220, 215, 145, 0.10)', 'rgba(180, 175, 110, 0)');
    } else if (sid === 'malevolent_shrine') {
      const bloodPulse = 0.26 + 0.08 * Math.sin(time * 2.0);
      this.drawGlow(ctx, px(0.18), py(0.17), viewW * 0.22, `rgba(255, 42, 68, ${bloodPulse.toFixed(3)})`, 'rgba(190, 12, 36, 0)');
      const mawPulse = 0.32 + 0.12 * Math.sin(time * 3.6);
      this.drawGlow(ctx, px(0.58), py(0.51), viewW * 0.16, `rgba(255, 48, 62, ${mawPulse.toFixed(3)})`, 'rgba(180, 15, 35, 0)');
      // Crimson floor spill
      this.drawGlow(ctx, viewW * 0.5, viewH * 0.88, viewW * 0.42, 'rgba(255, 45, 65, 0.14)', 'rgba(180, 15, 35, 0)');
    } else {
      // cursed_courtyard
      const moonPulse = 0.22 + 0.06 * Math.sin(time * 1.4);
      this.drawGlow(ctx, px(0.24), py(0.13), viewW * 0.16, `rgba(185, 205, 255, ${moonPulse.toFixed(3)})`, 'rgba(120, 145, 245, 0)');
      for (const lx of [0.10, 0.90]) {
        this.drawGlow(ctx, px(lx), py(0.35), viewW * 0.11, `rgba(255, 184, 72, ${(0.38 * flicker).toFixed(3)})`, 'rgba(255, 120, 28, 0)');
      }
    }

    // 4. Domain Expansion atmospheric overlay
    if (snap.domain) {
      const domSpec = CHARACTERS[snap.domain.characterId];
      const pulse = 0.24 + 0.08 * Math.sin(time * 6);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = domSpec?.colors.domainBg ?? '#120820';
      ctx.globalAlpha = pulse;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'lighter';
      this.drawGlow(ctx, viewW * 0.5, viewH * 0.46, viewW * 0.48, `${domSpec?.colors.domainAccent ?? '#70e8ff'}2e`, 'rgba(0,0,0,0)');
    }
    ctx.restore();

    // 5. Ambient Stage Particles (petals, mist, embers, dust)
    const motes = this.motes.get(sid);
    if (motes) {
      ctx.save();
      for (const m of motes) {
        const mx = m.x * viewW + Math.sin(time * 1.8 + m.phase) * 8;
        const my = m.y * viewH;
        if (m.kind === 'mist') {
          const g = ctx.createRadialGradient(mx, my, 0, mx, my, m.size);
          g.addColorStop(0, m.color.replace('1)', `${m.alpha})`));
          g.addColorStop(1, m.color.replace('1)', '0)'));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(mx, my, m.size * 1.8, m.size * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (m.kind === 'petal') {
          ctx.save();
          ctx.translate(mx, my);
          ctx.rotate(time * 1.4 + m.phase);
          ctx.globalAlpha = m.alpha;
          ctx.fillStyle = m.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, m.size, m.size * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = m.alpha * (0.6 + 0.4 * Math.sin(time * 5 + m.phase));
          ctx.fillStyle = m.color;
          ctx.beginPath();
          ctx.arc(mx, my, m.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    // 6. Grounded Fighter Contact Shadows & Cursed Energy Floor Glows
    const groundY = (ARENA_GROUND_Y - xf.camY) * SPRITE_LAYER_SCALE;
    for (let i = 0; i < 2; i++) {
      const f = snap.fighters[i];
      const fx = (f.x - xf.camX) * SPRITE_LAYER_SCALE;
      const heightOff = Math.max(0, ARENA_GROUND_Y - f.y);
      const scale = Math.max(0.45, 1 - heightOff / 160);
      const rx = 58 * scale;
      const ry = 13 * scale;

      ctx.save();
      ctx.fillStyle = `rgba(3, 4, 10, ${(0.58 * scale).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(fx, groundY + 2, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      if (f.action !== 'ko') {
        const fSpec = CHARACTERS[f.characterId];
        const boosted = f.action === 'ult' || f.action === 'skill1' || f.action === 'skill2';
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = boosted ? 0.36 : 0.16;
        this.drawGlow(ctx, fx, groundY, boosted ? 96 : 68, fSpec?.colors.energy ?? '#ff4d6d', 'rgba(0,0,0,0)');
      }
      ctx.restore();
    }

    // 7. Crisp HD Combat Particle Bursts (dust, hit sparks, heavy bursts)
    if (this.combatParticles.length > 0) {
      ctx.save();
      for (const p of this.combatParticles) {
        const pxPos = (p.x - xf.camX) * SPRITE_LAYER_SCALE;
        const pyPos = (p.y - xf.camY) * SPRITE_LAYER_SCALE;
        const a = Math.max(0, 1 - p.life / p.maxLife);
        ctx.globalCompositeOperation = p.add ? 'lighter' : 'source-over';
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.fillRect(pxPos - p.size, pyPos - p.size, p.size * 2, p.size * 2);
      }
      ctx.restore();
    }

    ctx.restore();
  }
}
