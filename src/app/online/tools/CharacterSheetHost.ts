/**
 * Sends each admitted player the character sheets of the tokens they control (`character-sheets`), and keeps the
 * edits they send (`character-sheet-edit`). It also rolls the dice in the text of a sheet's spells and features (`sheet-roll`). A sheet belongs to a character by its name (`characterKey`), so every
 * token of that name, on any map, shares it, and every player who controls one sees the others' edits.
 *
 * As with the stat block sheets (`SheetHost`), only for tokens the player controls and their own scene shows them,
 * and never part of a scene's projection. Sent on admission, when their assignments change, when they move to
 * another scene, after a projection of their scene, after any edit, and when the GM edits a sheet's note by hand.
 */
import type { Character, SceneSnapshot, TokenEntity } from '@atlas-vtt/api-types';
import type { TokenControl } from '../control/TokenControl';
import type { SessionHandler, SessionPlayer } from '../GmSession';
import { MAX_CONTROL_MESSAGE_BYTES, type ControlMessage } from '../protocol';
import type { SceneSession } from '../scene/sceneContracts';
import { admitted } from '../scene/slotAudience';
import type { SlotChange, SlotProjection } from '../scene/slotViews';
import { RateLimit } from '../rateLimit';
import { combinedSide, writtenSide } from '../../../../packages/atlas-shared/src/index';
import { SHEET_LIMITS, textParts, type SheetRollRef } from '../../../../packages/atlas-host/src/sheets/sheets';
import type { SheetRollExtras } from './DiceHost';
import { damageAfter, healsAt, poolOf, type AimedRoll } from './turnRules';
import { CHARACTER_LIMITS, CHARACTER_SHEET_MAX_BYTES, characterKey, characterSheetBytes, type CharacterSheet, type CharacterSheetEntry } from './characterSheets';

/** The store's part a session needs (`CharacterSheetStore`). */
export interface CharacterSheets {
  peek(name: string): CharacterSheet | undefined;
  load(name: string): Promise<CharacterSheet>;
  save(name: string, sheet: CharacterSheet): Promise<void>;
  onChange(listener: (key: string) => void): () => void;
}

export interface CharacterSheetHostOptions {
  session: SceneSession;
  control: TokenControl;
  projection: Pick<SlotProjection, 'slotOf' | 'shownSnapshot' | 'audience' | 'onSlotChange'>;
  sheets: CharacterSheets;
  /** Rolls a formula as the player's roll, named after the spell or feature it stands in; without it none of them roll. */
  rollFor?(player: SessionPlayer, formula: string, extras?: SheetRollExtras): boolean;
  /** A roll aimed at a token in a fight (`TurnHost`): false where it is an ordinary roll after all. */
  aim?(player: SessionPlayer, tokenId: string, targetId: string, roll: AimedRoll): boolean;
  now?: () => number;
}

/** A sheets message stays under this, well inside a control message, with room for the envelope. */
const SHEETS_BUDGET_BYTES = Math.floor(MAX_CONTROL_MESSAGE_BYTES * 0.75);
const bytesOf = (value: unknown): number => new TextEncoder().encode(JSON.stringify(value)).length;

const isCharacter = (token: TokenEntity | undefined): token is Character => token?.kind === 'character';

/** The character's name: the token's own, else its stat block's; null for neither. */
export function characterName(token: Character): string | null {
  const name = typeof token.name === 'string' ? token.name.trim() : '';
  if (name) return name.slice(0, CHARACTER_LIMITS.short);
  const statblockName = typeof token.statblockName === 'string' ? token.statblockName.trim() : '';
  return statblockName ? statblockName.slice(0, CHARACTER_LIMITS.short) : null;
}

export class CharacterSheetHost implements SessionHandler {
  private readonly stops: Array<() => void> = [];
  /** What each player was sent last (its JSON), so nothing is sent twice. */
  private readonly sent = new Map<string, string>();
  private readonly limit = new RateLimit(CHARACTER_LIMITS.editsPerSecond);
  private readonly rollLimit = new RateLimit(SHEET_LIMITS.rollsPerSecond);
  private stopped = true;

  constructor(private readonly options: CharacterSheetHostOptions) {}

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    const { session, control, projection, sheets } = this.options;
    this.stops.push(
      session.use(this),
      control.onChange((playerIds) => playerIds.forEach((playerId) => this.sendIfChanged(playerId))),
      projection.onSlotChange((change) => this.slotChanged(change)),
      sheets.onChange(() => this.sendAll()),
    );
  }

  stop(): void {
    this.stopped = true;
    this.stops.splice(0).forEach((stop) => stop());
    this.sent.clear();
  }

  onAdmitted(player: SessionPlayer): void {
    // A reconnect or a new tab has none of what was sent before.
    this.sent.delete(player.playerId);
    this.sendIfChanged(player.playerId);
  }

  onGone(player: SessionPlayer): void {
    this.sent.delete(player.playerId);
  }

  playersChanged(players: readonly SessionPlayer[]): void {
    const ids = new Set(players.map((player) => player.playerId));
    this.limit.retain(ids);
    this.rollLimit.retain(ids);
  }

  onMessage(player: SessionPlayer, message: ControlMessage): void {
    if (message.type === 'sheet-roll') {
      if (message.roll.kind === 'feature') this.roll(player, message.tokenId, message.roll, message.target);
      return;
    }
    if (message.type !== 'character-sheet-edit') return;
    if (!this.options.control.controls(player.playerId, message.tokenId) || !this.limit.allow(player.playerId, this.now())) return;
    if (characterSheetBytes(message.sheet) > CHARACTER_SHEET_MAX_BYTES) return;
    const name = this.nameOf(player.playerId, message.tokenId);
    if (!name) return;
    void this.options.sheets.save(name, message.sheet);
    // The store holds the edit at once: everyone who has this character hears of it now, the sender too (it is
    // the GM's copy that counts).
    this.sendAll();
  }

  /** Rolls what stands in the text of a spell or feature, as the GM's copy of the sheet has it, never as the player sends it. */
  private roll(player: SessionPlayer, tokenId: string, ref: Extract<SheetRollRef, { kind: 'feature' }>, target?: string): void {
    if (!this.options.rollFor || !this.options.control.controls(player.playerId, tokenId) || !this.rollLimit.allow(player.playerId, this.now())) return;
    const name = this.nameOf(player.playerId, tokenId);
    const feature = name ? this.options.sheets.peek(name)?.features[ref.item] : undefined;
    const part = feature && textParts(feature.text).find((candidate) => 'roll' in candidate && candidate.roll === ref.index);
    if (!feature || !part || !('formula' in part) || part.text !== ref.text) return;
    // As with the stat block's rolls (`SheetHost`): a side written in the text and the one asked for combine.
    const written = writtenSide(part.formula);
    const side = combinedSide(written.side, ref.side ?? null);
    const label = feature.name.trim() || 'Tirada';
    if (target !== undefined && this.options.aim?.(player, tokenId, target, {
      formula: written.formula, label, side, damage: damageAfter(feature.text, ref.index), pool: poolOf(feature.text), heals: healsAt(feature.text, ref.index), criticalFrom: 20,
    })) return;
    this.options.rollFor(player, written.formula, { abilityName: label, ...(side ? { advantage: side } : {}) });
  }

  /** The name of the character a token of the player's scene is; null where they see no such token or it has no name. */
  private nameOf(playerId: string, tokenId: string): string | null {
    const scene = this.sceneOf(playerId);
    const token = scene?.snapshot.objects.tokens[tokenId];
    if (!scene || !isCharacter(token) || !Object.hasOwn(scene.shown, tokenId)) return null;
    const name = characterName(token);
    return name && characterKey(name) ? name : null;
  }

  private now(): number {
    return this.options.now?.() ?? Date.now();
  }

  private sendAll(): void {
    for (const playerId of admitted(this.options.session.getPlayers())) this.sendIfChanged(playerId);
  }

  private slotChanged(change: SlotChange): void {
    if (change.kind === 'moved') this.sendIfChanged(change.playerId);
    else if (change.kind === 'projected') {
      // The hub tells its listeners just before it sends the projection: the sheets go right after it.
      const { sceneId } = change.slot;
      void Promise.resolve().then(() => {
        for (const playerId of this.options.projection.audience(sceneId)) this.sendIfChanged(playerId);
      });
    }
  }

  /** The player's scene as the GM has it now, with the tokens their projection shows; null while it is not at hand. */
  private sceneOf(playerId: string): { snapshot: SceneSnapshot; shown: Record<string, unknown> } | null {
    const slot = this.options.projection.slotOf(playerId);
    if (!slot?.lastSent) return null;
    const snapshot = this.options.projection.shownSnapshot(slot.sceneId);
    return snapshot ? { snapshot, shown: slot.lastSent.tokens } : null;
  }

  /**
   * The player's character sheets now; null while their scene is not at hand, or while a sheet is still read from
   * the vault (they are sent once it is).
   */
  private entriesOf(playerId: string): CharacterSheetEntry[] | null {
    const controlled = this.options.control.tokensOf(playerId);
    if (controlled.length === 0) return [];
    const scene = this.sceneOf(playerId);
    if (!scene) return null;
    const entries: CharacterSheetEntry[] = [];
    let waiting = false;
    for (const tokenId of controlled) {
      const token = scene.snapshot.objects.tokens[tokenId];
      if (!Object.hasOwn(scene.shown, tokenId) || !isCharacter(token)) continue;
      const name = characterName(token);
      if (!name || !characterKey(name)) continue;
      const sheet = this.options.sheets.peek(name);
      if (!sheet) {
        waiting = true;
        void this.options.sheets.load(name).then(() => {
          if (!this.stopped) this.sendIfChanged(playerId);
        }, (error: unknown) => console.warn('[Atlas VTT Connect] Could not read a character sheet:', error));
        continue;
      }
      // A sheet that would take the message over its budget waits for a player with fewer (a full sheet is large).
      const entry = { tokenId, name, sheet };
      if (bytesOf([...entries, entry]) > SHEETS_BUDGET_BYTES) continue;
      entries.push(entry);
      if (entries.length >= CHARACTER_LIMITS.sheets) break;
    }
    return waiting ? null : entries;
  }

  private sendIfChanged(playerId: string): void {
    if (this.stopped) return;
    const entries = this.entriesOf(playerId);
    if (entries === null) return;
    const json = JSON.stringify(entries);
    if (this.sent.get(playerId) === json) return;
    this.sent.set(playerId, json);
    this.options.session.send(playerId, { v: 1, type: 'character-sheets', entries });
  }
}
