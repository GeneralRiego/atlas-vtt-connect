/** The vault as the character sheet store reads and writes it (`CharacterSheetStore`): notes Obsidian indexes, so the GM can open them. */
import { normalizePath, TFile, type App, type TAbstractFile } from 'obsidian';
import { ensureFolder } from '../../plugin/vaultFolders';
import type { CharacterFiles } from '../tools/CharacterSheetStore';

/** Where the GM finds the character sheets: a folder at the vault's root. */
export const CHARACTER_SHEETS_FOLDER = 'Character sheets';

export function vaultCharacterFiles(app: App): CharacterFiles {
  const { vault } = app;
  return {
    read: async (path) => {
      const file = vault.getAbstractFileByPath(normalizePath(path));
      return file instanceof TFile ? vault.read(file) : null;
    },
    write: async (path, text) => {
      const normalized = normalizePath(path);
      const file = vault.getAbstractFileByPath(normalized);
      if (file instanceof TFile) {
        await vault.modify(file, text);
        return;
      }
      const folder = normalized.includes('/') ? normalized.slice(0, normalized.lastIndexOf('/')) : '';
      if (folder) await ensureFolder(app, folder);
      await vault.create(normalized, text);
    },
    onChange: (listener) => {
      const ref = vault.on('modify', (file: TAbstractFile) => listener(file.path));
      return () => vault.offref(ref);
    },
  };
}
