import { rollFormula } from '@atlas-vtt/shared/rules';
import type { ResourceDefinition } from '@atlas-vtt/api-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CombatLogView } from '../../../online-client/combatLogView.mts';
import { CombatLogHost } from '../../../src/app/online/tools/CombatLogHost';
import { CombatNoteWriter } from '../../../src/app/online/tools/CombatNoteWriter';
import { fightLines, hpLine, isCombatLogEntries, mergeCombatLog, type CombatLogEntry, type FighterState, type FightState } from '../../../src/app/online/tools/combatLog';
import type { ResourceShow } from '../../../src/app/online/scene/resourceVisibility';
import type { ControlPlayer } from './controlFixtures';
import { createDefaultInitiativeState } from './sceneFixtures';
import { toolsWorld } from './toolsFixtures';

const HP = { key: 'hp', name: 'HP', field: 'hp', direction: 'drains', color: '#ff0000', defeatedWhenSpent: true, visibleToPlayers: true } as ResourceDefinition;
const CONDITIONS = [{ id: 'prone', name: 'Derribado' }] as never;

const fighter = (patch: Partial<FighterState> = {}): FighterState => ({ name: 'Goblin', hp: { current: 12, max: 12 }, downed: false, conditions: new Map(), ...patch });
const fight = (patch: Partial<FightState> = {}, goblin = fighter()): FightState => ({ active: true, round: 1, turn: { key: '1|e:a', title: 'Ana' }, fighters: new Map([['g', goblin]]), ...patch });
const texts = (lines: ReturnType<typeof fightLines>): string[] => lines.map((line) => line.text);

describe('fightLines', () => {
  it('tells what befell the fighters before the round and turn that came, and nothing outside a fight', () => {
    const idle: FightState = { active: false, round: 0, turn: null, fighters: new Map() };
    expect(texts(fightLines(idle, fight()))).toEqual(['¡Empieza el combate!', 'Ronda 1', 'Turno de Ana']);
    expect(texts(fightLines(null, fight()))).toEqual(['Combate en curso', 'Ronda 1', 'Turno de Ana']);
    const hurt = fighter({ hp: { current: 0, max: 12 }, downed: true, conditions: new Map([['prone', 'Derribado']]) });
    expect(texts(fightLines(fight(), fight({ round: 2, turn: { key: '2|e:g', title: 'Goblin' } }, hurt)))).toEqual([
      'Goblin pierde 12 PG (le quedan 0 de 12)', 'Goblin cae', 'Goblin gana la condición Derribado', 'Ronda 2', 'Turno de Goblin',
    ]);
    expect(texts(fightLines(fight({}, hurt), fight()))).toEqual(['Goblin recupera 12 PG (tiene 12 de 12)', 'Goblin vuelve a estar en pie', 'Goblin pierde la condición Derribado']);
    expect(texts(fightLines(fight(), idle))).toEqual(['Fin del combate']);
    expect(fightLines(null, idle)).toEqual([]);
    expect(fightLines(fight(), fight())).toEqual([]);
  });

  it('tells no more of hit points than is shown, and nothing when what is shown changes', () => {
    expect(hpLine('g', 'Goblin', { share: 1 }, { share: 0.42 })?.text).toBe('Goblin recibe daño (le queda un 42 %)');
    expect(hpLine('g', 'Goblin', { current: 9 }, { current: 4 })?.text).toBe('Goblin pierde 5 PG (le quedan 4)');
    expect(hpLine('g', 'Goblin', { current: 9, max: 12 }, { share: 0.2 })).toBeNull();
    expect(hpLine('g', 'Goblin', { share: 0.2 }, { current: 9, max: 12 })).toBeNull();
  });
});

function world(showOf: (tokenId: string) => ResourceShow = () => 'both', gmRollsShared = true) {
  const w = toolsWorld({ gmRollsShared: () => gmRollsShared });
  const files = new Map<string, string>();
  const notes = new CombatNoteWriter({ write: async (path, text) => { files.set(path, text); } });
  const host = new CombatLogHost({
    session: w.gm, projection: w.broadcaster, notes,
    rules: () => ({ resources: [HP], conditions: CONDITIONS, resourceShows: (tokenId) => () => showOf(tokenId) }),
  });
  (w.dice as unknown as { onLogged(listener: CombatLogHost['rolled']): void }).onLogged((roll) => host.rolled(roll));
  host.start();
  const entry = (tokenId: string, order: number, active: number) => ({ id: `e-${tokenId}`, tokenId, name: tokenId, initiative: 0, initiativeModifier: 0, imagePath: '', isActive: order === active, isNPC: false, order });
  const tokens = () => w.store.getState().objects.tokens;
  const settle = () => vi.advanceTimersByTimeAsync(120);
  return {
    ...w, combat: host, files, settle,
    async initiative(patch: object | null, active = 0): Promise<void> {
      const entries = ['hero', 'orc', 'ally'].map((id, order) => entry(id, order, active));
      w.store.setState({ initiativeTrackerOpen: true, initiative: { ...createDefaultInitiativeState(), isActive: patch !== null, round: 1, entries, ...patch } } as never);
      await settle();
    },
    async edit(tokenId: string, patch: object): Promise<void> {
      const { objects } = w.store.getState();
      w.store.setState({ objects: { ...objects, tokens: { ...tokens(), [tokenId]: { ...tokens()[tokenId], ...patch } } } } as never);
      await settle();
    },
    hp: (current: number) => ({ resources: { hp: { current, max: 20 } } }),
    /** The log as the player has it, oldest first. */
    logOf: (player: ControlPlayer): string[] => player.received
      .reduce<readonly CombatLogEntry[]>((list, message) => (message.type !== 'combat-log' ? list : message.replay ? message.entries : mergeCombatLog(list, message.entries)), [])
      .map((line) => line.text).reverse(),
    note: async (): Promise<string> => { await vi.advanceTimersByTimeAsync(1100); await notes.flush(); return [...files.values()].at(-1) ?? ''; },
  };
}

describe('the combat log of a session', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('tells players the fight as they see it, and the GM all of it in a note', async () => {
    const w = world();
    await w.edit('hero', w.hp(20));
    await w.edit('orc', w.hp(20));
    w.present();
    const ana = await w.join('Ana');
    await w.settle();
    await w.edit('hero', w.hp(18)); // before the fight: not told
    await w.initiative({});
    ana.session.sendDiceRoll({ d20: 1 }, 5);
    await w.edit('hero', w.hp(11));
    await w.edit('orc', w.hp(5)); // hidden from players
    await w.initiative({}, 1); // the hidden orc's turn
    await w.edit('hero', { conditions: ['prone'] });
    await w.initiative({ round: 2 }, 0);
    await w.initiative(null);
    expect(w.logOf(ana)).toEqual([
      '¡Empieza el combate!', 'Ronda 1', 'Turno de Hero', 'Ana: d20+5 = 16', 'Hero pierde 7 PG (le quedan 11 de 20)',
      'Hero gana la condición prone', 'Ronda 2', 'Turno de Hero', 'Fin del combate',
    ]);
    expect(JSON.stringify(ana.received.filter((message) => message.type === 'combat-log'))).not.toMatch(/orc/i);
    const note = await w.note();
    expect(w.files.size).toBe(1);
    expect([...w.files.keys()][0]).toMatch(/^Historial de combate\/\d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d .+\.md$/);
    for (const part of ['## Ronda 1', '**Turno de Hero**', 'Ana: d20+5 \\= 16', 'Orc pierde 15 PG (le quedan 5 de 20)', '**Turno de Orc**', 'Hero gana la condición Derribado', '## Ronda 2', '*Fin del combate*']) expect(note).toContain(part);
    w.combat.stop();
    w.finish();
  });

  it('keeps numbers the GM hides out of what players get', async () => {
    const w = world((tokenId) => (tokenId === 'ally' ? 'hidden' : 'bar'));
    await w.edit('hero', w.hp(20));
    await w.edit('ally', w.hp(20));
    w.present();
    const ana = await w.join('Ana');
    await w.settle();
    await w.initiative({});
    await w.edit('hero', w.hp(10));
    await w.edit('ally', w.hp(3));
    expect(w.logOf(ana).slice(3)).toEqual(['Hero recibe daño (le queda un 50 %)']);
    expect(await w.note()).toContain('Ally pierde 17 PG (le quedan 3 de 20)');
    w.combat.stop();
    w.finish();
  });

  it("makes one line of a number clicked down, and keeps a GM's private roll to the note", async () => {
    const w = world(undefined, false);
    await w.edit('hero', w.hp(20));
    w.present();
    const ana = await w.join('Ana');
    await w.settle();
    await w.initiative({});
    for (const left of [19, 18, 17]) await w.edit('hero', w.hp(left));
    w.publish({ ...rollFormula('d20', () => 0.5), source: { type: 'statblock', tokenId: 'orc', abilityName: 'Hacha' } });
    await vi.advanceTimersByTimeAsync(4000);
    await w.edit('hero', w.hp(16));
    expect(w.logOf(ana).slice(3)).toEqual(['Hero pierde 3 PG (le quedan 17 de 20)', 'Hero pierde 1 PG (le quedan 16 de 20)']);
    expect(ana.received.some((message) => message.type === 'dice-log' && message.entries.length > 0)).toBe(false);
    expect(await w.note()).toContain('Orc: Hacha: d20 \\= 11');
    w.combat.stop();
    w.finish();
  });

  it('gives a player who comes back the log so far, and stops with the session', async () => {
    const w = world();
    w.present();
    await w.join('Ana');
    await w.settle();
    await w.initiative({});
    const again = await w.join('Ana');
    expect(w.logOf(again)).toEqual(['¡Empieza el combate!', 'Ronda 1', 'Turno de Hero']);
    w.combat.stop();
    await vi.advanceTimersByTimeAsync(0);
    expect([...w.files.values()].at(-1)).toContain('Turno de Hero');
    const count = again.received.length;
    await w.initiative(null);
    expect(again.received.slice(count).filter((message) => message.type === 'combat-log')).toEqual([]);
    w.finish();
  });
});

describe('the combat log on the wire and the page', () => {
  const line = (id: string, text: string, kind: CombatLogEntry['kind'] = 'damage'): CombatLogEntry => ({ id, kind, text, at: 1 });

  it('takes only well-formed lines', () => {
    expect(isCombatLogEntries([line('a', 'x')])).toBe(true);
    expect(isCombatLogEntries([{ ...line('a', 'x'), kind: 'script' }])).toBe(false);
    expect(isCombatLogEntries([{ ...line('a', 'x'), text: 3 }])).toBe(false);
    expect(isCombatLogEntries(Array.from({ length: 301 }, (_, index) => line(String(index), 'x')))).toBe(false);
  });

  it('lists the fight in the order it happened, as text, and opens on it once one starts', () => {
    document.body.innerHTML = '<aside hidden><button id="d"></button><button id="c"></button><div id="db"></div><div id="cb"><p></p><ol></ol></div></aside>';
    const get = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;
    const view = new CombatLogView({
      panel: get('aside'), list: get('ol'), empty: get('p'),
      tabs: { dice: { button: get<HTMLButtonElement>('#d'), body: get('#db') }, combat: { button: get<HTMLButtonElement>('#c'), body: get('#cb') } },
    });
    expect([get('#db').hidden, get('#cb').hidden, get('p').hidden]).toEqual([false, true, false]);
    view.receive([line('b', 'Ronda 1', 'round'), line('a', '¡Empieza!', 'start')], false);
    view.receive([line('c', '<b>Goblin</b> cae', 'down')], false);
    view.receive([line('b', 'Ronda uno', 'round')], false);
    expect([...document.querySelectorAll('li')].map((item) => item.textContent)).toEqual(['¡Empieza!', 'Ronda uno', '<b>Goblin</b> cae']);
    expect(document.querySelector('li b')).toBeNull();
    expect([get('#db').hidden, get('#cb').hidden, get('p').hidden, get('#c').getAttribute('aria-pressed')]).toEqual([true, false, true, 'true']);
    get('#d').click();
    expect(get('#cb').hidden).toBe(true);
  });
});
