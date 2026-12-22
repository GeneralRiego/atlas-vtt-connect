import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CharacterSheetView } from '../../../online-client/characterSheetView.mts';
import { SheetView } from '../../../online-client/sheetView.mts';
import { buildSheet } from '../../../packages/atlas-host/src/sheets/sheets';
import { emptyCharacterSheet, type CharacterSheet, type CharacterSheetEntry } from '../../../src/app/online/tools/characterSheets';

let last: { dispose(): void } | null = null;

/** The one drawer as the join page wires it: the stat block's rolls and the player's own part. */
function setup(onEdit: (tokenId: string, sheet: CharacterSheet) => boolean = () => true) {
  last?.dispose();
  document.body.replaceChildren();
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement = document.body): HTMLElementTagNameMap[K] => parent.appendChild(document.createElement(tag));
  const panel = make('aside');
  const parts = { panel, tabs: make('div', panel), nav: make('div', panel), rolls: make('div', panel), body: make('div', panel), status: make('span', panel), closeButton: make('button', panel), toggleButton: make('button') };
  const edit = vi.fn(onEdit);
  const onRoll = vi.fn(() => true);
  const sheets = new SheetView({ panel, tabs: parts.tabs, body: parts.rolls, closeButton: parts.closeButton, toggleButton: parts.toggleButton, onRoll, onShow: (tokenId) => view.show(tokenId) });
  const view: CharacterSheetView = new CharacterSheetView({ ...parts, onEdit: edit, rollButton: (tokenId, ...roll) => sheets.rollButton(tokenId, ...roll), delayMs: 500 });
  last = { dispose: () => { view.dispose(); sheets.dispose(); } };
  const receive = (entries: CharacterSheetEntry[], hp = 7): void => {
    sheets.receive(entries.map(({ tokenId, name }) => ({ tokenId, name, resources: [{ name: 'HP', current: hp, max: 12 }], sheet: buildSheet({ name, stats: [10, 16, 10, 10, 10, 10] }) })));
    view.receive(entries);
  };
  const button = (text: string): HTMLButtonElement => [...panel.querySelectorAll('button')].find((candidate) => candidate.textContent === text)!;
  const open = (section: string): void => {
    parts.toggleButton.click();
    button(section).click();
  };
  return { sheets, view, edit, onRoll, receive, button, open, ...parts };
}

const entry = (tokenId: string, name: string, sheet: Partial<CharacterSheet> = {}): CharacterSheetEntry => ({ tokenId, name, sheet: { ...emptyCharacterSheet(), ...sheet } });

function type(field: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  field.focus();
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

const notesField = (body: HTMLElement): HTMLTextAreaElement => body.querySelector('textarea')!;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the one character sheet', () => {
  it('opens on the rolls, with the hit points to read, and holds the rest in its other sections', () => {
    const t = setup();
    t.receive([entry('hero', 'Anna', { notes: 'Hola' })]);
    t.toggleButton.click();
    expect(t.rolls.hidden).toBe(false);
    expect(t.body.hidden).toBe(true);
    expect(t.rolls.textContent).toContain('PG7 / 12');
    expect(t.panel.querySelectorAll('input')).toHaveLength(0);
    t.button('Percepción +0').click();
    expect(t.onRoll).toHaveBeenCalledWith('hero', { kind: 'skill', index: expect.any(Number) });
    t.button('Notas').click();
    expect(t.rolls.hidden).toBe(true);
    expect(notesField(t.body).value).toBe('Hola');
  });

  it('has the rolls alone for a token without a character sheet', () => {
    const t = setup();
    t.receive([entry('hero', 'Anna')]);
    t.view.receive([]);
    t.toggleButton.click();
    expect(t.nav.hidden).toBe(true);
    expect(t.rolls.hidden).toBe(false);
  });

  it('has the manual last, and keeps its open chapter when a sheet comes in', () => {
    const t = setup();
    t.receive([entry('hero', 'Anna')]);
    t.open('Manual');
    expect(t.nav.lastElementChild!.textContent).toBe('Manual');
    const chapter = [...t.body.querySelectorAll('details')].find((details) => details.textContent!.startsWith('Estados'))!;
    chapter.open = true;
    t.receive([entry('hero', 'Anna', { notes: 'Hola' })]);
    expect(chapter.isConnected && chapter.open).toBe(true);
    expect(chapter.textContent).toContain('Derribado. ');
    t.button('Notas').click();
    expect(t.body.querySelector('details')).toBeNull();
    expect(notesField(t.body).value).toBe('Hola');
  });

  it('ticks uses off and gets them back, and sends the edit', () => {
    const t = setup();
    t.receive([entry('hero', 'Anna', { uses: [{ name: 'Espacios de nivel 1', max: 4, used: 1 }] })]);
    t.open('Conjuros y usos');
    const boxes = [...t.body.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    const ticked = (): boolean[] => boxes.map((box) => box.checked);
    expect(ticked()).toEqual([true, false, false, false]);
    boxes[2]!.click();
    expect(ticked()).toEqual([true, true, true, false]);
    vi.advanceTimersByTime(500);
    expect(t.edit).toHaveBeenLastCalledWith('hero', expect.objectContaining({ uses: [{ name: 'Espacios de nivel 1', max: 4, used: 3 }] }));
    boxes[0]!.click();
    expect(ticked()).toEqual([false, false, false, false]);
    vi.advanceTimersByTime(500);
    expect(t.edit).toHaveBeenLastCalledWith('hero', expect.objectContaining({ uses: [{ name: 'Espacios de nivel 1', max: 4, used: 0 }] }));
  });

  it("rolls the dice in a spell's text, with its side", () => {
    const t = setup();
    t.receive([entry('hero', 'Anna', { features: [{ name: 'Rayo de fuego', text: 'Ataque +5. Daño 1d10 de fuego.' }] })]);
    t.open('Conjuros y usos');
    t.button('+5').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    expect(t.onRoll).toHaveBeenLastCalledWith('hero', { kind: 'feature', item: 0, index: 0, text: '+5', side: 'advantage' });
    t.button('1d10').click();
    expect(t.onRoll).toHaveBeenLastCalledWith('hero', { kind: 'feature', item: 0, index: 1, text: '1d10' });
  });

  it('adds a spell open for writing, whose dice roll once it is done', () => {
    const t = setup();
    t.receive([entry('hero', 'Anna')]);
    t.open('Conjuros y usos');
    t.button('+ Añadir conjuro o rasgo').click();
    expect(document.activeElement).toBe(t.body.querySelector('.is-editing input'));
    type(t.body.querySelector<HTMLInputElement>('.is-editing input')!, 'Bola de fuego');
    type(t.body.querySelector('textarea')!, 'Daño 8d6');
    t.button('Listo').click();
    expect(t.body.querySelector('textarea')).toBeNull();
    expect(t.button('8d6')).toBeDefined();
    vi.advanceTimersByTime(500);
    expect(t.edit).toHaveBeenCalledWith('hero', expect.objectContaining({ features: [{ name: 'Bola de fuego', text: 'Daño 8d6' }] }));
  });

  it('sends the whole sheet once the typing stops, and once only', () => {
    const t = setup();
    t.receive([entry('hero', 'Anna')]);
    t.open('Notas');
    type(notesField(t.body), 'D');
    type(notesField(t.body), 'Debe dinero al posadero');
    expect(t.edit).not.toHaveBeenCalled();
    expect(t.status.textContent).toBe('Guardando…');
    vi.advanceTimersByTime(500);
    expect(t.edit).toHaveBeenCalledOnce();
    expect(t.edit).toHaveBeenCalledWith('hero', { ...emptyCharacterSheet(), notes: 'Debe dinero al posadero' });
    expect(t.status.textContent).toBe('Guardado');
  });

  it("keeps what the player types when the GM's copy arrives or a hit lands meanwhile, and draws it once they leave", () => {
    const t = setup();
    t.receive([entry('hero', 'Anna', { notes: 'old' })]);
    t.open('Notas');
    const field = notesField(t.body);
    type(field, 'mine');
    t.receive([entry('hero', 'Anna', { notes: 'from someone else' })], 3);
    // The same field, untouched, still has the focus; the hit points are up to date.
    expect(notesField(t.body)).toBe(field);
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe('mine');
    expect(t.rolls.textContent).toContain('PG3 / 12');
    vi.advanceTimersByTime(500);
    t.receive([entry('hero', 'Anna', { notes: 'mine' })]);
    field.blur();
    expect(notesField(t.body).value).toBe('mine');
  });

  it('takes the first click on another section after an edit the GM sent back', () => {
    const t = setup();
    t.receive([entry('hero', 'Anna')]);
    t.open('Notas');
    type(notesField(t.body), 'mine');
    vi.advanceTimersByTime(500);
    t.receive([entry('hero', 'Anna', { notes: 'mine' })]);
    // Pressing the tab takes the focus off the field, which draws the waiting sheet, before the click lands.
    const tab = t.button('Inventario');
    tab.focus();
    expect(tab.isConnected).toBe(true);
    tab.click();
    expect(t.button('+ Añadir objeto')).toBeDefined();
  });

  it('adds and removes inventory rows, and sends the edit', () => {
    const t = setup();
    t.receive([entry('hero', 'Anna')]);
    t.open('Inventario');
    t.button('+ Añadir objeto').click();
    expect(t.body.querySelectorAll('.character-row')).toHaveLength(1);
    type(t.body.querySelector<HTMLInputElement>('.character-row .character-grow input')!, 'Cuerda');
    vi.advanceTimersByTime(500);
    expect(t.edit).toHaveBeenLastCalledWith('hero', expect.objectContaining({ inventory: [{ name: 'Cuerda', quantity: 1, note: '' }] }));
    t.body.querySelector<HTMLButtonElement>('.character-remove')!.click();
    vi.advanceTimersByTime(500);
    expect(t.edit).toHaveBeenLastCalledWith('hero', expect.objectContaining({ inventory: [] }));
  });

  it('sends a waiting edit before another character or closing, and tells the player when it could not go', () => {
    const t = setup(() => false);
    t.receive([entry('hero', 'Anna'), entry('pet', 'Owl', { notes: 'Uh' })]);
    t.open('Notas');
    type(notesField(t.body), 'Anna note');
    t.button('Owl').click();
    expect(t.edit).toHaveBeenCalledWith('hero', expect.objectContaining({ notes: 'Anna note' }));
    expect(t.status.textContent).toContain('Sin conexión');
    expect(notesField(t.body).value).toBe('Uh');
    type(notesField(t.body), 'Uh uh');
    t.closeButton.click();
    expect(t.edit).toHaveBeenLastCalledWith('pet', expect.objectContaining({ notes: 'Uh uh' }));
  });

  it('refuses to send a sheet over the size limit, and says so', () => {
    const t = setup();
    // Many entries of multi-byte text: the field limits cannot keep it under the byte cap on their own.
    t.receive([entry('hero', 'Anna', { features: Array.from({ length: 70 }, () => ({ name: '', text: 'ä'.repeat(500) })) })]);
    t.open('Notas');
    type(notesField(t.body), 'x');
    vi.advanceTimersByTime(500);
    expect(t.edit).not.toHaveBeenCalled();
    expect(t.status.textContent).toContain('demasiado largo');
  });
});
