import { buildPalette, hexToLinear, hexToOklab, mixRamps, rampFrom, registerPalette } from '../../pixelcore/pixelcore.js';
import { CHARACTER_LIST, resolveCharacterSpec } from '../characters/registry';
import { CharacterId, SpriteBaseId } from '../types';

export const OUTLINE_INK = 0x0c0a12;

export const SKIN_WARM = rampFrom([0x3b1f16, 0x7d4b38, 0xc28a6c, 0xebb999, 0xfce0c8], 5);
export const SKIN_FAIR = rampFrom([0x3d2420, 0x855548, 0xc99682, 0xf0c6b2, 0xffe6d8], 5);

// Character-specific material ramps (dark -> light)
export const RENJI_HAIR = rampFrom([0x160b12, 0x451726, 0x8c2e44, 0xd45b72], 4);
export const RENJI_TOP = rampFrom([0x0d1121, 0x1a2240, 0x2c3b6b, 0x4b62a6], 4);
export const RENJI_LEGS = rampFrom([0x0b0c14, 0x181b2b, 0x2a2f4a], 3);
export const RENJI_SASH = rampFrom([0x400914, 0x8f192b, 0xd93644, 0xff707a], 4);
export const RENJI_GLOW = rampFrom([0x7a1e06, 0xd95b12, 0xffae2b, 0xfff2a6], 4);

export const SORA_HAIR = rampFrom([0x3e4d66, 0x7c93b0, 0xc0d5eb, 0xf2f8ff], 4);
export const SORA_TOP = rampFrom([0x121929, 0x25324f, 0x3b517a, 0x6281b5], 4);
export const SORA_COAT = rampFrom([0x334057, 0x687d9e, 0xa8bed9, 0xe8f2fc], 4);
export const SORA_GLOW = rampFrom([0x093d6b, 0x189ce0, 0x5ce2ff, 0xe6ffff], 4);

export const JIN_HAIR = rampFrom([0x0d0814, 0x221430, 0x3d2354, 0x613a80], 4);
export const JIN_TOP = rampFrom([0x100d17, 0x241d30, 0x3d324f, 0x5d4f75], 4);
export const JIN_ACCENT = rampFrom([0x2d074a, 0x6b15b0, 0xb238ff, 0xe89eff], 4);
export const JIN_BLADE = rampFrom([0x100e18, 0x292338, 0x4d4566, 0x877fa6, 0xd4d0e8], 5);

export const YUZUHA_HAIR = rampFrom([0x170b10, 0x381924, 0x633040, 0x914e60], 4);
export const YUZUHA_TOP = rampFrom([0x07211b, 0x124a3f, 0x1f7866, 0x3eb098], 4);
export const YUZUHA_GOLD = rampFrom([0x5e3a06, 0xb87b12, 0xf0bc30, 0xffef94], 4);
export const YUZUHA_GLOW = rampFrom([0x07542f, 0x19c972, 0x66ffb2, 0xe6fff2], 4);

// Stage & architectural material ramps
export const STONE_SHRINE = rampFrom([0x0f0d1a, 0x221d36, 0x383157, 0x574e80, 0x8378b0], 5);
export const TORII_WOOD = rampFrom([0x1c0812, 0x451424, 0x7a2338, 0xb53c52], 4);
export const LANTERN_WARM = rampFrom([0x5c2408, 0xb85814, 0xffa630, 0xfff0b0], 4);
export const NIGHT_INDIGO = rampFrom([0x090814, 0x14122b, 0x221d45, 0x383069], 4);

export const ASPHALT_DARK = rampFrom([0x0b0e14, 0x1a202b, 0x2c3647, 0x47556b, 0x6d809c], 5);
export const STEEL_BLUE = rampFrom([0x0e1824, 0x1d3247, 0x315473, 0x5282a8, 0x8ec4e6], 5);
export const NEON_CYAN = rampFrom([0x083847, 0x127894, 0x29c9e8, 0xb8f8ff], 4);
export const SAFETY_GOLD = rampFrom([0x4f3206, 0x9e6a10, 0xe8ab28, 0xffe478], 4);

export const NEUTRAL_GREY = rampFrom([0x121218, 0x282834, 0x48485c, 0x74748f, 0xa8a8c2, 0xe2e2f0], 6);

export interface SorcererPaletteSet {
  skin: number[];
  hair: number[];
  top: number[];
  legs: number[];
  accent: number[];
  glow: number[];
}

/** The four articulated silhouette families the procedural pixel rigs can build. */
export type RigVariant = 'renji' | 'sora' | 'jin' | 'yuzuha';

const VARIANT_BY_SPRITE_BASE: Record<SpriteBaseId, RigVariant> = {
  yuji: 'renji',
  gojo: 'sora',
  megumi: 'jin',
  nobara: 'yuzuha',
  sukuna: 'jin',
};

/**
 * Maps any of the roster's sorcerers onto the silhouette family that best matches
 * its sprite base, so one rig animation set drives the whole 55-fighter roster.
 */
export function rigVariantOf(characterId: CharacterId): RigVariant {
  const spec = resolveCharacterSpec(characterId);
  return VARIANT_BY_SPRITE_BASE[spec.spriteBase] ?? 'renji';
}

/** Base ramps for the four rigid families (used as default materials). */
export const SORCERER_RAMPS: Record<RigVariant, SorcererPaletteSet> = {
  renji: {
    skin: SKIN_WARM,
    hair: RENJI_HAIR,
    top: RENJI_TOP,
    legs: RENJI_LEGS,
    accent: RENJI_SASH,
    glow: RENJI_GLOW,
  },
  sora: {
    skin: SKIN_FAIR,
    hair: SORA_HAIR,
    top: SORA_COAT,
    legs: SORA_TOP,
    accent: SORA_GLOW,
    glow: SORA_GLOW,
  },
  jin: {
    skin: SKIN_WARM,
    hair: JIN_HAIR,
    top: JIN_TOP,
    legs: JIN_HAIR,
    accent: JIN_ACCENT,
    glow: JIN_ACCENT,
  },
  yuzuha: {
    skin: SKIN_FAIR,
    hair: YUZUHA_HAIR,
    top: YUZUHA_TOP,
    legs: RENJI_LEGS,
    accent: YUZUHA_GOLD,
    glow: YUZUHA_GLOW,
  },
};

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace('#', '');
  if (clean.length !== 6) return null;
  const n = Number.parseInt(clean, 16);
  if (!Number.isFinite(n)) return null;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const rgbToHex = (r: number, g: number, b: number): number =>
  (((r < 0 ? 0 : r > 255 ? 255 : Math.round(r)) << 16) |
    ((g < 0 ? 0 : g > 255 ? 255 : Math.round(g)) << 8) |
    (b < 0 ? 0 : b > 255 ? 255 : Math.round(b))) >>> 0;

/**
 * Builds a 4-step dark -> light material ramp straight from a single hex colour, so every
 * one of the 55 sorcerers keeps its own hair/outfit/aura identity while sharing rig geometry.
 */
function rampFromHex(hex: string, steps = 4, spread = 0.62): number[] {
  const rgb = hexToRgb(hex);
  if (!rgb) return [0x1a1a24, 0x33334a, 0x55557a, 0x8a8ab0];
  const [r, g, b] = rgb;
  const dark = rgbToHex(r * 0.24, g * 0.24, b * 0.24);
  const light = rgbToHex(r + (255 - r) * 0.35, g + (255 - g) * 0.35, b + (255 - b) * 0.35);
  return rampFrom([dark, rgbToHex(r * spread, g * spread, b * spread), light], steps);
}

const charRampsCache = new Map<CharacterId, SorcererPaletteSet>();

export function sorcererRampsFor(characterId: CharacterId): SorcererPaletteSet {
  const cached = charRampsCache.get(characterId);
  if (cached) return cached;

  const spec = resolveCharacterSpec(characterId);
  const variant = rigVariantOf(characterId);
  const base = SORCERER_RAMPS[variant];
  const fairSkin = variant === 'sora' || variant === 'yuzuha';

  const palette = spec.palette;
  const resolved: SorcererPaletteSet = {
    skin: fairSkin ? SKIN_FAIR : SKIN_WARM,
    hair: palette?.hair ? rampFromHex(palette.hair) : base.hair,
    top: palette?.outfit ? rampFromHex(palette.outfit) : base.top,
    legs: base.legs,
    accent: rampFromHex(palette?.accent ?? spec.colors.accent),
    glow: rampFromHex(spec.colors.energy, 4, 0.7),
  };

  charRampsCache.set(characterId, resolved);
  return resolved;
}

/** Material ramps that give the four silhouettes and the three stages their identity. */
const BASE_RAMPS: number[][] = [
  SKIN_WARM,
  SKIN_FAIR,
  RENJI_HAIR,
  RENJI_TOP,
  RENJI_LEGS,
  RENJI_SASH,
  RENJI_GLOW,
  SORA_HAIR,
  SORA_TOP,
  SORA_COAT,
  SORA_GLOW,
  JIN_HAIR,
  JIN_TOP,
  JIN_ACCENT,
  JIN_BLADE,
  YUZUHA_HAIR,
  YUZUHA_TOP,
  YUZUHA_GOLD,
  YUZUHA_GLOW,
  STONE_SHRINE,
  TORII_WOOD,
  LANTERN_WARM,
  NIGHT_INDIGO,
  ASPHALT_DARK,
  STEEL_BLUE,
  NEON_CYAN,
  SAFETY_GOLD,
  NEUTRAL_GREY,
];

/** The arena's key lights: lantern amber, neon cyan, cursed violet, jade ward. */
const ARENA_LIGHTS = [0xffa630, 0x29c9e8, 0xb238ff, 0x38f29b].map(hexToLinear);

/**
 * Only the stage materials the key lights flood in big areas get mixed tones: mixing outfit and prop
 * ramps as well costs 2 ramps x 4 lights and buys nothing, because small props snap fine to their own ramp.
 */
const LIT_RAMPS = mixRamps([STONE_SHRINE, ASPHALT_DARK, TORII_WOOD], ARENA_LIGHTS, { steps: 4 });

/** buildPalette throws above this cap. */
const PALETTE_CAP = 256;
/** Slots kept free so a later ramp can join the palette without pushing it over the cap. */
const PALETTE_HEADROOM = 2;
/** Colours closer than this in Oklab are invisible twins after the snap (same threshold the engine reports). */
const TWIN_DISTANCE = 0.012;

/**
 * Flattens every palette source into ONE colour list that always fits the engine cap, in priority order:
 * material ramps and their lit stage tones first, then every fighter's aura colour, then secondary accents
 * with whatever slots are left. Exact duplicates and near-twins are dropped: merging them changes nothing
 * the palette snap can show, and the freed slots go to distinct fighter hues instead. Nothing here reads the
 * DOM, so the count can be checked outside the page.
 */
export function buildArenaPaletteColors(): number[] {
  const cap = PALETTE_CAP - PALETTE_HEADROOM;
  const colors: number[] = [];
  const labs: Array<[number, number, number]> = [];
  const seen = new Set<number>();

  const push = (value: number): boolean => {
    const hex = value & 0xffffff;
    if (seen.has(hex) || colors.length >= cap) return false;
    const lab = hexToOklab(hex);
    for (const other of labs) {
      if (Math.hypot(lab[0] - other[0], lab[1] - other[1], lab[2] - other[2]) < TWIN_DISTANCE) {
        seen.add(hex);
        return false;
      }
    }
    seen.add(hex);
    colors.push(hex);
    labs.push(lab);
    return true;
  };

  for (const ramp of [...BASE_RAMPS, ...LIT_RAMPS]) for (const c of ramp) push(c);
  // Outline ink first so the near-identical 0x09070f shadow tone is the twin that gets dropped.
  for (const c of [OUTLINE_INK, 0xffffff, 0x09070f]) push(c);

  // Two passes, so no fighter is starved of BOTH signature colours when the cap is tight.
  for (const spec of CHARACTER_LIST) {
    const rgb = hexToRgb(spec.colors.energy);
    if (rgb) push(rgbToHex(rgb[0], rgb[1], rgb[2]));
  }
  for (const spec of CHARACTER_LIST) {
    const rgb = hexToRgb(spec.colors.accent);
    if (rgb) push(rgbToHex(rgb[0], rgb[1], rgb[2]));
  }

  return colors;
}

let paletteRegistered = false;

/**
 * Builds and registers the unified <=256 colour Oklab palette that supports the whole 55-fighter roster and
 * all three stages, so pixelcore's palette snap keeps signature hues instead of collapsing them.
 */
export function ensurePixelcorePalette(): string {
  if (paletteRegistered) return 'jjk_arena';
  paletteRegistered = true;

  const pal = buildPalette({ colors: buildArenaPaletteColors(), ramps: [] });
  registerPalette('jjk_arena', pal);
  return 'jjk_arena';
}
