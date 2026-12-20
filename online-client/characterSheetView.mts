// online-client/characterSheetView.mts
/**
 * The player's character sheets: a drawer with the sheet of each character they control (details, coins, inventory,
 * spells and features, notes), which they edit in place. Each edit goes to the GM a moment after the typing stops, as
 * the whole sheet; the GM keeps it and sends it back to everyone who has that character. A sheet the GM sends while
 * the player is typing in it waits until they leave the drawer, so their typing is never overwritten under them.
 * Text only, never markup: everything comes from the GM or another player.
 */
import {
  CHARACTER_LIMITS, CHARACTER_SHEET_MAX_BYTES, COIN_KINDS, characterSheetBytes, type CharacterSheet, type CharacterSheetEntry,
} from '../src/app/online/tools/characterSheets';
import { toolIconUrl } from '../src/app/online/page/toolIcons';
import { iconElement } from './icons.mts';

export interface CharacterSheetViewOptions {
  panel: HTMLElement;
  body: HTMLElement;
  /** One button per character, shown with more than one. */
  tabs: HTMLElement;
  status: HTMLElement;
  closeButton: HTMLButtonElement;
  toggleButton: HTMLButtonElement;
  /** Sends the GM the whole sheet of `tokenId`; false when it could not be sent. */
  onEdit(tokenId: string, sheet: CharacterSheet): boolean;
  /** The drawer opened: other drawers in its place may close. */
  onOpen?(): void;
  /** How long typing must stop before an edit goes. */
  delayMs?: number;
}

const DETAILS: ReadonlyArray<{ key: keyof CharacterSheet['details']; label: string }> = [
  { key: 'ancestry', label: 'Ancestry' }, { key: 'className', label: 'Class' },
  { key: 'level', label: 'Level' }, { key: 'background', label: 'Background' },
];

const copy = (sheet: CharacterSheet): CharacterSheet => JSON.parse(JSON.stringify(sheet)) as CharacterSheet;

export class CharacterSheetView {
  private entries: readonly CharacterSheetEntry[] = [];
  private picked: string | null = null;
  private open = false;
  /** The sheet as this player edits it, while an edit of it has not been sent yet. */
  private draft: { tokenId: string; sheet: CharacterSheet } | null = null;
  private timer: number | null = null;
  /** A sheet came while the player typed: drawn once they leave the drawer. */
  private stale = false;
  private readonly listeners = new AbortController();

  constructor(private readonly options: CharacterSheetViewOptions) {
    const { signal } = this.listeners;
    options.toggleButton.replaceChildren(iconElement(toolIconUrl('backpack')));
    options.toggleButton.hidden = true;
    options.panel.hidden = true;
    options.toggleButton.addEventListener('click', () => this.setOpen(!this.open), { signal });
    options.closeButton.addEventListener('click', () => this.setOpen(false), { signal });
    options.body.addEventListener('focusout', (event) => {
      if (this.stale && !options.body.contains(event.relatedTarget as Node | null)) this.render();
    }, { signal });
  }

  /** The player's character sheets now (`character-sheets`); none hides the button and closes the drawer. */
  receive(entries: readonly CharacterSheetEntry[]): void {
    this.entries = entries;
    if (!entries.some((entry) => entry.tokenId === this.picked)) this.picked = entries[0]?.tokenId ?? null;
    this.options.toggleButton.hidden = entries.length === 0;
    if (entries.length === 0 && this.open) this.setOpen(false);
    if (this.typing()) this.stale = true;
    else this.render();
  }

  setOpen(open: boolean): void {
    if (!open) this.flush();
    this.open = open;
    this.options.panel.hidden = !open;
    this.options.toggleButton.setAttribute('aria-expanded', String(open));
    if (open) {
      this.options.onOpen?.();
      this.render();
    }
  }

  dispose(): void {
    this.flush();
    this.listeners.abort();
  }

  /** Sends the edit that waits, at once. */
  flush(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
    const draft = this.draft;
    if (!draft) return;
    if (characterSheetBytes(draft.sheet) > CHARACTER_SHEET_MAX_BYTES) {
      this.setStatus('Too long to save: shorten the notes or remove some entries.');
      return;
    }
    this.draft = null;
    this.setStatus(this.options.onEdit(draft.tokenId, draft.sheet) ? 'Saved' : 'Not connected: your change was not saved.');
  }

  private typing(): boolean {
    const active = this.options.body.ownerDocument.activeElement;
    return this.open && active !== null && this.options.body.contains(active);
  }

  private setStatus(text: string): void {
    this.options.status.textContent = text;
  }

  /** The sheet shown: the player's draft of it, else the GM's copy. */
  private current(): CharacterSheet | null {
    if (this.draft && this.draft.tokenId === this.picked) return this.draft.sheet;
    const entry = this.entries.find((candidate) => candidate.tokenId === this.picked);
    return entry ? entry.sheet : null;
  }

  /** Applies `change` to the sheet shown and sends it after a pause; `redraw` for a change of its rows. */
  private edit(change: (sheet: CharacterSheet) => void, redraw = false): void {
    const sheet = this.current();
    if (!sheet || !this.picked) return;
    if (!this.draft || this.draft.tokenId !== this.picked) {
      this.flush();
      this.draft = { tokenId: this.picked, sheet: copy(sheet) };
    }
    change(this.draft.sheet);
    this.setStatus('Saving…');
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.flush(), this.options.delayMs ?? 600);
    if (redraw) this.render();
  }

  private el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
    const element = this.options.body.ownerDocument.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  private input(label: string, value: string, max: number, onInput: (value: string) => void, className = 'character-field'): HTMLLabelElement {
    const wrap = this.el('label', className);
    wrap.append(this.el('span', 'character-field-label', label));
    const input = this.el('input', 'character-input');
    input.value = value;
    input.maxLength = max;
    input.addEventListener('input', () => onInput(input.value));
    wrap.append(input);
    return wrap;
  }

  private number(label: string, value: number, onInput: (value: number) => void, className = 'character-field'): HTMLLabelElement {
    const wrap = this.el('label', className);
    wrap.append(this.el('span', 'character-field-label', label));
    const input = this.el('input', 'character-input character-number');
    input.type = 'number';
    input.min = '0';
    input.max = String(CHARACTER_LIMITS.count);
    input.inputMode = 'numeric';
    input.value = String(value);
    input.addEventListener('input', () => {
      const number = Math.trunc(Number(input.value));
      onInput(Number.isFinite(number) ? Math.min(CHARACTER_LIMITS.count, Math.max(0, number)) : 0);
    });
    wrap.append(input);
    return wrap;
  }

  private textarea(label: string, value: string, max: number, onInput: (value: string) => void, rows = 3): HTMLLabelElement {
    const wrap = this.el('label', 'character-field');
    wrap.append(this.el('span', 'character-field-label', label));
    const area = this.el('textarea', 'character-input character-textarea');
    area.value = value;
    area.maxLength = max;
    area.rows = rows;
    area.addEventListener('input', () => onInput(area.value));
    wrap.append(area);
    return wrap;
  }

  private button(text: string, label: string, onClick: () => void, className = 'character-button'): HTMLButtonElement {
    const button = this.el('button', className, text);
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.addEventListener('click', onClick);
    return button;
  }

  private section(title: string): HTMLElement {
    const section = this.el('section', 'character-section');
    section.append(this.el('h3', 'sheet-section', title));
    return section;
  }

  private renderTabs(): void {
    const { tabs } = this.options;
    tabs.replaceChildren();
    tabs.hidden = this.entries.length < 2;
    for (const entry of this.entries) {
      const tab = this.el('button', 'sheet-tab', entry.name);
      tab.type = 'button';
      tab.setAttribute('aria-pressed', String(entry.tokenId === this.picked));
      tab.addEventListener('click', () => {
        this.flush();
        this.picked = entry.tokenId;
        this.render();
      });
      tabs.append(tab);
    }
  }

  private render(): void {
    this.stale = false;
    this.renderTabs();
    const { body } = this.options;
    body.replaceChildren();
    const sheet = this.current();
    const entry = this.entries.find((candidate) => candidate.tokenId === this.picked);
    if (!sheet || !entry) {
      body.append(this.el('p', 'sheet-empty', 'No character sheet yet.'));
      return;
    }
    body.append(this.el('h3', 'sheet-name', entry.name));

    const details = this.el('div', 'character-grid');
    for (const { key, label } of DETAILS) {
      details.append(this.input(label, sheet.details[key], CHARACTER_LIMITS.short, (value) => this.edit((draft) => { draft.details[key] = value; })));
    }
    body.append(details);

    const coins = this.section('Coins');
    const coinRow = this.el('div', 'character-coins');
    for (const kind of COIN_KINDS) {
      coinRow.append(this.number(kind.toUpperCase(), sheet.coins[kind], (value) => this.edit((draft) => { draft.coins[kind] = value; })));
    }
    coins.append(coinRow);
    body.append(coins);

    const inventory = this.section('Inventory');
    sheet.inventory.forEach((item, index) => {
      const row = this.el('div', 'character-row');
      row.append(
        this.number('Qty', item.quantity, (value) => this.edit((draft) => { const at = draft.inventory[index]; if (at) at.quantity = value; }), 'character-field character-qty'),
        this.input('Item', item.name, CHARACTER_LIMITS.short, (value) => this.edit((draft) => { const at = draft.inventory[index]; if (at) at.name = value; }), 'character-field character-grow'),
        this.button('×', `Remove ${item.name || 'item'}`, () => this.edit((draft) => { draft.inventory.splice(index, 1); }, true), 'icon-button character-remove'),
        this.input('Note', item.note, CHARACTER_LIMITS.text, (value) => this.edit((draft) => { const at = draft.inventory[index]; if (at) at.note = value; }), 'character-field character-wide'),
      );
      inventory.append(row);
    });
    if (sheet.inventory.length < CHARACTER_LIMITS.items) {
      inventory.append(this.button('+ Add item', 'Add an item', () => this.edit((draft) => { draft.inventory.push({ name: '', quantity: 1, note: '' }); }, true)));
    }
    body.append(inventory);

    const features = this.section('Spells and features');
    sheet.features.forEach((feature, index) => {
      const row = this.el('div', 'character-row');
      row.append(
        this.input('Name', feature.name, CHARACTER_LIMITS.short, (value) => this.edit((draft) => { const at = draft.features[index]; if (at) at.name = value; }), 'character-field character-grow'),
        this.button('×', `Remove ${feature.name || 'entry'}`, () => this.edit((draft) => { draft.features.splice(index, 1); }, true), 'icon-button character-remove'),
      );
      const text = this.textarea('What it does', feature.text, CHARACTER_LIMITS.text, (value) => this.edit((draft) => { const at = draft.features[index]; if (at) at.text = value; }), 2);
      text.classList.add('character-wide');
      row.append(text);
      features.append(row);
    });
    if (sheet.features.length < CHARACTER_LIMITS.features) {
      features.append(this.button('+ Add spell or feature', 'Add a spell or feature', () => this.edit((draft) => { draft.features.push({ name: '', text: '' }); }, true)));
    }
    body.append(features);

    const notes = this.section('Notes');
    notes.append(this.textarea('Notes', sheet.notes, CHARACTER_LIMITS.notes, (value) => this.edit((draft) => { draft.notes = value; }), 6));
    body.append(notes);
  }
}
