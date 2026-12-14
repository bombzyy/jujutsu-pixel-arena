interface MenuPetal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  swayPhase: number;
  alpha: number;
  tint: string;
}

interface MenuEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  isDarkCore: boolean;
}

const ART_ASPECT = 16 / 9;

export class MenuScreenFX {
  private ctx: CanvasRenderingContext2D;
  private rafId = 0;
  private resizeObs: ResizeObserver;
  private startMs = performance.now();
  private lastMs = performance.now();
  private viewW = 1280;
  private viewH = 720;
  private petals: MenuPetal[] = [];
  private embers: MenuEmber[] = [];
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
      this.bgImg.style.transform = `scale(1.03) translate(${(-nx * 10).toFixed(1)}px, ${(-ny * 6).toFixed(1)}px)`;
    };
    this.container.addEventListener('pointermove', this.pointerHandler);
    this.rafId = requestAnimationFrame(this.loop);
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

  private pt(nx: number, ny: number, art: { x: number; y: number; w: number; h: number }): { x: number; y: number } {
    return { x: art.x + nx * art.w, y: art.y + ny * art.h };
  }

  private seed(): void {
    const tints = ['#ffc6dd', '#ffa6c8', '#ffdce9', '#f290b8'];
    for (let i = 0; i < 28; i++) {
      this.petals.push({
        x: Math.random(),
        y: Math.random(),
        vx: -(0.02 + Math.random() * 0.035),
        vy: 0.028 + Math.random() * 0.042,
        size: 3.5 + Math.random() * 4.2,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 2.2,
        swayPhase: Math.random() * Math.PI * 2,
        alpha: 0.55 + Math.random() * 0.35,
        tint: tints[i % tints.length],
      });
    }

    for (let i = 0; i < 36; i++) {
      this.embers.push(this.spawnEmber(true));
    }
  }

  private spawnEmber(randomAge = false): MenuEmber {
    const x = 0.72 + (Math.random() - 0.5) * 0.28;
    const y = 0.92 - Math.random() * 0.45;
    const maxLife = 1.0 + Math.random() * 1.1;
    const isDarkCore = Math.random() < 0.25;
    return {
      x,
      y,
      vx: (Math.random() - 0.5) * 0.035,
      vy: -(0.07 + Math.random() * 0.11),
      life: randomAge ? Math.random() * maxLife : maxLife,
      maxLife,
      size: isDarkCore ? 4.5 + Math.random() * 4 : 2.2 + Math.random() * 3.2,
      color: isDarkCore ? '#2a060e' : Math.random() < 0.6 ? '#ff334d' : '#ff8a42',
      isDarkCore,
    };
  }

  private loop = (now: number): void => {
    const dt = Math.min((now - this.lastMs) / 1000, 0.05);
    this.lastMs = now;
    const t = (now - this.startMs) / 1000;

    for (const p of this.petals) {
      p.x += (p.vx + Math.sin(t * 1.7 + p.swayPhase) * 0.018) * dt;
      p.y += p.vy * dt;
      p.rot += p.vRot * dt;
      if (p.y > 1.06 || p.x < -0.06) {
        p.x = 0.25 + Math.random() * 0.8;
        p.y = -0.04;
      }
    }

    for (let i = 0; i < this.embers.length; i++) {
      const e = this.embers[i];
      e.life -= dt;
      e.x += e.vx * dt + Math.sin(t * 4.5 + i) * 0.004 * dt;
      e.y += e.vy * dt;
      if (e.life <= 0) {
        this.embers[i] = this.spawnEmber(false);
      }
    }

    this.draw(t);
    this.rafId = requestAnimationFrame(this.loop);
  };

  private draw(t: number): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.viewW, this.viewH);

    const art = this.getArtRect();
    const s = art.w / 1600;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. Warm pulsing paper lanterns along the pagoda eaves
    const lanternFlicker = 0.24 + Math.sin(t * 6.8) * 0.045 + Math.sin(t * 14.2) * 0.025;
    for (const [lx, ly, r] of [
      [0.497, 0.445, 58],
      [0.586, 0.435, 76],
      [0.855, 0.43, 86],
    ] as const) {
      const lp = this.pt(lx, ly, art);
      const grad = ctx.createRadialGradient(lp.x, lp.y, 4 * s, lp.x, lp.y, r * s);
      grad.addColorStop(0, `rgba(255, 198, 96, ${lanternFlicker})`);
      grad.addColorStop(0.55, `rgba(255, 130, 42, ${lanternFlicker * 0.4})`);
      grad.addColorStop(1, 'rgba(255, 100, 20, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lp.x, lp.y, r * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Crimson Cursed Aura & Black Flash Sparks pulsing behind right-side Shinjuku Yuji
    const heroPt = this.pt(0.73, 0.62, art);
    const pulse = 0.2 + Math.sin(t * 4.2) * 0.07;
    const hg = ctx.createRadialGradient(heroPt.x, heroPt.y, 24 * s, heroPt.x, heroPt.y, 290 * s);
    hg.addColorStop(0, `rgba(255, 36, 70, ${pulse})`);
    hg.addColorStop(0.5, `rgba(255, 88, 52, ${pulse * 0.4})`);
    hg.addColorStop(1, 'rgba(220, 15, 45, 0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(heroPt.x, heroPt.y, 290 * s, 0, Math.PI * 2);
    ctx.fill();

    // Knuckle cursed flame bursts
    for (const [kx, ky, phase] of [
      [0.618, 0.68, 0],
      [0.732, 0.675, 1.9],
    ] as const) {
      const kp = this.pt(kx, ky, art);
      const kr = (34 + Math.sin(t * 7 + phase) * 8) * s;
      const kg = ctx.createRadialGradient(kp.x, kp.y, 2 * s, kp.x, kp.y, kr);
      kg.addColorStop(0, 'rgba(255, 160, 110, 0.36)');
      kg.addColorStop(0.5, 'rgba(255, 40, 68, 0.22)');
      kg.addColorStop(1, 'rgba(255, 20, 45, 0)');
      ctx.fillStyle = kg;
      ctx.beginPath();
      ctx.arc(kp.x, kp.y, kr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glowing embers
    for (const e of this.embers) {
      if (e.isDarkCore) continue;
      const ep = this.pt(e.x, e.y, art);
      const fade = Math.sin((e.life / e.maxLife) * Math.PI);
      ctx.globalAlpha = Math.max(0, fade * 0.85);
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, e.size * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Dark-crimson Black Flash wisps (normal composite so black outlines contrast crisply)
    for (const e of this.embers) {
      if (!e.isDarkCore) continue;
      const ep = this.pt(e.x, e.y, art);
      const fade = Math.sin((e.life / e.maxLife) * Math.PI);
      ctx.save();
      ctx.globalAlpha = Math.max(0, fade * 0.72);
      ctx.strokeStyle = '#ff334d';
      ctx.lineWidth = 1.6 * s;
      ctx.fillStyle = '#0e0205';
      ctx.beginPath();
      ctx.ellipse(ep.x, ep.y, e.size * s * 1.4, e.size * s * 0.55, e.vx * 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 3. Falling twilight Cherry-Blossom Petals
    for (const p of this.petals) {
      const pt = this.pt(p.x, p.y, art);
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(pt.x, pt.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.tint;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * s * 1.35, p.size * s * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObs.disconnect();
    this.container.removeEventListener('pointermove', this.pointerHandler);
  }
}
