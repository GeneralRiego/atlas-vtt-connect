/**
 * Keeps the combat log of each map while hosting: one for its players, worked out from what they are sent, so it tells
 * nothing they could not see (`combat-log`), and one for the GM with everything, written to a note (`CombatNotes`).
 * A player gets the log of the map they are on: whole on admission and when they move there, line by line after that.
 */
import type { SceneSnapshot } from '@atlas-vtt/api-types';
import type { SessionHandler, SessionPlayer } from '../GmSession';
import { randomId } from '../ids';
import type { SceneSession } from '../scene/sceneContracts';
import type { SlotChange, SlotProjection, SlotView } from '../scene/slotViews';
import { COMBAT_LOG_LIMITS, fightLines, hpLine, mergeCombatLog, rollLine, type CombatLogEntry, type FightLine, type FightState } from './combatLog';
import type { LoggedRollInfo } from './DiceHost';
import { gmFight, playersFight, type FightRules } from './fightStates';

/** Changes of one token's hit points this close together are one line: a GM clicking the number down, or correcting it. */
const SAME_BLOW_MS = 3000;

/** The GM's side of the log: told of every line, a fight's first being its `start`. */
export interface CombatNotes {
  lines(mapPath: string, entries: readonly CombatLogEntry[]): void;
  /** The session ends: what is not written yet is written now. */
  stop(): void;
}

export interface CombatLogHostOptions {
  session: SceneSession;
  projection: Pick<SlotProjection, 'slotOf' | 'shownSnapshot' | 'audience' | 'onSlotChange' | 'watchLive'>;
  rules(mapPath: string): FightRules;
  notes?: CombatNotes;
  now?: () => number;
}

/** One side's log of one map: the fight as last seen, and its lines, newest first. */
class FightRecord {
  state: FightState | null = null;
  entries: CombatLogEntry[] = [];
  private lastBlow: { id: string; at: number; tokenId: string; before: NonNullable<FightLine['hp']>['before'] } | null = null;

  /** The fight is now `state`: the lines that tell what changed, newest first. */
  see(state: FightState, at: number): CombatLogEntry[] {
    const lines = fightLines(this.state, state);
    this.state = state;
    return lines.map((line) => this.add(line, at)).reverse();
  }

  add(line: FightLine, at: number): CombatLogEntry {
    const blow = this.lastBlow;
    if (line.hp && blow && blow.tokenId === line.hp.tokenId && at - blow.at <= SAME_BLOW_MS && this.entries[0]?.id === blow.id) {
      const fighter = this.state?.fighters.get(blow.tokenId);
      const whole = fighter?.hp ? hpLine(blow.tokenId, fighter.name, blow.before, fighter.hp) : null;
      if (whole) return this.keep({ ...whole, hp: { tokenId: blow.tokenId, before: blow.before } }, at, blow.id);
    }
    return this.keep(line, at, randomId());
  }

  private keep(line: FightLine, at: number, id: string): CombatLogEntry {
    const entry = { id, kind: line.kind, text: line.text.slice(0, COMBAT_LOG_LIMITS.textLength), at };
    this.lastBlow = line.hp ? { id, at, ...line.hp } : null;
    this.entries = mergeCombatLog(this.entries, [entry]);
    return entry;
  }
}

export class CombatLogHost implements SessionHandler {
  private readonly stops: Array<() => void> = [];
  private readonly players = new Map<string, FightRecord>();
  private readonly gm = new Map<string, FightRecord>();

  constructor(private readonly options: CombatLogHostOptions) {}

  start(): void {
    if (this.stops.length > 0) return;
    const { session, projection } = this.options;
    this.stops.push(
      session.use(this),
      projection.onSlotChange((change) => this.slotChanged(change)),
      projection.watchLive((_sceneId, snapshot) => { if (snapshot) this.seeAsGm(snapshot); }),
    );
  }

  stop(): void {
    if (this.stops.length === 0) return;
    this.stops.splice(0).forEach((stop) => stop());
    this.options.notes?.stop();
  }

  onAdmitted(player: SessionPlayer): void {
    this.replay(player.playerId, this.options.projection.slotOf(player.playerId));
  }

  /** A roll Atlas logged: a line of the fight that runs where it was rolled. */
  rolled({ entry, mapPath, tokenId, shared }: LoggedRollInfo): void {
    if (!mapPath) return;
    const gm = this.gm.get(mapPath);
    if (gm?.state?.active) {
      const name = tokenId ? gm.state.fighters.get(tokenId)?.name : undefined;
      this.options.notes?.lines(mapPath, [gm.add(rollLine(entry, name), this.now())]);
    }
    const players = this.players.get(mapPath);
    if (shared && players?.state?.active) this.send(mapPath, [players.add(rollLine(entry), this.now())]);
  }

  /** Something done in the fight that is no roll: a line of the GM's log, and of the players' too where they may know it (`shared`). */
  told(mapPath: string, text: string, shared: boolean): void {
    const line: FightLine = { kind: 'roll', text };
    const gm = this.gm.get(mapPath);
    if (gm?.state?.active) this.options.notes?.lines(mapPath, [gm.add(line, this.now())]);
    const players = this.players.get(mapPath);
    if (shared && players?.state?.active) this.send(mapPath, [players.add(line, this.now())]);
  }

  private now(): number {
    return this.options.now?.() ?? Date.now();
  }

  private slotChanged(change: SlotChange): void {
    if (change.kind === 'moved') this.replay(change.playerId, change.to);
    else if (change.kind === 'projected') this.projected(change.slot);
  }

  private projected(slot: SlotView): void {
    // A parked scene stands still: only the one the GM's view shows has a fight going on.
    const snapshot = this.options.projection.shownSnapshot(slot.sceneId);
    if (!snapshot || !slot.lastSent || !slot.mapPath) return;
    this.seeAsGm(snapshot);
    const state = playersFight(slot.lastSent, snapshot, this.options.rules(slot.mapPath));
    // A fight whose list is closed or kept from players: they follow it again once they see it.
    if (state) this.send(slot.mapPath, recordOf(this.players, slot.mapPath).see(state, this.now()));
  }

  private seeAsGm(snapshot: SceneSnapshot): void {
    const { mapPath } = snapshot;
    if (!mapPath || !this.options.notes) return;
    const entries = recordOf(this.gm, mapPath).see(gmFight(snapshot, this.options.rules(mapPath)), this.now());
    if (entries.length > 0) this.options.notes.lines(mapPath, entries);
  }

  private send(mapPath: string, entries: CombatLogEntry[]): void {
    if (entries.length === 0) return;
    const { session, projection } = this.options;
    for (const player of session.getPlayers()) {
      if (player.status === 'admitted' && projection.slotOf(player.playerId)?.mapPath === mapPath) session.send(player.playerId, { v: 1, type: 'combat-log', entries, replay: false });
    }
  }

  private replay(playerId: string, slot: SlotView | null): void {
    const entries = slot ? this.players.get(slot.mapPath)?.entries ?? [] : [];
    this.options.session.send(playerId, { v: 1, type: 'combat-log', entries, replay: true });
  }
}

function recordOf(records: Map<string, FightRecord>, mapPath: string): FightRecord {
  let record = records.get(mapPath);
  if (!record) records.set(mapPath, record = new FightRecord());
  return record;
}
