import { describe, expect, it } from 'vitest';
import { CombatSimulation } from '../src/game/sim/CombatSimulation';
import { GOJO_ATLAS_URL, GOJO_FRAMES } from '../src/game/sprites/gojoAtlas';
import { hasCharacterSpriteSheet, selectGojoFrame } from '../src/game/sprites/GojoSpriteRenderer';
import { FighterActionState } from '../src/game/types';

describe('Gojo sprite sheet integration', () => {
  it('declares the extracted sprite atlas URL and valid frame bounds', () => {
    expect(GOJO_ATLAS_URL).toBe('./assets/fighters/gojo_sheet.png');

    const entries = Object.entries(GOJO_FRAMES);
    expect(entries.length).toBeGreaterThanOrEqual(100);
    for (const [id, fr] of entries) {
      expect(fr.w, `${id} width`).toBeGreaterThan(0);
      expect(fr.h, `${id} height`).toBeGreaterThan(0);
      expect(fr.x, `${id} x`).toBeGreaterThanOrEqual(0);
      expect(fr.y, `${id} y`).toBeGreaterThanOrEqual(0);
    }
  });

  it('maps every fighter action state for Satoru Gojo to a valid sprite frame', () => {
    expect(hasCharacterSpriteSheet('satoru_gojo')).toBe(true);

    const sim = new CombatSimulation('satoru_gojo', 'yuji_itadori', 'shrine');
    const snap = sim.getSnapshot();
    const gojo = snap.fighters[0];

    // Intro state
    const frames: Record<string, unknown> = GOJO_FRAMES;
    expect(frames[selectGojoFrame(gojo, snap, 0.2)]).toBeDefined();

    // Active combat states
    snap.phase = 'fighting';
    const actions: FighterActionState[] = [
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

    for (const action of actions) {
      gojo.action = action;
      gojo.actionDuration = 0.5;
      for (const t of [0.02, 0.15, 0.3, 0.46]) {
        gojo.actionTimer = t;
        const fid = selectGojoFrame(gojo, snap, 1.2 + t);
        expect(frames[fid], `action=${action} t=${t} -> ${fid}`).toBeDefined();
      }
    }

    // Victory pose
    gojo.action = 'idle';
    snap.phase = 'round_over';
    snap.roundWinnerSlot = 0;
    const winFid = selectGojoFrame(gojo, snap, 2.0);
    expect(winFid === 'domain_12' || winFid === 'domain_13').toBe(true);
  });
});
