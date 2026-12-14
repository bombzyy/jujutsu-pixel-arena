import { AttackVariant, CharacterId, FighterState, MatchSnapshot, ProjectileEntity } from '../types';
import { GOJO_ATLAS_URL, GOJO_FRAMES, SpriteFrame } from './gojoAtlas';
import { MAKI_ATLAS_URL, MAKI_FRAMES } from './atlases/makiAtlas';
import { MEGUMI_ATLAS_URL, MEGUMI_FRAMES } from './atlases/megumiAtlas';
import { NANAMI_ATLAS_URL, NANAMI_FRAMES } from './atlases/nanamiAtlas';
import { NOBARA_ATLAS_URL, NOBARA_FRAMES } from './atlases/nobaraAtlas';
import { TOGE_ATLAS_URL, TOGE_FRAMES } from './atlases/togeAtlas';
import { YUJI_ATLAS_URL, YUJI_FRAMES } from './atlases/yujiAtlas';
import { YUTA_ATLAS_URL, YUTA_FRAMES } from './atlases/yutaAtlas';

export const SPRITE_LAYER_SCALE = 3;

export type SpriteFighterId =
  | 'satoru_gojo'
  | 'yuji_itadori'
  | 'megumi_fushiguro'
  | 'nobara_kugisaki'
  | 'yuta_okkotsu'
  | 'maki_zenin'
  | 'toge_inumaki'
  | 'kento_nanami';

interface AtlasEntry {
  url: string;
  frames: Record<string, SpriteFrame>;
  scale: number;
  afterimageColor: string;
  domainColor: string;
}

const ATLAS_REGISTRY: Record<SpriteFighterId, AtlasEntry> = {
  satoru_gojo: {
    url: GOJO_ATLAS_URL,
    frames: GOJO_FRAMES,
    scale: 1.56,
    afterimageColor: '#38e2ff',
    domainColor: '#62ecff',
  },
  yuji_itadori: {
    url: YUJI_ATLAS_URL,
    frames: YUJI_FRAMES,
    scale: 1.62,
    afterimageColor: '#ff4268',
    domainColor: '#ff3b5c',
  },
  megumi_fushiguro: {
    url: MEGUMI_ATLAS_URL,
    frames: MEGUMI_FRAMES,
    scale: 2.28,
    afterimageColor: '#4c7cff',
    domainColor: '#6284ff',
  },
  nobara_kugisaki: {
    url: NOBARA_ATLAS_URL,
    frames: NOBARA_FRAMES,
    scale: 2.22,
    afterimageColor: '#ff8a42',
    domainColor: '#ff9648',
  },
  yuta_okkotsu: {
    url: YUTA_ATLAS_URL,
    frames: YUTA_FRAMES,
    scale: 2.25,
    afterimageColor: '#76b6ff',
    domainColor: '#b088ff',
  },
  maki_zenin: {
    url: MAKI_ATLAS_URL,
    frames: MAKI_FRAMES,
    scale: 1.94,
    afterimageColor: '#3ef0a0',
    domainColor: '#4ce898',
  },
  toge_inumaki: {
    url: TOGE_ATLAS_URL,
    frames: TOGE_FRAMES,
    scale: 2.22,
    afterimageColor: '#9a78ff',
    domainColor: '#c09eff',
  },
  kento_nanami: {
    url: NANAMI_ATLAS_URL,
    frames: NANAMI_FRAMES,
    scale: 2.32,
    afterimageColor: '#f2c840',
    domainColor: '#ffe27a',
  },
};

export function hasCharacterSpriteSheet(characterId: CharacterId): characterId is SpriteFighterId {
  return characterId in ATLAS_REGISTRY;
}

export interface SpriteAfterimage {
  characterId: SpriteFighterId;
  frameId: string;
  x: number;
  y: number;
  facing: 1 | -1;
  life: number;
  maxLife: number;
}

export interface SpriteViewportTransform {
  camX: number;
  camY: number;
  zoomX: number;
  zoomY: number;
  zoomK: number;
  shakeX: number;
  shakeY: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function pick<T>(seq: readonly T[], p: number): T {
  const idx = clamp(Math.floor(p * seq.length), 0, seq.length - 1);
  return seq[idx];
}

function loopSeq<T>(seq: readonly T[], time: number, fps: number, offset = 0): T {
  return seq[Math.floor(time * fps + offset) % seq.length];
}

interface FighterSequences {
  intro: readonly string[];
  idle: readonly string[];
  idleFlourish?: readonly string[];
  walk: readonly string[];
  run: readonly string[];
  dash: readonly string[];
  backDash?: readonly string[];
  jump: readonly string[];
  doubleJump: readonly string[];
  fall: readonly string[];
  block: readonly string[];
  hitstun: readonly string[];
  ko: readonly string[];
  atk1: readonly string[];
  atk2: readonly string[];
  atk3: readonly string[];
  skill1: readonly string[];
  skill2: readonly string[];
  ult: readonly string[];
  victory: readonly string[];
  cutIn?: readonly string[];
  variants?: Partial<Record<'atk1' | 'skill1' | 'skill2', Partial<Record<AttackVariant, readonly string[]>>>>;
}

const FIGHTER_SEQS: Record<SpriteFighterId, FighterSequences> = {
  satoru_gojo: {
    intro: ['idle_0', 'idle_1', 'idle_6', 'idle_7', 'idle_8', 'idle_9'],
    idle: ['idle_9', 'idle_10', 'idle_11', 'idle_12', 'idle_13', 'idle_12', 'idle_11', 'idle_10'],
    idleFlourish: ['idle_6', 'idle_7', 'idle_8', 'idle_7', 'idle_6'],
    walk: ['move_0', 'move_1', 'move_2', 'move_3', 'move_4', 'move_5'],
    run: ['move_6', 'move_7', 'move_8', 'move_9', 'move_10', 'move_11'],
    dash: ['move_12', 'move_13', 'jump_8', 'jump_9'],
    backDash: ['jump_11', 'jump_12', 'jump_13'],
    jump: ['jump_1', 'jump_2'],
    doubleJump: ['jump_3', 'jump_4', 'jump_2'],
    fall: ['jump_5', 'jump_6'],
    block: ['melee_11'],
    hitstun: ['jump_0', 'melee_9'],
    ko: ['melee_9'],
    atk1: ['melee_0', 'melee_6', 'melee_7', 'melee_12'],
    atk2: ['melee_5', 'melee_8', 'melee_13'],
    atk3: ['melee_1', 'melee_3', 'melee_4', 'melee_10'],
    skill1: ['blue_0', 'blue_1', 'blue_2', 'blue_3', 'blue_4', 'blue_5', 'blue_13'],
    skill2: ['red_0', 'red_2', 'red_4', 'red_6', 'red_7_8', 'red_7_8', 'red_14'],
    ult: ['purple_0', 'purple_1', 'purple_2', 'purple_3', 'purple_4', 'purple_5', 'purple_6', 'purple_7', 'purple_8_12', 'purple_8_12', 'purple_8_12', 'purple_8_12', 'purple_7', 'idle_9'],
    victory: ['domain_12', 'domain_13'],
    cutIn: ['domain_1', 'domain_2', 'domain_3', 'domain_4', 'domain_5', 'domain_6'],
    variants: {
      atk1: {
        forward: ['jump_8', 'jump_9', 'melee_2', 'melee_3'],
        up: ['melee_5', 'melee_8', 'melee_13'],
        down: ['melee_9', 'melee_10'],
        air: ['jump_5', 'jump_6', 'melee_8'],
      },
      skill1: {
        up: ['blue_2', 'blue_5', 'blue_6', 'blue_7', 'blue_8'],
      },
      skill2: {
        forward: ['red_2', 'red_4', 'red_6', 'red_7_8', 'red_9', 'red_10', 'red_11'],
      },
    },
  },
  yuji_itadori: {
    intro: ['awaken_0', 'idle_11', 'idle_12', 'idle_0'],
    idle: ['idle_0', 'idle_1', 'idle_2', 'idle_3', 'idle_4', 'idle_5', 'idle_6', 'idle_7', 'idle_8', 'idle_9', 'idle_10'],
    walk: ['move_0', 'move_1', 'move_2', 'move_3', 'move_4'],
    run: ['move_5', 'move_6', 'move_7', 'move_9', 'move_10'],
    dash: ['move_11', 'move_12', 'move_13'],
    backDash: ['move_8'],
    jump: ['jump_1', 'jump_2'],
    doubleJump: ['jump_3', 'jump_4', 'jump_5'],
    fall: ['jump_6', 'jump_7'],
    block: ['melee_6', 'melee_7'],
    hitstun: ['awaken_1', 'jump_7', 'melee_9'],
    ko: ['jump_9'],
    atk1: ['melee_0', 'melee_1', 'melee_2', 'melee_3'],
    atk2: ['melee_4', 'melee_5', 'melee_8'],
    atk3: ['melee_10', 'melee_11', 'melee_12'],
    skill1: ['cursed_1', 'cursed_2', 'cursed_4', 'cursed_5', 'cursed_6', 'cursed_7', 'cursed_8', 'cursed_9', 'cursed_10'],
    skill2: ['blood_0', 'blood_1', 'blood_2', 'blood_3', 'blood_4', 'blood_5', 'blood_6', 'blood_8', 'blood_9'],
    ult: ['awaken_4', 'awaken_6', 'awaken_7', 'awaken_10', 'awaken_11', 'black_3', 'black_4', 'black_5', 'black_9'],
    victory: ['idle_11', 'awaken_10', 'idle_0', 'idle_1'],
    cutIn: ['awaken_11', 'black_4', 'black_5', 'awaken_7'],
    variants: {
      atk1: {
        forward: ['move_11', 'move_12', 'melee_3', 'melee_7'],
        up: ['melee_10', 'melee_11', 'melee_12'],
        down: ['melee_9', 'jump_0'],
        air: ['jump_5', 'jump_6', 'jump_7'],
      },
      skill1: {
        up: ['blood_7', 'blood_8', 'blood_9', 'blood_10'],
        forward: ['cursed_6', 'cursed_7', 'cursed_8', 'black_4', 'black_5'],
      },
      skill2: {
        down: ['melee_6', 'melee_7', 'black_0', 'black_1', 'black_2'],
      },
    },
  },
  megumi_fushiguro: {
    intro: ['dog_0', 'dog_1', 'dog_2', 'idle_0'],
    idle: ['idle_0', 'idle_1', 'idle_2', 'idle_3', 'idle_4', 'idle_5', 'idle_6', 'idle_7'],
    walk: ['move_0', 'move_1', 'move_2', 'move_3'],
    run: ['move_4', 'move_5', 'move_6', 'move_7', 'move_8'],
    dash: ['shadow_step_0', 'shadow_step_1', 'shadow_step_3', 'shadow_step_5', 'shadow_step_7', 'shadow_step_8'],
    jump: ['jump_1', 'jump_2'],
    doubleJump: ['jump_2', 'jump_3', 'jump_4'],
    fall: ['jump_5', 'jump_6'],
    block: ['melee_6', 'melee_7'],
    hitstun: ['hurt_0', 'hurt_1', 'hurt_2', 'hurt_3'],
    ko: ['hurt_7', 'hurt_8'],
    atk1: ['melee_0', 'melee_1', 'melee_2'],
    atk2: ['melee_3', 'melee_4', 'melee_5'],
    atk3: ['melee_9', 'melee_10', 'melee_11', 'melee_12', 'melee_13'],
    skill1: ['dog_0', 'dog_1', 'dog_2', 'melee_8'],
    skill2: ['nue_0', 'nue_1', 'nue_2', 'domain_4'],
    ult: ['mahoraga_0', 'mahoraga_1', 'mahoraga_2', 'mahoraga_3', 'mahoraga_4', 'mahoraga_13', 'mahoraga_14'],
    victory: ['dog_0', 'idle_6', 'idle_7'],
    variants: {
      atk1: {
        forward: ['shadow_step_3', 'shadow_step_5', 'shadow_step_7', 'melee_12'],
        up: ['melee_10', 'melee_11', 'melee_12', 'melee_13'],
        down: ['melee_5', 'melee_6', 'melee_11'],
        air: ['jump_4', 'jump_5', 'jump_6'],
      },
      skill1: {
        up: ['rabbits_0', 'rabbits_1', 'rabbits_2', 'rabbits_3'],
      },
      skill2: {
        down: ['toad_elephant_0', 'toad_elephant_1', 'toad_elephant_2'],
      },
    },
  },
  nobara_kugisaki: {
    intro: ['victory_0', 'victory_1', 'victory_2', 'idle_0'],
    idle: ['idle_0', 'idle_1', 'idle_2', 'idle_3', 'idle_4', 'idle_5', 'idle_6', 'idle_7'],
    walk: ['move_0', 'move_1', 'move_2', 'move_3'],
    run: ['move_4', 'move_5', 'move_6', 'move_7', 'move_8'],
    dash: ['dash_0', 'dash_1', 'dash_6', 'dash_7', 'dash_8'],
    jump: ['jump_1', 'jump_2'],
    doubleJump: ['jump_2', 'jump_3', 'jump_4'],
    fall: ['jump_6', 'jump_7'],
    block: ['block_0', 'block_1', 'block_2', 'block_3'],
    hitstun: ['hurt_0', 'hurt_1', 'hurt_2', 'hurt_3'],
    ko: ['hurt_7', 'hurt_8'],
    atk1: ['hammer_0', 'hammer_1', 'hammer_2', 'hammer_3'],
    atk2: ['jump_4', 'jump_5', 'hammer_6'],
    atk3: ['doll_2', 'doll_3', 'doll_4', 'doll_5', 'doll_6'],
    skill1: ['nails_0', 'nails_1', 'nails_2', 'nails_3', 'nails_4', 'nails_5'],
    skill2: ['hairpin_0', 'hairpin_1', 'hairpin_2', 'hairpin_3', 'hairpin_4'],
    ult: ['resonance_1', 'resonance_2', 'resonance_3', 'resonance_7', 'black_flash_4', 'black_flash_5', 'black_flash_6', 'black_flash_8', 'black_flash_9'],
    victory: ['victory_4', 'victory_5', 'victory_6', 'victory_7'],
    variants: {
      atk1: {
        forward: ['dash_6', 'dash_7', 'hammer_4', 'hammer_5'],
        up: ['hammer_6', 'hammer_7', 'black_flash_2'],
        down: ['crouch_1', 'crouch_2', 'crouch_3', 'crouch_4', 'crouch_5'],
        air: ['jump_4', 'jump_5', 'jump_6', 'jump_7'],
      },
      skill2: {
        down: ['doll_0', 'doll_4', 'doll_5', 'doll_6', 'doll_8', 'doll_9'],
      },
    },
  },
  yuta_okkotsu: {
    intro: ['victory_0', 'victory_1', 'victory_2', 'idle_0'],
    idle: ['idle_0', 'idle_1', 'idle_2', 'idle_3', 'idle_4', 'idle_5', 'idle_6', 'idle_7', 'idle_8', 'idle_9', 'idle_10'],
    walk: ['move_0', 'move_1', 'move_2', 'move_3', 'move_4'],
    run: ['move_5', 'move_6', 'move_7', 'move_8', 'move_9', 'move_10'],
    dash: ['dash_0', 'dash_1', 'dash_2'],
    backDash: ['dash_4', 'dash_5', 'dash_6', 'dash_7'],
    jump: ['jump_1', 'jump_2'],
    doubleJump: ['jump_3', 'jump_4', 'jump_5'],
    fall: ['jump_5', 'jump_6'],
    block: ['block_0', 'block_1', 'block_4'],
    hitstun: ['hurt_0', 'hurt_1', 'hurt_2', 'hurt_3'],
    ko: ['hurt_11', 'hurt_12'],
    atk1: ['light_0', 'light_1', 'light_2', 'light_3'],
    atk2: ['light_4', 'light_5', 'light_6', 'light_7'],
    atk3: ['light_8', 'light_9', 'light_10', 'light_11'],
    skill1: ['awaken_0', 'awaken_1', 'heavy_2', 'heavy_3', 'heavy_4', 'awaken_11'],
    skill2: ['heavy_4', 'heavy_5', 'heavy_6', 'heavy_7', 'heavy_8', 'heavy_9', 'heavy_10'],
    ult: ['awaken_0', 'awaken_1', 'awaken_4', 'awaken_5', 'awaken_6', 'awaken_11', 'awaken_12', 'awaken_13'],
    victory: ['victory_5', 'victory_6', 'victory_7', 'victory_8'],
    cutIn: ['special_2', 'special_3', 'special_5', 'special_6', 'special_7', 'special_8'],
    variants: {
      atk1: {
        forward: ['heavy_2', 'heavy_3', 'awaken_11', 'awaken_12'],
        up: ['heavy_5', 'heavy_6', 'heavy_7', 'heavy_8'],
        down: ['air_8', 'air_9', 'light_3'],
        air: ['air_1', 'air_2', 'air_3', 'air_4', 'air_5'],
      },
      skill1: {
        up: ['heavy_6', 'heavy_7', 'heavy_8', 'heavy_9', 'heavy_10'],
      },
      skill2: {
        down: ['block_0', 'block_2', 'block_3', 'block_5', 'block_6'],
      },
    },
  },
  maki_zenin: {
    intro: ['victory_3', 'victory_4', 'victory_5', 'idle_0'],
    idle: ['idle_0', 'idle_1', 'idle_2', 'idle_3', 'idle_4', 'idle_5'],
    walk: ['move_0', 'move_1', 'move_2', 'move_3', 'move_4', 'move_5'],
    run: ['run_0', 'run_1', 'run_2', 'run_3', 'run_4', 'run_5'],
    dash: ['run_2', 'run_3', 'run_4', 'run_5'],
    jump: ['jump_0', 'jump_1'],
    doubleJump: ['jump_2', 'jump_3'],
    fall: ['jump_3', 'jump_4'],
    block: ['block_0', 'block_1'],
    hitstun: ['hurt_0', 'hurt_1', 'hurt_2', 'hurt_3'],
    ko: ['victory_0'],
    atk1: ['light_0', 'light_1', 'light_2', 'light_3'],
    atk2: ['light_4', 'light_5', 'heavy_0'],
    atk3: ['heavy_1', 'heavy_2', 'heavy_3', 'heavy_4', 'heavy_5'],
    skill1: ['special_0', 'special_1', 'special_2', 'special_3', 'special_4', 'special_5', 'special_6'],
    skill2: ['block_0', 'block_2', 'block_3', 'block_4'],
    ult: ['special_1', 'special_3', 'special_5', 'heavy_4', 'heavy_5'],
    victory: ['victory_3', 'victory_4', 'victory_5'],
    variants: {
      atk1: {
        forward: ['run_2', 'run_3', 'light_2', 'heavy_1'],
        up: ['special_2', 'special_3', 'special_4'],
        down: ['light_4', 'light_5', 'heavy_0'],
        air: ['jump_1', 'jump_2', 'jump_3', 'jump_4'],
      },
      skill1: {
        up: ['special_2', 'special_3', 'special_5', 'special_6'],
      },
      skill2: {
        forward: ['heavy_2', 'heavy_3', 'heavy_4', 'heavy_5', 'heavy_6'],
      },
    },
  },
  toge_inumaki: {
    intro: ['command_0', 'idle_6', 'idle_8', 'idle_0'],
    idle: ['idle_0', 'idle_1', 'idle_2', 'idle_3', 'idle_4', 'idle_5', 'idle_6', 'idle_7', 'idle_8', 'idle_9', 'idle_10'],
    walk: ['move_0', 'move_1', 'move_2', 'move_3', 'move_4'],
    run: ['move_5', 'move_6', 'move_7', 'move_8', 'move_9', 'move_10'],
    dash: ['dash_0', 'dash_1', 'dash_2'],
    backDash: ['dash_4', 'dash_5', 'dash_6', 'dash_7'],
    jump: ['jump_1', 'jump_2'],
    doubleJump: ['jump_3', 'jump_4', 'jump_5'],
    fall: ['jump_5', 'jump_6'],
    block: ['block_0', 'block_1'],
    hitstun: ['hurt_0', 'hurt_1', 'hurt_2', 'hurt_3'],
    ko: ['hurt_11', 'hurt_12'],
    atk1: ['light_0', 'light_1', 'light_2', 'light_3'],
    atk2: ['light_4', 'light_5', 'light_6', 'light_7'],
    atk3: ['light_8', 'light_9', 'light_10', 'light_11'],
    skill1: ['command_5', 'command_6', 'command_7', 'command_8', 'command_10', 'command_11'],
    skill2: ['megaphone_2', 'megaphone_3', 'megaphone_4', 'megaphone_5', 'megaphone_6', 'megaphone_7', 'megaphone_8'],
    ult: ['command_5', 'megaphone_5', 'megaphone_6', 'megaphone_7', 'megaphone_8', 'megaphone_9', 'megaphone_10', 'megaphone_11'],
    victory: ['command_0', 'command_11', 'idle_8', 'idle_10'],
    cutIn: ['command_1', 'command_2', 'command_3', 'command_4'],
    variants: {
      atk1: {
        forward: ['light_7', 'light_8', 'light_10', 'light_11'],
        up: ['light_5', 'light_6', 'jump_2'],
        down: ['command_9', 'command_10', 'command_11'],
        air: ['air_0', 'air_1', 'air_2', 'air_4', 'air_5'],
      },
      skill1: {
        up: ['air_4', 'air_5', 'air_6', 'air_7', 'air_8'],
      },
      skill2: {
        down: ['block_2', 'block_3', 'block_4', 'block_6', 'block_7'],
      },
    },
  },
  kento_nanami: {
    intro: ['awaken_0', 'awaken_1', 'idle_6', 'idle_0'],
    idle: ['idle_0', 'idle_1', 'idle_2', 'idle_3', 'idle_4', 'idle_5', 'idle_6', 'idle_7', 'idle_8', 'idle_9', 'idle_10'],
    walk: ['move_0', 'move_1', 'move_2', 'move_3', 'move_4'],
    run: ['move_5', 'move_6', 'move_7', 'move_8', 'move_9', 'move_10'],
    dash: ['dash_0', 'dash_1', 'dash_2'],
    backDash: ['dash_4', 'dash_5', 'dash_6', 'dash_7'],
    jump: ['jump_1', 'jump_2'],
    doubleJump: ['jump_3', 'jump_4', 'jump_5'],
    fall: ['jump_5', 'jump_6'],
    block: ['block_0', 'block_1'],
    hitstun: ['hurt_0', 'hurt_1', 'hurt_2', 'hurt_3'],
    ko: ['hurt_11', 'hurt_12'],
    atk1: ['light_0', 'light_1', 'light_2', 'light_3'],
    atk2: ['light_4', 'light_5', 'light_6', 'light_7'],
    atk3: ['light_8', 'light_9', 'light_10', 'light_11'],
    skill1: ['heavy_0', 'heavy_1', 'heavy_2', 'heavy_5', 'heavy_6', 'heavy_7', 'heavy_8', 'heavy_9'],
    skill2: ['heavy_4', 'heavy_8', 'heavy_9', 'heavy_10', 'heavy_11', 'heavy_12'],
    ult: ['awaken_0', 'awaken_1', 'awaken_2', 'awaken_3', 'awaken_4', 'awaken_6', 'awaken_7', 'awaken_11', 'awaken_12', 'awaken_13'],
    victory: ['awaken_0', 'awaken_1', 'idle_6', 'idle_7'],
    cutIn: ['special_2', 'special_3', 'special_4', 'special_5', 'special_6', 'special_7'],
    variants: {
      atk1: {
        forward: ['heavy_6', 'heavy_7', 'heavy_8', 'heavy_9'],
        up: ['air_3', 'air_4', 'air_5', 'air_6'],
        down: ['heavy_11', 'heavy_12', 'light_3'],
        air: ['air_1', 'air_2', 'air_3', 'air_6', 'air_7'],
      },
      skill1: {
        up: ['air_4', 'air_5', 'heavy_8', 'heavy_9', 'heavy_10'],
      },
      skill2: {
        down: ['block_0', 'block_2', 'block_3', 'block_5', 'block_6'],
      },
    },
  },
};

export function selectFighterFrame(
  characterId: SpriteFighterId,
  f: FighterState,
  snap: MatchSnapshot,
  time: number
): string {
  const seqs = FIGHTER_SEQS[characterId];
  const atlas = ATLAS_REGISTRY[characterId].frames;

  const ensure = (fid: string): string => (fid in atlas ? fid : 'idle_0');

  // Victory pose when round/match ends
  if (
    (snap.phase === 'round_over' || snap.phase === 'finished') &&
    (snap.roundWinnerSlot === f.slot || snap.winnerSlot === f.slot) &&
    f.action !== 'ko'
  ) {
    return ensure(loopSeq(seqs.victory, time, 2.5));
  }

  // Intro pose
  if (snap.phase === 'intro' && f.action === 'idle') {
    const introP = clamp(1 - snap.introTimer / 0.75, 0, 0.999);
    return ensure(pick(seqs.intro, introP));
  }

  const dur = Math.max(0.01, f.actionDuration);
  const p = clamp(f.actionTimer / dur, 0, 0.999);

  switch (f.action) {
    case 'idle': {
      if (seqs.idleFlourish) {
        const cycle = (time + f.slot * 1.7) % 4.6;
        if (cycle > 3.9) {
          return ensure(pick(seqs.idleFlourish, (cycle - 3.9) / 0.7));
        }
      }
      return ensure(loopSeq(seqs.idle, time, 7.5, f.slot * 2));
    }
    case 'run':
      return ensure(f.holdingBack ? loopSeq(seqs.walk, time, 10) : loopSeq(seqs.run, time, 13));
    case 'dash':
      return ensure(
        (f.holdingBack || !f.grounded) && seqs.backDash ? pick(seqs.backDash, p) : pick(seqs.dash, p)
      );
    case 'jump':
      return ensure(f.jumpsLeft === 0 ? loopSeq(seqs.doubleJump, time, 11) : p < 0.4 ? seqs.jump[0] : seqs.jump[seqs.jump.length - 1]);
    case 'fall':
      return ensure(loopSeq(seqs.fall, time, 8));
    case 'block':
      return ensure(loopSeq(seqs.block, time, 8));
    case 'hitstun':
      return ensure(pick(seqs.hitstun, p));
    case 'ko':
      return ensure(seqs.ko[seqs.ko.length - 1]);
    case 'atk1': {
      const vSeq = f.attackVariant && f.attackVariant !== 'neutral' ? seqs.variants?.atk1?.[f.attackVariant] : undefined;
      return ensure(pick(vSeq ?? seqs.atk1, p));
    }
    case 'atk2':
      return ensure(pick(seqs.atk2, p));
    case 'atk3':
      return ensure(pick(seqs.atk3, p));
    case 'skill1': {
      const vSeq = f.attackVariant && f.attackVariant !== 'neutral' ? seqs.variants?.skill1?.[f.attackVariant] : undefined;
      return ensure(pick(vSeq ?? seqs.skill1, p));
    }
    case 'skill2': {
      const vSeq = f.attackVariant && f.attackVariant !== 'neutral' ? seqs.variants?.skill2?.[f.attackVariant] : undefined;
      return ensure(pick(vSeq ?? seqs.skill2, p));
    }
    case 'ult':
      return ensure(pick(seqs.ult, p));
  }
}

export function selectGojoFrame(f: FighterState, snap: MatchSnapshot, time: number): string {
  return selectFighterFrame('satoru_gojo', f, snap, time);
}

const SEQ_GOJO_BLUE_VORTEX = ['blue_6', 'blue_7', 'blue_8'] as const;
const SEQ_GOJO_VOID_ORB = ['domain_7', 'domain_8', 'domain_9'] as const;
const SEQ_MEGUMI_DOG = ['dog_5', 'dog_6', 'dog_7', 'dog_8'] as const;
const SEQ_MEGUMI_NUE = ['nue_4', 'nue_5', 'nue_6', 'nue_8', 'nue_9'] as const;
const SEQ_MEGUMI_SPIKE = ['domain_6', 'domain_7', 'domain_11', 'domain_12'] as const;
const SEQ_MEGUMI_MAHORAGA = ['mahoraga_7', 'mahoraga_8', 'mahoraga_9', 'mahoraga_10', 'mahoraga_11', 'mahoraga_12'] as const;
const SEQ_MEGUMI_RABBITS = ['rabbits_4', 'rabbits_5', 'rabbits_6', 'rabbits_7'] as const;
const SEQ_MEGUMI_ELEPHANT = ['toad_elephant_5', 'toad_elephant_6', 'toad_elephant_7', 'toad_elephant_8'] as const;
const SEQ_YUTA_RIKA = ['awaken_7', 'awaken_8', 'awaken_9'] as const;
const SEQ_NANAMI_SPIRIT = ['awaken_7', 'awaken_8', 'awaken_9'] as const;

export class FighterSpriteRenderer {
  private images = new Map<SpriteFighterId, HTMLImageElement>();
  private ready = new Set<SpriteFighterId>();
  private hitFlashCanvas: HTMLCanvasElement;
  private hitFlashCtx: CanvasRenderingContext2D;

  constructor() {
    this.hitFlashCanvas = document.createElement('canvas');
    this.hitFlashCanvas.width = 256;
    this.hitFlashCanvas.height = 256;
    this.hitFlashCtx = this.hitFlashCanvas.getContext('2d')!;

    if (typeof Image !== 'undefined') {
      for (const [id, entry] of Object.entries(ATLAS_REGISTRY) as [SpriteFighterId, AtlasEntry][]) {
        const img = new Image();
        img.onload = () => {
          this.ready.add(id);
        };
        img.src = entry.url;
        this.images.set(id, img);
      }
    }
  }

  public isFighterReady(id: SpriteFighterId): boolean {
    return this.ready.has(id) && this.images.has(id);
  }

  private toCanvasPoint(
    worldX: number,
    worldY: number,
    xf: SpriteViewportTransform
  ): { x: number; y: number } {
    const viewX = worldX - xf.camX;
    const viewY = worldY - xf.camY;
    const screenViewX = (viewX - xf.zoomX) * xf.zoomK + xf.shakeX;
    const screenViewY = (viewY - xf.zoomY) * xf.zoomK + xf.shakeY;
    return {
      x: screenViewX * SPRITE_LAYER_SCALE,
      y: screenViewY * SPRITE_LAYER_SCALE,
    };
  }

  private drawAtlasFrame(
    ctx: CanvasRenderingContext2D,
    atlasId: SpriteFighterId,
    frameId: string,
    cx: number,
    cy: number,
    facing: 1 | -1,
    scaleX = 1,
    scaleY = 1,
    alpha = 1,
    rotation = 0
  ): void {
    if (!this.isFighterReady(atlasId)) return;
    const img = this.images.get(atlasId)!;
    const fr = ATLAS_REGISTRY[atlasId].frames[frameId];
    if (!fr) return;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(Math.round(cx), Math.round(cy));
    if (rotation !== 0) ctx.rotate(rotation);
    ctx.scale(facing * scaleX, scaleY);
    ctx.drawImage(
      img,
      fr.x,
      fr.y,
      fr.w,
      fr.h,
      Math.round(-fr.ax),
      Math.round(-fr.ay),
      fr.w,
      fr.h
    );
    ctx.restore();
  }

  private drawTintedFrame(
    ctx: CanvasRenderingContext2D,
    atlasId: SpriteFighterId,
    frameId: string,
    cx: number,
    cy: number,
    facing: 1 | -1,
    scale: number,
    tintCss: string,
    alpha: number
  ): void {
    if (!this.isFighterReady(atlasId)) return;
    const img = this.images.get(atlasId)!;
    const fr = ATLAS_REGISTRY[atlasId].frames[frameId];
    if (!fr) return;

    if (this.hitFlashCanvas.width < fr.w || this.hitFlashCanvas.height < fr.h) {
      this.hitFlashCanvas.width = Math.max(this.hitFlashCanvas.width, fr.w);
      this.hitFlashCanvas.height = Math.max(this.hitFlashCanvas.height, fr.h);
    }
    const fctx = this.hitFlashCtx;
    fctx.clearRect(0, 0, fr.w, fr.h);
    fctx.globalCompositeOperation = 'source-over';
    fctx.drawImage(img, fr.x, fr.y, fr.w, fr.h, 0, 0, fr.w, fr.h);
    fctx.globalCompositeOperation = 'source-atop';
    fctx.fillStyle = tintCss;
    fctx.fillRect(0, 0, fr.w, fr.h);
    fctx.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.scale(facing * scale, scale);
    ctx.drawImage(
      this.hitFlashCanvas,
      0,
      0,
      fr.w,
      fr.h,
      Math.round(-fr.ax),
      Math.round(-fr.ay),
      fr.w,
      fr.h
    );
    ctx.restore();
  }

  public render(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    snap: MatchSnapshot,
    time: number,
    xf: SpriteViewportTransform,
    afterimages: readonly SpriteAfterimage[],
    skipClear = false
  ): void {
    if (!skipClear) {
      ctx.clearRect(0, 0, viewW, viewH);
    }
    ctx.imageSmoothingEnabled = false;

    // 1. Domain Expansion ambient background effects
    if (snap.domain && hasCharacterSpriteSheet(snap.domain.characterId)) {
      const domId = snap.domain.characterId;
      const caster = snap.fighters[snap.domain.casterSlot];
      const pt = this.toCanvasPoint(caster.x, caster.y - 24, xf);
      if (domId === 'satoru_gojo') {
        const voidFrame = loopSeq(SEQ_GOJO_VOID_ORB, time, 5);
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 138 * xf.zoomK, 0, Math.PI * 2);
        ctx.clip();
        ctx.globalCompositeOperation = 'lighter';
        this.drawAtlasFrame(ctx, 'satoru_gojo', voidFrame, pt.x, pt.y, 1, 2.1 * xf.zoomK, 2.1 * xf.zoomK, 0.34, time * 0.45);
        ctx.restore();
      } else if (domId === 'megumi_fushiguro') {
        // Chimera Shadow Garden shadowy clones behind Megumi
        ctx.save();
        this.drawAtlasFrame(ctx, 'megumi_fushiguro', 'domain_10', pt.x, pt.y + 72 * xf.zoomK, caster.facing, 1.45 * xf.zoomK, 1.45 * xf.zoomK, 0.42);
        ctx.restore();
      }
    }

    // 2. Dash afterimages
    for (const g of afterimages) {
      const entry = ATLAS_REGISTRY[g.characterId];
      const pt = this.toCanvasPoint(g.x, g.y, xf);
      const a = clamp((g.life / g.maxLife) * 0.52, 0.06, 0.6);
      this.drawTintedFrame(
        ctx,
        g.characterId,
        g.frameId,
        pt.x,
        pt.y,
        g.facing,
        entry.scale * xf.zoomK,
        entry.afterimageColor,
        a
      );
    }

    // 3. Fighters (draw non-attacking behind attacking)
    const order = snap.fighters[0].action === 'idle' && snap.fighters[1].action !== 'idle' ? [0, 1] : [1, 0];
    for (const idx of order) {
      const f = snap.fighters[idx];
      if (!hasCharacterSpriteSheet(f.characterId)) continue;
      this.drawFighter(ctx, f.characterId, f, snap, time, xf);
    }

    // 4. Sprite-backed projectiles & summons
    for (const p of snap.projectiles) {
      if (!hasCharacterSpriteSheet(p.characterId)) continue;
      this.drawProjectile(ctx, p.characterId, p, time, xf);
    }

    // 5. Domain Expansion / Awakening cut-in banner
    if (snap.domain && snap.domain.flashTimer > 0 && hasCharacterSpriteSheet(snap.domain.characterId)) {
      this.drawDomainCutIn(ctx, viewW, viewH, snap.domain.characterId, snap.domain.flashTimer);
    }
  }

  private drawFighter(
    ctx: CanvasRenderingContext2D,
    cid: SpriteFighterId,
    f: FighterState,
    snap: MatchSnapshot,
    time: number,
    xf: SpriteViewportTransform
  ): void {
    const entry = ATLAS_REGISTRY[cid];
    const pt = this.toCanvasPoint(f.x, f.y, xf);
    const frameId = selectFighterFrame(cid, f, snap, time);
    const k = xf.zoomK;
    const s = entry.scale * k;

    // Guard / Block aura
    if (f.action === 'block') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `${entry.domainColor}b8`;
      ctx.lineWidth = 4 * k;
      ctx.beginPath();
      ctx.ellipse(pt.x + f.facing * 20 * k, pt.y - 68 * k, 32 * k, 56 * k, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Counter stance aura (Yuji Black Spark Parry / Maki Dragon-Bone Parry)
    if (f.counterWindowTimer > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = entry.domainColor;
      ctx.lineWidth = 3 * k;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y - 66 * k, (44 + Math.sin(time * 22) * 5) * k, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Gojo Reversal Red pulse burst
    if (cid === 'satoru_gojo' && f.action === 'skill2') {
      const p = clamp(f.actionTimer / Math.max(0.01, f.actionDuration), 0, 1);
      if (p > 0.32 && p < 0.78) {
        const expFrame = p < 0.55 ? 'red_12' : 'red_13';
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        this.drawAtlasFrame(ctx, cid, expFrame, pt.x + f.facing * 42 * k, pt.y - 66 * k, f.facing, 0.9 * k, 0.9 * k, 0.72);
        ctx.restore();
      }
    }

    // Megumi Rabbit Escape (up + SK1) & Max Elephant / Toad (down + SK2) summons!
    if (cid === 'megumi_fushiguro' && f.action === 'skill1' && f.attackVariant === 'up') {
      const p = clamp(f.actionTimer / Math.max(0.01, f.actionDuration), 0, 1);
      const rFrame = pick(SEQ_MEGUMI_RABBITS, p);
      this.drawAtlasFrame(ctx, cid, rFrame, pt.x + f.facing * 52 * k, pt.y - 16 * k, f.facing, s * 1.12, s * 1.12, 0.94);
    }
    if (cid === 'megumi_fushiguro' && f.action === 'skill2' && f.attackVariant === 'down') {
      const p = clamp(f.actionTimer / Math.max(0.01, f.actionDuration), 0, 1);
      const eFrame = pick(SEQ_MEGUMI_ELEPHANT, p);
      this.drawAtlasFrame(ctx, cid, eFrame, pt.x + f.facing * 64 * k, pt.y, f.facing, s * 1.15, s * 1.15, 0.95);
    }

    // Megumi Mahoraga summon beside Megumi during Ult!
    if (cid === 'megumi_fushiguro' && f.action === 'ult') {
      const p = clamp(f.actionTimer / Math.max(0.01, f.actionDuration), 0, 1);
      const mahoFrame = pick(SEQ_MEGUMI_MAHORAGA, p);
      this.drawAtlasFrame(ctx, cid, mahoFrame, pt.x + f.facing * 54 * k, pt.y, f.facing, s * 1.15, s * 1.15, 0.94);
    }

    // Yuta Rika manifestation behind/beside Yuta during Ult!
    if (cid === 'yuta_okkotsu' && f.action === 'ult') {
      const p = clamp(f.actionTimer / Math.max(0.01, f.actionDuration), 0, 1);
      if (p > 0.18 && p < 0.9) {
        const rikaFrame = pick(SEQ_YUTA_RIKA, (p - 0.18) / 0.72);
        this.drawAtlasFrame(ctx, cid, rikaFrame, pt.x - f.facing * 24 * k, pt.y, f.facing, s * 1.28, s * 1.28, 0.88);
      }
    }

    // Nanami Overtime spirit burst during Ult!
    if (cid === 'kento_nanami' && f.action === 'ult') {
      const p = clamp(f.actionTimer / Math.max(0.01, f.actionDuration), 0, 1);
      if (p > 0.25 && p < 0.82) {
        const spiritFrame = pick(SEQ_NANAMI_SPIRIT, (p - 0.25) / 0.57);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        this.drawAtlasFrame(ctx, cid, spiritFrame, pt.x + f.facing * 32 * k, pt.y, f.facing, s * 1.15, s * 1.15, 0.75);
        ctx.restore();
      }
    }

    // Main fighter sprite
    let rot = 0;
    let alpha = f.invulnTimer > 0 && Math.floor(time * 28) % 2 === 0 ? 0.62 : 1;
    let offsetY = 0;
    if (f.action === 'ko') {
      if (cid === 'satoru_gojo') {
        rot = -f.facing * 0.35;
        offsetY = 12 * k;
      }
      alpha = 0.92;
    } else if (f.action === 'hitstun' && cid === 'satoru_gojo') {
      rot = -f.facing * 0.14;
    }

    this.drawAtlasFrame(ctx, cid, frameId, pt.x, pt.y + offsetY, f.facing, s, s, alpha, rot);

    // Hitstun white impact flash
    if (f.action === 'hitstun' && f.actionTimer < 0.12) {
      this.drawTintedFrame(
        ctx,
        cid,
        frameId,
        pt.x,
        pt.y + offsetY,
        f.facing,
        s,
        'rgba(255, 255, 255, 0.85)',
        0.55
      );
    }
  }

  private drawProjectile(
    ctx: CanvasRenderingContext2D,
    cid: SpriteFighterId,
    p: ProjectileEntity,
    time: number,
    xf: SpriteViewportTransform
  ): void {
    const pt = this.toCanvasPoint(p.x, p.y, xf);
    const k = xf.zoomK;
    const dir: 1 | -1 = p.vx >= 0 ? 1 : -1;

    if (cid === 'satoru_gojo') {
      if (p.kind === 'singularity') {
        const frameId = p.ttl < 0.12 ? 'blue_12' : loopSeq(SEQ_GOJO_BLUE_VORTEX, time, 12);
        this.drawAtlasFrame(ctx, cid, frameId, pt.x, pt.y, 1, 0.62 * k, 0.62 * k, 0.96, time * 5.2);
      } else if (p.kind === 'hollow_lance' && p.ttl < 0.18) {
        const frameId = p.ttl > 0.09 ? 'purple_13' : 'purple_14';
        this.drawAtlasFrame(ctx, cid, frameId, pt.x + dir * 220 * k, pt.y, dir, 1.15 * k, 1.15 * k, 0.9);
      }
      return;
    }

    if (cid === 'megumi_fushiguro') {
      if (p.kind === 'crescent') {
        // Divine Dog wolf leaping across arena
        const dogFrame = loopSeq(SEQ_MEGUMI_DOG, time, 10);
        this.drawAtlasFrame(ctx, cid, dogFrame, pt.x, pt.y, dir, 1.28 * k, 1.28 * k, 0.96);
      } else if (p.kind === 'shadow_spike') {
        // Shadow spike eruption + lightning Nue swoop above
        const spFrame = loopSeq(SEQ_MEGUMI_SPIKE, time, 10);
        this.drawAtlasFrame(ctx, cid, spFrame, pt.x, pt.y + 42 * k, 1, 1.05 * k, 1.05 * k, 0.92);
        const nueFrame = loopSeq(SEQ_MEGUMI_NUE, time, 10);
        this.drawAtlasFrame(ctx, cid, nueFrame, pt.x, pt.y - 34 * k, 1, 0.85 * k, 0.85 * k, 0.85);
      }
      return;
    }

    if (cid === 'nobara_kugisaki') {
      if (p.kind === 'seal_trap') {
        const frameId = p.detonated ? 'hairpin_6' : 'doll_1';
        this.drawAtlasFrame(ctx, cid, frameId, pt.x, pt.y + 48 * k, 1, 1.2 * k, 1.2 * k, 0.95);
      } else if (p.kind === 'kunai') {
        // Glowing blue cursed nail
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.scale(dir * k, k);
        ctx.fillStyle = '#5ce8ff';
        ctx.fillRect(-16, -3, 30, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-6, -1.5, 22, 3);
        ctx.restore();
      }
    }
  }

  private drawDomainCutIn(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    cid: SpriteFighterId,
    flashTimer: number
  ): void {
    const entry = ATLAS_REGISTRY[cid];
    const cutSeq = FIGHTER_SEQS[cid].cutIn;
    const progress = clamp(1 - flashTimer / 0.48, 0, 0.999);
    const frameId = cutSeq ? pick(cutSeq, progress) : selectFighterFrame(cid, {
      slot: 0,
      characterId: cid,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: true,
      jumpsLeft: 2,
      hp: 100,
      maxHp: 100,
      ce: 100,
      maxCe: 100,
      ult: 100,
      maxUlt: 100,
      action: 'ult',
      actionTimer: progress * 0.6,
      actionDuration: 0.6,
      actionHitIds: [],
      invulnTimer: 0,
      counterWindowTimer: 0,
      dashCooldownTimer: 0,
      holdingBack: false,
      comboQueued: false,
      comboCount: 0,
      comboDamage: 0,
      comboResetTimer: 0,
      maxComboAchieved: 0,
      damageDealt: 0,
      domainsCast: 1,
      afterimageTimer: 0,
    }, {
      phase: 'fighting',
      mode: 'versus_cpu',
      stageId: 'shrine',
      roundNumber: 1,
      roundsToWin: 2,
      roundWins: [0, 0],
      roundWinnerSlot: null,
      timer: 99,
      introTimer: 0,
      hitStopTimer: 0,
      shakeIntensity: 0,
      fighters: [] as any,
      projectiles: [],
      domain: null,
      winnerSlot: null,
      events: [],
    }, progress);

    const fr = entry.frames[frameId];
    const img = this.images.get(cid);
    if (!fr || !img || !this.isFighterReady(cid)) return;

    const bannerH = 220;
    const bannerY = Math.round(viewH * 0.5 - bannerH * 0.5);
    const fade = clamp(flashTimer / 0.14, 0, 1);

    ctx.save();
    ctx.globalAlpha = 0.9 * fade;
    ctx.fillStyle = '#060814';
    ctx.fillRect(0, bannerY, viewW, bannerH);

    ctx.fillStyle = entry.domainColor;
    ctx.fillRect(0, bannerY, viewW, 4);
    ctx.fillRect(0, bannerY + bannerH - 4, viewW, 4);

    if (cid === 'satoru_gojo') {
      ctx.save();
      ctx.beginPath();
      ctx.arc(viewW * 0.5, viewH * 0.5, 145, 0, Math.PI * 2);
      ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      this.drawAtlasFrame(ctx, 'satoru_gojo', 'domain_9', viewW * 0.5, viewH * 0.5, 1, 2.2, 2.2, 0.55 * fade, progress * 1.4);
      ctx.restore();
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = fade;
    const scale = (bannerH - 20) / fr.h;
    const drawW = fr.w * scale;
    const drawH = fr.h * scale;
    ctx.drawImage(
      img,
      fr.x,
      fr.y,
      fr.w,
      fr.h,
      Math.round(viewW * 0.5 - drawW * 0.5),
      Math.round(viewH * 0.5 - drawH * 0.5),
      Math.round(drawW),
      Math.round(drawH)
    );
    ctx.restore();
  }
}
