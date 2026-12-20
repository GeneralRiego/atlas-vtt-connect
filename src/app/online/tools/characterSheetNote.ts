/**
 * A character sheet as a note in the GM's vault: a readable page for the GM, and below it the sheet itself in a
 * `connect-character` JSON block, which is what is read back. The GM may edit the block by hand; whatever reads
 * wrong in it is left empty (`cleanCharacterSheet`), never refused.
 */
import { CHARACTER_LIMITS, COIN_KINDS, cleanCharacterSheet, type CharacterSheet } from './characterSheets';

const BLOCK = 'connect-character';
const BLOCK_PATTERN = new RegExp('```' + BLOCK + '[ \\t]*\\r?\\n([\\s\\S]*?)\\r?\\n```');

/** Markdown that a player's text cannot break: their text stays text in the readable part. */
function plain(text: string): string {
  return text.replace(/\r?\n/g, ' ').replace(/([\\`*_[\]<>#|~=])/g, '\\$1');
}

/** The note's text: a readable page and the sheet's block. */
export function characterNoteText(name: string, sheet: CharacterSheet): string {
  const lines: string[] = [`# ${plain(name)}`, '', '> Character sheet kept by Atlas VTT Connect. Players edit it from their sheet during a session; the block at the end is what is read back.', ''];
  const { details } = sheet;
  const facts = ([['Ancestry', details.ancestry], ['Class', details.className], ['Level', details.level], ['Background', details.background]] as const)
    .filter(([, value]) => value.trim().length > 0)
    .map(([label, value]) => `**${label}:** ${plain(value)}`);
  if (facts.length > 0) lines.push(facts.join(' · '), '');
  const coins = COIN_KINDS.filter((kind) => sheet.coins[kind] > 0).map((kind) => `${sheet.coins[kind]} ${kind}`);
  if (coins.length > 0) lines.push(`**Coins:** ${coins.join(', ')}`, '');
  if (sheet.inventory.length > 0) {
    lines.push('## Inventory', '');
    for (const item of sheet.inventory) lines.push(`- ${item.quantity > 1 ? `${item.quantity} × ` : ''}${plain(item.name || 'Item')}${item.note ? ` — ${plain(item.note)}` : ''}`);
    lines.push('');
  }
  if (sheet.features.length > 0) {
    lines.push('## Spells and features', '');
    for (const feature of sheet.features) lines.push(`- **${plain(feature.name || 'Feature')}**${feature.text ? `: ${plain(feature.text)}` : ''}`);
    lines.push('');
  }
  if (sheet.notes.trim().length > 0) {
    lines.push('## Notes', '');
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
  return `${cleaned || 'Character'}.md`;
}
