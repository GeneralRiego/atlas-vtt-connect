import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TargetPrompt, TurnBarView } from '../../../online-client/turnBarView.mts';
import { combatCards } from '../../../online-client/combatCards.mts';
import { emptyCharacterSheet } from '../../../src/app/online/tools/characterSheets';
import type { TurnToken } from '../../../src/app/online/tools/turnRules';

const token = (patch: Partial<TurnToken> = {}): TurnToken => ({ tokenId: 'hero', turn: true, canEnd: true, initiative: false, action: 1, bonus: 1, reaction: 1, left: 4.5, speed: 9, ...patch });

describe('the turn bar', () => {
  let root: HTMLElement;
  const act = vi.fn(); const roll = vi.fn(); const setUsed = vi.fn();
  const make = (tokenName = (id: string): string => id): TurnBarView => new TurnBarView({ root, act, roll, setUsed, tokenName, round: () => 2 });
  const press = (name: string): void => root.querySelector<HTMLElement>(`[data-act="${name}"]`)!.click();
  beforeEach(() => { document.body.replaceChildren(root = document.createElement('div')); for (const mock of [act, roll, setUsed]) mock.mockClear(); });

  it('shows what is left and asks for what is pressed, and hides without a fight', () => {
    const bar = make();
    expect(root.hidden).toBe(true);
    bar.receive({ sceneId: 's', active: true, tokens: [token({ action: 0 })] });
    expect(root.textContent).toContain('4,5 de 9 m');
    expect(root.textContent).toContain('Ronda 2');
    // Dash and the other actions wait for one; a reaction costs none of it.
    expect(root.querySelector<HTMLButtonElement>('[data-act="card-actions-0"]')!.disabled).toBe(true);
    press('gain-action'); press('end');
    bar.receive({ sceneId: 's', active: true, tokens: [token()] });
    press('card-actions-0'); press('card-actions-2');
    expect(act.mock.calls.map(([, , asked]) => asked as unknown)).toEqual([{ act: 'gain', pool: 'action' }, { act: 'end' }, { act: 'dash' }, { act: 'use', pool: 'action', name: 'Esquivar' }]);
    bar.receive({ sceneId: 's', active: false, tokens: [token({ turn: false, canEnd: false })] });
    expect(root.hidden).toBe(true);
    bar.receive({ sceneId: 's', active: false, tokens: [token({ turn: false, canEnd: false, initiative: true })] });
    expect(root.textContent).toContain('Tirar iniciativa');
  });

  it('shows the token whose turn begins, whichever was looked at', () => {
    const bar = make();
    const pair = (turn: string) => ({ sceneId: 's', active: true, tokens: ['hero', 'wolf'].map((tokenId) => token({ tokenId, turn: tokenId === turn })) });
    bar.receive(pair('hero'));
    press('next');
    expect(root.textContent).toContain('wolf');
    bar.receive(pair(''));
    press('next');
    bar.receive(pair('wolf'));
    expect(root.textContent).toContain('wolf');
  });

  const desc = 'Ataque cuerpo a cuerpo: +5 a impactar, alcance 1,5 m. Daño: 2d6 + 3 cortante.';
  const sheet = { sections: [{ title: 'Rasgos', items: [{ name: 'Crítico mejorado', desc: 'Con 19 o 20.' }] }, { title: 'Acciones', items: [{ name: 'Espadón', desc }] }] } as never;
  const character = {
    ...emptyCharacterSheet(),
    uses: [{ name: 'Conjuros de nivel 1', max: 3, used: 1 }], inventory: [{ name: 'Poción de curación', quantity: 2, note: '' }],
    features: [
      { name: 'Manos ardientes', text: 'Nivel 1. Daño: 3d6 de fuego.' }, { name: 'Escudo', text: 'Nivel 1, reacción. +5 a la CA hasta tu próximo turno.' },
      { name: 'Acción súbita', text: 'Haces una acción más en tu turno.' }, { name: 'Atleta', text: 'Ventaja en iniciativa.' },
    ],
  };

  it('sorts what the sheets say into weapons, spells and items, each with what it costs', () => {
    const cards = combatCards({ sheet }, character);
    expect(cards.weapons).toMatchObject([{ name: 'Espadón', detail: '+5 · 2d6 + 3 · 1,5 m', pool: 'action', does: { attack: true, roll: { kind: 'text', section: 1, item: 0, index: 0, text: '+5' } } }]);
    expect(cards.spells).toMatchObject([
      { name: 'Manos ardientes', does: { attack: false, roll: { kind: 'feature', item: 0 } } },
      // "+5 a la CA" is no roll.
      { name: 'Escudo', pool: 'reaction', does: { act: { act: 'use', pool: 'reaction' } } },
      { name: 'Acción súbita', does: { act: { act: 'gain', pool: 'action' } } },
    ]);
    expect(cards.items).toMatchObject([{ name: 'Poción de curación', detail: '×2', pool: 'bonus' }]);
  });

  it('rolls a weapon with the side pressed, filters by what cards cost and spends the uses of the sheet', () => {
    const bar = make();
    bar.setSheets([{ tokenId: 'hero', name: 'Bram', resources: [], sheet }]);
    bar.setCharacters([{ tokenId: 'hero', name: 'Bram', sheet: character }]);
    bar.receive({ sceneId: 's', active: true, tokens: [token()] });
    press('card-weapons-0'); press('card-weapons-0-advantage');
    expect(roll.mock.calls.map((call) => call.slice(2) as unknown)).toEqual([[true, 'action', null], [true, 'action', 'advantage']]);
    press('use-0-1'); press('use-0-2');
    expect(setUsed.mock.calls).toEqual([['hero', 0, 2], ['hero', 0, 0]]);
    press('filter-reaction');
    expect([...root.querySelectorAll('.fight-card strong')].map((name) => name.textContent)).toEqual(['Escudo']);
    press('fold');
    expect(root.querySelector('.fight-columns')).toBeNull();
  });

  it('gives an attack the token picked, nobody, or lets it go', () => {
    const el = (): HTMLElement => document.createElement('button');
    const none = el(); const cancel = el(); const then = vi.fn();
    const prompt = new TargetPrompt({ root, noneButton: none, cancelButton: cancel, onChange: () => undefined });
    expect(prompt.pick('orc')).toBe(false);
    prompt.ask(then); expect(prompt.pick('orc')).toBe(true);
    prompt.ask(then); none.click();
    prompt.ask(then); cancel.click();
    prompt.ask(then); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(prompt.pick('orc')).toBe(false);
    expect(then.mock.calls).toEqual([['orc'], [null]]);
    expect(root.hidden).toBe(true);
  });
});
