import { describe, expect, it } from 'vitest';
import { CHARACTER_LIST } from '../src/game/characters/registry';
import { buildArenaPaletteColors } from '../src/game/pixel/SorcererPalettes';
import { hexToOklab } from '../src/pixelcore/pixelcore.js';

const colours = buildArenaPaletteColors();
const labs = colours.map(hexToOklab);

describe('arena palette', () => {
  it('fits the engine cap with headroom', () => {
    expect(colours.length).toBeGreaterThan(128);
    expect(colours.length).toBeLessThanOrEqual(254);
  });

  it('has no exact duplicates', () => {
    expect(new Set(colours).size).toBe(colours.length);
  });

  it('keeps every fighter aura within snap distance of a palette colour', () => {
    const worst: string[] = [];
    for (const spec of CHARACTER_LIST) {
      const energy = Number.parseInt(spec.colors.energy.replace('#', ''), 16);
      const lab = hexToOklab(energy);
      let best = Infinity;
      for (const other of labs) {
        const d = Math.hypot(lab[0] - other[0], lab[1] - other[1], lab[2] - other[2]);
        if (d < best) best = d;
      }
      if (best > 0.02) worst.push(`${spec.id} ${spec.colors.energy} (${best.toFixed(3)})`);
    }
    expect(worst).toEqual([]);
  });
});
