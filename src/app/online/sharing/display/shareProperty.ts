/**
 * What the `atlas-share` property says, as labels in the colours of the share tags, and in one line who it
 * reaches. Every entry is read by the filter's own parser (`parseShareRule`) and every name through the
 * people list, the way `audience.ruleReaches` reads them, so the labels never disagree with what is shared.
 */
import type { NameResolver } from '../model/audience';
import { parseShareRule } from '../model/shareRule';
import type { TagTone } from './tagDisplay';

/** `not-met`: a name added before meeting them. `unrecognised`: an entry Atlas cannot read, or a name it does not know. */
export type ShareEntryStatus = 'ok' | 'not-met' | 'unrecognised';

export interface ShareEntryLabel {
  tone: TagTone;
  text: string;
  status: ShareEntryStatus;
  /** Why it is not plain (shown under the property); null when it is. */
  reason: string | null;
}

/** One entry of the property: `entry` is its text when it is a string (a list pill shows that text). */
export interface ShareItemView {
  entry: string | null;
  labels: ShareEntryLabel[];
}

export interface SharePropertyView {
  items: ShareItemView[];
  /** "Shared with: everyone except Dave". */
  summary: string;
}

export const UNRECOGNISED_LABEL = 'No reconocido';
export const NOT_MET = 'not met yet';

const known = (name: string, people: NameResolver, every: boolean): boolean =>
  (every && people.allByName ? people.allByName(name).length : people.byName(name) ? 1 : 0) > 0;

function nameLabel(kind: 'only' | 'except', name: string, people: NameResolver): ShareEntryLabel {
  const text = `${kind === 'only' ? 'Solo' : 'Menos'} ${name}`;
  if (known(name, people, kind === 'except')) return { tone: kind, text, status: 'ok', reason: null };
  if (people.isPlaceholder?.(name)) {
    const reason = kind === 'only'
      ? `${name}: ${NOT_MET}. Recibirá la nota cuando coincidáis.`
      : `${name}: ${NOT_MET}. La nota no se comparte con nadie hasta que coincidáis.`;
    return { tone: kind, text: `${text} (${NOT_MET})`, status: 'not-met', reason };
  }
  const reason = kind === 'only' ? `No está en tu lista de personas: ${name}.` : `No está en tu lista de personas: ${name}. La nota no se comparte con nadie.`;
  return { tone: 'private', text, status: 'unrecognised', reason };
}

/** The labels of one entry of the property (a list item, or the whole value when it is not a list). */
export function shareItemLabels(item: unknown, people: NameResolver): ShareEntryLabel[] {
  const rule = parseShareRule(item);
  if (rule.unreadable) {
    return [{ tone: 'private', text: UNRECOGNISED_LABEL, status: 'unrecognised', reason: 'Atlas no puede leer esta entrada, así que la nota no se comparte con nadie.' }];
  }
  return [
    ...(rule.private ? [{ tone: 'private' as const, text: 'Privado', status: 'ok' as const, reason: null }] : []),
    ...(rule.public ? [{ tone: 'public' as const, text: 'Público', status: 'ok' as const, reason: null }] : []),
    ...rule.only.map((name) => nameLabel('only', name, people)),
    ...rule.except.map((name) => nameLabel('except', name, people)),
  ];
}

const listed = (names: readonly string[]): string => names.join(', ');

/** Who the whole value reaches, in the order `ruleReaches` decides it. */
export function shareSummary(value: unknown, people: NameResolver): string {
  const rule = parseShareRule(value);
  if (rule.unreadable) return 'Compartido con: nadie, no se ha podido leer una entrada';
  if (rule.private) return 'Compartido con: nadie (privado)';
  const blocking = rule.except.filter((name) => !known(name, people, true));
  if (blocking.length > 0) return `Compartido con: nadie hasta que ${listed(blocking)} ${blocking.length === 1 ? 'esté' : 'estén'} en tu lista de personas`;
  if (rule.public) return rule.except.length > 0 ? `Compartido con: todos menos ${listed(rule.except)}` : 'Compartido con: todos los de tus sesiones';
  const excepted = (name: string): boolean => rule.except.some((other) => other.toLowerCase() === name.toLowerCase());
  const reached = rule.only.filter((name) => known(name, people, false) && !excepted(name));
  if (reached.length > 0) return `Compartido con: ${listed(reached)}`;
  return rule.except.length > 0 && rule.only.length === 0 ? 'Compartido con: nadie (añade public para compartir con todos menos ellos)' : 'Compartido con: nadie';
}

/** The property's entries with their labels, and its summary. */
export function sharePropertyView(value: unknown, people: NameResolver): SharePropertyView {
  const items = value === undefined || value === null ? [] : Array.isArray(value) ? value : [value];
  return {
    items: items.map((item: unknown) => ({ entry: typeof item === 'string' ? item : null, labels: shareItemLabels(item, people) })),
    summary: shareSummary(value, people),
  };
}
