/**
 * What a player may still do on their turn, as Baldur's Gate 3 shows it: an action, a bonus action, a reaction and the
 * metres left to move (`turn-state`), what they ask for (`turn-act`), and the D&D 5e arithmetic behind it. Shared with
 * the web page, so this file imports only shared modules.
 */
import { mayHaveAdvantage, textParts, type AdvantageSide, type PlayerSheet, type SheetRollRef, type SheetSection, type TokenSheet } from '../../../../packages/atlas-host/src/sheets/sheets';
import type { PlayerMeasurement } from '../scene/sceneTypes';

export const TURN_POOLS = ['action', 'bonus', 'reaction'] as const;
export type TurnPool = typeof TURN_POOLS[number];
/** The most of one pool a token may hold: Action Surge, Haste. */
export const MAX_POOL = 4;

/** One of the player's tokens in the fight; `left` and `speed` in metres. */
export interface TurnToken extends Record<TurnPool, number> {
  tokenId: string;
  /** It has the turn. */
  turn: boolean;
  /** Its player may end the turn (a fight in turn order; a side's turn is the GM's to end). */
  canEnd: boolean;
  /** It is in the list with no initiative yet: its player rolls it. */
  initiative: boolean;
  left: number;
  speed: number;
}

export interface TurnState {
  sceneId: string;
  /** A fight runs: attacks ask for a target. */
  active: boolean;
  tokens: TurnToken[];
}

export type TurnAct =
  | { act: 'initiative' | 'end' | 'dash' }
  /** A pool set right by hand: one spent, or one given back or gained. */
  | { act: 'spend' | 'gain'; pool: TurnPool }
  /** Something done that is no roll of the sheet: Dodge, a potion. The table reads its name. */
  | { act: 'use'; pool: TurnPool; name: string };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isAmount = (value: unknown, max: number): boolean => typeof value === 'number' && value >= 0 && value <= max;
const isId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 200;

export function isTurnState(value: unknown): value is TurnState {
  return isRecord(value) && isId(value.sceneId) && typeof value.active === 'boolean' && Array.isArray(value.tokens) && value.tokens.length <= 256
    && value.tokens.every((token: unknown) => isRecord(token) && isId(token.tokenId)
      && ['turn', 'canEnd', 'initiative'].every((key) => typeof token[key] === 'boolean')
      && TURN_POOLS.every((pool) => Number.isInteger(token[pool]) && isAmount(token[pool], MAX_POOL)) && isAmount(token.left, 1e6) && isAmount(token.speed, 1e6));
}

export function isTurnAct(value: unknown): value is TurnAct {
  if (!isRecord(value)) return false;
  if (value.act === 'spend' || value.act === 'gain' || value.act === 'use') {
    return (TURN_POOLS as readonly unknown[]).includes(value.pool) && (value.act !== 'use' || isId(value.name));
  }
  return value.act === 'initiative' || value.act === 'end' || value.act === 'dash';
}

/** Metres to one decimal, as the books write them. */
export const metres = (value: number): number => Math.round(value * 10) / 10;
export const metresText = (value: number): string => String(metres(value)).replace('.', ',');

/** D&D's speed where the sheet gives none. */
const DEFAULT_SPEED = 9;

/** The first number of a sheet's speed ("9 m", "30 ft.") in metres. */
export function speedMetres(speed: string | null | undefined): number {
  const found = /(\d+(?:[.,]\d+)?)\s*(m\b|metros?|ft|feet|pies)?/i.exec(speed ?? '');
  if (!found) return DEFAULT_SPEED;
  const value = Number(found[1]!.replace(',', '.'));
  // A bare number is feet when it could not be metres for someone on foot.
  const feet = found[2] ? !/^m/i.test(found[2]) : value >= 15;
  return metres(feet ? value * 0.3 : value);
}

/** The metres one cell of the map stands for: D&D's 5 feet are 1.5 metres. */
export function metresPerCell({ mode, unitType, unitDistance }: Pick<PlayerMeasurement, 'mode' | 'unitType' | 'unitDistance'>): number {
  if (mode === 'metric' && unitType === 'feet') return unitDistance * 0.3;
  if (mode === 'metric' && unitType === 'yards') return unitDistance * 0.9;
  if (mode === 'metric' && unitType === 'meters') return unitDistance;
  return 1.5;
}

/** The number of an armour class as sheets write it ("15 (armadura de cuero)"); null without one. */
export function armorClass(ac: string | null | undefined): number | null {
  const found = /\d+/.exec(ac ?? '');
  return found ? Number(found[0]) : null;
}

/** A critical hit rolls the damage dice twice. */
export const criticalFormula = (formula: string): string => formula.replace(/(\d*)d(?=\d)/gi, (_die, count: string) => `${2 * Number(count || 1)}d`);

/** What a roll in a text costs, by how its section and text call it. */
export const poolOf = (words: string): TurnPool => (/adicional|bonus/i.test(words) ? 'bonus' : /reacci[oó]n|reaction/i.test(words) ? 'reaction' : 'action');

/** The lowest d20 that is a critical hit: 20, less for a champion. */
export function criticalFrom(sheet: Pick<PlayerSheet, 'sections'>): number {
  const names = sheet.sections.flatMap((section) => section.items.map((item) => item.name)).join('|');
  if (/cr[ií]tico superior|superior critical/i.test(names)) return 18;
  return /cr[ií]tico mejorado|improved critical/i.test(names) ? 19 : 20;
}

/** The damage an attack roll in a text deals: the next roll in it that is no d20; null for none. */
export function damageAfter(desc: string, index: number): string | null {
  for (const part of textParts(desc)) {
    if ('roll' in part && part.roll > index && !mayHaveAdvantage(part.formula)) return part.formula;
  }
  return null;
}

const HEALS = /recuper|\bcura|\bsana(?:r|s|n)?\b|regain|\bheal/i;
const HARMS = /daño|damage/i;

/** Whether a roll in a text gives hit points back, by the sentence it stands in. */
export function healsAt(desc: string, index: number): boolean {
  const parts = textParts(desc);
  const at = parts.findIndex((part) => 'roll' in part && part.roll === index);
  if (at < 0) return false;
  const words = (some: typeof parts): string => some.map((part) => part.text).join('');
  const before = words(parts.slice(0, at)).split(/[.;:]\s/).at(-1)!;
  const after = words(parts.slice(at + 1)).split(/[.;]\s/)[0]!;
  return HEALS.test(before + after) && !HARMS.test(before + after);
}

const sameName = (a: string, b: string): boolean => a.trim().replace(/[.:]$/, '').toLowerCase() === b.trim().replace(/[.:]$/, '').toLowerCase();

/** The section of a sheet a card's roll stands in, by the name of the action or trait the card calls it after; undefined for a check, a save or a skill. */
const sectionOfCardRoll = (sheet: PlayerSheet | null, label: string): SheetSection | undefined =>
  sheet?.sections.find((section) => section.items.some((item) => sameName(item.name, label)));

/** Whether a roll of the sheet is for someone: an action's, a trait's, a spell's. A check, a save or a skill is not. */
export function isAimable({ sheet, card }: Pick<TokenSheet, 'sheet' | 'card'>, ref: SheetRollRef): boolean {
  if (ref.kind !== 'card') return ref.kind === 'text' || ref.kind === 'feature';
  const label = card?.rolls[ref.index]?.label;
  return label !== undefined && sectionOfCardRoll(sheet, label) !== undefined;
}

/** What the sheet says around a roll of its actions and traits, written out or on Atlas's card: what a hit deals and what it costs. */
export function aimOfRoll({ sheet, card }: Pick<TokenSheet, 'sheet' | 'card'>, ref: SheetRollRef): Pick<AimedRoll, 'damage' | 'pool' | 'heals'> {
  if (ref.kind === 'card') {
    const label = card?.rolls[ref.index]?.label;
    const damage = card?.rolls.find((roll, index) => index > ref.index && roll.label === label && !mayHaveAdvantage(roll.formula));
    const section = label === undefined ? undefined : sectionOfCardRoll(sheet, label);
    const desc = section?.items.find((item) => sameName(item.name, label!))?.desc ?? '';
    return { damage: damage?.formula ?? null, pool: poolOf(section?.title ?? ''), heals: HEALS.test(desc) && !HARMS.test(desc) };
  }
  const section = ref.kind === 'text' ? sheet?.sections[ref.section] : undefined;
  const item = ref.kind === 'text' ? section?.items[ref.item] : undefined;
  return { damage: item ? damageAfter(item.desc, ref.index) : null, pool: poolOf(section?.title ?? ''), heals: item ? healsAt(item.desc, ref.index) : false };
}

/** A roll of a sheet aimed at a token. */
export interface AimedRoll {
  formula: string;
  label: string;
  side: AdvantageSide | null;
  /** What a hit deals; null where the sheet does not say. */
  damage: string | null;
  pool: TurnPool;
  /** Whether it gives hit points back. */
  heals: boolean;
  criticalFrom: number;
}
