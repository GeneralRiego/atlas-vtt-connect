import { describe, expect, it, vi } from 'vitest';
import type { SessionHandler, SessionPlayer } from '../../../src/app/online/GmSession';
import { TokenControl } from '../../../src/app/online/control/TokenControl';
import type { ControlMessage } from '../../../src/app/online/protocol';
import type { SheetRollRef } from '../../../packages/atlas-host/src/sheets/sheets';
import { CharacterSheetHost } from '../../../src/app/online/tools/CharacterSheetHost';
import { CharacterSheetStore } from '../../../src/app/online/tools/CharacterSheetStore';
import { characterNoteText } from '../../../src/app/online/tools/characterSheetNote';
import { CHARACTER_LIMITS, emptyCharacterSheet, type CharacterSheet } from '../../../src/app/online/tools/characterSheets';

const ANA: SessionPlayer = { playerId: 'p1', name: 'Ana', status: 'admitted' };
const BEN: SessionPlayer = { playerId: 'p2', name: 'Ben', status: 'admitted' };

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function sheetWith(notes: string): CharacterSheet {
  return { ...emptyCharacterSheet(), notes };
}

function world(initial: Record<string, string> = {}) {
  const sent: Array<[string, ControlMessage]> = [];
  let handler: SessionHandler | null = null;
  const files = new Map(Object.entries(initial));
  const tokens: Record<string, unknown> = {
    hero: { id: 'hero', kind: 'character', x: 0, y: 0, imagePath: 'a.png', name: 'Anna' },
    twin: { id: 'twin', kind: 'character', x: 0, y: 0, imagePath: 'a.png', name: 'anna' },
    ogre: { id: 'ogre', kind: 'character', x: 0, y: 0, imagePath: 'b.png', name: 'Ogre' },
    nameless: { id: 'nameless', kind: 'character', x: 0, y: 0, imagePath: 'c.png' },
  };
  const shown: Record<string, unknown> = { hero: {}, twin: {}, ogre: {}, nameless: {} };
  const slotListeners: Array<(change: never) => void> = [];
  const control = new TokenControl();
  const store = new CharacterSheetStore(() => 'Sheets', {
    read: async (path) => files.get(path) ?? null,
    write: async (path, text) => { files.set(path, text); },
  });
  let clock = 0;
  const rollFor = vi.fn(() => true);
  const host = new CharacterSheetHost({
    session: {
      use: (h: SessionHandler) => { handler = h; return () => { handler = null; }; },
      send: (playerId: string, message: ControlMessage) => { sent.push([playerId, message]); },
      getPlayers: () => [ANA, BEN],
    } as never,
    control,
    projection: {
      slotOf: () => ({ sceneId: 's1', lastSent: { tokens: shown }, mapPath: 'm.atlasmap' }),
      shownSnapshot: () => ({ objects: { tokens } }),
      audience: () => ['p1', 'p2'],
      onSlotChange: (listener: (change: never) => void) => { slotListeners.push(listener); return () => undefined; },
    } as never,
    sheets: store,
    rollFor,
    now: () => clock,
  });
  host.start();
  const sheetsFor = (playerId: string) => sent.filter(([to, message]) => to === playerId && message.type === 'character-sheets')
    .map(([, message]) => (message as Extract<ControlMessage, { type: 'character-sheets' }>).entries);
  const edit = (player: SessionPlayer, tokenId: string, sheet: CharacterSheet): void => {
    handler?.onMessage?.(player, { v: 1, type: 'character-sheet-edit', tokenId, sheet });
  };
  const roll = (player: SessionPlayer, tokenId: string, ref: SheetRollRef): void => { handler?.onMessage?.(player, { v: 1, type: 'sheet-roll', tokenId, roll: ref }); };
  return { rollFor, roll, host, control, sent, files, tokens, shown, sheetsFor, edit, advance: (ms: number) => { clock += ms; } };
}

describe("players' character sheets", () => {
  it("sends a player the sheet of each character they control, once it is read from the GM's note", async () => {
    const w = world({ 'Sheets/Anna.md': characterNoteText('Anna', sheetWith('From the vault')) });
    w.control.set('hero', 'p1', true);
    // Not sent before the note is read: an empty sheet would flash first.
    expect(w.sheetsFor('p1')).toEqual([]);
    await settle();
    expect(w.sheetsFor('p1')).toEqual([[{ tokenId: 'hero', name: 'Anna', sheet: sheetWith('From the vault') }]]);
    expect(w.sheetsFor('p2')).toEqual([]);
  });

  it('gives a character without a note an empty sheet, and none to a token without a name', async () => {
    const w = world();
    w.control.set('ogre', 'p1', true);
    w.control.set('nameless', 'p1', true);
    await settle();
    expect(w.sheetsFor('p1').at(-1)).toEqual([{ tokenId: 'ogre', name: 'Ogre', sheet: emptyCharacterSheet() }]);
  });

  it("keeps a player's edit, writes it to the note, and sends it to everyone who has that character", async () => {
    const w = world();
    w.control.set('hero', 'p1', true);
    w.control.set('twin', 'p2', true);
    await settle();
    w.edit(ANA, 'hero', sheetWith('Owes the innkeeper'));
    expect(w.sheetsFor('p1').at(-1)?.[0]?.sheet.notes).toBe('Owes the innkeeper');
    // Ben's token is the same character, by name.
    expect(w.sheetsFor('p2').at(-1)?.[0]).toEqual({ tokenId: 'twin', name: 'anna', sheet: sheetWith('Owes the innkeeper') });
    await settle();
    expect(w.files.get('Sheets/Anna.md')).toContain('Owes the innkeeper');
  });

  it('refuses an edit of a token the player does not control, or their scene does not show', async () => {
    const w = world();
    w.control.set('hero', 'p1', true);
    w.control.set('ogre', 'p2', true);
    await settle();
    w.edit(BEN, 'hero', sheetWith('Ben was here'));
    delete w.shown.ogre;
    w.edit(BEN, 'ogre', sheetWith('Hidden ogre'));
    await settle();
    expect(JSON.stringify(w.sent)).not.toContain('Ben was here');
    expect(JSON.stringify(w.sent)).not.toContain('Hidden ogre');
    expect([...w.files.keys()]).toEqual([]);
  });

  it('takes at most a few edits a second from one player', async () => {
    const w = world();
    w.control.set('hero', 'p1', true);
    await settle();
    for (let index = 0; index <= CHARACTER_LIMITS.editsPerSecond; index++) w.edit(ANA, 'hero', sheetWith(`edit ${index}`));
    expect(w.sheetsFor('p1').at(-1)?.[0]?.sheet.notes).toBe(`edit ${CHARACTER_LIMITS.editsPerSecond - 1}`);
    w.advance(1000);
    w.edit(ANA, 'hero', sheetWith('a second later'));
    expect(w.sheetsFor('p1').at(-1)?.[0]?.sheet.notes).toBe('a second later');
  });

  it('sends nothing twice, an empty list once control is taken, and nothing after it stops', async () => {
    const w = world();
    w.control.set('hero', 'p1', true);
    await settle();
    const count = w.sheetsFor('p1').length;
    w.control.set('ogre', 'p2', true);
    expect(w.sheetsFor('p1')).toHaveLength(count);
    w.control.set('hero', 'p1', false);
    expect(w.sheetsFor('p1').at(-1)).toEqual([]);
    w.host.stop();
    w.control.set('hero', 'p1', true);
    await settle();
    expect(w.sheetsFor('p1').at(-1)).toEqual([]);
  });

  it("rolls the dice of a spell from the GM's copy, named after it, and only as that copy has them", async () => {
    const sheet = { ...emptyCharacterSheet(), features: [{ name: 'Rayo de fuego', text: 'Ataque +5. Daño 1d10 de fuego.' }] };
    const w = world({ 'Sheets/Anna.md': characterNoteText('Anna', sheet) });
    w.control.set('hero', 'p1', true);
    await settle();
    w.roll(ANA, 'hero', { kind: 'feature', item: 0, index: 0, text: '+5', side: 'advantage' });
    expect(w.rollFor).toHaveBeenLastCalledWith(ANA, '+5', { abilityName: 'Rayo de fuego', advantage: 'advantage' });
    w.roll(ANA, 'hero', { kind: 'feature', item: 0, index: 1, text: '1d10' });
    expect(w.rollFor).toHaveBeenLastCalledWith(ANA, '1d10', { abilityName: 'Rayo de fuego' });
    w.advance(5000);
    w.rollFor.mockClear();
    // Other text there, no such entry, and a player who does not control the token: nothing is rolled.
    w.roll(ANA, 'hero', { kind: 'feature', item: 0, index: 1, text: '9d10' });
    w.advance(5000);
    w.roll(ANA, 'hero', { kind: 'feature', item: 4, index: 0, text: '+5' });
    w.roll(BEN, 'hero', { kind: 'feature', item: 0, index: 0, text: '+5' });
    expect(w.rollFor).not.toHaveBeenCalled();
  });
});
