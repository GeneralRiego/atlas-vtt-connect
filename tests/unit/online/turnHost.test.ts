import type { ResourceDefinition } from '@atlas-vtt/api-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stockFightApi } from '../../../src/connect/stockFight';
import type { SheetRollRef } from '../../../packages/atlas-host/src/sheets/sheets';
import type { DiceHost } from '../../../src/app/online/tools/DiceHost';
import { SheetHost } from '../../../src/app/online/tools/SheetHost';
import { TurnHost, type GmTurn, type GmTurnCalls } from '../../../src/app/online/tools/TurnHost';
import { aimOfRoll, armorClass, criticalFormula, criticalFrom, damageAfter, healsAt, isAimable, isTurnState, metresPerCell, speedMetres, type TurnToken } from '../../../src/app/online/tools/turnRules';
import type { ConfirmNoticeOptions } from '../../../src/app/online/ui/confirmNotice';
import type { ControlPlayer } from './controlFixtures';
import { createDefaultInitiativeState } from './sceneFixtures';
import { toolsWorld } from './toolsFixtures';

describe('turn rules', () => {
  it('reads speeds in metres, whatever the sheet writes them in', () => {
    expect(['9 m', '7,5 m', '30 ft.', '30 pies', '30', '12', '9 metros, nadar 6 m', '', null].map(speedMetres)).toEqual([9, 7.5, 9, 9, 9, 12, 9, 9, 9]);
    expect(metresPerCell({ mode: 'metric', unitType: 'feet', unitDistance: 5 })).toBe(1.5);
    expect(metresPerCell({ mode: 'metric', unitType: 'meters', unitDistance: 2 })).toBe(2);
  });

  it('reads an armour class, the damage after an attack and what a critical hit doubles', () => {
    expect(armorClass('15 (cuero)')).toBe(15);
    expect(armorClass(null)).toBeNull();
    const attack = 'Ataque +5 (1d20+5). Impacto: 8 (1d8 + 4) y 1d20 para nada.';
    expect(damageAfter(attack, 0)?.replace(/\s/g, '')).toBe('1d8+4');
    expect(damageAfter(attack, 2)).toBeNull();
    expect(criticalFormula('d8+2d6+3')).toBe('2d8+4d6+3');
    expect(criticalFrom({ sections: [{ title: 'Rasgos', items: [{ name: 'Crítico mejorado', desc: '' }] }] } as never)).toBe(19);
  });

  it('reads an attack on Atlas’s card by the action it stands in, and a skill as no attack', () => {
    const roll = (label: string, formula: string) => ({ label, formula, text: formula });
    const sheet = { sections: [{ title: 'Acciones adicionales', items: [{ name: 'Daga', desc: '' }] }] } as never;
    const card = { rolls: [roll('Atletismo', '+5'), roll('daga', '+5'), roll('daga', '1d4+3'), roll('Arco', '1d8')] } as never;
    const ref = (index: number): SheetRollRef => ({ kind: 'card', index, text: '' });
    expect([0, 1, 2, 3].map((index) => isAimable({ sheet, card }, ref(index)))).toEqual([false, true, true, false]);
    expect(aimOfRoll({ sheet, card }, ref(1))).toEqual({ damage: '1d4+3', pool: 'bonus', heals: false });
    expect(aimOfRoll({ sheet, card }, ref(2))).toEqual({ damage: null, pool: 'bonus', heals: false });
  });

  it('tells a roll that heals from one that harms, by its sentence', () => {
    expect(healsAt('Recuperas 1d10+3 puntos de golpe.', 0)).toBe(true);
    expect(healsAt('The target regains 2d8+3 hit points.', 0)).toBe(true);
    expect(healsAt('Cada criatura sufre 8d6 de daño de fuego. Una criatura se cura 1d4 PG.', 0)).toBe(false);
    expect(healsAt('Cada criatura sufre 8d6 de daño de fuego. Una criatura se cura 1d4 PG.', 1)).toBe(true);
    expect(healsAt('Causa 3d6 de daño necrótico y recuperas la mitad.', 0)).toBe(false);
  });

  it('takes only a well-formed turn state', () => {
    const token: TurnToken = { tokenId: 'a', turn: true, canEnd: true, initiative: false, action: 1, bonus: 1, reaction: 0, left: 4.5, speed: 9 };
    expect(isTurnState({ sceneId: 's', active: true, tokens: [token] })).toBe(true);
    expect(isTurnState({ sceneId: 's', active: true, tokens: [{ ...token, action: 99 }] })).toBe(false);
    expect(isTurnState({ sceneId: 's', active: true, tokens: [{ ...token, left: NaN }] })).toBe(false);
  });
});

const HP = { key: 'hp', name: 'HP', field: 'hp', direction: 'drains', color: '#ff0000', defeatedWhenSpent: true, visibleToPlayers: true } as ResourceDefinition;
const STATBLOCK = {
  speed: '9 m', stats: [10, 14, 10, 10, 10, 10],
  actions: [{ name: 'Espada', desc: 'Ataque: 1d20+5. Impacto: 1d8+3 de daño.' }],
  bonus_actions: [{ name: 'Aliento', desc: 'Recupera 1d10+3 PG.' }],
};
const text = (section: number, index: number): SheetRollRef => ({ kind: 'text', section, item: 0, index, text: ['1d20+5', '1d10+3'][section]! });

function world(acOf: (name: string) => number | undefined = () => 12) {
  const w = toolsWorld();
  const asked: ConfirmNoticeOptions[] = [];
  const told: string[] = [];
  const logged: Array<[string, boolean]> = [];
  const panel: { turn: GmTurn | null; calls: GmTurnCalls | null } = { turn: null, calls: null };
  const dice = w.dice as unknown as DiceHost;
  const readStatblock = (token: { name: string }): object => ({ ...STATBLOCK, name: token.name, ac: acOf(token.name) });
  const turns = new TurnHost({
    session: w.gm, projection: w.broadcaster, control: w.control, fight: stockFightApi({ view: () => ({ atlasStore: w.store }) }),
    resources: () => [HP], initiativeRoll: () => '1d20', readStatblock,
    roll: (player, formula, extras, held) => dice.rollNow(player, formula, extras, held),
    release: (result) => dice.release(result),
    rollHidden: (name, formula, extras) => dice.rollHidden(name, formula, extras),
    panel: (calls) => { panel.calls = calls; return { show: (turn) => { panel.turn = turn; }, dispose: () => { panel.turn = null; } }; },
    onTold: (_mapPath, line, shared) => logged.push([line, shared]),
    ask: (question) => { asked.push(question); return { hide: () => undefined }; },
    tell: (line) => told.push(line),
  });
  const sheets = new SheetHost({
    session: w.gm, projection: w.broadcaster, control: w.control, readStatblock, resources: () => [HP],
    rollFor: (player: never, formula: never, extras: never) => (w.dice as unknown as { rollFor(...args: never[]): boolean }).rollFor(player, formula, extras),
    aim: turns.aim.bind(turns),
  } as unknown as ConstructorParameters<typeof SheetHost>[0]);
  turns.start();
  sheets.start();
  w.host.useTurns(turns);
  const settle = (): Promise<unknown> => vi.advanceTimersByTimeAsync(1100);
  const nextTurn = (): void => {
    const { initiative } = w.store.getState() as unknown as { initiative: { round: number; entries: Array<{ isActive: boolean }> } };
    const at = initiative.entries.findIndex((entry) => entry.isActive);
    const next = (at + 1) % initiative.entries.length;
    w.store.setState({ initiative: { ...initiative, round: initiative.round + (next === 0 ? 1 : 0), entries: initiative.entries.map((entry, index) => ({ ...entry, isActive: index === next })) } } as never);
  };
  w.store.setState({
    nextTurn,
    updateInitiativeEntry: (id: string, patch: object) => {
      const { initiative } = w.store.getState() as unknown as { initiative: { entries: Array<{ id: string }> } };
      w.store.setState({ initiative: { ...initiative, entries: initiative.entries.map((entry) => (entry.id === id ? { ...entry, awaitingInitiative: undefined, ...patch } : entry)) } } as never);
    },
    updateToken: (id: string, patch: object) => {
      const { objects } = w.store.getState();
      w.store.setState({ objects: { ...objects, tokens: { ...objects.tokens, [id]: { ...objects.tokens[id], ...patch } } } } as never);
    },
  } as never);
  return {
    ...w, panel, asked, told, lines: logged, settle, nextTurn,
    async fight(isActive = true, entries: object = {}): Promise<void> {
      w.store.setState({
        initiativeTrackerOpen: true,
        initiative: {
          ...createDefaultInitiativeState(), isActive, round: 1,
          entries: ['hero', 'ally'].map((tokenId, order) => ({ id: `e-${tokenId}`, tokenId, name: tokenId, initiative: 0, initiativeModifier: 0, imagePath: '', isActive: isActive && order === 0, isNPC: false, order, ...entries })),
        },
      } as never);
      await settle();
    },
    async hero(): Promise<ControlPlayer> {
      const ana = await w.join('Ana');
      w.control.set('hero', ana.playerId, true);
      await settle();
      return ana;
    },
    scene: w.sceneId,
    stateOf: (player: ControlPlayer): TurnToken | undefined => player.received.flatMap((message) => (message.type === 'turn-state' ? [message] : [])).at(-1)?.tokens[0],
    /** The names of the rolls a player was shown, in order. */
    rollsOf: (player: ControlPlayer): string[] => w.logs(player).filter((log) => !log.replay).flatMap((log) => log.entries.map((entry) => entry.name)),
    hpOf: (id: string): number | undefined => (w.token(id) as unknown as { resources?: { hp: { current: number } } }).resources?.hp.current,
  };
}

describe('players’ turns in a fight', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  const start = async (acOf?: (name: string) => number | undefined) => {
    const w = world(acOf);
    w.present();
    const { updateToken } = w.store.getState() as unknown as { updateToken(id: string, patch: object): void };
    updateToken('hero', { statblockPath: 'Hero.md' });
    updateToken('ally', { resources: { hp: { current: 20, max: 20 } } });
    const ana = await w.hero();
    return { w, ana };
  };

  it('counts a player’s movement in metres, refuses more than is left and moves out of turn, and renews it on their next turn', async () => {
    const { w, ana } = await start();
    await w.fight();
    expect(w.stateOf(ana)).toMatchObject({ tokenId: 'hero', turn: true, canEnd: true, action: 1, bonus: 1, reaction: 1, left: 9, speed: 9 });
    ana.move('hero', 140 + 4 * 70, 140 + 70);
    await w.settle();
    const { left } = w.stateOf(ana)!;
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThanOrEqual(3);
    ana.move('hero', 140 + 12 * 70, 140 + 70);
    await w.settle();
    expect(ana.refusalReasons()).toEqual(['no-movement']);
    // Dashing takes the action and gives the speed again.
    ana.session.sendTurnAct(w.scene(), 'hero', { act: 'dash' });
    await w.settle();
    expect(w.stateOf(ana)).toMatchObject({ action: 0, left: left + 9, speed: 18 });
    ana.session.sendTurnAct(w.scene(), 'hero', { act: 'end' });
    await w.settle();
    expect(w.stateOf(ana)).toMatchObject({ turn: false, canEnd: false });
    ana.move('hero', 140, 140);
    await w.settle();
    expect(ana.refusalReasons()).toEqual(['no-movement', 'not-turn']);
    w.nextTurn();
    await w.settle();
    expect(w.stateOf(ana)).toMatchObject({ turn: true, action: 1, left: 9, speed: 9 });
    w.finish();
  });

  it('lets nobody end a turn or spend the actions of a token that is not theirs', async () => {
    const { w } = await start();
    const eve = await w.join('Eve');
    await w.fight();
    eve.session.sendTurnAct(w.scene(), 'hero', { act: 'end' });
    eve.session.sendTurnAct(w.scene(), 'hero', { act: 'spend', pool: 'action' });
    await w.settle();
    expect(w.store.getState().initiative!.entries[0]!.isActive).toBe(true);
    expect(eve.received.filter((message) => message.type === 'turn-state').every((message) => message.type === 'turn-state' && message.tokens.length === 0)).toBe(true);
    w.finish();
  });

  it('tells the table what a player does without a roll, while they have what it costs', async () => {
    const { w, ana } = await start();
    await w.fight();
    const dodge = { act: 'use', pool: 'action', name: 'Esquivar' } as const;
    ana.session.sendTurnAct(w.scene(), 'hero', dodge);
    ana.session.sendTurnAct(w.scene(), 'hero', dodge);
    await w.settle();
    expect(w.told).toEqual(['Hero: Esquivar']);
    expect(w.stateOf(ana)?.action).toBe(0);
    w.finish();
  });

  it('rolls the initiative a player asks for, once', async () => {
    const { w, ana } = await start();
    await w.fight(false, { awaitingInitiative: true });
    expect(w.stateOf(ana)).toMatchObject({ initiative: true, turn: false });
    ana.session.sendTurnAct(w.scene(), 'hero', { act: 'initiative' });
    await w.settle();
    // The middle of a d20 is 11, and dexterity 14 adds 2.
    expect(w.store.getState().initiative!.entries[0]!.initiative).toBe(13);
    expect(w.stateOf(ana)?.initiative).toBe(false);
    w.finish();
  });

  it('keeps the initiative a player rolled when the GM rolls for everyone, not when the GM changes that one', async () => {
    const { w, ana } = await start();
    await w.fight(false, { awaitingInitiative: true });
    ana.session.sendTurnAct(w.scene(), 'hero', { act: 'initiative' });
    await w.settle();
    const { updateInitiativeEntry } = w.store.getState() as unknown as { updateInitiativeEntry(id: string, patch: object): void };
    const order = (): number[] => w.store.getState().initiative!.entries.map((entry) => entry.initiative);
    const rollAll = async (...totals: number[]): Promise<void> => {
      const { initiative } = w.store.getState();
      w.store.setState({ initiative: { ...initiative, entries: initiative!.entries.map((entry, index) => ({ ...entry, awaitingInitiative: undefined, initiative: totals[index] })) } } as never);
      await w.settle();
    };
    await rollAll(6, 9);
    expect(order()).toEqual([13, 9]);
    await rollAll(2, 18);
    expect(order()).toEqual([13, 18]);
    updateInitiativeEntry('e-hero', { initiative: 20 });
    await w.settle();
    expect(order()).toEqual([20, 18]);
    await rollAll(4, 5);
    expect(order()).toEqual([4, 5]);
    w.finish();
  });

  it('gives the GM the panel for a token no player has, on its turn, and keeps its rolls from players', async () => {
    const { w, ana } = await start();
    w.store.setState({ objects: { ...w.store.getState().objects, tokens: { ...w.store.getState().objects.tokens, hero: { ...w.token('hero'), resources: { hp: { current: 20, max: 20 } } } } } } as never);
    const { updateToken } = w.store.getState() as unknown as { updateToken(id: string, patch: object): void };
    updateToken('ally', { statblockPath: 'Ally.md' });
    await w.fight();
    // Ana plays the one whose turn it is.
    expect(w.panel.turn).toBeNull();
    w.nextTurn();
    await w.settle();
    expect(w.panel.turn?.state.tokens).toMatchObject([{ tokenId: 'ally', action: 1, left: 9 }]);
    expect(w.panel.turn?.sheets[0]?.sheet?.sections.some((section) => section.items.some((item) => item.name === 'Espada'))).toBe(true);
    const before = ana.received.length;
    const calls = w.panel.calls!;
    calls.roll('ally', text(0, 0), 'action', null, 'hero');
    await w.settle();
    expect(w.panel.turn?.state.tokens[0]?.action).toBe(0);
    expect(w.asked[0]!.answers.map((answer) => answer.label)).toEqual(['Quitar 8 PG', 'Mitad (4)', 'No aplicar']);
    calls.act('ally', { act: 'use', pool: 'bonus', name: 'Esconderse' });
    calls.roll('ally', text(0, 0), 'action', null, null);
    await w.settle();
    expect(w.logged).toHaveLength(3);
    expect(w.lines.every(([, shared]) => !shared)).toBe(true);
    // Neither the dice, the outcome nor what it did: only the hit points, once the GM takes them.
    expect(ana.received.slice(before).filter((message) => message.type === 'dice-log' || message.type === 'combat-log')).toEqual([]);
    expect(JSON.stringify(ana.received.slice(before))).not.toMatch(/Espada|impacta|Esconderse/);
    w.asked[0]!.answers[0]!.run();
    await w.settle();
    expect(w.hpOf('hero')).toBe(12);
    expect(w.rollsOf(ana)).toEqual([]);
    // Moves are counted once the token rests, and hold nothing back.
    const { x } = w.token('ally') as unknown as { x: number };
    updateToken('ally', { x: x + 70 });
    await vi.advanceTimersByTimeAsync(100);
    updateToken('ally', { x: x + 140 });
    await w.settle();
    expect(w.panel.turn?.state.tokens[0]?.left).toBe(6);
    // A token of a player who comes is no longer the GM's.
    calls.act('ally', { act: 'end' });
    await w.settle();
    expect(w.panel.turn).toBeNull();
    w.nextTurn();
    w.control.set('ally', ana.playerId, true);
    await w.settle();
    expect(w.panel.turn).toBeNull();
    calls.roll('ally', text(0, 0), 'action', null, 'hero');
    expect(w.logged).toHaveLength(3);
    w.finish();
  });

  it('compares an attack with the armour class, rolls its damage and leaves the hit points to the GM', async () => {
    const { w, ana } = await start();
    await w.fight();
    ana.session.sendSheetRoll('hero', text(0, 0), 'ally');
    await w.settle();
    // The player sees the attack's dice and no more: a damage roll would tell that it hit.
    expect(w.rollsOf(ana)).toEqual(['Ana: Espada → Ally']);
    expect(w.lines).toEqual([['Hero · Espada → Ally: 16 contra CA 12, ¡impacta!', false]]);
    expect(w.stateOf(ana)?.action).toBe(0);
    expect(w.hpOf('ally')).toBe(20);
    // d8 rolls 5, plus 3.
    expect(w.asked).toHaveLength(1);
    expect(w.asked[0]!.answers.map((answer) => answer.label)).toEqual(['Quitar 8 PG', 'Mitad (4)', 'No aplicar']);
    w.asked[0]!.answers[0]!.run();
    expect(w.hpOf('ally')).toBe(12);
    expect(w.rollsOf(ana)).toEqual(['Ana: Espada → Ally', 'Ana: Daño de Espada → Ally']);
    // A bonus action that is no attack may heal, up to the maximum.
    ana.session.sendSheetRoll('hero', text(1, 0), 'ally');
    await w.settle();
    expect(w.stateOf(ana)).toMatchObject({ action: 0, bonus: 0 });
    expect(w.asked[1]!.answers.map((answer) => [answer.label, answer.cta === true])).toEqual([['Curar 9 PG', true], ['Quitar 9 PG', false], ['Mitad (4)', false], ['No aplicar', false]]);
    w.asked[1]!.answers[0]!.run();
    expect(w.hpOf('ally')).toBe(20);
    w.finish();
  });

  it('misses a higher armour class without telling it, and asks the GM where there is none', async () => {
    let ac: number | undefined = 19;
    const { w, ana } = await start(() => ac);
    await w.fight();
    ana.session.sendSheetRoll('hero', text(0, 0), 'ally');
    await w.settle();
    expect(w.rollsOf(ana)).toEqual(['Ana: Espada → Ally']);
    expect(JSON.stringify(ana.received)).not.toMatch(/falla|CA 19/);
    expect(w.lines).toEqual([['Hero · Espada → Ally: 16 contra CA 19, falla', false]]);
    expect(w.asked[0]!.answers.map((answer) => answer.label)).toEqual(['Vale']);
    ac = undefined;
    ana.session.sendSheetRoll('hero', text(0, 0), 'ally');
    await w.settle();
    expect(w.asked[1]!.answers.map((answer) => answer.label)).toEqual(['Impacta', 'Falla']);
    w.asked[1]!.answers[0]!.run();
    expect(w.asked[2]!.answers[0]!.label).toBe('Quitar 8 PG');
    w.finish();
  });

  it('rolls at a hidden token, or outside a fight, as any other roll', async () => {
    const { w, ana } = await start();
    await w.fight();
    ana.session.sendSheetRoll('hero', text(0, 0), 'orc');
    await w.settle();
    await w.fight(false);
    ana.session.sendSheetRoll('hero', text(0, 0), 'ally');
    await w.settle();
    expect(w.logged).toHaveLength(2);
    expect(w.asked).toEqual([]);
    ana.move('hero', 140 + 14 * 70, 140);
    await w.settle();
    expect(ana.refusals()).toEqual([]);
    w.finish();
  });
});
