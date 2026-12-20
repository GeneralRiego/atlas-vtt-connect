/**
 * The GM's character sheets, one note per character in a folder of the vault (`characterSheetNote.ts`). Kept in
 * memory once read, so a session answers at once; each save is written to its note in order. A note the GM edits by
 * hand is read again, and its listeners hear of it.
 */
import { characterFileName, characterNoteText, parseCharacterNote } from './characterSheetNote';
import { characterKey, cleanCharacterSheet, emptyCharacterSheet, type CharacterSheet } from './characterSheets';

/** The vault, as the store needs it. Paths are vault paths. */
export interface CharacterFiles {
  /** The note's text, or null when there is none. */
  read(path: string): Promise<string | null>;
  /** Writes the note, making its folder where missing. */
  write(path: string, text: string): Promise<void>;
  /** Calls `listener` with the path of a note that changed on disk; returns the stop. */
  onChange?(listener: (path: string) => void): () => void;
}

interface Kept {
  path: string;
  name: string;
  sheet: CharacterSheet;
}

export class CharacterSheetStore {
  private readonly kept = new Map<string, Kept>();
  private readonly loading = new Map<string, Promise<CharacterSheet>>();
  /** The text this store last wrote to each path, so its own writes are not read back as the GM's edits. */
  private readonly written = new Map<string, string>();
  private writing: Promise<void> = Promise.resolve();
  private readonly listeners = new Set<(key: string) => void>();
  private stopWatching: (() => void) | null = null;

  constructor(private readonly folder: () => Promise<string> | string, private readonly files: CharacterFiles) {}

  /** The sheet of the character `name` if it has been read; undefined while it is not. */
  peek(name: string): CharacterSheet | undefined {
    const key = characterKey(name);
    return key ? this.kept.get(key)?.sheet : undefined;
  }

  /** The sheet of the character `name`, read from its note once; an empty one where there is no note yet. */
  load(name: string): Promise<CharacterSheet> {
    const key = characterKey(name);
    if (!key) return Promise.resolve(emptyCharacterSheet());
    const kept = this.kept.get(key);
    if (kept) return Promise.resolve(kept.sheet);
    const pending = this.loading.get(key);
    if (pending) return pending;
    const loaded = this.read(key, name).finally(() => this.loading.delete(key));
    this.loading.set(key, loaded);
    return loaded;
  }

  /** Keeps `sheet` as the character's now, and writes it to its note after the writes before it. */
  save(name: string, sheet: CharacterSheet): Promise<void> {
    const key = characterKey(name);
    if (!key) return Promise.resolve();
    const clean = cleanCharacterSheet(sheet);
    const kept = this.kept.get(key);
    const pathOf = async (): Promise<string> => kept?.path || this.pathFor(name);
    this.kept.set(key, { path: kept?.path ?? '', name: kept?.name ?? name, sheet: clean });
    const write = this.writing.then(async () => {
      const path = await pathOf();
      const now = this.kept.get(key);
      if (now) now.path = path;
      const text = characterNoteText(now?.name ?? name, clean);
      this.written.set(path, text);
      await this.files.write(path, text);
    });
    // One failed write must not stop the ones after it.
    this.writing = write.catch((error: unknown) => console.warn('[Atlas VTT Connect] Could not save a character sheet:', error));
    return this.writing;
  }

  /** Calls `listener` with a character's key when the GM edited its note by hand; returns the stop. */
  onChange(listener: (key: string) => void): () => void {
    this.listeners.add(listener);
    if (!this.stopWatching && this.files.onChange) this.stopWatching = this.files.onChange((path) => { void this.changed(path); });
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        this.stopWatching?.();
        this.stopWatching = null;
      }
    };
  }

  private async pathFor(name: string): Promise<string> {
    const folder = (await this.folder()).replace(/\/+$/, '');
    return folder ? `${folder}/${characterFileName(name)}` : characterFileName(name);
  }

  private async read(key: string, name: string): Promise<CharacterSheet> {
    const path = await this.pathFor(name);
    let sheet: CharacterSheet | null = null;
    try {
      const text = await this.files.read(path);
      sheet = text === null ? null : parseCharacterNote(text);
    } catch (error) {
      console.warn('[Atlas VTT Connect] Could not read a character sheet:', error);
    }
    // A save while it was read is newer than the note.
    const saved = this.kept.get(key);
    if (saved) return saved.sheet;
    const kept = { path, name, sheet: sheet ?? emptyCharacterSheet() };
    this.kept.set(key, kept);
    return kept.sheet;
  }

  private async changed(path: string): Promise<void> {
    const entry = [...this.kept.entries()].find(([, kept]) => kept.path === path);
    if (!entry) return;
    const [key, kept] = entry;
    let text: string | null;
    try {
      text = await this.files.read(path);
    } catch {
      return;
    }
    if (text === null || text === this.written.get(path)) return;
    const sheet = parseCharacterNote(text);
    if (!sheet) return;
    kept.sheet = sheet;
    this.written.set(path, text);
    for (const listener of this.listeners) listener(key);
  }
}
