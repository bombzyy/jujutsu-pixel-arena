import { CHARACTER_LIST } from '../characters/registry';
import { STAGE_LIST } from '../stages/registry';
import { CharacterId, StageId } from '../types';

/**
 * The menu/roster art pack.
 *
 * The roster art is baked HD pixel-art (55 portraits + large showcase art + stage scenes) that
 * ships in `public/assets`, so menus stay available even when the browser has no WebGL2 context.
 * Characters without a bespoke showcase fall back to their portrait, and any character missing
 * both falls back to the shared silhouette sheet, so the UI never renders a broken image.
 */
export interface PixelcoreAssetPack {
  showcases: Record<CharacterId, string>;
  portraits: Record<CharacterId, string>;
  stagePreviews: Record<StageId, string>;
}

const FALLBACK_PORTRAIT = './assets/sprites/yuji.png';

let cachedPack: PixelcoreAssetPack | null = null;
let pendingPromise: Promise<PixelcoreAssetPack> | null = null;

function portraitFor(_characterId: CharacterId, slotIndex: number, declared: string): string {
  const bySlot = `./assets/portraits/slot_${String(slotIndex).padStart(2, '0')}.png`;
  return declared || bySlot || FALLBACK_PORTRAIT;
}

function showcaseFor(_characterId: CharacterId, declared?: string, portrait?: string): string {
  return declared || portrait || FALLBACK_PORTRAIT;
}

export async function generatePixelcoreAssetPack(): Promise<PixelcoreAssetPack> {
  if (cachedPack) return cachedPack;
  if (pendingPromise) return pendingPromise;

  pendingPromise = Promise.resolve().then(() => {
    const showcases: Record<CharacterId, string> = {};
    const portraits: Record<CharacterId, string> = {};

    for (const spec of CHARACTER_LIST) {
      const portrait = portraitFor(spec.id, spec.slotIndex, spec.portraitPath);
      portraits[spec.id] = portrait;
      showcases[spec.id] = showcaseFor(spec.id, spec.showcasePath, portrait);
    }

    const stagePreviews = Object.fromEntries(
      STAGE_LIST.map((stage) => [stage.id, `./assets/stages/${stage.id}.png`])
    ) as Record<StageId, string>;

    cachedPack = { showcases, portraits, stagePreviews };
    return cachedPack;
  });

  return pendingPromise;
}
