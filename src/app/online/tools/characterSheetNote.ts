/**
 * A character sheet as a note in the GM's vault: a readable page for the GM, and below it the sheet itself in a
 * `connect-character` JSON block, which is what is read back. The GM may edit the block by hand; whatever reads
 * wrong in it is left empty (`cleanCharacterSheet`), never refused.
 */
import { CHARACTER_LIMITS, COIN_KINDS, COIN_NAMES, cleanCharacterSheet, type CharacterSheet } from './characterSheets';

const BLOCK = 'connect-character';
const BLOCK_PATTERN = new RegExp('```' + BLOCK + '[ \\t]*\\r?\\n([\\s\\S]*?)\\r?\\n```');

/** Markdown that a player's text cannot break: their text stays text in the readable part. */
function plain(text: string): string {
  return text.replace(/\r?\n/g, ' ').replace(/([\\`*_[\]<>#|~=])/g, '\\$1');
}

/** The note's text: a readable page and the sheet's block. */
export function characterNoteText(name: string, sheet: CharacterSheet): string {
  const lines: string[] = [`# ${plain(name)}`, '', '> Ficha de personaje que guarda Atlas VTT Connect. El jugador la edita desde su ficha durante la partida; lo que se vuelve a leer es el bloque del final.', ''];
  const { details } = sheet;
  const facts = ([['Especie', details.ancestry], ['Clase', details.className], ['Nivel', details.level], ['Trasfondo', details.background]] as const)
    .filter(([, value]) => value.trim().length > 0)
    .map(([label, value]) => `**${label}:** ${plain(value)}`);
  if (facts.length > 0) lines.push(facts.join(' · '), '');
  const coins = COIN_KINDS.filter((kind) => sheet.coins[kind] > 0).map((kind) => `${sheet.coins[kind]} ${COIN_NAMES[kind]}`);
  if (coins.length > 0) lines.push(`**Monedas:** ${coins.join(', ')}`, '');
  if (sheet.inventory.length > 0) {
    lines.push('## Inventario', '');
    for (const item of sheet.inventory) lines.push(`- ${item.quantity > 1 ? `${item.quantity} × ` : ''}${plain(item.name || 'Objeto')}${item.note ? ` — ${plain(item.note)}` : ''}`);
    lines.push('');
  }
  if (sheet.uses.length > 0) {
    lines.push('## Espacios de conjuro y usos', '');
    for (const uses of sheet.uses) lines.push(`- ${plain(uses.name || 'Usos')}: ${uses.used} de ${uses.max} gastados`);
    lines.push('');
  }
  if (sheet.features.length > 0) {
    lines.push('## Conjuros y rasgos', '');
    for (const feature of sheet.features) lines.push(`- **${plain(feature.name || 'Rasgo')}**${feature.text ? `: ${plain(feature.text)}` : ''}`);
    lines.push('');
  }
  if (sheet.notes.trim().length > 0) {
    lines.push('## Notas', '');
    for (const line of sheet.notes.split(/\r?\n/)) lines.push(`> ${plain(line)}`);
    lines.push('');
  }
  // A player may type backticks, which would close the block early: inside JSON strings they are written as \u0060.
  const json = JSON.stringify(sheet, null, 2).replace(/`/g, '\\u0060');
  lines.push('```' + BLOCK, json, '```', '');
  return lines.join('\n');
}

/** The sheet a note holds; null when it has no `connect-character` block or the block is no JSON. */
export function parseCharacterNote(text: string): CharacterSheet | null {
  if (text.length > CHARACTER_LIMITS.notes * 20) return null;
  const match = BLOCK_PATTERN.exec(text);
  if (!match) return null;
  try {
    return cleanCharacterSheet(JSON.parse(match[1] ?? ''));
  } catch {
    return null;
  }
}

/** A file name for a character's note: its name without the characters a vault path cannot hold. */
export function characterFileName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CHARACTER_LIMITS.short);
  return `${cleaned || 'Personaje'}.md`;
}
