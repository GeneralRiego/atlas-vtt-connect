// online-client/turnBarView.mts
/**
 * The player's panel in a fight, at the foot of the map, after Baldur's Gate 3. Its top row has the character and the
 * round, their spell slots and uses, the action (a green disc), the bonus action (an orange triangle) and the reaction
 * (a violet diamond), which show only the cards that cost them, the metres left to move and End turn; under it, a card
 * for each thing to do (`combatCards.mts`). Before the fight, the button that rolls initiative. And `TargetPrompt`: an
 * attack asks whom it is aimed at. Both only ask: the GM's side keeps the count and rolls.
 */
import type { AdvantageSide, SheetRollRef, TokenSheet } from '../packages/atlas-host/src/sheets/sheets';
import type { CharacterSheetEntry, CharacterUses } from '../src/app/online/tools/characterSheets';
import { toolIconUrl } from '../src/app/online/page/toolIcons';
import { MAX_POOL, metresText, TURN_POOLS, type TurnAct, type TurnPool, type TurnState, type TurnToken } from '../src/app/online/tools/turnRules';
import { combatCards, type CombatCard } from './combatCards.mts';
import { iconElement } from './icons.mts';

const POOL_NAMES: Record<TurnPool, string> = { action: 'Acción', bonus: 'Adicional', reaction: 'Reacción' };
const COLUMNS = [['weapons', 'Armas', 'swords'], ['actions', 'Acciones', 'footprints'], ['spells', 'Conjuros y rasgos', 'sparkles'], ['items', 'Objetos', 'package']] as const;
/** The most dots a use shows; more are a number. */
const MAX_DOTS = 6;

export interface TurnBarOptions {
  root: HTMLElement;
  act(sceneId: string, tokenId: string, act: TurnAct): void;
  /** A card that rolls was clicked; `side` where the player asked for one. */
  roll(tokenId: string, roll: SheetRollRef, attack: boolean, pool: TurnPool, side: AdvantageSide | null): void;
  /** `used` of a use of the character's sheet are spent now. */
  setUsed(tokenId: string, index: number, used: number): void;
  tokenName(tokenId: string): string;
  round(): number | null;
}

export class TurnBarView {
  private state: TurnState | null = null;
  private sheets: readonly TokenSheet[] = [];
  private characters: readonly CharacterSheetEntry[] = [];
  /** The token the player picked where several of theirs could be shown. */
  private picked: string | null = null;
  /** Only the cards that cost this are shown; null for all. */
  private filter: TurnPool | null = null;
  private collapsed = false;
  private drawn = '';

  constructor(private readonly options: TurnBarOptions) {
    options.root.hidden = true;
  }

  receive(state: TurnState | null): void {
    // A turn that begins shows its token, whichever was looked at before.
    const had = new Set(this.state?.tokens.filter((token) => token.turn).map((token) => token.tokenId));
    if (state?.tokens.some((token) => token.turn && !had.has(token.tokenId))) this.picked = null;
    this.state = state;
    this.draw();
  }

  setSheets(sheets: readonly TokenSheet[]): void {
    this.sheets = sheets;
    this.draw();
  }

  setCharacters(characters: readonly CharacterSheetEntry[]): void {
    this.characters = characters;
    this.draw();
  }

  /** Whether attacks ask for a target now. */
  get fighting(): boolean {
    return this.state?.active === true;
  }

  /** Draws the panel again where anything it shows changed (the round is the scene's). */
  draw(): void {
    const { root } = this.options;
    const { state } = this;
    const tokens = state?.tokens.filter((token) => state.active || token.initiative) ?? [];
    const token = tokens.find(({ tokenId }) => tokenId === this.picked) ?? tokens.find(({ turn }) => turn) ?? tokens.find(({ initiative }) => initiative) ?? tokens[0];
    root.hidden = !state || !token;
    if (!state || !token) {
      this.drawn = '';
      root.replaceChildren();
      return;
    }
    const sheet = this.sheets.find((entry) => entry.tokenId === token.tokenId);
    const character = this.characters.find((entry) => entry.tokenId === token.tokenId)?.sheet;
    const name = this.options.tokenName(token.tokenId);
    const drawn = JSON.stringify([state.sceneId, state.active, tokens.length, token, name, this.options.round(), this.filter, this.collapsed, sheet?.sheet?.sections, character?.uses, character?.features, character?.inventory]);
    if (drawn === this.drawn) return;
    this.drawn = drawn;
    const full = state.active && !token.initiative;
    // What the player was at stays: the button with the keyboard, and how far each column was scrolled.
    const focused = root.contains(root.ownerDocument.activeElement) ? (root.ownerDocument.activeElement as HTMLElement).dataset.act : undefined;
    const scrolled = [...root.querySelectorAll('.fight-cards')].map((list) => list.scrollTop);
    root.classList.toggle('is-turn', token.turn);
    root.classList.toggle('is-small', !full || this.collapsed);
    const send = (act: TurnAct) => (): void => this.options.act(state.sceneId, token.tokenId, act);
    const top = this.el('div', 'fight-top');
    top.append(this.who(token, name, tokens));
    if (!full) top.append(this.button('Tirar iniciativa', 'initiative', send({ act: 'initiative' }), 'fight-main'));
    else {
      const row = this.el('div', 'fight-row');
      row.append(
        ...(character?.uses ?? []).map((uses, index) => this.uses(token.tokenId, uses, index)),
        this.pill('Todo', 'filter-all', this.filter === null, () => { this.filter = null; this.draw(); }),
        ...TURN_POOLS.map((pool) => this.pool(token, pool, send)),
      );
      const fold = this.button('', 'fold', () => { this.collapsed = !this.collapsed; this.draw(); }, 'fight-fold');
      fold.setAttribute('aria-expanded', String(!this.collapsed));
      fold.setAttribute('aria-label', this.collapsed ? 'Mostrar las acciones' : 'Ocultar las acciones');
      fold.append(iconElement(toolIconUrl('chevron-down')));
      top.append(row, this.movement(token), ...(token.canEnd ? [this.button('Terminar turno', 'end', send({ act: 'end' }), 'fight-main')] : []), fold);
    }
    root.replaceChildren(top);
    if (full && !this.collapsed) {
      const cards = combatCards(sheet, character);
      const columns = this.el('div', 'fight-columns');
      for (const [key, title, icon] of COLUMNS) {
        const shown = cards[key].filter((card) => this.filter === null || card.pool === this.filter);
        const column = this.el('section', `fight-column is-${key}`);
        const heading = this.el('h3', '', title);
        heading.prepend(iconElement(toolIconUrl(icon)));
        const list = this.el('div', 'fight-cards');
        list.append(...(shown.length > 0 ? shown.map((card, index) => this.card(card, `${key}-${index}`, token, send)) : [this.el('p', 'fight-none', 'Nada aquí')]));
        column.append(heading, list);
        columns.append(column);
      }
      root.append(columns);
      root.querySelectorAll('.fight-cards').forEach((list, index) => { list.scrollTop = scrolled[index] ?? 0; });
    }
    if (focused) root.querySelector<HTMLElement>(`[data-act="${focused}"]`)?.focus({ preventScroll: true });
  }

  private who(token: TurnToken, name: string, tokens: readonly TurnToken[]): HTMLElement {
    const round = this.options.round();
    const says = [token.initiative ? 'Entra en combate' : token.turn ? 'Tu turno' : 'Espera tu turno', ...(round && !token.initiative ? [`Ronda ${round}`] : [])].join(' · ');
    const box = tokens.length > 1 ? this.button('', 'next', () => {
      this.picked = tokens[(tokens.indexOf(token) + 1) % tokens.length]!.tokenId;
      this.draw();
    }, 'fight-who') : this.el('div', 'fight-who');
    if (tokens.length > 1) box.setAttribute('aria-label', `${name}. ${says}. Ver tu siguiente personaje`);
    box.append(this.el('strong', '', name), this.el('span', '', says));
    return box;
  }

  /** A use of the sheet: a dot for each, filled while it is left. A click on a dot spends down to it, or gives it back. */
  private uses(tokenId: string, uses: CharacterUses, index: number): HTMLElement {
    const box = this.el('div', 'fight-pill fight-uses');
    const left = uses.max - uses.used;
    // "Conjuros de nivel 1" is long for a pill.
    box.append(this.el('span', '', (uses.name || 'Usos').replace(/^(conjuros|espacios)( de conjuro)?( de)? nivel /i, 'Nv ')));
    if (uses.max > MAX_DOTS) box.append(this.el('b', '', `${left}/${uses.max}`));
    else for (let dot = 0; dot < uses.max; dot += 1) {
      const button = this.button('', `use-${index}-${dot}`, () => this.options.setUsed(tokenId, index, uses.max - (dot < left ? dot : dot + 1)), `fight-dot${dot < left ? ' is-left' : ''}`);
      button.setAttribute('aria-label', `${uses.name}: ${dot < left ? 'gastar' : 'recuperar'} (quedan ${left} de ${uses.max})`);
      box.append(button);
    }
    return box;
  }

  private pool(token: TurnToken, pool: TurnPool, send: (act: TurnAct) => () => void): HTMLElement {
    const count = token[pool];
    const box = this.pill('', `filter-${pool}`, this.filter === pool, () => { this.filter = this.filter === pool ? null : pool; this.draw(); });
    box.classList.add(`is-${pool}`);
    box.classList.toggle('is-spent', count === 0);
    box.setAttribute('aria-label', `${POOL_NAMES[pool]}: quedan ${count}. Ver solo lo que la gasta`);
    box.append(...Array.from({ length: Math.max(1, count) }, () => this.el('i', 'fight-shape')), this.el('span', '', POOL_NAMES[pool]));
    const group = this.el('span', 'fight-pool');
    group.append(box);
    if (count === 0) {
      const back = this.button('+', `gain-${pool}`, send({ act: 'gain', pool }), 'fight-gain');
      back.setAttribute('aria-label', `Recuperar: ${POOL_NAMES[pool].toLowerCase()}`);
      group.append(back);
    }
    return group;
  }

  private movement(token: TurnToken): HTMLElement {
    const box = this.el('div', `fight-pill fight-move${token.left === 0 ? ' is-spent' : ''}`);
    const bar = this.el('span', 'fight-move-bar');
    const fill = this.el('span', 'fight-move-fill');
    fill.style.setProperty('--left', String(token.speed > 0 ? Math.min(1, token.left / token.speed) : 0));
    bar.append(fill);
    box.append(iconElement(toolIconUrl('footprints')), this.el('span', '', `${metresText(token.left)} de ${metresText(token.speed)} m`), bar);
    return box;
  }

  private card(card: CombatCard, id: string, token: TurnToken, send: (act: TurnAct) => () => void): HTMLElement {
    const { does } = card;
    const pool: TurnPool = token.turn ? card.pool : 'reaction';
    const gains = 'act' in does && does.act.act === 'gain';
    // A roll never waits for an action: an Extra Attack costs none, and out of turn it is a reaction.
    const blocked = 'act' in does && (gains ? !token.turn || token.action >= MAX_POOL : (!token.turn && card.pool !== 'reaction') || token[card.pool] === 0);
    const box = this.el('div', `fight-card is-${card.pool}${blocked || (!gains && token[pool] === 0) || (!token.turn && card.pool !== 'reaction') ? ' is-dim' : ''}`);
    const roll = (side: AdvantageSide | null) => (): void => { if ('roll' in does) this.options.roll(token.tokenId, does.roll, does.attack, pool, side); };
    const main = this.button('', `card-${id}`, 'act' in does ? send(does.act) : roll(null), 'fight-card-main');
    main.disabled = blocked;
    main.append(iconElement(toolIconUrl(card.icon)), this.el('strong', '', card.name), this.el('span', '', card.detail));
    box.append(main, this.el('i', 'fight-shape'));
    if ('roll' in does && does.attack) {
      const sides = this.el('div', 'fight-sides');
      for (const [side, letter, label] of [['advantage', 'V', 'ventaja'], ['disadvantage', 'D', 'desventaja']] as const) {
        const button = this.button(letter, `card-${id}-${side}`, roll(side), 'fight-side');
        button.setAttribute('aria-label', `${card.name} con ${label}`);
        sides.append(button);
      }
      box.append(sides);
    }
    return box;
  }

  private pill(text: string, act: string, on: boolean, run: () => void): HTMLButtonElement {
    const button = this.button(text, act, run, 'fight-pill');
    button.setAttribute('aria-pressed', String(on));
    return button;
  }

  private button(text: string, act: string, run: () => void, className: string): HTMLButtonElement {
    const button = this.el('button', className, text);
    button.type = 'button';
    button.dataset.act = act;
    button.addEventListener('click', run);
    return button;
  }

  private el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
    const element = this.options.root.ownerDocument.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }
}

/** Asks whom a roll is aimed at: a token on the map or its card in the initiative list, nobody, or not to roll at all. */
export class TargetPrompt {
  private waiting: ((targetId: string | null) => void) | null = null;

  constructor(private readonly options: { root: HTMLElement; noneButton: HTMLElement; cancelButton: HTMLElement; onChange(waiting: boolean): void }) {
    options.noneButton.addEventListener('click', () => this.answer(null));
    options.cancelButton.addEventListener('click', () => this.close());
    // Before the sheet's own listener: Escape lets the attack go first, and leaves the sheet open.
    options.root.ownerDocument.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !this.waiting) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.close();
    }, { capture: true });
  }

  ask(then: (targetId: string | null) => void): void {
    this.set(then);
  }

  /** The token the player picked; false when nothing was asked. */
  pick(tokenId: string): boolean {
    if (!this.waiting) return false;
    this.answer(tokenId);
    return true;
  }

  close(): void {
    if (this.waiting) this.set(null);
  }

  private answer(targetId: string | null): void {
    const then = this.waiting;
    this.close();
    then?.(targetId);
  }

  private set(waiting: ((targetId: string | null) => void) | null): void {
    this.waiting = waiting;
    this.options.root.hidden = waiting === null;
    this.options.onChange(waiting !== null);
  }
}
