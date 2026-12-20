import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CharacterSheetView } from '../../../online-client/characterSheetView.mts';
import { emptyCharacterSheet, type CharacterSheet, type CharacterSheetEntry } from '../../../src/app/online/tools/characterSheets';

let last: CharacterSheetView | null = null;

function setup(onEdit: (tokenId: string, sheet: CharacterSheet) => boolean = () => true) {
  last?.dispose();
  document.body.replaceChildren();
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K): HTMLElementTagNameMap[K] => document.body.appendChild(document.createElement(tag));
  const parts = { panel: make('aside'), body: make('div'), tabs: make('div'), status: make('span'), closeButton: make('button'), toggleButton: make('button') };
  const edit = vi.fn(onEdit);
  const onOpen = vi.fn();
  const view = new CharacterSheetView({ ...parts, onEdit: edit, onOpen, delayMs: 500 });
  last = view;
  return { view, edit, onOpen, ...parts };
}

const entry = (tokenId: string, name: string, notes = ''): CharacterSheetEntry => ({ tokenId, name, sheet: { ...emptyCharacterSheet(), notes } });

function type(field: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  field.focus();
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

const notesField = (body: HTMLElement): HTMLTextAreaElement => [...body.querySelectorAll('textarea')].at(-1)!;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the character sheet drawer', () => {
  it('shows its button only while the player has a character, and opens on it', () => {
    const t = setup();
    expect(t.toggleButton.hidden).toBe(true);
    t.view.receive([entry('hero', 'Anna', 'Hello')]);
    expect(t.toggleButton.hidden).toBe(false);
    t.toggleButton.click();
    expect(t.panel.hidden).toBe(false);
    expect(t.onOpen).toHaveBeenCalledOnce();
    expect(t.body.querySelector('.sheet-name')?.textContent).toBe('Anna');
    expect(notesField(t.body).value).toBe('Hello');
    t.view.receive([]);
    expect(t.toggleButton.hidden).toBe(true);
    expect(t.panel.hidden).toBe(true);
  });

  it('sends the whole sheet once the typing stops, and once only', () => {
    const t = setup();
    t.view.receive([entry('hero', 'Anna')]);
    t.toggleButton.click();
    type(notesField(t.body), 'O');
    type(notesField(t.body), 'Owes the innkeeper');
    expect(t.edit).not.toHaveBeenCalled();
    expect(t.status.textContent).toBe('Saving…');
    vi.advanceTimersByTime(500);
    expect(t.edit).toHaveBeenCalledOnce();
    expect(t.edit).toHaveBeenCalledWith('hero', { ...emptyCharacterSheet(), notes: 'Owes the innkeeper' });
    expect(t.status.textContent).toBe('Saved');
  });

  it("keeps what the player types when the GM's copy arrives meanwhile, and draws it once they leave", () => {
    const t = setup();
    t.view.receive([entry('hero', 'Anna', 'old')]);
    t.toggleButton.click();
    const field = notesField(t.body);
    type(field, 'mine');
    t.view.receive([entry('hero', 'Anna', 'from someone else')]);
    // The same field, untouched, still has the focus.
    expect(notesField(t.body)).toBe(field);
    expect(field.value).toBe('mine');
    vi.advanceTimersByTime(500);
    t.view.receive([entry('hero', 'Anna', 'mine')]);
    field.blur();
    expect(notesField(t.body).value).toBe('mine');
  });

  it('adds and removes inventory rows, and sends the edit', () => {
    const t = setup();
    t.view.receive([entry('hero', 'Anna')]);
    t.toggleButton.click();
    const add = [...t.body.querySelectorAll('button')].find((button) => button.textContent === '+ Add item')!;
    add.click();
    expect(t.body.querySelectorAll('.character-row')).toHaveLength(1);
    const name = t.body.querySelector<HTMLInputElement>('.character-row .character-grow input')!;
    type(name, 'Rope');
    vi.advanceTimersByTime(500);
    expect(t.edit).toHaveBeenLastCalledWith('hero', expect.objectContaining({ inventory: [{ name: 'Rope', quantity: 1, note: '' }] }));
    t.body.querySelector<HTMLButtonElement>('.character-remove')!.click();
    vi.advanceTimersByTime(500);
    expect(t.edit).toHaveBeenLastCalledWith('hero', expect.objectContaining({ inventory: [] }));
  });

  it('sends a waiting edit before switching to another character, and tells the player when it could not go', () => {
    const t = setup(() => false);
    t.view.receive([entry('hero', 'Anna'), entry('pet', 'Owl')]);
    t.toggleButton.click();
    expect(t.tabs.hidden).toBe(false);
    type(notesField(t.body), 'Anna note');
    t.tabs.querySelectorAll('button')[1]!.click();
    expect(t.edit).toHaveBeenCalledWith('hero', expect.objectContaining({ notes: 'Anna note' }));
    expect(t.status.textContent).toContain('Not connected');
    expect(t.body.querySelector('.sheet-name')?.textContent).toBe('Owl');
  });

  it('refuses to send a sheet over the size limit, and says so', () => {
    const t = setup();
    t.view.receive([entry('hero', 'Anna')]);
    t.toggleButton.click();
    // Many entries of multi-byte text: the field limits cannot keep it under the byte cap on their own.
    const add = (): void => [...t.body.querySelectorAll('button')].find((button) => button.textContent === '+ Add spell or feature')!.click();
    for (let index = 0; index < 70; index++) {
      add();
      const areas = [...t.body.querySelectorAll<HTMLTextAreaElement>('.character-row textarea')];
      type(areas.at(-1)!, 'ä'.repeat(500));
    }
    vi.advanceTimersByTime(500);
    expect(t.edit).not.toHaveBeenCalled();
    expect(t.status.textContent).toContain('Too long');
  });
});
