/**
 * The combat log: what happens in a fight, a line each (rounds, turns, damage, conditions, rolls), worked out by
 * comparing a fight before and after a change (`fightLines`). Its lines are ready to read, so the join page and the
 * GM's note write the same. The wire's part is shared with the web page, so this file imports only shared modules.
 */
import type { DiceLogEntry } from './toolMessages';

export const COMBAT_LINE_KINDS = ['start', 'end', 'round', 'turn', 'damage', 'heal', 'down', 'up', 'condition', 'roll'] as const;
export type CombatLineKind = typeof COMBAT_LINE_KINDS[number];

/** One line of the log as players receive it. */
export interface CombatLogEntry {
  /** A line sent again under its id takes the place of the one before (damage typed in steps). */
  id: string;
  kind: CombatLineKind;
  text: string;
  /** Milliseconds since 1970 on the GM's clock. */
  at: number;
}

export const COMBAT_LOG_LIMITS = { entries: 300, textLength: 400, idLength: 64 } as const;

/** What someone may know of a token's hit points: its numbers, only the current one, only how full the bar is, or nothing. */
export interface SeenHp {
  current?: number;
  max?: number;
  share?: number;
}

export interface FighterState {
  name: string;
  hp: SeenHp | null;
  downed: boolean;
  /** By condition id, its name. */
  conditions: ReadonlyMap<string, string>;
}

/** A fight as someone sees it at one moment. */
export interface FightState {
  active: boolean;
  round: number;
  /** Who has the turn; null where nobody can be told to have it. */
  turn: { key: string; title: string } | null;
  fighters: ReadonlyMap<string, FighterState>;
}

export interface FightLine {
  kind: CombatLineKind;
  text: string;
  /** For damage and healing: whose, and their hit points before, so steps typed one after the other become one line. */
  hp?: { tokenId: string; before: SeenHp };
}

const percent = (share: number): string => `${Math.round(share * 100)} %`;

/** The line of a change of hit points; null where nothing that may be told changed. */
export function hpLine(tokenId: string, name: string, before: SeenHp, now: SeenHp): FightLine | null {
  if (before.current !== undefined && now.current !== undefined) {
    const change = now.current - before.current;
    if (change === 0) return null;
    const left = `${now.current}${now.max !== undefined ? ` de ${now.max}` : ''}`;
    return change < 0
      ? { kind: 'damage', text: `${name} pierde ${-change} PG (le quedan ${left})`, hp: { tokenId, before } }
      : { kind: 'heal', text: `${name} recupera ${change} PG (tiene ${left})`, hp: { tokenId, before } };
  }
  // Numbers that were shown or hidden meanwhile are no change of the hit points.
  if (before.current !== undefined || now.current !== undefined || before.share === undefined || now.share === undefined || before.share === now.share) return null;
  return now.share < before.share
    ? { kind: 'damage', text: `${name} recibe daño (le queda un ${percent(now.share)})`, hp: { tokenId, before } }
    : { kind: 'heal', text: `${name} se cura (tiene un ${percent(now.share)})`, hp: { tokenId, before } };
}

function fighterLines(tokenId: string, before: FighterState, now: FighterState): FightLine[] {
  const lines: FightLine[] = [];
  const hp = before.hp && now.hp ? hpLine(tokenId, now.name, before.hp, now.hp) : null;
  if (hp) lines.push(hp);
  if (now.downed !== before.downed) lines.push(now.downed ? { kind: 'down', text: `${now.name} cae` } : { kind: 'up', text: `${now.name} vuelve a estar en pie` });
  for (const [id, name] of now.conditions) if (!before.conditions.has(id)) lines.push({ kind: 'condition', text: `${now.name} gana la condición ${name}` });
  for (const [id, name] of before.conditions) if (!now.conditions.has(id)) lines.push({ kind: 'condition', text: `${now.name} pierde la condición ${name}` });
  return lines;
}

/**
 * What happened between two moments of a fight, in order: what befell the fighters, then the round and the turn that
 * came. A token seen for the first time tells nothing, nor does anything outside a fight. `before` is null on a first
 * look: a fight running then is told as running.
 */
export function fightLines(before: FightState | null, now: FightState): FightLine[] {
  const lines: FightLine[] = [];
  const running = before?.active === true;
  if (running) {
    for (const [id, fighter] of now.fighters) {
      const earlier = before.fighters.get(id);
      if (earlier) lines.push(...fighterLines(id, earlier, fighter));
    }
  }
  if (!now.active) return running ? [...lines, { kind: 'end', text: 'Fin del combate' }] : lines;
  if (!running) lines.push({ kind: 'start', text: before ? '¡Empieza el combate!' : 'Combate en curso' });
  if (!running || before.round !== now.round) lines.push({ kind: 'round', text: `Ronda ${now.round}` });
  if (now.turn && (!running || before.turn?.key !== now.turn.key)) lines.push({ kind: 'turn', text: `Turno de ${now.turn.title}` });
  return lines;
}

/** The line of a roll: "Ana: Daga: 1d20+5 = 18, con ventaja". */
export function rollLine(entry: DiceLogEntry, name = entry.name): FightLine {
  const { ability } = entry;
  const who = ability && !name.endsWith(`: ${ability}`) ? `${name}: ${ability}` : name;
  const side = entry.advantage ? `, ${entry.advantage === 'advantage' ? 'con ventaja' : 'con desventaja'}` : '';
  const crit = entry.crit ? `, ${entry.crit === 'high' ? '¡crítico!' : 'pifia'}` : '';
  return { kind: 'roll', text: `${who}: ${entry.formula} = ${entry.total}${side}${crit}` };
}

/** `list` (newest first) with `entries` (newest first) added, each known id in its own place. */
export function mergeCombatLog(list: readonly CombatLogEntry[], entries: readonly CombatLogEntry[]): CombatLogEntry[] {
  const incoming = new Map(entries.map((entry) => [entry.id, entry]));
  const kept = list.map((entry) => incoming.get(entry.id) ?? entry);
  const known = new Set(list.map((entry) => entry.id));
  return [...entries.filter((entry) => !known.has(entry.id)), ...kept].slice(0, COMBAT_LOG_LIMITS.entries);
}

const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= max;

export function isCombatLogEntries(value: unknown): value is CombatLogEntry[] {
  return Array.isArray(value) && value.length <= COMBAT_LOG_LIMITS.entries && value.every((entry: unknown) => {
    if (typeof entry !== 'object' || entry === null) return false;
    const { id, kind, text, at } = entry as Record<string, unknown>;
    return isText(id, COMBAT_LOG_LIMITS.idLength) && (COMBAT_LINE_KINDS as readonly unknown[]).includes(kind)
      && isText(text, COMBAT_LOG_LIMITS.textLength) && typeof at === 'number' && Number.isFinite(at);
  });
}
