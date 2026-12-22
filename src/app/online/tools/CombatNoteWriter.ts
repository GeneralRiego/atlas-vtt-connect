/**
 * The GM's combat log as notes: one per fight, in a folder of the vault, written a moment after each change. A note is
 * no longer touched once its fight has ended, so the GM can edit it then.
 */
import type { CharacterFiles } from './CharacterSheetStore';
import type { CombatNotes } from './CombatLogHost';
import type { CombatLogEntry } from './combatLog';

/** Where the GM finds the fights: a folder at the vault's root. */
export const COMBAT_LOG_FOLDER = 'Historial de combate';
const WRITE_DELAY_MS = 1000;

interface Fight {
  path: string;
  title: string;
  /** Oldest first. */
  lines: CombatLogEntry[];
  timer: number | null;
}

const two = (value: number): string => String(value).padStart(2, '0');
const mapName = (mapPath: string): string => (mapPath.split('/').pop() ?? '').replace(/\.[^.]*$/, '') || 'Mapa';

/** Names come from players and maps: nothing in them is markup in the note. */
const plain = (text: string): string => text.replace(/[\\`*_[\]<>#|~=$%]/g, '\\$&');

export function combatNoteText(title: string, lines: readonly CombatLogEntry[]): string {
  const body = lines.map(({ kind, text, at }) => {
    if (kind === 'round') return `\n## ${plain(text)}\n`;
    if (kind === 'turn') return `\n**${plain(text)}**\n`;
    if (kind === 'start' || kind === 'end') return `\n*${plain(text)}*\n`;
    const time = new Date(at);
    return `- ${two(time.getHours())}:${two(time.getMinutes())} ${kind === 'down' ? `**${plain(text)}**` : plain(text)}`;
  });
  return `# ${plain(title)}\n${body.join('\n')}\n`.replace(/\n{3,}/g, '\n\n');
}

export class CombatNoteWriter implements CombatNotes {
  /** The running fight of each map. */
  private readonly fights = new Map<string, Fight>();
  private writing: Promise<void> = Promise.resolve();

  constructor(private readonly files: Pick<CharacterFiles, 'write'>) {}

  lines(mapPath: string, entries: readonly CombatLogEntry[]): void {
    for (const entry of [...entries].reverse()) {
      if (entry.kind === 'start') this.begin(mapPath, entry.at);
      const fight = this.fights.get(mapPath);
      if (!fight) continue;
      const known = fight.lines.findIndex((line) => line.id === entry.id);
      if (known === -1) fight.lines.push(entry);
      else fight.lines[known] = entry;
      if (entry.kind === 'end') {
        this.write(fight);
        this.fights.delete(mapPath);
      } else fight.timer ??= window.setTimeout(() => this.write(fight), WRITE_DELAY_MS);
    }
  }

  stop(): void {
    for (const fight of this.fights.values()) if (fight.timer !== null) this.write(fight);
    this.fights.clear();
  }

  /** Waits for the writes started so far. */
  flush(): Promise<void> {
    return this.writing;
  }

  private begin(mapPath: string, at: number): void {
    const time = new Date(at);
    const day = `${time.getFullYear()}-${two(time.getMonth() + 1)}-${two(time.getDate())}`;
    // To the second, so a fight never takes the place of an earlier one's note.
    const title = `${day} ${two(time.getHours())}.${two(time.getMinutes())}.${two(time.getSeconds())} ${mapName(mapPath)}`;
    this.fights.set(mapPath, { path: `${COMBAT_LOG_FOLDER}/${title}.md`, title: `Combate en ${mapName(mapPath)}`, lines: [], timer: null });
  }

  private write(fight: Fight): void {
    if (fight.timer !== null) window.clearTimeout(fight.timer);
    fight.timer = null;
    const text = combatNoteText(fight.title, fight.lines);
    this.writing = this.writing.then(() => this.files.write(fight.path, text))
      .catch((error: unknown) => console.warn('[Atlas VTT Connect] Could not save the combat log:', error));
  }
}
