interface Petal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  swayPhase: number;
  swayAmp: number;
  alpha: number;
  tint: string;
}

interface Ember {
  side: 'yuji' | 'gojo' | 'lanternL' | 'lanternR' | 'firefly';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface SparkBurst {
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

export class TitleScreenFX {
  private ctx: CanvasRenderingContext2D;
  private rafId = 0;
  private resizeObs: ResizeObserver;
  private startMs = performance.now();
  private lastMs = performance.now();
  private petals: Petal[] = [];
  private embers: Ember[] = [];
  private cursorSparks: SparkBurst[] = [];
  private viewW = 1280;
  private viewH = 720;
  private pointerHandler: (e: PointerEvent) => void;

  constructor(private container: HTMLElement, private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.resizeObs = new ResizeObserver(() => this.syncSize());
    this.resizeObs.observe(container);
    this.syncSize();
    this.seedParticles();

    this.pointerHandler = (e: PointerEvent) => {
      const rect = this.canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      for (let i = 0; i < 3; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 18 + Math.random() * 52;
        this.cursorSparks.push({
          x: px,
          y: py,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 18,
          life: 0.45 + Math.random() * 0.25,
          maxLife: 0.7,
          size: 2 + Math.random() * 2.5,
          color: px < this.viewW * 0.5 ? '#ff546d' : '#58ecff',
        });
      }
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

  /** Computes rendered box of the 16:9 art inside the container (cover on landscape/tablet, centered contain on narrow portrait). */
  private getArtRect(): { x: number; y: number; w: number; h: number } {
    const vw = this.viewW;
    const vh = this.viewH;
    const aspect = vw / Math.max(1, vh);
    if (aspect >= 1.15) {
      // object-fit: cover
      if (aspect > ART_ASPECT) {
        const w = vw;
        const h = vw / ART_ASPECT;
        return { x: 0, y: (vh - h) * 0.5, w, h };
      }
      const h = vh;
      const w = vh * ART_ASPECT;
      return { x: (vw - w) * 0.5, y: 0, w, h };
    }
    // Narrow mobile portrait: contain horizontally so title & fighters never clip
    const w = vw;
    const h = vw / ART_ASPECT;
    return { x: 0, y: (vh - h) * 0.5, w, h };
  }

  private artPt(nx: number, ny: number, art: { x: number; y: number; w: number; h: number }): { x: number; y: number } {
    return { x: art.x + nx * art.w, y: art.y + ny * art.h };
  }

  private seedParticles(): void {
    const petalTints = ['#ffc0dc', '#ff9ec4', '#ffd8ea', '#f588b6'];
    for (let i = 0; i < 34; i++) {
      this.petals.push({
        x: Math.random(),
        y: Math.random(),
        vx: -(0.025 + Math.random() * 0.045),
        vy: 0.035 + Math.random() * 0.055,
        size: 3.5 + Math.random() * 4.5,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 2.4,
        swayPhase: Math.random() * Math.PI * 2,
        swayAmp: 0.015 + Math.random() * 0.025,
        alpha: 0.55 + Math.random() * 0.4,
        tint: petalTints[i % petalTints.length],
      });
    }

    for (let i = 0; i < 48; i++) {
      const side: Ember['side'] = i < 18 ? 'yuji' : i < 36 ? 'gojo' : i < 42 ? 'lanternL' : i < 46 ? 'lanternR' : 'firefly';
      this.embers.push(this.spawnEmber(side, true));
    }
  }

  private spawnEmber(side: Ember['side'], randomAge = false): Ember {
    let x = 0.5;
    let y = 0.5;
    let vx = 0;
    let vy = -0.12;
    let size = 3;
    let color = '#ff3b5c';
    let maxLife = 1.1 + Math.random() * 0.9;

    if (side === 'yuji') {
      x = 0.33 + (Math.random() - 0.5) * 0.11;
      y = 0.85 - Math.random() * 0.16;
      vx = (Math.random() - 0.5) * 0.025;
      vy = -(0.09 + Math.random() * 0.12);
      size = 2.4 + Math.random() * 3.4;
      color = Math.random() < 0.6 ? '#ff2f55' : '#ff7b54';
    } else if (side === 'gojo') {
      x = 0.675 + (Math.random() - 0.5) * 0.12;
      y = 0.84 - Math.random() * 0.18;
      vx = (Math.random() - 0.5) * 0.03;
      vy = -(0.08 + Math.random() * 0.12);
      size = 2.4 + Math.random() * 3.2;
      color = Math.random() < 0.65 ? '#3ae4ff' : '#a8f8ff';
    } else if (side === 'lanternL' || side === 'lanternR') {
      x = (side === 'lanternL' ? 0.118 : 0.882) + (Math.random() - 0.5) * 0.03;
      y = 0.63 + (Math.random() - 0.5) * 0.04;
      vx = (Math.random() - 0.5) * 0.015;
      vy = -(0.02 + Math.random() * 0.03);
      size = 1.8 + Math.random() * 2.0;
      color = '#ffd478';
      maxLife = 1.6 + Math.random() * 1.2;
    } else {
      x = 0.08 + Math.random() * 0.84;
      y = 0.42 + Math.random() * 0.45;
      vx = (Math.random() - 0.5) * 0.025;
      vy = (Math.random() - 0.5) * 0.02;
      size = 1.8 + Math.random() * 2.2;
      color = '#ffe89c';
      maxLife = 2.5 + Math.random() * 2;
    }

    return {
      side,
      x,
      y,
      vx,
      vy,
      life: randomAge ? Math.random() * maxLife : maxLife,
      maxLife,
      size,
      color,
    };
  }

  private loop = (now: number): void => {
    const dt = Math.max(0, Math.min((now - this.lastMs) / 1000, 0.05));
    this.lastMs = now;
    const t = Math.max(0, (now - this.startMs) / 1000);

    this.update(dt, t);
    this.draw(t);
    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number, t: number): void {
    for (const p of this.petals) {
      p.x += (p.vx + Math.sin(t * 1.8 + p.swayPhase) * p.swayAmp) * dt;
      p.y += p.vy * dt;
      p.rot += p.vRot * dt;
      if (p.y > 1.06 || p.x < -0.06) {
        if (Math.random() < 0.7) {
          p.x = 0.68 + Math.random() * 0.38;
          p.y = -0.04;
        } else {
          p.x = 1.04;
          p.y = Math.random() * 0.45;
        }
      }
    }

    for (let i = 0; i < this.embers.length; i++) {
      const e = this.embers[i];
      e.life -= dt;
      e.x += e.vx * dt + Math.sin(t * 5 + i) * 0.004 * dt;
      e.y += e.vy * dt;
      if (e.life <= 0) {
        this.embers[i] = this.spawnEmber(e.side, false);
      }
    }

    for (let i = this.cursorSparks.length - 1; i >= 0; i--) {
      const s = this.cursorSparks[i];
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.life <= 0) {
        this.cursorSparks.splice(i, 1);
      }
    }
  }

  private draw(t: number): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.viewW, this.viewH);

    const art = this.getArtRect();
    const s = art.w / 1600;

    // 1. Subtle breathing Moon Halo & Twinkling Stars
    const moon = this.artPt(0.686, 0.165, art);
    const moonPulse = 0.2 + Math.sin(t * 1.6) * 0.06;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const moonGrad = ctx.createRadialGradient(moon.x, moon.y, 12 * s, moon.x, moon.y, 145 * s);
    moonGrad.addColorStop(0, `rgba(210, 240, 255, ${moonPulse})`);
    moonGrad.addColorStop(1, 'rgba(130, 195, 255, 0)');
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(moon.x, moon.y, 145 * s, 0, Math.PI * 2);
    ctx.fill();

    // 2. Warm Stone Lantern Flicker (left + right courtyard lanterns)
    const flicker = 0.24 + Math.sin(t * 7.3) * 0.04 + Math.sin(t * 13.1) * 0.025;
    for (const lx of [0.117, 0.882]) {
      const lp = this.artPt(lx, 0.625, art);
      const lg = ctx.createRadialGradient(lp.x, lp.y, 4 * s, lp.x, lp.y, 92 * s);
      lg.addColorStop(0, `rgba(255, 196, 92, ${flicker})`);
      lg.addColorStop(0.5, `rgba(255, 140, 48, ${flicker * 0.45})`);
      lg.addColorStop(1, 'rgba(255, 110, 20, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lp.x, lp.y, 92 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Animated Cursed Energy Floor Auras & Flame Rim Pulse (Yuji Crimson vs Gojo Cyan)
    const yujiPos = this.artPt(0.332, 0.725, art);
    const yujiFloor = this.artPt(0.332, 0.875, art);
    const gojoPos = this.artPt(0.675, 0.705, art);
    const gojoFloor = this.artPt(0.675, 0.875, art);

    const yujiPulse = 0.28 + Math.sin(t * 5.2) * 0.09;
    const gojoPulse = 0.26 + Math.cos(t * 4.6) * 0.08;

    const yg = ctx.createRadialGradient(yujiPos.x, yujiPos.y, 20 * s, yujiPos.x, yujiPos.y, 170 * s);
    yg.addColorStop(0, `rgba(255, 42, 78, ${yujiPulse})`);
    yg.addColorStop(0.55, `rgba(255, 90, 62, ${yujiPulse * 0.45})`);
    yg.addColorStop(1, 'rgba(255, 25, 60, 0)');
    ctx.fillStyle = yg;
    ctx.beginPath();
    ctx.ellipse(yujiPos.x, yujiPos.y, 150 * s, 185 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Expanding crimson floor ripple under Yuji
    const yRing = ((t * 0.65) % 1);
    ctx.strokeStyle = `rgba(255, 65, 92, ${(1 - yRing) * 0.42})`;
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.ellipse(yujiFloor.x, yujiFloor.y, (55 + yRing * 95) * s, (14 + yRing * 22) * s, 0, 0, Math.PI * 2);
    ctx.stroke();

    const gg = ctx.createRadialGradient(gojoPos.x, gojoPos.y, 20 * s, gojoPos.x, gojoPos.y, 180 * s);
    gg.addColorStop(0, `rgba(48, 224, 255, ${gojoPulse})`);
    gg.addColorStop(0.55, `rgba(110, 240, 255, ${gojoPulse * 0.42})`);
    gg.addColorStop(1, 'rgba(32, 180, 255, 0)');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.ellipse(gojoPos.x, gojoPos.y, 165 * s, 195 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Expanding Limitless cyan floor ripple under Gojo
    const gRing = (((t * 0.65) + 0.5) % 1);
    ctx.strokeStyle = `rgba(72, 234, 255, ${(1 - gRing) * 0.42})`;
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.ellipse(gojoFloor.x, gojoFloor.y, (55 + gRing * 95) * s, (14 + gRing * 22) * s, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Orbiting Limitless wisps around Gojo + crimson flame wisps around Yuji
    for (let i = 0; i < 4; i++) {
      const ang = t * 2.1 + (i * Math.PI) / 2;
      const gx = gojoPos.x + Math.cos(ang) * 95 * s;
      const gy = gojoPos.y + Math.sin(ang * 1.4) * 58 * s;
      ctx.fillStyle = 'rgba(130, 248, 255, 0.72)';
      ctx.beginPath();
      ctx.arc(gx, gy, (3.2 + Math.sin(t * 6 + i) * 1.1) * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Occasional center clash lightning arc between Yuji and Gojo
    const clashCycle = t % 4.2;
    if (clashCycle < 0.24) {
      const alpha = Math.sin((clashCycle / 0.24) * Math.PI) * 0.65;
      ctx.strokeStyle = clashCycle < 0.12 ? `rgba(255, 95, 130, ${alpha})` : `rgba(105, 240, 255, ${alpha})`;
      ctx.lineWidth = 2.2 * s;
      const p0 = this.artPt(0.41, 0.64, art);
      const p1 = this.artPt(0.59, 0.64, art);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      const segs = 6;
      for (let k = 1; k < segs; k++) {
        const frac = k / segs;
        const jx = p0.x + (p1.x - p0.x) * frac;
        const jy = p0.y + Math.sin(t * 70 + k * 4.3) * 14 * s;
        ctx.lineTo(jx, jy);
      }
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }

    // 4. Rising Cursed Energy Embers & Fireflies
    for (const e of this.embers) {
      const pt = this.artPt(e.x, e.y, art);
      const fade = Math.sin((e.life / e.maxLife) * Math.PI);
      ctx.globalAlpha = Math.max(0, fade * 0.85);
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, e.size * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Title Gold Shimmer Sweep across "JUJUTSU PIXEL"
    const sweepCycle = t % 4.5;
    if (sweepCycle < 1.15) {
      const p = sweepCycle / 1.15;
      const sx = art.x + (0.1 + p * 0.82) * art.w;
      const syTop = art.y + 0.08 * art.h;
      const syBot = art.y + 0.27 * art.h;
      ctx.save();
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.34;
      const sg = ctx.createLinearGradient(sx - 55 * s, syTop, sx + 55 * s, syBot);
      sg.addColorStop(0, 'rgba(255, 250, 210, 0)');
      sg.addColorStop(0.5, 'rgba(255, 245, 185, 0.9)');
      sg.addColorStop(1, 'rgba(255, 250, 210, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(sx - 40 * s, syTop);
      ctx.lineTo(sx + 20 * s, syTop);
      ctx.lineTo(sx - 35 * s, syBot);
      ctx.lineTo(sx - 95 * s, syBot);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Pointer cursor sparks
    for (const sp of this.cursorSparks) {
      ctx.globalAlpha = Math.max(0, sp.life / sp.maxLife);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 6. Floating Cherry-Blossom Petals (normal composite)
    for (const p of this.petals) {
      const pt = this.artPt(p.x, p.y, art);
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
