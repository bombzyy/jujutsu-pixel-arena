import {
  bakeOcclusion,
  bakeScene,
  formPlane,
  formRelief,
  formRound,
  hexToLinear,
  layerStack,
  paintSurface,
  patternOf,
  shapePoly,
  shapeRect,
  Z,
} from '../../pixelcore/pixelcore.js';
import { CHARACTERS } from '../characters/registry';
import { DomainState, StageId } from '../types';
import {
  ASPHALT_DARK,
  LANTERN_WARM,
  NEON_CYAN,
  NIGHT_INDIGO,
  SAFETY_GOLD,
  STEEL_BLUE,
  STONE_SHRINE,
  TORII_WOOD,
} from './SorcererPalettes';

export const ARENA_VIEW_W = 426;
export const ARENA_VIEW_H = 240;
export const ARENA_WORLD_W = 720;
export const ARENA_GROUND_Y = 222;

export interface BakedStageBundle {
  stageId: StageId;
  stack: any;
  layers: any[];
  lamps: any[];
  baseEnv: any;
}

const stageCache = new Map<StageId, BakedStageBundle>();

export function buildBakedStage(stageId: StageId, paletteName: string): BakedStageBundle {
  const cached = stageCache.get(stageId);
  if (cached) return cached;

  const hazeColor =
    stageId === 'malevolent_shrine'
      ? 0x260914
      : stageId === 'shrine' || stageId === 'cursed_courtyard'
      ? 0x1b1738
      : stageId === 'overpass'
      ? 0x132436
      : 0x171d29;

  const stack = layerStack({
    planes: [
      { name: 'bg2', depth: 0.78, parallax: 0.35, detail: 0.4 },
      { name: 'bg1', depth: 0.42, parallax: 0.65, detail: 0.7 },
    ],
    near: 0,
    haze: { color: hazeColor, from: 0.25, to: 0.62 },
  });

  const farTone = (c: number) => stack.tone('bg2', c);
  const midTone = (c: number) => stack.tone('bg1', c);

  const lamps: any[] = [];

  const stages = [
    {
      name: `stage_${stageId}`,
      paint(ctx: any) {
        const bg2 = ctx.layers.bg2;
        const bg1 = ctx.layers.bg1;
        const play = ctx.layers.surface;

        if (stageId === 'shrine' || stageId === 'malevolent_shrine' || stageId === 'cursed_courtyard') {
          // Far twinkling stars + clean pixel crescent moon on bg2 (no dark cutout disc over sky)
          bg2.brush({ z: Z.BG2, occ: 0, emis: 90 });
          for (let i = 0; i < 28; i++) {
            const sx = (i * 97 + 23) % bg2.w;
            const sy = 10 + ((i * 53 + 11) % 95);
            bg2.put(sx, sy, i % 3 === 0 ? 0xfff0b0 : 0xcad6ff);
          }
          const [mx, my] = ctx.toLayer('bg2', 565, 68);
          bg2.brush({ z: Z.BG2, occ: 0, emis: 120 });
          const mr = 22;
          for (let dy = -mr; dy <= mr; dy++) {
            for (let dx = -mr; dx <= mr; dx++) {
              const dMain = dx * dx + dy * dy;
              const dCut = (dx + 8) * (dx + 8) + (dy + 4) * (dy + 4);
              if (dMain <= mr * mr && dCut > 19 * 19) {
                bg2.put(Math.round(mx + dx), Math.round(my + dy), 0xfff0b0);
              }
            }
          }
          bg2.brush({ z: Z.BG2, occ: 0, emis: 0 });

          const ridge = shapePoly([0, 270, 0, 152, 110, 118, 230, 160, 355, 112, 480, 156, 600, 124, 720, 165, 720, 270]);
          paintSurface(bg2, ridge, formPlane({ pitch: 75 }), { ramp: NIGHT_INDIGO.map(farTone), body: 1 }, { z: Z.BG2 });

          // Pine silhouettes & shrine hills on bg1
          const hill = shapePoly([0, 270, 0, 178, 160, 158, 360, 172, 540, 154, 720, 180, 720, 270]);
          paintSurface(bg1, hill, formPlane({ pitch: 72 }), { ramp: NIGHT_INDIGO.map(midTone), body: 2 }, { z: Z.BG1 });
          for (const tx of [64, 138, 224, 496, 588, 656]) {
            const [px, py] = ctx.toLayer('bg1', tx, ARENA_GROUND_Y);
            const pine = shapePoly([px - 22, py, px, py - 68, px + 22, py]);
            paintSurface(bg1, pine, formRelief({ shape: pine, round: 6, bumps: [[0.05, 8]], seed: tx }), {
              ramp: NIGHT_INDIGO.map(midTone),
              body: 1,
            }, { z: Z.BG1 });
          }

          // Play-plane Torii Gate (WALL behind actors, occ: 0) + stone lanterns + stone floor (SURFACE)
          const toriiL = shapeRect(298, 108, 14, 114);
          const toriiR = shapeRect(408, 108, 14, 114);
          const toriiBeam = shapeRect(278, 102, 164, 12);
          const toriiRoof = shapePoly([268, 94, 452, 94, 444, 104, 276, 104]);
          const toriiSub = shapeRect(290, 132, 140, 8);
          for (const sh of [toriiL, toriiR, toriiBeam, toriiRoof, toriiSub]) {
            paintSurface(play, sh, formPlane({ pitch: 78 }), {
              ramp: TORII_WOOD,
              body: 2,
              pattern: patternOf('grain', { cell: [28, 8], relief: 1 }),
              wear: 0.14,
              occ: 0,
            }, { z: Z.WALL });
          }

          // Stone Courtyard Floor (occ 255)
          const floor = shapeRect(0, ARENA_GROUND_Y, ARENA_WORLD_W, 48);
          paintSurface(play, floor, formRelief({ shape: floor, round: 8, bumps: [[0.04, 10]], seed: 11 }), {
            ramp: STONE_SHRINE,
            body: 2,
            pattern: patternOf('courses', { cell: [36, 10] }),
            wear: 0.35,
            occ: 255,
          }, { z: Z.SURFACE });
          const crust = shapeRect(0, ARENA_GROUND_Y, ARENA_WORLD_W, 3);
          paintSurface(play, crust, formPlane({ pitch: 55 }), {
            ramp: STONE_SHRINE,
            body: 3,
            occ: 255,
          }, { z: Z.SURFACE - 0.01 });

          // Two stone lanterns (background props: occ 0 so fighter auras never occlude inside them)
          for (const lx of [160, 560]) {
            const post = shapeRect(lx - 5, 174, 10, 48);
            const cap = shapePoly([lx - 11, 166, lx + 11, 166, lx + 8, 174, lx - 8, 174]);
            paintSurface(play, post, formPlane({ pitch: 75 }), { ramp: STONE_SHRINE, body: 2, occ: 0 }, { z: Z.PROP });
            paintSurface(play, cap, formPlane({ pitch: 65 }), { ramp: STONE_SHRINE, body: 3, occ: 0 }, { z: Z.PROP });
            const glass = shapeRect(lx - 4, 168, 8, 6);
            paintSurface(play, glass, formPlane({ pitch: 85 }), { ramp: LANTERN_WARM, body: 3, emis: 140, occ: 0 }, { z: Z.PROP - 0.005 });

            lamps.push({
              name: `lantern_${lx}`,
              x: lx,
              y: 170,
              color: hexToLinear(0xffa638),
              radius: 110,
              intensity: 1.15,
              kind: 'point',
            });
          }
        } else if (stageId === 'overpass') {
          // Far skyline towers on bg2 & bg1
          const towers2 = [
            [40, 80, 54],
            [120, 58, 48],
            [210, 92, 62],
            [310, 52, 58],
            [410, 76, 52],
            [505, 48, 64],
            [610, 72, 60],
          ];
          for (const [tx, ty, tw] of towers2) {
            const [lx, ly] = ctx.toLayer('bg2', tx, ty);
            const bld = shapeRect(lx, ly, tw, 240);
            paintSurface(bg2, bld, formPlane({ pitch: 82 }), {
              ramp: ASPHALT_DARK.map(farTone),
              body: 1,
              pattern: patternOf('panels', { cell: [10, 14] }),
            }, { z: Z.BG2 });
          }

          const towers1 = [
            [70, 105, 58],
            [185, 74, 54],
            [335, 86, 68],
            [465, 68, 56],
            [595, 92, 64],
          ];
          for (const [tx, ty, tw] of towers1) {
            const [lx, ly] = ctx.toLayer('bg1', tx, ty);
            const bld = shapeRect(lx, ly, tw, 220);
            paintSurface(bg1, bld, formPlane({ pitch: 80 }), {
              ramp: STEEL_BLUE.map(midTone),
              body: 1,
              pattern: patternOf('panels', { cell: [12, 16] }),
            }, { z: Z.BG1 });
            // Lit window bands
            for (let wy = ly + 12; wy < ly + 115; wy += 18) {
              for (let wx = lx + 8; wx < lx + tw - 10; wx += 14) {
                if ((wx + wy) % 3 !== 0) {
                  bg1.brush({ z: Z.BG1, occ: 0, emis: 80 });
                  bg1.rect(wx, wy, 4, 6, NEON_CYAN[2]);
                }
              }
            }
          }

          // Steel Overpass Guardrail on WALL (occ: 0 behind fighters) + Asphalt highway on SURFACE
          const rail = shapeRect(0, 196, ARENA_WORLD_W, 5);
          paintSurface(play, rail, formPlane({ pitch: 65 }), {
            ramp: STEEL_BLUE,
            body: 3,
            light: { gloss: 0.7 },
            occ: 0,
          }, { z: Z.WALL });
          for (let px = 16; px < ARENA_WORLD_W; px += 48) {
            const post = shapeRect(px, 196, 5, 26);
            paintSurface(play, post, formPlane({ pitch: 75 }), { ramp: STEEL_BLUE, body: 2, occ: 0 }, { z: Z.WALL });
          }

          const road = shapeRect(0, ARENA_GROUND_Y, ARENA_WORLD_W, 48);
          paintSurface(play, road, formRelief({ shape: road, round: 4, bumps: [[0.03, 12]], seed: 22 }), {
            ramp: ASPHALT_DARK,
            body: 1,
            pattern: patternOf('grain', { cell: [16, 8] }),
            wear: 0.3,
            light: { gloss: 0.45, reflect: 0.25 },
            occ: 255,
          }, { z: Z.SURFACE });

          // Dashed highway stripes + streetlamps
          for (let sx = 18; sx < ARENA_WORLD_W; sx += 52) {
            const stripe = shapeRect(sx, ARENA_GROUND_Y + 10, 22, 4);
            paintSurface(play, stripe, formPlane({ pitch: 60 }), { ramp: SAFETY_GOLD, body: 2, occ: 255 }, { z: Z.SURFACE - 0.01 });
          }

          for (const lx of [140, 360, 580]) {
            const pole = shapeRect(lx - 2, 118, 4, 104);
            const head = shapeRect(lx - 6, 114, 16, 6);
            paintSurface(play, pole, formPlane({ pitch: 75 }), { ramp: STEEL_BLUE, body: 2, occ: 0 }, { z: Z.PROP });
            paintSurface(play, head, formPlane({ pitch: 65 }), { ramp: NEON_CYAN, body: 3, emis: 135, occ: 0 }, { z: Z.PROP - 0.005 });
            lamps.push({
              name: `streetlamp_${lx}`,
              x: lx + 2,
              y: 124,
              color: hexToLinear(0x45dcff),
              radius: 130,
              intensity: 1.05,
              kind: 'point',
            });
          }
        } else {
          // Stage 3: Cursed Platform (Subterranean Subway Station)
          const backWall = shapeRect(0, 54, ARENA_WORLD_W, 168);
          paintSurface(play, backWall, formPlane({ pitch: 84 }), {
            ramp: ASPHALT_DARK,
            body: 1,
            pattern: patternOf('tiles', { cell: [18, 12] }),
            wear: 0.22,
            occ: 0,
          }, { z: Z.WALL });

          // Ceiling beam (occ: 0 so top-band wall check doesn't warn)
          const ceil = shapeRect(0, 0, ARENA_WORLD_W, 54);
          paintSurface(play, ceil, formPlane({ pitch: 60 }), { ramp: NIGHT_INDIGO, body: 1, occ: 0 }, { z: Z.WALL });

          // Metallic structural pillars + fluorescent lamps (occ: 0 behind fighters)
          for (const px of [96, 256, 464, 624]) {
            const pillar = shapeRect(px - 10, 52, 20, 170);
            paintSurface(play, pillar, formRound({ of: 'cylinder', box: [px - 10, 52, 20, 170] }), {
              ramp: STEEL_BLUE,
              body: 2,
              light: { gloss: 0.65 },
              occ: 0,
            }, { z: Z.PROP });
          }

          for (const lx of [176, 360, 544]) {
            const tube = shapeRect(lx - 18, 50, 36, 5);
            paintSurface(play, tube, formPlane({ pitch: 70 }), { ramp: NEON_CYAN, body: 3, emis: 150, occ: 0 }, { z: Z.PROP - 0.01 });
            lamps.push({
              name: `station_tube_${lx}`,
              x: lx,
              y: 58,
              color: hexToLinear(0xa6f2ff),
              radius: 145,
              intensity: 1.1,
              kind: 'point',
            });
          }

          const plat = shapeRect(0, ARENA_GROUND_Y, ARENA_WORLD_W, 48);
          paintSurface(play, plat, formRelief({ shape: plat, round: 4, bumps: [[0.03, 8]], seed: 33 }), {
            ramp: STONE_SHRINE,
            body: 2,
            pattern: patternOf('tiles', { cell: [24, 12] }),
            wear: 0.25,
            light: { gloss: 0.4 },
            occ: 255,
          }, { z: Z.SURFACE });

          // Tactile yellow safety edge
          for (let sx = 6; sx < ARENA_WORLD_W; sx += 18) {
            const tile = shapeRect(sx, ARENA_GROUND_Y + 4, 13, 4);
            paintSurface(play, tile, formPlane({ pitch: 55 }), { ramp: SAFETY_GOLD, body: 2, occ: 255 }, { z: Z.SURFACE - 0.01 });
          }
        }

        // Contact & crevice occlusion on play surface
        bakeOcclusion(play, { contact: 1 });
      },
    },
  ];

  const baked = bakeScene({
    seed:
      stageId === 'shrine'
        ? 101
        : stageId === 'overpass'
        ? 202
        : stageId === 'station'
        ? 303
        : stageId === 'malevolent_shrine'
        ? 404
        : 505,
    view: [ARENA_VIEW_W, ARENA_VIEW_H],
    size: [ARENA_WORLD_W, ARENA_VIEW_H],
    layers: stack.layers,
    stages,
  });

  const skyTop = stageId === 'shrine' ? 0x0b0a1a : stageId === 'overpass' ? 0x08101c : 0x0c0f17;
  const skyBot = stageId === 'shrine' ? 0x261d45 : stageId === 'overpass' ? 0x162b3d : 0x1b2333;
  const sunCol = stageId === 'shrine' ? 0xcad6ff : stageId === 'overpass' ? 0x99e0ff : 0xcce8ff;

  const baseEnv = stack.apply({
    palette: paletteName,
    sky: {
      top: hexToLinear(skyTop),
      bottom: hexToLinear(skyBot),
      gain: 1.0,
      glow: {
        x: 0.72,
        y: 0.25,
        radius: 0.52,
        levels: 0,
        color: hexToLinear(stageId === 'shrine' ? 0x3b3166 : 0x1d526e),
      },
    },
    ambient: {
      near: hexToLinear(0x3a3556),
      far: hexToLinear(0x282442),
    },
    sun: {
      dir: [0.45, 0.88],
      intensity: 0.75,
      color: hexToLinear(sunCol),
      shadowLength: 90,
      shadowStrength: 0.8,
    },
    actorLight: hexToLinear(0x524c6b),
    bloom: { enabled: true, gain: 0.95, threshold: 0.82 },
    lights: { dither: 0.02 },
    grade: { exposure: 1.08, contrast: 1.06, saturation: 1.08, dither: 0.02 },
  });

  const bundle: BakedStageBundle = {
    stageId,
    stack,
    layers: baked.layers,
    lamps,
    baseEnv,
  };
  stageCache.set(stageId, bundle);
  return bundle;
}

/**
 * Applies either the stage's base LightEnv or a dramatic Domain Expansion lighting override.
 */
export function computeDynamicLightEnv(
  bundle: BakedStageBundle,
  domain: DomainState | null
): any {
  if (!domain) return bundle.baseEnv;

  const spec = CHARACTERS[domain.characterId];
  const bgHex = parseInt(spec.colors.domainBg.replace('#', ''), 16);
  const accHex = parseInt(spec.colors.domainAccent.replace('#', ''), 16);

  return {
    ...bundle.baseEnv,
    sky: {
      top: hexToLinear(bgHex),
      bottom: hexToLinear(accHex),
      gain: domain.flashTimer > 0 ? 1.85 : 0.85,
      glow: {
        x: 0.5,
        y: 0.42,
        radius: 0.7,
        color: hexToLinear(accHex),
      },
    },
    ambient: {
      near: hexToLinear(bgHex),
      far: hexToLinear(bgHex),
    },
    sun: {
      ...bundle.baseEnv.sun,
      intensity: domain.flashTimer > 0 ? 1.5 : 0.55,
      color: hexToLinear(accHex),
    },
    actorLight: hexToLinear(0x635b7d),
    bloom: { enabled: true, gain: 1.35, threshold: 0.72 },
    grade: {
      exposure: domain.flashTimer > 0 ? 1.35 : 1.06,
      contrast: 1.15,
      saturation: 1.2,
      dither: 0.02,
    },
  };
}
