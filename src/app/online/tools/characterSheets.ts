/**
 * Character sheets: what a player keeps about their own character beside its stat block (details, coins, inventory,
 * uses to tick off, spells and features, notes). The GM keeps one per character name, as a note in the vault (`characterSheetNote.ts`);
 * the players who control a token of that name read and edit it (`character-sheets`, `character-sheet-edit`).
 *
 * Shared with the web player page: imports nothing. Everything here is plain text and numbers, never markup.
 */

export const CHARACTER_LIMITS = {
  /** A short field: a name, a class, a level. */
  short: 80,
  /** An item's or a feature's note. */
  text: 500,
  /** The free notes. */
  notes: 10_000,
  /** Items in the inventory. */
  items: 100,
  /** Spells and features. */
  features: 100,
  /** Uses to tick off: spell slots of a level, a feature's uses. */
  uses: 40,
  /** The boxes of one of them. */
  boxes: 40,
  /** A coin count or an item's quantity. */
  count: 9_999_999,
  /** Character sheets in one `character-sheets` message. */
  sheets: 8,
  /** Edits one player may send in a second. */
  editsPerSecond: 4,
} as const;

/** The most one sheet may take as JSON (UTF-8): several still fit one message to a player. */
export const CHARACTER_SHEET_MAX_BYTES = 64 * 1024;

/** A sheet's size as it travels: its JSON's UTF-8 bytes. */
export function characterSheetBytes(sheet: CharacterSheet): number {
  return new TextEncoder().encode(JSON.stringify(sheet)).length;
}

export const COIN_KINDS = ['cp', 'sp', 'ep', 'gp', 'pp'] as const;
export type CoinKind = (typeof COIN_KINDS)[number];
/** The coins as the Spanish rules write them. */
export const COIN_NAMES: Readonly<Record<CoinKind, string>> = { cp: 'PC', sp: 'PP', ep: 'PE', gp: 'PO', pp: 'PPT' };

export interface CharacterDetails {
  ancestry: string;
  className: string;
  level: string;
  background: string;
}

export interface CharacterItem {
  name: string;
  quantity: number;
  note: string;
}

/** A spell, a feature or a trait: a name and what it does. */
export interface CharacterFeature {
  name: string;
  text: string;
}

/** Something that is spent and comes back (spell slots, a feature's uses): `max` boxes, `used` of them ticked. */
export interface CharacterUses {
  name: string;
  max: number;
  used: number;
}

export interface CharacterSheet {
  details: CharacterDetails;
  coins: Record<CoinKind, number>;
  inventory: CharacterItem[];
  uses: CharacterUses[];
  features: CharacterFeature[];
  notes: string;
}

/** One sheet as a player gets it: the token they control, and the sheet of the character that token is. */
export interface CharacterSheetEntry {
  tokenId: string;
  name: string;
  sheet: CharacterSheet;
}

export function emptyCharacterSheet(): CharacterSheet {
  return {
    details: { ancestry: '', className: '', level: '', background: '' },
    coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    inventory: [],
    uses: [],
    features: [],
    notes: '',
  };
}

type Fields = Record<string, unknown>;
const isRecord = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= CHARACTER_LIMITS.count;

function isDetails(value: unknown): value is CharacterDetails {
  return isRecord(value) && isText(value.ancestry, CHARACTER_LIMITS.short) && isText(value.className, CHARACTER_LIMITS.short)
    && isText(value.level, CHARACTER_LIMITS.short) && isText(value.background, CHARACTER_LIMITS.short);
}

function isCoins(value: unknown): value is Record<CoinKind, number> {
  return isRecord(value) && COIN_KINDS.every((kind) => isCount(value[kind]));
}

function isItem(value: unknown): value is CharacterItem {
  return isRecord(value) && isText(value.name, CHARACTER_LIMITS.short) && isCount(value.quantity) && isText(value.note, CHARACTER_LIMITS.text);
}

function isUses(value: unknown): value is CharacterUses {
  return isRecord(value) && isText(value.name, CHARACTER_LIMITS.short) && isCount(value.max) && value.max >= 1 && value.max <= CHARACTER_LIMITS.boxes
    && isCount(value.used) && value.used <= value.max;
}

function isFeature(value: unknown): value is CharacterFeature {
  return isRecord(value) && isText(value.name, CHARACTER_LIMITS.short) && isText(value.text, CHARACTER_LIMITS.text);
}

/** Whether `value` is a whole character sheet inside the limits: what a player's edit must be. */
export function isCharacterSheet(value: unknown): value is CharacterSheet {
  return isRecord(value) && isDetails(value.details) && isCoins(value.coins)
    && Array.isArray(value.inventory) && value.inventory.length <= CHARACTER_LIMITS.items && value.inventory.every(isItem)
    && Array.isArray(value.uses) && value.uses.length <= CHARACTER_LIMITS.uses && value.uses.every(isUses)
    && Array.isArray(value.features) && value.features.length <= CHARACTER_LIMITS.features && value.features.every(isFeature)
    && isText(value.notes, CHARACTER_LIMITS.notes);
}

export function isCharacterSheetEntries(value: unknown): value is CharacterSheetEntry[] {
  return Array.isArray(value) && value.length <= CHARACTER_LIMITS.sheets && value.every((entry) =>
    isRecord(entry) && typeof entry.tokenId === 'string' && entry.tokenId.length > 0 && entry.tokenId.length <= 256
    && isText(entry.name, CHARACTER_LIMITS.short) && isCharacterSheet(entry.sheet));
}

const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.slice(0, max) : '');
const count = (value: unknown): number => {
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.min(CHARACTER_LIMITS.count, Math.max(0, Math.trunc(number))) : 0;
};

/**
 * A character sheet from anything (a note the GM edited by hand, an older file): what fits is kept, cut to the
 * limits, and what is missing or wrong is empty. Never throws.
 */
export function cleanCharacterSheet(value: unknown): CharacterSheet {
  const sheet = emptyCharacterSheet();
  if (!isRecord(value)) return sheet;
  const details = isRecord(value.details) ? value.details : {};
  sheet.details = {
    ancestry: text(details.ancestry, CHARACTER_LIMITS.short),
    className: text(details.className, CHARACTER_LIMITS.short),
    level: typeof details.level === 'number' ? String(details.level) : text(details.level, CHARACTER_LIMITS.short),
    background: text(details.background, CHARACTER_LIMITS.short),
  };
  const coins = isRecord(value.coins) ? value.coins : {};
  for (const kind of COIN_KINDS) sheet.coins[kind] = count(coins[kind]);
  if (Array.isArray(value.inventory)) {
    sheet.inventory = value.inventory.filter(isRecord).slice(0, CHARACTER_LIMITS.items).map((item) => ({
      name: text(item.name, CHARACTER_LIMITS.short),
      quantity: item.quantity === undefined ? 1 : count(item.quantity),
      note: text(item.note, CHARACTER_LIMITS.text),
    }));
  }
  if (Array.isArray(value.uses)) {
    sheet.uses = value.uses.filter(isRecord).slice(0, CHARACTER_LIMITS.uses).map((uses) => {
      const max = Math.min(CHARACTER_LIMITS.boxes, Math.max(1, count(uses.max)));
      return { name: text(uses.name, CHARACTER_LIMITS.short), max, used: Math.min(max, count(uses.used)) };
    });
  }
  if (Array.isArray(value.features)) {
    sheet.features = value.features.filter(isRecord).slice(0, CHARACTER_LIMITS.features).map((feature) => ({
      name: text(feature.name, CHARACTER_LIMITS.short),
      text: text(feature.text, CHARACTER_LIMITS.text),
    }));
  }
  sheet.notes = text(value.notes, CHARACTER_LIMITS.notes);
  return sheet;
}

/**
 * The key a character's sheet is kept under: its name, trimmed, lower case, with runs of spaces as one. Two tokens of
 * the same name (the same hero on two maps) share one sheet. Null for a token with no name.
 */
export function characterKey(name: string | null | undefined): string | null {
  const key = (name ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  return key.length > 0 && key.length <= CHARACTER_LIMITS.short ? key : null;
}
