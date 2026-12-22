// online-client/characterSheetView.mts
/**
 * The player's own part of the sheet drawer (`SheetView` draws the stat block above it): what they edit of the character
 * the drawer shows, in three sections beside the rolls: uses and spells, inventory, notes; and the manual, last. Each edit goes to the GM a
 * moment after the typing stops, as the whole sheet; the GM keeps it and sends it back to everyone who has that
 * character. A sheet the GM sends while the player is typing in it waits until they leave it, so their typing is never
 * overwritten under them. The dice in a spell's or a feature's text roll. Text only, never markup: everything comes from
 * the GM or another player.
 */
import { textParts } from '../packages/atlas-host/src/sheets/sheets';
import {
  CHARACTER_LIMITS, CHARACTER_SHEET_MAX_BYTES, COIN_KINDS, COIN_NAMES, characterSheetBytes, type CharacterSheet, type CharacterSheetEntry, type CharacterUses,
} from '../src/app/online/tools/characterSheets';
import { manualContent } from './manual.mts';
import { mayHaveAdvantage, type RollMaker } from './sheetView.mts';

export interface CharacterSheetViewOptions {
  body: HTMLElement;
  /** The stat block's part of the drawer, shown as the first section. */
  rolls: HTMLElement;
  /** One button per section, shown while the character has a sheet to edit. */
  nav: HTMLElement;
  status: HTMLElement;
  /** Sends the GM the whole sheet of `tokenId`; false when it could not be sent. */
  onEdit(tokenId: string, sheet: CharacterSheet): boolean;
  /** A button that asks the GM for a roll on the sheet of `tokenId`. */
  rollButton(tokenId: string, ...roll: Parameters<RollMaker>): HTMLElement;
  /** The advantage switches, shown over the spells too: their attacks roll with the same side. */
  sideSwitches?(): HTMLElement;
  /** How long typing must stop before an edit goes. */
  delayMs?: number;
}

const SECTIONS = [['rolls', 'Tiradas'], ['spells', 'Conjuros y usos'], ['items', 'Inventario'], ['notes', 'Notas'], ['manual', 'Manual']] as const;
type Section = (typeof SECTIONS)[number][0];

const DETAILS: ReadonlyArray<{ key: keyof CharacterSheet['details']; label: string }> = [
  { key: 'ancestry', label: 'Especie' }, { key: 'className', label: 'Clase' },
  { key: 'level', label: 'Nivel' }, { key: 'background', label: 'Trasfondo' },
];

const copy = (sheet: CharacterSheet): CharacterSheet => JSON.parse(JSON.stringify(sheet)) as CharacterSheet;

export class CharacterSheetView {
  private entries: readonly CharacterSheetEntry[] = [];
  /** The token whose sheet the drawer shows; null while it is closed. */
  private picked: string | null = null;
  private section: Section = 'rolls';
  /** The entry open for editing; the others are for reading, their dice for rolling. */
  private editing: { list: 'uses' | 'features'; index: number } | null = null;
  /** The sheet as this player edits it, while an edit of it has not been sent yet. */
  private draft: { tokenId: string; sheet: CharacterSheet } | null = null;
  private timer: number | null = null;
  /** A sheet came while the player typed: drawn once they leave it. */
  private stale = false;
  private readonly listeners = new AbortController();
  /** Made once, so a sheet that comes in while the player reads leaves its chapters open. */
  private readonly manual: HTMLElement;
  /** Made once: a redraw between a press and its release on a tab would lose the click. */
  private readonly tabs: ReadonlyArray<readonly [Section, HTMLButtonElement]>;

  constructor(private readonly options: CharacterSheetViewOptions) {
    this.manual = manualContent(options.body.ownerDocument);
    this.tabs = SECTIONS.map(([id, label]) => [id, this.button(label, label, () => {
      this.section = id;
      this.render();
    }, 'sheet-tab')] as const);
    options.nav.replaceChildren(...this.tabs.map(([, tab]) => tab));
    options.body.addEventListener('focusout', (event) => {
      if (this.stale && !options.body.contains(event.relatedTarget as Node | null)) this.render();
    }, { signal: this.listeners.signal });
    this.render();
  }

  /** The player's character sheets now (`character-sheets`). */
  receive(entries: readonly CharacterSheetEntry[]): void {
    this.entries = entries;
    if (this.typing()) this.stale = true;
    else this.render();
  }

  /** The drawer shows the sheet of `tokenId` now, or closed (null). */
  show(tokenId: string | null): void {
    if (tokenId === this.picked) return;
    this.flush();
    this.picked = tokenId;
    this.editing = null;
    if (tokenId !== null) this.render();
  }

  dispose(): void {
    this.flush();
    this.listeners.abort();
  }

  /** Marks `used` of a use of `tokenId`'s sheet as spent, from outside the drawer, and sends it at once. */
  setUsed(tokenId: string, index: number, used: number): void {
    const entry = this.entries.find((candidate) => candidate.tokenId === tokenId);
    const base = this.draft?.tokenId === tokenId ? this.draft.sheet : entry?.sheet;
    if (!base?.uses[index]) return;
    if (this.draft?.tokenId !== tokenId) this.flush();
    const sheet = copy(base);
    sheet.uses[index]!.used = Math.max(0, Math.min(sheet.uses[index]!.max, used));
    this.draft = { tokenId, sheet };
    // The next click builds on this one, before the GM's copy comes back.
    this.receive(this.entries.map((candidate) => (candidate.tokenId === tokenId ? { ...candidate, sheet } : candidate)));
    this.flush();
  }

  /** Sends the edit that waits, at once. */
  flush(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
    const draft = this.draft;
    if (!draft) return;
    if (characterSheetBytes(draft.sheet) > CHARACTER_SHEET_MAX_BYTES) {
      this.setStatus('Es demasiado largo para guardarlo: acorta las notas o quita alguna entrada.');
      return;
    }
    this.draft = null;
    this.setStatus(this.options.onEdit(draft.tokenId, draft.sheet) ? 'Guardado' : 'Sin conexión: tu cambio no se ha guardado.');
  }

  private typing(): boolean {
    const active = this.options.body.ownerDocument.activeElement;
    return active !== null && this.options.body.contains(active);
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
    this.setStatus('Guardando…');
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

  private number(label: string, value: number, onInput: (value: number) => void, className = 'character-field', min = 0, max: number = CHARACTER_LIMITS.count): HTMLLabelElement {
    const wrap = this.el('label', className);
    wrap.append(this.el('span', 'character-field-label', label));
    const input = this.el('input', 'character-input character-number');
    input.type = 'number';
    input.min = String(min);
    input.max = String(max);
    input.inputMode = 'numeric';
    input.value = String(value);
    input.addEventListener('input', () => {
      const number = Math.trunc(Number(input.value));
      onInput(Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : min);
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

  private titled(title: string): HTMLElement {
    const section = this.el('section', 'character-section');
    section.append(this.el('h3', 'sheet-section', title));
    return section;
  }

  /** The button that opens an entry for editing, or closes it. */
  private editButton(list: 'uses' | 'features', index: number, name: string, editing: boolean): HTMLButtonElement {
    return this.button(editing ? 'Listo' : 'Editar', editing ? `Terminar de editar ${name}` : `Editar ${name}`, () => {
      this.editing = editing ? null : { list, index };
      this.render();
      if (!editing) this.options.body.querySelector<HTMLInputElement>('.character-row.is-editing input')?.focus();
    });
  }

  /** Adds an entry to a list and opens it for editing. */
  private add(list: 'uses' | 'features'): void {
    this.edit((draft) => {
      if (list === 'uses') draft.uses.push({ name: '', max: 1, used: 0 });
      else draft.features.push({ name: '', text: '' });
      this.editing = { list, index: draft[list].length - 1 };
    }, true);
    this.options.body.querySelector<HTMLInputElement>('.character-row.is-editing input')?.focus();
  }

  private removeButton(name: string, remove: (draft: CharacterSheet) => void): HTMLButtonElement {
    return this.button('×', `Quitar ${name}`, () => {
      this.editing = null;
      this.edit(remove, true);
    }, 'icon-button character-remove');
  }

  private render(): void {
    this.stale = false;
    const { body, nav, rolls } = this.options;
    const sheet = this.current();
    // A token without a character sheet has its rolls alone.
    const section = sheet ? this.section : 'rolls';
    nav.hidden = !sheet;
    for (const [id, tab] of this.tabs) tab.setAttribute('aria-pressed', String(id === section));
    rolls.hidden = section !== 'rolls';
    body.hidden = section === 'rolls';
    body.replaceChildren(...(sheet && this.picked ? {
      rolls: () => [],
      spells: () => [...(this.options.sideSwitches ? [this.options.sideSwitches()] : []), this.usesSection(sheet), this.featuresSection(sheet, this.picked!)],
      items: () => [this.coinsSection(sheet), this.inventorySection(sheet)],
      notes: () => [this.detailsSection(sheet), this.notesSection(sheet)],
      manual: () => [this.manual],
    }[section]() : []));
  }

  private usesSection(sheet: CharacterSheet): HTMLElement {
    const section = this.titled('Espacios de conjuro y usos');
    sheet.uses.forEach((uses, index) => {
      const name = uses.name || 'Usos';
      const editing = this.editing?.list === 'uses' && this.editing.index === index;
      const row = this.el('div', `character-row${editing ? ' is-editing' : ''}`);
      if (editing) {
        const change = (apply: (at: CharacterUses) => void): void => this.edit((draft) => { const at = draft.uses[index]; if (at) apply(at); });
        row.append(
          this.input('Nombre', uses.name, CHARACTER_LIMITS.short, (value) => change((at) => { at.name = value; }), 'character-field character-grow'),
          this.number('Usos', uses.max, (value) => change((at) => { at.max = value; at.used = Math.min(at.used, value); }), 'character-field character-qty', 1, CHARACTER_LIMITS.boxes),
          this.removeButton(name, (draft) => { draft.uses.splice(index, 1); }),
        );
      } else row.append(this.el('strong', 'character-grow', name), this.boxes(uses, index, name));
      row.append(this.editButton('uses', index, name, editing));
      section.append(row);
    });
    if (sheet.uses.length < CHARACTER_LIMITS.uses) section.append(this.button('+ Añadir usos', 'Añadir espacios de conjuro o usos', () => this.add('uses')));
    return section;
  }

  /** The boxes of a use, the spent ones ticked from the left: ticking one spends up to it, clearing one gets it and those after it back. */
  private boxes(uses: CharacterUses, index: number, name: string): HTMLElement {
    const group = this.el('span', 'character-boxes');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', `${name}: gastados`);
    const boxes = Array.from({ length: uses.max }, (_, at) => {
      const box = this.el('input', 'character-box');
      box.type = 'checkbox';
      box.checked = at < uses.used;
      box.setAttribute('aria-label', `${name}, uso ${at + 1} de ${uses.max}`);
      box.addEventListener('change', () => {
        const used = box.checked ? at + 1 : at;
        this.edit((draft) => { const kept = draft.uses[index]; if (kept) kept.used = Math.min(kept.max, used); });
        boxes.forEach((other, place) => { other.checked = place < used; });
      });
      return box;
    });
    group.append(...boxes);
    return group;
  }

  private featuresSection(sheet: CharacterSheet, tokenId: string): HTMLElement {
    const section = this.titled('Conjuros y rasgos');
    sheet.features.forEach((feature, index) => {
      const name = feature.name || 'Sin nombre';
      const editing = this.editing?.list === 'features' && this.editing.index === index;
      const row = this.el('div', `character-row${editing ? ' is-editing' : ''}`);
      if (editing) {
        const text = this.textarea('Qué hace (los dados que escribas, como +5 o 2d6+3, se podrán tirar)', feature.text, CHARACTER_LIMITS.text, (value) => this.edit((draft) => { const at = draft.features[index]; if (at) at.text = value; }), 5);
        text.classList.add('character-wide');
        row.append(
          this.input('Nombre', feature.name, CHARACTER_LIMITS.short, (value) => this.edit((draft) => { const at = draft.features[index]; if (at) at.name = value; }), 'character-field character-grow'),
          this.removeButton(name, (draft) => { draft.features.splice(index, 1); }),
          this.editButton('features', index, name, true),
          text,
        );
      } else {
        const text = this.el('p', 'character-text character-wide');
        for (const part of textParts(feature.text)) {
          text.append('roll' in part
            ? this.options.rollButton(tokenId, { kind: 'feature', item: index, index: part.roll, text: part.text }, part.text, `${name}: ${part.formula}`, mayHaveAdvantage(part.formula))
            : part.text);
        }
        row.append(this.el('strong', 'character-grow', name), this.editButton('features', index, name, false), text);
      }
      section.append(row);
    });
    if (sheet.features.length < CHARACTER_LIMITS.features) section.append(this.button('+ Añadir conjuro o rasgo', 'Añadir un conjuro o un rasgo', () => this.add('features')));
    return section;
  }

  private coinsSection(sheet: CharacterSheet): HTMLElement {
    const section = this.titled('Monedas');
    const row = this.el('div', 'character-coins');
    for (const kind of COIN_KINDS) {
      row.append(this.number(COIN_NAMES[kind], sheet.coins[kind], (value) => this.edit((draft) => { draft.coins[kind] = value; })));
    }
    section.append(row);
    return section;
  }

  private inventorySection(sheet: CharacterSheet): HTMLElement {
    const section = this.titled('Inventario');
    sheet.inventory.forEach((item, index) => {
      const row = this.el('div', 'character-row');
      row.append(
        this.number('Cant.', item.quantity, (value) => this.edit((draft) => { const at = draft.inventory[index]; if (at) at.quantity = value; }), 'character-field character-qty'),
        this.input('Objeto', item.name, CHARACTER_LIMITS.short, (value) => this.edit((draft) => { const at = draft.inventory[index]; if (at) at.name = value; }), 'character-field character-grow'),
        this.removeButton(item.name || 'objeto', (draft) => { draft.inventory.splice(index, 1); }),
        this.input('Nota', item.note, CHARACTER_LIMITS.text, (value) => this.edit((draft) => { const at = draft.inventory[index]; if (at) at.note = value; }), 'character-field character-wide'),
      );
      section.append(row);
    });
    if (sheet.inventory.length < CHARACTER_LIMITS.items) {
      section.append(this.button('+ Añadir objeto', 'Añadir un objeto', () => this.edit((draft) => { draft.inventory.push({ name: '', quantity: 1, note: '' }); }, true)));
    }
    return section;
  }

  private detailsSection(sheet: CharacterSheet): HTMLElement {
    const section = this.titled('Datos');
    const grid = this.el('div', 'character-grid');
    for (const { key, label } of DETAILS) {
      grid.append(this.input(label, sheet.details[key], CHARACTER_LIMITS.short, (value) => this.edit((draft) => { draft.details[key] = value; })));
    }
    section.append(grid);
    return section;
  }

  private notesSection(sheet: CharacterSheet): HTMLElement {
    const section = this.titled('Notas');
    section.append(this.textarea('Notas', sheet.notes, CHARACTER_LIMITS.notes, (value) => this.edit((draft) => { draft.notes = value; }), 14));
    return section;
  }
}
