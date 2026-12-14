interface SelectEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  side: 'p1' | 'p2';
}

interface ClashSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

const ART_ASPECT = 16 / 9;

/**
 * 60 FPS canvas FX overlay for Fighter Select:
 * moonlit shrine glow, flickering torii embers, dual P1 amber vs P2 cyan energy wisps,
 * center VS lightning clash arcs, pointer parallax, and pick-confirm spark bursts.
 */
export class FighterSelectFX {
  private ctx: CanvasRenderingContext2D;
  private rafId = 0;
  private resizeObs: ResizeObserver;
  private startMs = performance.now();
  private lastMs = performance.now();
  private viewW = 1280;
  private viewH = 720;
  private embers: SelectEmber[] = [];
  private sparks: ClashSpark[] = [];
  private clashTimer = 0.8;
  private clashSide = 0;
  private pointerHandler: (e: PointerEvent) => void;

  constructor(
    private container: HTMLElement,
    private canvas: HTMLCanvasElement,
    private bgImg?: HTMLImageElement | null
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.resizeObs = new ResizeObserver(() => this.syncSize());
    this.resizeObs.observe(container);
    this.syncSize();
    this.seed();

    this.pointerHandler = (e: PointerEvent) => {
      if (!this.bgImg) return;
      const r = this.container.getBoundingClientRect();
      const nx = (e.clientX - r.left) / Math.max(1, r.width) - 0.5;
      const ny = (e.clientY - r.top) / Math.max(1, r.height) - 0.5;
      this.bgImg.style.transform = `scale(1.03) translate(${(-nx * 9).toFixed(1)}px, ${(-ny * 5).toFixed(1)}px)`;
    };
    this.container.addEventListener('pointermove', this.pointerHandler);
    this.rafId = requestAnimationFrame(this.loop);
  }

  public triggerPickFlash(side: 'p1' | 'p2'): void {
    const cx = side === 'p1' ? this.viewW * 0.25 : this.viewW * 0.75;
    const cy = this.viewH * 0.38;
    const colors =
      side === 'p1'
        ? ['#ff9a2e', '#ffd460', '#ff5424']
        : ['#36ecff', '#a8f8ff', '#2898ff'];
    for (let i = 0; i < 20; i++) {
      const ang = (Math.PI * 2 * i) / 20 + (Math.random() - 0.5) * 0.35;
      const spd = 70 + Math.random() * 165;
      this.sparks.push({
        x: cx + (Math.random() - 0.5) * 90,
        y: cy + (Math.random() - 0.5) * 55,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.32 + Math.random() * 0.32,
        size: 1.8 + Math.random() * 2.2,
        color: colors[i % colors.length],
      });
    }
  }

  private syncSize(): void {
    const r = this.container.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = Math.max(1, Math.round(r.width));
    this.viewH = Math.max(1, Math.round(r.height));
    this.canvas.width = Math.round(this.viewW * dpr);
    this.canvas.height = Math.round(this.viewH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private getArtRect(): { x: number; y: number; w: number; h: number } {
    const vw = this.viewW;
    const vh = this.viewH;
    const aspect = vw / Math.max(1, vh);
    if (aspect > ART_ASPECT) {
      const w = vw;
      const h = vw / ART_ASPECT;
      return { x: 0, y: (vh - h) * 0.5, w, h };
    }
    const h = vh;
    const w = vh * ART_ASPECT;
    return { x: (vw - w) * 0.5, y: 0, w, h };
  }

  private seed(): void {
    for (let i = 0; i < 34; i++) {
      const side: 'p1' | 'p2' = i % 2 === 0 ? 'p1' : 'p2';
      this.embers.push({
        x: side === 'p1' ? 0.04 + Math.random() * 0.43 : 0.53 + Math.random() * 0.43,
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.025,
        vy: -(0.03 + Math.random() * 0.055),
        life: Math.random() * 2.5,
        maxLife: 1.8 + Math.random() * 2.0,
        size: 1.4 + Math.random() * 2.2,
        side,
      });
    }
  }

  private drawGlow(x: number, y: number, r: number, color0: string, color1: string): void {
    const g = this.ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color0);
    g.addColorStop(1, color1);
    this.ctx.fillStyle = g;
    this.ctx.beginPath();
    this.ctx.arc(x, y, r, 0, Math.PI * 2);
    this.ctx.fill();
  }

  private drawLightningArc(x0: number, y0: number, x1: number, y1: number, color: string, alpha: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    const segs = 5;
    for (let i = 1; i < segs; i++) {
      const u = i / segs;
      const jx = (Math.random() - 0.5) * 14;
      const jy = (Math.random() - 0.5) * 16;
      ctx.lineTo(x0 + (x1 - x0) * u + jx, y0 + (y1 - y0) * u + jy);
    }
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.restore();
  }

  private loop = (now: number): void => {
    const dt = Math.min(0.05, (now - this.lastMs) / 1000);
    this.lastMs = now;
    const t = (now - this.startMs) / 1000;

    const ctx = this.ctx;
    const vw = this.viewW;
    const vh = this.viewH;
    ctx.clearRect(0, 0, vw, vh);

    const art = this.getArtRect();

    // 1. Moonlit halo pulse (upper-left full moon in select_bg.webp)
    const moonX = art.x + art.w * 0.265;
    const moonY = art.y + art.h * 0.145;
    const moonPulse = 0.22 + 0.08 * Math.sin(t * 1.4);
    this.drawGlow(
      moonX,
      moonY,
      art.w * 0.14,
      `rgba(185, 205, 255, ${moonPulse.toFixed(3)})`,
      'rgba(140, 170, 240, 0)'
    );

    // 2. Torii pillar ambient cursed glows
    const leftToriiX = art.x + art.w * 0.075;
    const rightToriiX = art.x + art.w * 0.925;
    const toriiY = art.y + art.h * 0.45;
    const flicker = 0.22 + 0.07 * Math.sin(t * 7.2) + 0.04 * Math.sin(t * 17.5);
    this.drawGlow(leftToriiX, toriiY, art.w * 0.11, `rgba(255, 110, 42, ${flicker.toFixed(3)})`, 'rgba(255, 70, 20, 0)');
    this.drawGlow(rightToriiX, toriiY, art.w * 0.11, `rgba(54, 215, 255, ${flicker.toFixed(3)})`, 'rgba(30, 140, 255, 0)');

    // 3. Center VS energy clash aura & intermittent lightning arcs
    const vsX = vw * 0.5;
    const vsY = vh * 0.375;
    const clashGlow = 0.28 + 0.1 * Math.sin(t * 3.4);
    this.drawGlow(vsX - 18, vsY, Math.min(vw, vh) * 0.14, `rgba(255, 130, 40, ${clashGlow.toFixed(3)})`, 'rgba(255, 110, 30, 0)');
    this.drawGlow(vsX + 18, vsY, Math.min(vw, vh) * 0.14, `rgba(44, 230, 255, ${clashGlow.toFixed(3)})`, 'rgba(30, 180, 255, 0)');

    this.clashTimer -= dt;
    if (this.clashTimer <= 0) {
      this.clashTimer = 0.14 + Math.random() * 0.28;
      this.clashSide = (this.clashSide + 1) % 2;
      const isLeft = this.clashSide === 0;
      const ang = (isLeft ? Math.PI : 0) + (Math.random() - 0.5) * 1.1;
      const dist = 28 + Math.random() * 24;
      this.drawLightningArc(
        vsX + (isLeft ? -8 : 8),
        vsY + (Math.random() - 0.5) * 18,
        vsX + Math.cos(ang) * dist,
        vsY + Math.sin(ang) * dist,
        isLeft ? '#ffb84d' : '#70f2ff',
        0.75
      );
    }

    // 4. Drifting P1 amber & P2 cyan cursed embers
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const e of this.embers) {
      e.life += dt;
      if (e.life >= e.maxLife || e.y < -0.05) {
        e.life = 0;
        e.x = e.side === 'p1' ? 0.04 + Math.random() * 0.43 : 0.53 + Math.random() * 0.43;
        e.y = 0.65 + Math.random() * 0.35;
      }
      e.x += (e.vx + Math.sin(t * 2.1 + e.y * 8) * 0.008) * dt;
      e.y += e.vy * dt;

      const u = e.life / e.maxLife;
      const alpha = Math.sin(u * Math.PI) * 0.78;
      const px = e.x * vw;
      const py = e.y * vh;
      ctx.fillStyle = e.side === 'p1' ? `rgba(255, 160, 56, ${alpha.toFixed(3)})` : `rgba(82, 236, 255, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, e.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Pick-confirm spark bursts
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.94;
      s.vy *= 0.94;
      const alpha = 1 - s.life / s.maxLife;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x - s.size * 0.5, s.y - s.size * 0.5, s.size, s.size);
    }
    ctx.restore();

    this.rafId = requestAnimationFrame(this.loop);
  };

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObs.disconnect();
    this.container.removeEventListener('pointermove', this.pointerHandler);
  }
}
