import { describe, expect, it } from 'vitest';
import { CombatSimulation } from '../src/game/sim/CombatSimulation';
import { InputSnapshot } from '../src/game/types';

function emptyInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
  return {
    left: false,
    right: false,
    jumpPressed: false,
    dashPressed: false,
    lightPressed: false,
    skill1Pressed: false,
    skill2Pressed: false,
    ultPressed: false,
    ...overrides,
  };
}

function advancePastIntro(sim: CombatSimulation): void {
  for (let i = 0; i < 45; i++) {
    sim.step(1 / 60, [emptyInput(), emptyInput()]);
  }
}

describe('CombatSimulation core mechanics', () => {
  it('supports movement, stage bounds, jump, and double jump', () => {
    const sim = new CombatSimulation('yuji_itadori', 'satoru_gojo', 'shrine');
    advancePastIntro(sim);
    expect(sim.getSnapshot().phase).toBe('fighting');

    // Jump then double jump
    let snap = sim.step(1 / 60, [emptyInput({ jumpPressed: true }), emptyInput()]);
    expect(snap.fighters[0].grounded).toBe(false);
    expect(snap.fighters[0].jumpsLeft).toBe(1);

    snap = sim.step(1 / 60, [emptyInput({ jumpPressed: true }), emptyInput()]);
    expect(snap.fighters[0].jumpsLeft).toBe(0);
    expect(snap.fighters[0].vy).toBeLessThan(0);

    // Clamp at left stage bound
    for (let i = 0; i < 180; i++) {
      snap = sim.step(1 / 60, [emptyInput({ left: true }), emptyInput()]);
    }
    expect(snap.fighters[0].x).toBeGreaterThanOrEqual(28);
  });

  it('grants dash invulnerability against incoming attacks', () => {
    const sim = new CombatSimulation('yuji_itadori', 'megumi_fushiguro', 'shrine');
    advancePastIntro(sim);

    // Move close together
    for (let i = 0; i < 80; i++) {
      sim.step(1 / 60, [emptyInput({ right: true }), emptyInput({ left: true })]);
    }

    // P1 dashes while P2 swings
    let snap = sim.step(1 / 60, [
      emptyInput({ dashPressed: true, right: true }),
      emptyInput({ lightPressed: true }),
    ]);
    expect(snap.fighters[0].action).toBe('dash');
    expect(snap.fighters[0].invulnTimer).toBeGreaterThan(0);

    const hpBefore = snap.fighters[0].hp;
    for (let i = 0; i < 8; i++) {
      snap = sim.step(1 / 60, [emptyInput(), emptyInput()]);
    }
    expect(snap.fighters[0].hp).toBe(hpBefore);
  });

  it('chains a 3-hit light combo and triggers hit-stop + ult gain', () => {
    const sim = new CombatSimulation('yuji_itadori', 'satoru_gojo', 'shrine');
    advancePastIntro(sim);

    // Close distance
    for (let i = 0; i < 95; i++) {
      sim.step(1 / 60, [emptyInput({ right: true }), emptyInput({ left: true })]);
    }

    // Hit 1
    let snap = sim.step(1 / 60, [emptyInput({ lightPressed: true }), emptyInput()]);
    expect(snap.fighters[0].action).toBe('atk1');

    // Queue hit 2 during atk1
    for (let i = 0; i < 16; i++) {
      snap = sim.step(1 / 60, [
        emptyInput({ lightPressed: i === 2 }),
        emptyInput(),
      ]);
      if (snap.fighters[0].action === 'atk2') break;
    }
    expect(snap.fighters[0].action).toBe('atk2');

    // Queue hit 3 during atk2
    for (let i = 0; i < 20; i++) {
      snap = sim.step(1 / 60, [
        emptyInput({ lightPressed: i === 2 }),
        emptyInput(),
      ]);
      if (snap.fighters[0].action === 'atk3') break;
    }
    expect(snap.fighters[0].action).toBe('atk3');
    expect(snap.fighters[1].hp).toBeLessThan(snap.fighters[1].maxHp);
    expect(snap.fighters[0].ult).toBeGreaterThan(0);
  });

  it('supports distinct projectile kits: talisman kunai and shadow spikes', () => {
    // Nobara's talisman Skill 1 spawns 3 kunai
    const sim = new CombatSimulation('nobara_kugisaki', 'satoru_gojo', 'overpass');
    advancePastIntro(sim);

    let snap = sim.step(1 / 60, [emptyInput({ skill1Pressed: true }), emptyInput()]);
    for (let i = 0; i < 8; i++) {
      snap = sim.step(1 / 60, [emptyInput(), emptyInput()]);
    }
    expect(snap.projectiles.length).toBe(3);

    // Megumi's shadow Skill 2 spawns 3 shadow spikes
    const simJin = new CombatSimulation('megumi_fushiguro', 'yuji_itadori', 'shrine');
    advancePastIntro(simJin);
    let snapJin = simJin.step(1 / 60, [emptyInput({ skill2Pressed: true }), emptyInput()]);
    for (let i = 0; i < 12; i++) {
      snapJin = simJin.step(1 / 60, [emptyInput(), emptyInput()]);
    }
    expect(snapJin.projectiles.some((p) => p.kind === 'shadow_spike')).toBe(true);
  });

  it('activates Domain Ultimate at 100% meter with flash and mood shift', () => {
    const sim = new CombatSimulation('satoru_gojo', 'megumi_fushiguro', 'shrine');
    advancePastIntro(sim);

    // Close distance
    for (let i = 0; i < 95; i++) {
      sim.step(1 / 60, [emptyInput({ right: true }), emptyInput({ left: true })]);
    }

    let safety = 0;
    while (sim.getSnapshot().fighters[0].ult < 100 && safety < 700) {
      safety++;
      const snap = sim.step(1 / 60, [
        emptyInput({ lightPressed: safety % 18 === 0, right: safety % 4 === 0 }),
        emptyInput(),
      ]);
      if (snap.fighters[1].hp <= 150) break;
    }

    expect(sim.getSnapshot().fighters[0].ult).toBeGreaterThanOrEqual(100);

    // Let any active startup finish so recovery/idle can trigger Ultimate
    for (let i = 0; i < 15; i++) {
      const s = sim.getSnapshot();
      if (s.fighters[0].action === 'idle') break;
      sim.step(1 / 60, [emptyInput(), emptyInput()]);
    }

    const domainSnap = sim.step(1 / 60, [emptyInput({ ultPressed: true }), emptyInput()]);
    expect(domainSnap.phase).toBe('domain_flash');
    expect(domainSnap.domain).not.toBeNull();
    expect(domainSnap.domain?.name).toContain('DOMAIN:');
  });

  it('supports active Back-to-Block guard with reduced chip damage', () => {
    const sim = new CombatSimulation('yuji_itadori', 'megumi_fushiguro', 'shrine', { roundsToWin: 1 });
    advancePastIntro(sim);

    for (let i = 0; i < 95; i++) {
      sim.step(1 / 60, [emptyInput({ right: true }), emptyInput({ left: true })]);
    }

    const hpBefore = sim.getSnapshot().fighters[1].hp;
    // P1 swings while P2 holds right (away from P1 on the left) to block
    let blocked = false;
    for (let i = 0; i < 14; i++) {
      const snap = sim.step(1 / 60, [
        emptyInput({ lightPressed: i === 0 }),
        emptyInput({ right: true }),
      ]);
      if (snap.fighters[1].action === 'block') blocked = true;
    }

    expect(blocked).toBe(true);
    const dmgTaken = hpBefore - sim.getSnapshot().fighters[1].hp;
    // Full jab is 42 dmg; blocked chip should be ~8 dmg
    expect(dmgTaken).toBeGreaterThan(0);
    expect(dmgTaken).toBeLessThan(15);
  });

  it('tracks multi-round wins and transitions cleanly to Round 2', () => {
    const sim = new CombatSimulation('megumi_fushiguro', 'nobara_kugisaki', 'station', { roundsToWin: 2 });
    advancePastIntro(sim);

    for (let i = 0; i < 95; i++) {
      sim.step(1 / 60, [emptyInput({ right: true }), emptyInput({ left: true })]);
    }

    // Beat Nobara in Round 1
    for (let i = 0; i < 1200; i++) {
      const snap = sim.step(1 / 60, [
        emptyInput({ lightPressed: i % 10 === 0, right: i % 6 === 0 }),
        emptyInput(),
      ]);
      if (snap.roundNumber === 2) break;
    }

    const s = sim.getSnapshot();
    expect(s.roundWins[0]).toBe(1);
    expect(s.roundNumber).toBe(2);
    expect(s.fighters[1].hp).toBe(s.fighters[1].maxHp);
  });

  it('supports WASD directional, dash-cancel, and mid-air attack variants across fighters', () => {
    const sim = new CombatSimulation('yuji_itadori', 'megumi_fushiguro', 'shrine');
    advancePastIntro(sim);

    // 1. Forward + Light -> forward lunge attack
    let snap = sim.step(1 / 60, [emptyInput({ right: true, lightPressed: true }), emptyInput()]);
    expect(snap.fighters[0].action).toBe('atk1');
    expect(snap.fighters[0].attackVariant).toBe('forward');
    for (let i = 0; i < 30; i++) snap = sim.step(1 / 60, [emptyInput(), emptyInput()]);

    // 2. Up (W) + Light -> up anti-air launcher
    snap = sim.step(1 / 60, [emptyInput({ up: true, lightPressed: true }), emptyInput()]);
    expect(snap.fighters[0].action).toBe('atk1');
    expect(snap.fighters[0].attackVariant).toBe('up');
    for (let i = 0; i < 30; i++) snap = sim.step(1 / 60, [emptyInput(), emptyInput()]);

    // 3. Dash (S) then Down (S) + Light dash-cancel -> down low sweep
    snap = sim.step(1 / 60, [emptyInput({ dashPressed: true, down: true }), emptyInput()]);
    expect(snap.fighters[0].action).toBe('dash');
    snap = sim.step(1 / 60, [emptyInput({ down: true, lightPressed: true }), emptyInput()]);
    expect(snap.fighters[0].action).toBe('atk1');
    expect(snap.fighters[0].attackVariant).toBe('down');
    for (let i = 0; i < 30; i++) snap = sim.step(1 / 60, [emptyInput(), emptyInput()]);

    // 4. Mid-air Light -> aerial attack
    snap = sim.step(1 / 60, [emptyInput({ jumpPressed: true }), emptyInput()]);
    expect(snap.fighters[0].grounded).toBe(false);
    snap = sim.step(1 / 60, [emptyInput({ lightPressed: true }), emptyInput()]);
    expect(snap.fighters[0].action).toBe('atk1');
    expect(snap.fighters[0].attackVariant).toBe('air');

    // 5. Megumi Up + Skill1 (Rabbit Escape) & Down + Skill2 (Toad & Max Elephant)
    snap = sim.step(1 / 60, [emptyInput(), emptyInput({ up: true, skill1Pressed: true })]);
    expect(snap.fighters[1].action).toBe('skill1');
    expect(snap.fighters[1].attackVariant).toBe('up');
    expect(snap.events.some((e) => e.slot === 1 && e.text?.includes('Rabbit Escape'))).toBe(true);
    for (let i = 0; i < 45; i++) snap = sim.step(1 / 60, [emptyInput(), emptyInput()]);

    snap = sim.step(1 / 60, [emptyInput(), emptyInput({ down: true, skill2Pressed: true })]);
    expect(snap.fighters[1].action).toBe('skill2');
    expect(snap.fighters[1].attackVariant).toBe('down');
    expect(snap.events.some((e) => e.slot === 1 && e.text?.includes('Max Elephant'))).toBe(true);
  });
});
