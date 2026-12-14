export type CharacterId = string;
export type SpriteBaseId = 'yuji' | 'gojo' | 'megumi' | 'nobara' | 'sukuna';
export type StageId = 'shrine' | 'overpass' | 'station' | 'malevolent_shrine' | 'cursed_courtyard';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type GameMode = 'versus_cpu' | 'arcade' | 'local_versus' | 'training' | 'online';
export type DisplayMode = 'pixel_fit' | 'fill_snap';

export interface MatchConfig {
  mode: GameMode;
  p1Char: CharacterId;
  p2Char: CharacterId;
  stageId: StageId;
  difficulty: Difficulty;
  roundsToWin: 1 | 2 | 3;
  onlineSeed?: number;
  onlineSlot?: 0 | 1;
}

export interface GameOptions {
  masterVolume: number; // 0..100
  musicVolume: number; // 0..100
  sfxVolume: number; // 0..100
  voiceVolume: number; // 0..100
  roundsToWin: 1 | 2 | 3;
  difficulty: Difficulty;
  screenShake: boolean;
  displayMode: DisplayMode;
}

export type FighterActionState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'fall'
  | 'dash'
  | 'atk1'
  | 'atk2'
  | 'atk3'
  | 'skill1'
  | 'skill2'
  | 'ult'
  | 'block'
  | 'hitstun'
  | 'ko';

export type AttackVariant = 'neutral' | 'forward' | 'up' | 'down' | 'air';

export type MatchPhase = 'intro' | 'fighting' | 'domain_flash' | 'round_over' | 'ko_slowmo' | 'finished';

export interface InputSnapshot {
  left: boolean;
  right: boolean;
  up?: boolean;
  down?: boolean;
  jumpPressed: boolean;
  dashPressed: boolean;
  lightPressed: boolean;
  skill1Pressed: boolean;
  skill2Pressed: boolean;
  ultPressed: boolean;
}

export interface AttackSpec {
  name: string;
  startup: number;
  active: number;
  recovery: number;
  damage: number;
  hitstun: number;
  hitStop: number;
  knockbackX: number;
  knockbackY: number;
  hitboxOffsetX: number;
  hitboxOffsetY: number;
  hitboxW: number;
  hitboxH: number;
  ceCost: number;
  ceGainOnHit: number;
  ultGainOnHit: number;
  lungeX?: number;
  lungeY?: number;
  isHeavy?: boolean;
  isCounterStance?: boolean;
  isRepel?: boolean;
  projectileKind?: ProjectileKind;
}

export interface CharacterColors {
  primary: string;
  accent: string;
  energy: string;
  domainBg: string;
  domainAccent: string;
}

export interface CharacterRatings {
  hp: number; // 1..10
  speed: number; // 1..10
  power: number; // 1..10
}

export interface CharacterPaletteMap {
  hair?: string;
  outfit?: string;
  accent?: string;
}

export interface CharacterSpec {
  id: CharacterId;
  slotIndex: number;
  name: string;
  epithet: string;
  archetype: string;
  summary: string;
  spriteBase: SpriteBaseId;
  palette?: CharacterPaletteMap;
  portraitPath: string;
  showcasePath?: string;
  ratings: CharacterRatings;
  colors: CharacterColors;
  maxHp: number;
  moveSpeed: number;
  jumpVelocity: number;
  doubleJumpVelocity: number;
  dashSpeed: number;
  dashDuration: number;
  dashCooldown: number;
  hurtboxW: number;
  hurtboxH: number;
  combo: [AttackSpec, AttackSpec, AttackSpec];
  skill1: AttackSpec;
  skill2: AttackSpec;
  ult: AttackSpec & {
    domainName: string;
    domainDuration: number;
  };
  moveVariants?: Partial<Record<'atk1' | 'skill1' | 'skill2', Partial<Record<AttackVariant, AttackSpec>>>>;
}

export type ProjectileKind =
  | 'singularity'
  | 'crescent'
  | 'kunai'
  | 'seal_trap'
  | 'shadow_spike'
  | 'hollow_lance'
  | 'spirit_seal_rain'
  | 'spirit_cannon';

export interface ProjectileEntity {
  id: number;
  ownerSlot: 0 | 1;
  characterId: CharacterId;
  kind: ProjectileKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  damage: number;
  hitstun: number;
  hitStop: number;
  knockbackX: number;
  knockbackY: number;
  ttl: number;
  maxTtl: number;
  frameIndex: number;
  pullStrength?: number;
  detonateAfter?: number;
  detonated?: boolean;
  hitOnce?: boolean;
  alreadyHit?: boolean;
  piercing?: boolean;
}

export interface FighterState {
  slot: 0 | 1;
  characterId: CharacterId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  jumpsLeft: number;
  hp: number;
  maxHp: number;
  ce: number;
  maxCe: number;
  ult: number;
  maxUlt: number;
  action: FighterActionState;
  attackVariant?: AttackVariant;
  actionTimer: number;
  actionDuration: number;
  actionHitIds: number[];
  invulnTimer: number;
  counterWindowTimer: number;
  dashCooldownTimer: number;
  holdingBack: boolean;
  comboQueued: boolean;
  comboCount: number;
  comboDamage: number;
  comboResetTimer: number;
  maxComboAchieved: number;
  damageDealt: number;
  domainsCast: number;
  afterimageTimer: number;
}

export interface DomainState {
  casterSlot: 0 | 1;
  characterId: CharacterId;
  name: string;
  timer: number;
  maxDuration: number;
  flashTimer: number;
  tickTimer: number;
  strikeCount: number;
}

export interface StageSpec {
  id: StageId;
  name: string;
  subtitle: string;
  worldWidth: number;
  worldHeight: number;
  groundY: number;
  leftBound: number;
  rightBound: number;
  skyKey: string;
  midKey: string;
  groundKey: string;
  ambientHex: string;
}

export type SimEventType =
  | 'hit'
  | 'heavy_hit'
  | 'block'
  | 'counter'
  | 'deflect'
  | 'dash'
  | 'jump'
  | 'cast'
  | 'domain_start'
  | 'ko'
  | 'afterimage';

export interface SimEvent {
  type: SimEventType;
  slot: 0 | 1;
  x: number;
  y: number;
  color: string;
  damage?: number;
  text?: string;
}

export interface MatchSnapshot {
  phase: MatchPhase;
  mode: GameMode;
  stageId: StageId;
  roundNumber: number;
  roundsToWin: number;
  roundWins: [number, number];
  roundWinnerSlot: 0 | 1 | 'draw' | null;
  timer: number;
  introTimer: number;
  hitStopTimer: number;
  shakeIntensity: number;
  fighters: [FighterState, FighterState];
  projectiles: ProjectileEntity[];
  domain: DomainState | null;
  winnerSlot: 0 | 1 | 'draw' | null;
  events: SimEvent[];
}
