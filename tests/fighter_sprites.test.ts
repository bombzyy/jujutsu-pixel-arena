import { describe, expect, it } from 'vitest';
import { CHARACTER_LIST } from '../src/game/characters/registry';
import { CombatSimulation } from '../src/game/sim/CombatSimulation';
import { GOJO_ATLAS_URL, GOJO_FRAMES } from '../src/game/sprites/gojoAtlas';
import { YUJI_ATLAS_URL, YUJI_FRAMES } from '../src/game/sprites/atlases/yujiAtlas';
import { MEGUMI_ATLAS_URL, MEGUMI_FRAMES } from '../src/game/sprites/atlases/megumiAtlas';
import { NOBARA_ATLAS_URL, NOBARA_FRAMES } from '../src/game/sprites/atlases/nobaraAtlas';
import { YUTA_ATLAS_URL, YUTA_FRAMES } from '../src/game/sprites/atlases/yutaAtlas';
import { MAKI_ATLAS_URL, MAKI_FRAMES } from '../src/game/sprites/atlases/makiAtlas';
import { TOGE_ATLAS_URL, TOGE_FRAMES } from '../src/game/sprites/atlases/togeAtlas';
import { NANAMI_ATLAS_URL, NANAMI_FRAMES } from '../src/game/sprites/atlases/nanamiAtlas';
import {
  hasCharacterSpriteSheet,
  selectFighterFrame,
  SpriteFighterId,
} from '../src/game/sprites/FighterSpriteRenderer';
import { AttackVariant, FighterActionState } from '../src/game/types';

interface AtlasCase {
  id: SpriteFighterId;
  url: string;
  expectedUrl: string;
  frames: Record<string, { x: number; y: number; w: number; h: number }>;
  minFrames: number;
}

const ATLAS_CASES: AtlasCase[] = [
  { id: 'yuji_itadori', url: YUJI_ATLAS_URL, expectedUrl: './assets/fighters/yuji_sheet.png', frames: YUJI_FRAMES, minFrames: 90 },
  { id: 'satoru_gojo', url: GOJO_ATLAS_URL, expectedUrl: './assets/fighters/gojo_sheet.png', frames: GOJO_FRAMES, minFrames: 100 },
  { id: 'megumi_fushiguro', url: MEGUMI_ATLAS_URL, expectedUrl: './assets/fighters/megumi_sheet.png', frames: MEGUMI_FRAMES, minFrames: 110 },
  { id: 'nobara_kugisaki', url: NOBARA_ATLAS_URL, expectedUrl: './assets/fighters/nobara_sheet.png', frames: NOBARA_FRAMES, minFrames: 110 },
  { id: 'yuta_okkotsu', url: YUTA_ATLAS_URL, expectedUrl: './assets/fighters/yuta_sheet.png', frames: YUTA_FRAMES, minFrames: 120 },
  { id: 'maki_zenin', url: MAKI_ATLAS_URL, expectedUrl: './assets/fighters/maki_sheet.png', frames: MAKI_FRAMES, minFrames: 55 },
  { id: 'toge_inumaki', url: TOGE_ATLAS_URL, expectedUrl: './assets/fighters/toge_sheet.png', frames: TOGE_FRAMES, minFrames: 110 },
  { id: 'kento_nanami', url: NANAMI_ATLAS_URL, expectedUrl: './assets/fighters/nanami_sheet.png', frames: NANAMI_FRAMES, minFrames: 120 },
];

const ALL_ACTIONS: FighterActionState[] = [
  'idle',
  'run',
  'jump',
  'fall',
  'dash',
  'atk1',
  'atk2',
  'atk3',
  'skill1',
  'skill2',
  'ult',
  'block',
  'hitstun',
  'ko',
];

describe('8-fighter sprite roster integration', () => {
  it('restricts the active fighter roster to only the 8 sprite-sheet fighters', () => {
    expect(CHARACTER_LIST.length).toBe(8);
    for (const c of CHARACTER_LIST) {
      expect(hasCharacterSpriteSheet(c.id), `sprite sheet for ${c.id}`).toBe(true);
    }
  });

  it('provides valid atlas manifests and bounds for all 8 fighters', () => {
    for (const item of ATLAS_CASES) {
      expect(item.url, `${item.id} url`).toBe(item.expectedUrl);
      const entries = Object.entries(item.frames);
      expect(entries.length, `${item.id} frame count`).toBeGreaterThanOrEqual(item.minFrames);
      for (const [key, fr] of entries) {
        expect(fr.w, `${item.id}.${key}.w`).toBeGreaterThan(0);
        expect(fr.h, `${item.id}.${key}.h`).toBeGreaterThan(0);
        expect(fr.x, `${item.id}.${key}.x`).toBeGreaterThanOrEqual(0);
        expect(fr.y, `${item.id}.${key}.y`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('maps intro, every combat action, and victory to a valid atlas frame for each of the 8 fighters', () => {
    for (const item of ATLAS_CASES) {
      const sim = new CombatSimulation(item.id, 'satoru_gojo', 'shrine');
      const snap = sim.getSnapshot();
      const fighter = snap.fighters[0];

      // Intro state
      const introFid = selectFighterFrame(item.id, fighter, snap, 0.2);
      expect(item.frames[introFid], `${item.id} intro -> ${introFid}`).toBeDefined();

      // Active combat states & directional/air variants across early/mid/late timings
      snap.phase = 'fighting';
      const variants: AttackVariant[] = ['neutral', 'forward', 'up', 'down', 'air'];
      for (const action of ALL_ACTIONS) {
        fighter.action = action;
        fighter.actionDuration = 0.5;
        const vList =
          action === 'atk1' || action === 'skill1' || action === 'skill2' ? variants : (['neutral'] as AttackVariant[]);
        for (const v of vList) {
          fighter.attackVariant = v;
          for (const t of [0.02, 0.15, 0.3, 0.46]) {
            fighter.actionTimer = t;
            const fid = selectFighterFrame(item.id, fighter, snap, 1.2 + t);
            expect(item.frames[fid], `${item.id} action=${action} variant=${v} t=${t} -> ${fid}`).toBeDefined();
          }
        }
      }

      // Victory pose
      fighter.action = 'idle';
      snap.phase = 'round_over';
      snap.roundWinnerSlot = 0;
      const winFid = selectFighterFrame(item.id, fighter, snap, 2.0);
      expect(item.frames[winFid], `${item.id} victory -> ${winFid}`).toBeDefined();
    }
  });
});
