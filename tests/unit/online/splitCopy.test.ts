import { describe, expect, it } from 'vitest';
import {
  badge, CAP_NOTE, capPanelNote, closedNotice, couldntOpen, diceRollerLabel, EVERYONE_BACK_COMMAND, EVERYONE_BACK_LABEL,
  NO_PLAYERS_ROW, PAUSED_BANNER, PRESENT_TO_HEADING, rowLabel,
  sceneChip, splitStatus, UPDATE_ATLAS_NOTE,
} from '../../../src/app/online/split/splitCopy';

/** Words that keep their capitals mid-sentence: the test's player and scene names, and proper nouns. */
const PROPER = new Set(['Anna', 'Ben', 'Cara', 'Dan', 'Eve', 'Cave', 'Tower', 'GM', 'Atlas', 'VTT']);

function expectSentenceCase(text: string): void {
  for (const sentence of text.split(/(?<=[.!?])\s+/)) expectSentence(sentence, text);
}

function expectSentence(sentence: string, text: string): void {
  const words = sentence.split(/\s+/).map((word) => word.replace(/[^\p{L}']/gu, '')).filter((word) => word.length > 0);
  const [first, ...rest] = words;
  if (first !== undefined && /^\p{L}/u.test(sentence)) expect(first[0], text).toBe(first[0]!.toUpperCase());
  for (const word of rest) if (!PROPER.has(word)) expect(word, `"${word}" in "${text}"`).toBe(word.toLowerCase());
}

describe('the split party wording', () => {
  it('writes every label in sentence case', () => {
    const texts = [
      PRESENT_TO_HEADING,
      rowLabel('Anna', { kind: 'here' }, false), rowLabel('Anna', { kind: 'on', scene: 'Tower' }, true), rowLabel('Anna', { kind: 'no-scene' }, false),
      NO_PLAYERS_ROW, EVERYONE_BACK_LABEL, EVERYONE_BACK_COMMAND, CAP_NOTE, capPanelNote(), splitStatus(1), splitStatus(2),
      sceneChip('Cave'), closedNotice(['Anna', 'Ben'], 'Cave'), PAUSED_BANNER, UPDATE_ATLAS_NOTE, couldntOpen('Cave'), badge(1), badge(3),
      diceRollerLabel('Anna', 'Cave'),
    ];
    for (const text of texts) expectSentenceCase(text);
  });

  it('labels the menus and their rows', () => {
    expect(PRESENT_TO_HEADING).toBe('Mostrar a');
    expect(rowLabel('Anna', { kind: 'here' }, false)).toBe('Anna');
    expect(rowLabel('Anna', { kind: 'on', scene: 'Cave' }, false)).toBe('Anna · on Cave');
    expect(rowLabel('Anna', { kind: 'no-scene' }, false)).toBe('Anna · no scene');
    expect(rowLabel('Anna', { kind: 'here' }, true)).toBe('Anna · disconnected');
    expect(rowLabel('Anna', { kind: 'on', scene: 'Cave' }, true)).toBe('Anna · on Cave · disconnected');
    expect(NO_PLAYERS_ROW).toBe('No hay jugadores conectados');
    expect(EVERYONE_BACK_LABEL).toBe('Todos de vuelta a la escena mostrada');
    expect(EVERYONE_BACK_COMMAND).toBe('Traer a todos los jugadores a la escena mostrada');
  });

  it('states the cap, the split and the notices', () => {
    expect(CAP_NOTE).toBe('Como máximo 4 escenas a la vez');
    expect(capPanelNote()).toBe('Los jugadores están en 4 escenas, el máximo. Trae a alguien de vuelta para liberar una.');
    expect(splitStatus(1)).toBe('1 jugador está en otra escena.');
    expect(splitStatus(2)).toBe('2 jugadores están en otras escenas.');
    expect(sceneChip('Cave')).toBe('En Cave');
    expect(closedNotice(['Anna'], 'Cave')).toBe('De vuelta en la escena mostrada: Anna. Se ha cerrado Cave.');
    expect(closedNotice(['Anna', 'Ben'], 'Cave')).toBe('De vuelta en la escena mostrada: Anna y Ben. Se ha cerrado Cave.');
    expect(closedNotice(['Anna', 'Ben', 'Cara'], 'Cave')).toBe('De vuelta en la escena mostrada: Anna, Ben y Cara. Se ha cerrado Cave.');
    expect(PAUSED_BANNER).toBe("El máster está en otra escena. No puedes mover tokens hasta que vuelva.");
    expect(UPDATE_ATLAS_NOTE).toBe('Actualiza Atlas VTT para mostrar escenas distintas a cada jugador.');
    expect(couldntOpen('Cave')).toBe("Couldn't open Cave.");
    expect(badge(1)).toBe('1 player');
    expect(badge(3)).toBe('3 players');
    expect(diceRollerLabel('Anna', 'Cave')).toBe('Anna · Cave');
  });
});
