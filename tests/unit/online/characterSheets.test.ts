import { describe, expect, it } from 'vitest';
import { decodeControl, encodeControl, PLAYER_MESSAGE_TYPES, type ControlMessage } from '../../../src/app/online/protocol';
import {
  CHARACTER_LIMITS, characterKey, cleanCharacterSheet, emptyCharacterSheet, isCharacterSheet, isCharacterSheetEntries, type CharacterSheet,
} from '../../../src/app/online/tools/characterSheets';
import { characterFileName, characterNoteText, parseCharacterNote } from '../../../src/app/online/tools/characterSheetNote';
import { CharacterSheetStore, type CharacterFiles } from '../../../src/app/online/tools/CharacterSheetStore';

function anna(): CharacterSheet {
  const sheet = emptyCharacterSheet();
  sheet.details = { ancestry: 'Elf', className: 'Wizard', level: '3', background: 'Sage' };
  sheet.coins.gp = 42;
  sheet.inventory = [{ name: 'Rope', quantity: 1, note: '50 ft' }, { name: 'Torch', quantity: 5, note: '' }];
  sheet.uses = [{ name: 'Espacios de nivel 1', max: 4, used: 1 }];
  sheet.features = [{ name: 'Magic Missile', text: '3 darts, 1d4+1 each' }];
  sheet.notes = 'Owes the innkeeper.\nAfraid of `spiders`.';
  return sheet;
}

describe('character sheets', () => {
  it('take a whole sheet inside the limits, and refuse anything else', () => {
    expect(isCharacterSheet(anna())).toBe(true);
    expect(isCharacterSheet({ ...anna(), notes: 'x'.repeat(CHARACTER_LIMITS.notes + 1) })).toBe(false);
    expect(isCharacterSheet({ ...anna(), coins: { ...anna().coins, gp: -1 } })).toBe(false);
    expect(isCharacterSheet({ ...anna(), coins: { ...anna().coins, gp: 1.5 } })).toBe(false);
    expect(isCharacterSheet({ ...anna(), inventory: [{ name: 'Rope' }] })).toBe(false);
    expect(isCharacterSheet({ ...anna(), inventory: Array.from({ length: CHARACTER_LIMITS.items + 1 }, () => ({ name: '', quantity: 1, note: '' })) })).toBe(false);
    expect(isCharacterSheet({ ...anna(), uses: [{ name: 'Furia', max: 2, used: 3 }] })).toBe(false);
    expect(isCharacterSheet({ ...anna(), uses: [{ name: 'Furia', max: CHARACTER_LIMITS.boxes + 1, used: 0 }] })).toBe(false);
    const { notes: _notes, ...withoutNotes } = anna();
    expect(isCharacterSheet(withoutNotes)).toBe(false);
    expect(isCharacterSheetEntries([{ tokenId: 'hero', name: 'Anna', sheet: anna() }])).toBe(true);
    expect(isCharacterSheetEntries([{ tokenId: '', name: 'Anna', sheet: anna() }])).toBe(false);
  });

  it('clean whatever a hand-edited note holds into a sheet, keeping what fits', () => {
    const cleaned = cleanCharacterSheet({
      details: { className: 'Rogue', level: 4 },
      coins: { gp: '12', sp: -3, cp: 2.7 },
      inventory: [{ name: 'Dagger' }, 'junk', { name: 'x'.repeat(500), quantity: 2 }],
      uses: [{ name: 'Furia', max: '3', used: 9 }, { name: 'Sin máximo' }],
      notes: 7,
    });
    expect(cleaned.details).toEqual({ ancestry: '', className: 'Rogue', level: '4', background: '' });
    expect(cleaned.coins).toEqual({ cp: 2, sp: 0, ep: 0, gp: 12, pp: 0 });
    expect(cleaned.inventory).toEqual([{ name: 'Dagger', quantity: 1, note: '' }, { name: 'x'.repeat(CHARACTER_LIMITS.short), quantity: 2, note: '' }]);
    expect(cleaned.uses).toEqual([{ name: 'Furia', max: 3, used: 3 }, { name: 'Sin máximo', max: 1, used: 0 }]);
    expect(cleaned.notes).toBe('');
    expect(isCharacterSheet(cleaned)).toBe(true);
    expect(cleanCharacterSheet(null)).toEqual(emptyCharacterSheet());
  });

  it('belong to a character by name, whatever its case and spacing', () => {
    expect(characterKey('  Anna   the Brave ')).toBe('anna the brave');
    expect(characterKey('ANNA THE BRAVE')).toBe(characterKey('anna the brave'));
    expect(characterKey('   ')).toBeNull();
    expect(characterKey(null)).toBeNull();
  });

  it('travel as their own messages, and only the edit comes from players', () => {
    const sheets: ControlMessage = { v: 1, type: 'character-sheets', entries: [{ tokenId: 'hero', name: 'Anna', sheet: anna() }] };
    const edit: ControlMessage = { v: 1, type: 'character-sheet-edit', tokenId: 'hero', sheet: anna() };
    expect(decodeControl(encodeControl(sheets))).toEqual({ kind: 'message', message: sheets });
    expect(decodeControl(encodeControl(edit))).toEqual({ kind: 'message', message: edit });
    expect(decodeControl(JSON.stringify({ ...edit, sheet: { notes: 'hi' } }))).toEqual({ kind: 'invalid', reason: 'bad-character-sheet-edit' });
    expect(PLAYER_MESSAGE_TYPES.has('character-sheet-edit')).toBe(true);
    expect(PLAYER_MESSAGE_TYPES.has('character-sheets')).toBe(false);
    // An older page knows neither, and ignores them.
    expect(decodeControl(encodeControl(sheets), new Set(['token-sheets']))).toEqual({ kind: 'ignored' });
  });
});

describe('character sheet notes', () => {
  it('read back exactly the sheet they were written from, backticks and all', () => {
    const text = characterNoteText('Anna', anna());
    expect(parseCharacterNote(text)).toEqual(anna());
    // The block is the only fence: a player's backticks are escaped in it.
    expect(text.match(/```/g)).toHaveLength(2);
  });

  it('show the GM a readable page in which a player\'s text stays text', () => {
    const sheet = anna();
    sheet.inventory.push({ name: '# [[Secret]] <b>', quantity: 1, note: '' });
    const text = characterNoteText('Anna', sheet);
    expect(text).toContain('**Clase:** Wizard');
    expect(text).toContain('**Monedas:** 42 PO');
    expect(text).toContain('- 5 × Torch');
    expect(text).toContain('- Espacios de nivel 1: 1 de 4 gastados');
    expect(text).toContain('\\# \\[\\[Secret\\]\\] \\<b\\>');
    // The readable part, above the block (whose JSON holds the text as it was typed).
    expect(text.slice(0, text.indexOf('```'))).not.toContain('[[Secret]]');
  });

  it('read a hand-edited block, and nothing from a note without one', () => {
    expect(parseCharacterNote('# Anna\n\n```connect-character\n{"coins":{"gp":5}}\n```\n')?.coins.gp).toBe(5);
    expect(parseCharacterNote('# Anna\n\nNo sheet here.')).toBeNull();
    expect(parseCharacterNote('```connect-character\n{ broken\n```')).toBeNull();
  });

  it('are named after the character, without what a path cannot hold', () => {
    expect(characterFileName('Anna')).toBe('Anna.md');
    expect(characterFileName('A/B: "C"?')).toBe('A B C.md');
    expect(characterFileName('///')).toBe('Personaje.md');
  });
});

function memoryFiles(initial: Record<string, string> = {}) {
  const files = new Map(Object.entries(initial));
  const listeners = new Set<(path: string) => void>();
  const api: CharacterFiles = {
    read: async (path) => files.get(path) ?? null,
    write: async (path, text) => { files.set(path, text); for (const listener of listeners) listener(path); },
    onChange: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
  };
  const editByHand = (path: string, text: string): void => {
    files.set(path, text);
    for (const listener of listeners) listener(path);
  };
  return { files, api, editByHand };
}

describe('the character sheet store', () => {
  it('reads a note once, and gives an empty sheet for a character without one', async () => {
    const memory = memoryFiles({ 'Sheets/Anna.md': characterNoteText('Anna', anna()) });
    const store = new CharacterSheetStore(() => 'Sheets', memory.api);
    expect(store.peek('Anna')).toBeUndefined();
    expect(await store.load('Anna')).toEqual(anna());
    expect(store.peek('ANNA')).toEqual(anna());
    expect(await store.load('Ben')).toEqual(emptyCharacterSheet());
  });

  it('keeps a save at once and writes it to the character\'s note', async () => {
    const memory = memoryFiles();
    const store = new CharacterSheetStore(() => 'Sheets/', memory.api);
    const saving = store.save('Anna', anna());
    expect(store.peek('anna')).toEqual(anna());
    await saving;
    expect(parseCharacterNote(memory.files.get('Sheets/Anna.md') ?? '')).toEqual(anna());
  });

  it('writes saves in order, the last one last', async () => {
    const memory = memoryFiles();
    const store = new CharacterSheetStore(() => 'Sheets', memory.api);
    const first = anna();
    const second = { ...anna(), notes: 'Later' };
    void store.save('Anna', first);
    await store.save('Anna', second);
    expect(parseCharacterNote(memory.files.get('Sheets/Anna.md') ?? '')?.notes).toBe('Later');
  });

  it('reads the GM\'s hand edits and tells its listeners, but not its own writes', async () => {
    const memory = memoryFiles();
    const store = new CharacterSheetStore(() => 'Sheets', memory.api);
    const heard: string[] = [];
    store.onChange((key) => heard.push(key));
    await store.save('Anna', anna());
    await Promise.resolve();
    expect(heard).toEqual([]);
    memory.editByHand('Sheets/Anna.md', characterNoteText('Anna', { ...anna(), notes: 'Edited by the GM' }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(heard).toEqual(['anna']);
    expect(store.peek('Anna')?.notes).toBe('Edited by the GM');
  });

  it('keeps going after a write fails', async () => {
    let fail = true;
    const written: string[] = [];
    const store = new CharacterSheetStore(() => 'Sheets', {
      read: async () => null,
      write: async (path) => { if (fail) { fail = false; throw new Error('disk full'); } written.push(path); },
    });
    const warn = console.warn;
    console.warn = () => undefined;
    try {
      await store.save('Anna', anna());
      await store.save('Ben', anna());
    } finally {
      console.warn = warn;
    }
    expect(written).toEqual(['Sheets/Ben.md']);
  });
});
