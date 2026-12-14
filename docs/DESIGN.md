# Jujutsu Pixel Arena — Design & Architecture Document

## Vision & Player Fantasy
A snappy, kinetic 2D pixel-art arena fighter inspired by *One Pixel* and *Jujutsu Kaisen*, starring 4 original sorcerers with distinct silhouettes, cursed techniques, and Domain-style Ultimates. Built for crisp integer/pixel-aligned rendering, responsive hit-stop & screen shake, and modular expansion (characters, stages, and room-based multiplayer).

## Core Loop
1. **Character Select**: Pick player sorcerer, AI opponent, difficulty (`Apprentice` / `Grade 1` / `Special Grade`), and stage (`Moonlit Shrine` / `Cursed Overpass`).
2. **1v1 Arena Combat**:
   - Move left/right, jump + double jump, dash with brief invulnerability (`0.20s` i-frames).
   - 3-hit light combo chain with input buffering (`J` / `Z`).
   - **Skill 1 (`K` / `X`)**: Ranged or gap-closing signature technique (consumes Cursed Energy).
   - **Skill 2 (`L` / `C`)**: Defensive counter, repel pulse, or AoE eruption (consumes Cursed Energy).
   - **Ultimate (`U` / `V` at 100% Meter)**: Triggers a dramatic flash freeze, shifts the arena lighting/mood into the caster's Domain Expansion sequence, and unleashes a signature multi-hit or beam finisher.
3. **Round End & Flow**: KO or 99s Timer expiration -> Victory/Defeat summary with match stats -> 1-click **Rematch** or **Character Select**.

## Original Sorcerer Roster
| ID | Name | Title | Archetype | Colors | Skill 1 | Skill 2 | Domain Ultimate |
|---|---|---|---|---|---|---|---|
| `renji` | Renji Kurokawa | The Flash Fist | Fast Melee Striker | Indigo / Crimson / Amber-Gold | *Ember Drive* (Gap-closer dash punch) | *Black Spark Guard* (Counter stance / palm pulse) | *Crucible of the Black Sun* (Eclipse barrage + Black Spark) |
| `sora` | Sora Tenjo | The Void Ward | Spatial / Repel Duelist | White / Cyan / Violet | *Azure Singularity* (Pull orb) | *Null Pulse* (Deflect & repel AoE) | *Infinite Horizon* (Cosmic void + Hollow Lance beam) |
| `jin` | Kurogane Jin | The Umbral Blade | Slash & Shadow Bruiser | Charcoal / Violet / Blood-Red | *Rift Rend* (Ground crescent slash wave) | *Umbral Eruption* (3 shadow spikes) | *Shrine of Severed Night* (Blood-moon slash storm + cleave) |
| `yuzuha` | Yuzuha Rai | The Talismancer | Ranged Cursed-Tool Fighter | Jade / Gold / Cream | *Spirit Volley* (3 cursed kunai charms) | *Binding Seal* (Delayed lightning ward AoE) | *Thousand-Seal Sanctuary* (Lantern domain + Spirit Cannon) |

## Pixel-Art & Scaling Contract
- Base virtual height around `240–270px` (integer scale `k = max(1, floor(min(vw/384, vh/240)))`).
- Canvas internal buffer is `floor(vw / k) × floor(vh / k)` displayed at exact `k ×` CSS pixel scale with `image-rendering: pixelated`, `Phaser.Scale.NONE`, `pixelArt: true`, `roundPixels: true`.
- Result: 100% viewport fill with zero horizontal overflow and zero fractional pixel blur at any iframe/window size.

## Modular Boundaries (Multiplayer-Ready)
- `src/game/types.ts`: Serializable simulation state, input snapshot, frame data contracts.
- `src/game/sim/CombatSimulation.ts`: Pure deterministic-friendly step function (`step(dt, p1Input, p2Input)`), decoupled from Phaser and DOM. Can run identically on client prediction or a Colyseus room host/lockstep.
- `src/game/characters/`: Data-driven character definitions (`registry.ts`).
- `src/game/stages/`: Data-driven stage bounds, platforms, palettes, and parallax layer keys (`registry.ts`).
- `src/game/render/`: Phaser 3 scene reading `MatchSnapshot` only.
- `src/ui/`: DOM HUD, Character Select, Pause, Touch Controls, Post-Match overlays.
