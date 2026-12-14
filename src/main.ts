import './ui/styles.css';
import { CORE_FEATURED_IDS } from './game/characters/registry';
import { SoundEngine } from './game/audio/SoundEngine';
import { InputManager } from './game/input/InputManager';
import { PixelcoreArena } from './game/pixel/PixelcoreArena';
import { generatePixelcoreAssetPack } from './game/pixel/PixelcorePortraits';
import { MatchConfig, MatchSnapshot } from './game/types';
import { GameUI } from './ui/GameUI';

async function bootstrap(): Promise<void> {
  const arenaRoot = document.getElementById('phaser-root')!;
  const uiRoot = document.getElementById('ui-root')!;
  arenaRoot.innerHTML = '';
  uiRoot.innerHTML = '';

  const inputMgr = new InputManager();
  const sound = new SoundEngine();

  // Generate crisp pixelcore character showcase busts, portraits, and lit stage previews
  const assets = await generatePixelcoreAssetPack();

  let ui: GameUI | null = null;
  let arena: PixelcoreArena | null = null;
  let lastConfig: MatchConfig = {
    mode: 'versus_cpu',
    p1Char: CORE_FEATURED_IDS[0],
    p2Char: CORE_FEATURED_IDS[1],
    stageId: 'shrine',
    difficulty: 'normal',
    roundsToWin: 2,
  };

  arena = new PixelcoreArena(arenaRoot, inputMgr, sound, {
    onSnapshot: (snap: MatchSnapshot) => {
      ui?.updateFromSnapshot(snap);
    },
  });

  ui = new GameUI(uiRoot, inputMgr, sound, assets, {
    onStartMatch: (cfg) => {
      lastConfig = cfg;
      arena!.startMatch(cfg);
    },
    onRematch: () => {
      arena!.startMatch(lastConfig);
    },
    onBackToMenu: () => {
      arena!.stopMatchToMenu();
    },
    onPreviewScene: (stageId, p1Char, p2Char) => {
      arena!.previewStageAndFighters(stageId, p1Char, p2Char);
    },
    onTogglePause: (paused) => {
      arena!.setPaused(paused);
    },
    onOptionsChanged: (opts) => {
      arena!.setScreenShake(opts.screenShake);
      arena!.setDisplayMode(opts.displayMode);
    },
    onTrainingDummyChange: (behavior) => {
      arena!.setTrainingDummyBehavior(behavior);
    },
    onTrainingRefill: () => {
      arena!.refillTrainingMeters();
    },
    onRemoteInput: (snap) => {
      arena!.pushRemoteInput(snap);
    },
  });
  arena.setOnlineClient(ui.getOnlineClient());

  const initOpts = ui.getOptions();
  arena.setScreenShake(initOpts.screenShake);
  arena.setDisplayMode(initOpts.displayMode);

  (globalThis as unknown as Record<string, unknown>).__OHMYGAME_PLAYTEST__ = {
    snapshot: () => arena!.getSnapshot(),
    reset: () => arena!.resetForTest(),
    setSeed: (seed: number) => arena!.setSeed(seed),
    step: (ms: number) => arena!.stepDeterministic(ms),
  };

  const hot = (import.meta as unknown as { hot?: { dispose: (cb: () => void) => void } }).hot;
  if (hot) {
    hot.dispose(() => {
      arena?.destroy();
      ui?.destroy();
      arena = null;
      ui = null;
    });
  }
}

void bootstrap();
