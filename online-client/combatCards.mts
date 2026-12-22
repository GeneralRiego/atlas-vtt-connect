// online-client/combatCards.mts
/** What a player can do in a fight, as the cards of their panel (`turnBarView.mts`): read from their two sheets, and the actions everyone has. */
import { mayHaveAdvantage, textParts, type SheetRollRef, type TokenSheet } from '../packages/atlas-host/src/sheets/sheets';
import { poolOf, type TurnAct, type TurnPool } from '../src/app/online/tools/turnRules';
import type { CharacterSheet } from '../src/app/online/tools/characterSheets';
import type { ToolIconName } from '../src/app/online/page/toolIcons';

export interface CombatCard {
  name: string;
  detail: string;
  icon: ToolIconName;
  pool: TurnPool;
  /** What a click does: a roll of the sheet (`attack`: it can have advantage), or something asked of the GM's side. */
  does: { roll: SheetRollRef; attack: boolean } | { act: TurnAct };
}

export interface CombatCards { weapons: CombatCard[]; actions: CombatCard[]; spells: CombatCard[]; items: CombatCard[] }

const use = (name: string, detail: string, icon: ToolIconName, pool: TurnPool = 'action'): CombatCard => ({ name, detail, icon, pool, does: { act: { act: 'use', pool, name } } });

/** The actions of D&D 2024 that need no sheet. */
const COMMON: readonly CombatCard[] = [
  { name: 'Correr', detail: 'Movimiento ×2', icon: 'footprints', pool: 'action', does: { act: { act: 'dash' } } },
  use('Destrabarse', 'Sin ataques de oportunidad', 'undo-2'),
  use('Esquivar', 'Desventaja al atacarte', 'shield'),
  use('Ayudar', 'Ventaja a un aliado', 'hand-helping'),
  use('Esconderse', 'Tira Sigilo en tu ficha', 'eye-off'),
  use('Preparar', 'Actúas luego como reacción', 'hourglass'),
  use('Buscar', 'Tira Percepción en tu ficha', 'search'),
];

const ACTION_SECTION = /acci[oó]n|reacci[oó]n|action/i;
const ATTACK = /ataque|impactar|attack|to hit/i;
/** Action Surge: it gives an action instead of costing one. */
const SURGE = /acci[oó]n s[uú]bita|action surge|una acci[oó]n (m[aá]s|extra)/i;

type Roll = { text: string; roll: number; formula: string };
const rollsOf = (text: string): Roll[] => textParts(text).filter((part): part is Roll => 'roll' in part);
const level = (text: string): string | undefined => /^(truco|nivel \d)/i.exec(text)?.[0];
const range = (text: string): string | undefined => /alcance\s+([\d.,/]+\s*(?:m|pies|ft)\b)/i.exec(text)?.[1];

/** The card of an entry with a text: its first roll that is an attack or no d20 (a "+5 a la CA" is nobody's roll), else its use; null for one that does nothing by itself. */
function entryCard(name: string, text: string, pool: TurnPool, refOf: (roll: Roll) => SheetRollRef, active: boolean): CombatCard | null {
  const rolls = rollsOf(text);
  const first = rolls.find((roll) => !mayHaveAdvantage(roll.formula) || ATTACK.test(text));
  if (SURGE.test(`${name} ${text}`)) return { name, detail: 'Una acción más', icon: 'sparkles', pool, does: { act: { act: 'gain', pool: 'action' } } };
  const attack = first !== undefined && mayHaveAdvantage(first.formula);
  const damage = attack ? rolls.find((roll) => roll.roll > first.roll && !mayHaveAdvantage(roll.formula)) : undefined;
  const detail = [level(text), first?.text, damage?.text, range(text)].filter((part) => part !== undefined).join(' · ');
  if (first) return { name, detail, icon: 'wand-sparkles', pool, does: { roll: refOf(first), attack } };
  return active || level(text) !== undefined || ACTION_SECTION.test(text) ? use(name, detail || text.slice(0, 40), 'wand-sparkles', pool) : null;
}

export function combatCards(entry: Pick<TokenSheet, 'sheet'> | undefined, character: CharacterSheet | undefined): CombatCards {
  const cards: CombatCards = { weapons: [], actions: [...COMMON], spells: [], items: [] };
  entry?.sheet?.sections.forEach((section, sectionIndex) => section.items.forEach((item, itemIndex) => {
    const active = ACTION_SECTION.test(section.title);
    const card = entryCard(item.name || section.title, item.desc, poolOf(section.title), ({ roll, text }) => ({ kind: 'text', section: sectionIndex, item: itemIndex, index: roll, text }), active);
    if (!card || (!active && !('roll' in card.does))) return;
    // A spell's attack stands with the spells.
    if (active && 'roll' in card.does && card.does.attack && !/conjuro|spell/i.test(item.desc)) cards.weapons.push({ ...card, icon: 'swords' });
    else cards.spells.push(card);
  }));
  character?.features.forEach((feature, item) => {
    const card = entryCard(feature.name || 'Sin nombre', feature.text, poolOf(feature.text), ({ roll, text }) => ({ kind: 'feature', item, index: roll, text }), false);
    if (card) cards.spells.push(card);
  });
  character?.inventory.forEach((item) => {
    // Drinking a potion is a bonus action.
    if (item.name && item.quantity > 0) cards.items.push({ ...use(item.name, [item.quantity > 1 ? `×${item.quantity}` : '', item.note].filter(Boolean).join(' · '), 'package', /poci[oó]n|potion/i.test(item.name) ? 'bonus' : 'action') });
  });
  return cards;
}
