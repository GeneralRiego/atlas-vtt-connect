/**
 * Players' turns in a fight, after Baldur's Gate 3. While the GM's view holds a scene whose fight players are shown, it
 * keeps what each token has left (an action, a bonus action, a reaction, its metres), renewed as its turn begins, and
 * tells each player of their own tokens (`turn-state`). Players roll their initiative and end their turn from the page
 * (`turn-act`), move only on their turn and as far as their speed takes them (`MoveTurns`), and aim rolls of their sheet
 * at a token (`aim`): an attack is compared with the target's armour class and a hit rolls its damage. Only the GM learns
 * how it went, to tell it in their own words: players get neither the outcome nor the armour class, and the damage roll
 * reaches them when the GM's click on the notice takes the hit points.
 *
 * On the turn of a token no player has, the GM gets the same panel for it (`panel`): its rolls, its hits and its damage are
 * the GM's alone, and what it has left is counted but holds nothing back.
 *
 * shortcut: what is spent lives in this session only, so ending the online session mid-fight renews it.
 */
import type { Character, DiceRollResult, ResourceDefinition, SceneSnapshot } from '@atlas-vtt/api-types';
import { combinedSide, inFight, writtenSide } from '../../../../packages/atlas-shared/src/index';
import { mayHaveAdvantage, sheetRollFormula, sheetRollLabel, type AdvantageSide, type PlayerSheet, type SheetRollRef, type TokenSheet } from '../../../../packages/atlas-host/src/sheets/sheets';
import { buildPlayerSheet } from '../../../../packages/atlas-host/src/sheets/templateSheets';
import { hitPoints, type StockFight } from '../../../connect/stockFight';
import type { TokenControl } from '../control/TokenControl';
import type { MoveTurns } from '../control/TokenMoveHandler';
import { turnTokens } from '../control/turnHold';
import type { SessionHandler, SessionPlayer } from '../GmSession';
import type { ControlMessage, MoveRefusedReason } from '../protocol';
import { RateLimit } from '../rateLimit';
import type { SceneSession } from '../scene/sceneContracts';
import type { PlayerScene, ScenePoint } from '../scene/sceneTypes';
import { admitted } from '../scene/slotAudience';
import type { SlotProjection, SlotView } from '../scene/slotViews';
import type { ConfirmNoticeOptions } from '../ui/confirmNotice';
import { toolGridOf } from '../view/tools/toolGrid';
import type { SheetRollExtras } from './DiceHost';
import { aimOfRoll, armorClass, criticalFormula, criticalFrom, MAX_POOL, metres, metresPerCell, speedMetres, type AimedRoll, type TurnAct, type TurnPool, type TurnState, type TurnToken } from './turnRules';

const ACTS_PER_SECOND = 5;
const NAMELESS = 'el objetivo';
/** Room for the rounding of a distance. */
const SLACK = 0.05;
/** A token the GM drags has come to rest after this long. */
const REST_MS = 400;

/** The tokens the GM plays whose turn it is, as the GM's panel shows them. */
export interface GmTurn {
  viewId: string;
  state: TurnState;
  round: number;
  sheets: TokenSheet[];
}
export interface GmTurnPanel {
  show(turn: GmTurn | null): void;
  dispose(): void;
}
export interface GmTurnCalls {
  act(tokenId: string, act: TurnAct): void;
  /** Rolls a roll of the token's stat block at `targetId`, or at nobody. */
  roll(tokenId: string, roll: SheetRollRef, pool: TurnPool, side: AdvantageSide | null, targetId: string | null): void;
}

export interface TurnHostOptions {
  session: SceneSession;
  projection: Pick<SlotProjection, 'slotOf' | 'shownSlot' | 'shownSnapshot' | 'audience' | 'onSlotChange' | 'watchLive'>;
  control: TokenControl;
  fight: StockFight;
  resources(mapPath: string | null): readonly ResourceDefinition[];
  /** The dice of a map's initiative (`1d20`). */
  initiativeRoll(mapPath: string | null): string;
  readStatblock(token: Character): unknown;
  /** Rolls as the player's roll; null when it could not be rolled. */
  roll(player: SessionPlayer, formula: string, extras: SheetRollExtras, held?: boolean): DiceRollResult | null;
  /** Shows players a roll made `held`, which only the GM had. */
  release(result: DiceRollResult): void;
  /** Rolls for a token the GM plays, under its name; no player hears of it. */
  rollHidden?(name: string, formula: string, extras: SheetRollExtras): DiceRollResult | null;
  /** The GM's panel for the tokens they play; without it (or `rollHidden`) they have none. */
  panel?(calls: GmTurnCalls): GmTurnPanel;
  /** Asks the GM, until answered. */
  ask(question: ConfirmNoticeOptions): { hide(): void };
  /** Tells the GM something in passing. */
  tell(text: string): void;
  /** What happened, for the combat log; the players' too where `shared`. */
  onTold?(mapPath: string, text: string, shared: boolean): void;
}

interface Purse extends Record<TurnPool, number> { speed: number; dashes: number; moved: number }
/** The initiatives players rolled before a fight, by entry, and every entry's as last seen. */
interface Rolled { viewId: string; own: Map<string, { total: number; modifier: number }>; seen: Map<string, number> }
interface Fight { round: number; acting: Set<string>; purses: Map<string, Purse> }
/** A player's scene with a fight they are shown, as the GM's view holds it now. */
interface Table { slot: SlotView; scene: PlayerScene; snapshot: SceneSnapshot }
/** A roll at a target: who throws it at whom, and with what dice. */
interface Strike {
  slot: SlotView; attacker: string; targetId: string; targetName: string; target: Token; roll: AimedRoll;
  throwDice: (formula: string, extras: SheetRollExtras, held?: boolean) => DiceRollResult | null;
  /** Whether players get the damage dice once the damage is applied. */
  shown: boolean;
}
type Token = SceneSnapshot['objects']['tokens'][string];
/** Where a token the GM plays stood when it last came to rest, and where it was seen last. */
interface Walk { from: ScenePoint; at: ScenePoint; rest: number | null }

const left = (purse: Purse): number => Math.max(0, metres(purse.speed * (1 + purse.dashes) - purse.moved));

export class TurnHost implements SessionHandler, MoveTurns {
  private readonly stops: Array<() => void> = [];
  private readonly fights = new Map<string, Fight>();
  private readonly rolled = new Map<string, Rolled>();
  private readonly sent = new Map<string, string>();
  private readonly limit = new RateLimit(ACTS_PER_SECOND);
  private readonly asked = new Set<{ hide(): void }>();
  private panel: GmTurnPanel | null = null;
  /** The stat blocks of the tokens the GM plays now, read once a turn. */
  private gmSheets: { turn: string; sheets: Map<string, PlayerSheet> } = { turn: '', sheets: new Map() };
  private readonly walks = new Map<string, Walk>();

  constructor(private readonly options: TurnHostOptions) {}

  start(): void {
    if (this.stops.length > 0) return;
    const { session, projection, control } = this.options;
    if (this.options.rollHidden) this.panel = this.options.panel?.({ act: (tokenId, act) => this.gmAct(tokenId, act), roll: (...roll) => this.gmRoll(...roll) }) ?? null;
    this.stops.push(
      session.use(this),
      projection.watchLive((_sceneId, snapshot) => { if (snapshot) { this.keepRolled(snapshot); this.follow(snapshot); } this.sendAll(); }),
      projection.onSlotChange((change) => {
        if (change.kind === 'moved') this.send(change.playerId);
        else if (change.kind === 'projected' || change.kind === 'state') this.sendAll();
      }),
      control.onChange((playerIds) => { playerIds.forEach((playerId) => this.send(playerId)); this.showPanel(); }),
    );
  }

  stop(): void {
    this.stops.splice(0).forEach((stop) => stop());
    this.asked.forEach((notice) => notice.hide());
    this.asked.clear();
    this.fights.clear();
    this.rolled.clear();
    this.panel?.dispose();
    this.panel = null;
    this.forgetWalks([]);
    this.sent.clear();
  }

  onAdmitted(player: SessionPlayer): void {
    // A page that reconnects may still show the fight it left: it is told again, also that there is none.
    this.sent.set(player.playerId, '');
    this.send(player.playerId);
  }

  playersChanged(players: readonly SessionPlayer[]): void {
    this.limit.retain(new Set(players.map((player) => player.playerId)));
    // Who is here says which tokens the GM plays.
    this.showPanel();
  }

  onMessage(player: SessionPlayer, message: ControlMessage): void {
    if (message.type !== 'turn-act' || !this.limit.allow(player.playerId, Date.now())) return;
    const table = this.tableOf(player.playerId);
    if (!table || table.slot.sceneId !== message.sceneId || !this.options.control.controls(player.playerId, message.tokenId)) return;
    const { slot, snapshot } = table;
    const token = this.tokenState(table, message.tokenId);
    if (!token) return;
    if (message.act === 'initiative') {
      if (token.initiative) this.rollInitiative(player, table, message.tokenId);
      return;
    }
    if (message.act === 'end') {
      if (token.canEnd) this.options.fight.nextTurn(slot.tab.viewId, slot.mapPath);
      return;
    }
    const fight = this.follow(snapshot);
    if (!fight) return;
    if (this.spend(this.purse(fight, snapshot, message.tokenId), token.turn, message) && message.act === 'use') {
      const text = `${nameOf(table.scene, message.tokenId) ?? player.name}: ${message.name}`;
      this.options.tell(text);
      this.options.onTold?.(slot.mapPath, text, true);
    }
    this.sendAll();
  }

  /** Counts what a token does; false for what it has nothing left for. */
  private spend(purse: Purse, turn: boolean, act: TurnAct): boolean {
    if (act.act === 'use') {
      // Out of turn there are only reactions.
      if (purse[act.pool] === 0 || (!turn && act.pool !== 'reaction')) return false;
      purse[act.pool] -= 1;
    } else if (act.act === 'spend' || act.act === 'gain') {
      // Out of turn what is spent is the reaction, as `aim` has it.
      const pool = act.act === 'spend' && !turn ? 'reaction' : act.pool;
      purse[pool] = Math.max(0, Math.min(MAX_POOL, purse[pool] + (act.act === 'gain' ? 1 : -1)));
    } else if (act.act === 'dash') {
      if (!turn || purse.action === 0) return false;
      purse.action -= 1;
      purse.dashes += 1;
    }
    return true;
  }

  // ── Moves ─────────────────────────────────────────────────────────────

  refusal(slot: SlotView, snapshot: SceneSnapshot, tokenId: string, to: ScenePoint): MoveRefusedReason | null {
    const fight = this.fightShown(slot, snapshot, tokenId);
    const from = snapshot.objects.tokens[tokenId];
    if (!fight || !from || !slot.lastSent) return null;
    if (!fight.acting.has(tokenId)) return 'not-turn';
    const landing = toolGridOf(slot.lastSent).snapDrag(to, from.size || 1);
    return distance(slot.lastSent, from, landing) > left(this.purse(fight, snapshot, tokenId)) + SLACK ? 'no-movement' : null;
  }

  moved(slot: SlotView, tokenId: string, from: ScenePoint, to: ScenePoint): void {
    const snapshot = this.options.projection.shownSnapshot(slot.sceneId);
    const fight = snapshot ? this.fightShown(slot, snapshot, tokenId) : null;
    if (!snapshot || !fight || !slot.lastSent) return;
    this.purse(fight, snapshot, tokenId).moved += distance(slot.lastSent, from, to);
    this.sendAll();
  }

  // ── Attacks ───────────────────────────────────────────────────────────

  /** Rolls `roll` of `tokenId`'s sheet at `targetId`; false where no fight runs or the player sees no such target. */
  aim(player: SessionPlayer, tokenId: string, targetId: string, roll: AimedRoll): boolean {
    const table = this.tableOf(player.playerId);
    if (!table || !Object.hasOwn(table.scene.tokens, targetId)) return false;
    if (!this.limit.allow(player.playerId, Date.now())) return true;
    const { slot, snapshot } = table;
    const fight = this.fightShown(slot, snapshot, tokenId);
    const target = snapshot.objects.tokens[targetId];
    if (!fight || !target) return false;
    const purse = this.purse(fight, snapshot, tokenId);
    // Out of turn everything is a reaction. Nothing is refused for want of an action: an Extra Attack costs none.
    const pool = fight.acting.has(tokenId) ? roll.pool : 'reaction';
    const thrown = this.strike({
      slot, targetId, target, roll, shown: true,
      targetName: nameOf(table.scene, targetId) ?? NAMELESS, attacker: nameOf(table.scene, tokenId) ?? player.name,
      throwDice: (formula, extras, held) => this.options.roll(player, formula, extras, held),
    });
    if (!thrown) return true;
    purse[pool] = Math.max(0, purse[pool] - 1);
    this.sendAll();
    return true;
  }

  /** Rolls at a target and tells the GM how it went; false where Atlas could not roll. */
  private strike({ slot, attacker, targetId, targetName, target, roll, throwDice, shown }: Strike): boolean {
    const what = `${roll.label} → ${targetName}`;
    const attack = mayHaveAdvantage(roll.formula);
    const result = throwDice(roll.formula, { abilityName: what, ...(roll.side ? { advantage: roll.side } : {}) });
    if (!result) return false;
    if (!attack) {
      this.offer({ slot, targetId, text: `${attacker} · ${what}: ${result.total}.`, amount: result.total, held: null, heals: roll.heals });
      return true;
    }
    const natural = result.rolls.find((die) => die.die === 'd20' && (die as { dropped?: unknown }).dropped !== true)?.value ?? 0;
    const critical = natural >= roll.criticalFrom;
    const ac = armorClass(this.sheet(target)?.ac);
    const strike = (outcome: 'hit' | 'crit' | 'miss', against: string): void => {
      const said = outcome === 'crit' ? '¡crítico!' : outcome === 'hit' ? '¡impacta!' : 'falla';
      const text = `${attacker} · ${what}: ${result.total} contra ${against}, ${said}`;
      this.options.onTold?.(slot.mapPath, text, false);
      if (outcome === 'miss') {
        this.inform(text);
        return;
      }
      const damage = roll.damage ? throwDice(critical ? criticalFormula(roll.damage) : roll.damage, { abilityName: `Daño de ${what}` }, true) : null;
      if (damage) this.offer({ slot, targetId, text: `${text} Daño: ${damage.total}.`, amount: damage.total, held: shown ? damage : null, heals: null });
      else this.inform(`${text} Falta tirar el daño.`);
    };
    if (natural === 1) strike('miss', ac === null ? 'su CA' : `CA ${ac}`);
    else if (critical || ac !== null) strike(critical ? 'crit' : result.total >= ac! ? 'hit' : 'miss', ac === null ? 'su CA' : `CA ${ac}`);
    else {
      this.ask({
        text: (line) => line.appendText(`${attacker} · ${what}: ${result.total}. ${targetName} no tiene CA en su ficha: ¿impacta?`),
        answers: [{ label: 'Impacta', cta: true, run: () => strike('hit', 'su CA') }, { label: 'Falla', run: () => strike('miss', 'su CA') }],
      });
    }
    return true;
  }

  /** Tells the GM what they are to narrate, until they have read it. */
  private inform(text: string, run: () => void = () => undefined): void {
    this.ask({ text: (line) => line.appendText(text), answers: [{ label: 'Vale', cta: true, run }] });
  }

  /** Puts damage (or healing) before the GM, who alone writes hit points. `held`: the roll players get once it is applied; `heals`: null for an attack, which never does. */
  private offer(offer: { slot: SlotView; targetId: string; text: string; amount: number; held: DiceRollResult | null; heals: boolean | null }, warning: string | null = null): void {
    const { slot, targetId, amount, held } = offer;
    const release = (): void => { if (held) this.options.release(held); };
    const target = this.options.projection.shownSnapshot(slot.sceneId)?.objects.tokens[targetId];
    if (amount <= 0 || (target && !hitPoints(target))) {
      this.inform(`${offer.text}${target && !hitPoints(target) ? ' No tiene PG en Atlas: aplícalo a mano.' : ''}`, release);
      return;
    }
    const write = (change: number) => (): void => {
      // Atlas may be on another map by now: the damage waits.
      if (!this.options.fight.hurt(slot.tab.viewId, slot.mapPath, targetId, change)) this.offer(offer, 'No se ha podido aplicar: vuelve a la escena del combate e inténtalo otra vez.');
      else release();
    };
    const half = Math.floor(amount / 2);
    const heal = { label: `Curar ${amount} PG`, run: write(-amount) };
    this.ask({
      text: (line) => line.appendText(offer.text), warning,
      answers: [
        ...(offer.heals ? [{ ...heal, cta: true }] : []),
        { label: `Quitar ${amount} PG`, cta: !offer.heals, run: write(amount) },
        { label: `Mitad (${half})`, run: write(half) },
        ...(offer.heals === false ? [heal] : []),
        { label: 'No aplicar', run: () => undefined },
      ],
    });
  }

  private ask(question: ConfirmNoticeOptions): void {
    const notice = this.options.ask({
      ...question,
      answers: question.answers.map((answer) => ({ ...answer, run: () => { this.asked.delete(notice); answer.run(); } })),
    });
    this.asked.add(notice);
  }

  // ── The tokens the GM plays ───────────────────────────────────────────

  /** The shown fight and the tokens of it that have the turn and no player here; null where there are none. */
  private gmTable(): { slot: SlotView; snapshot: SceneSnapshot; fight: Fight; tokenIds: string[] } | null {
    const slot = this.options.projection.shownSlot();
    const snapshot = slot ? this.options.projection.shownSnapshot(slot.sceneId) : null;
    const fight = snapshot ? this.follow(snapshot) : null;
    if (!slot || !snapshot || !fight) return null;
    const here = new Set(admitted(this.options.session.getPlayers()));
    const tokenIds = [...fight.acting].filter((tokenId) => snapshot.objects.tokens[tokenId] && !this.options.control.playersOf(tokenId).some((playerId) => here.has(playerId)));
    return tokenIds.length > 0 ? { slot, snapshot, fight, tokenIds } : null;
  }

  private showPanel(): void {
    if (!this.panel) return;
    const table = this.gmTable();
    this.forgetWalks(table?.tokenIds ?? []);
    if (!table) {
      this.panel.show(null);
      return;
    }
    const { slot, snapshot, fight, tokenIds } = table;
    const turn = JSON.stringify([slot.sceneId, fight.round, tokenIds]);
    if (this.gmSheets.turn !== turn) this.gmSheets = { turn, sheets: new Map() };
    const { sheets } = this.gmSheets;
    const tokens = tokenIds.map((tokenId): TurnToken => {
      this.walk(tokenId, snapshot);
      // One not read yet is asked for again.
      const sheet = sheets.get(tokenId) ?? this.sheet(snapshot.objects.tokens[tokenId]);
      if (sheet) sheets.set(tokenId, sheet);
      const purse = this.purse(fight, snapshot, tokenId);
      return {
        tokenId, turn: true, canEnd: true, initiative: false,
        action: purse.action, bonus: purse.bonus, reaction: purse.reaction, left: left(purse), speed: metres(purse.speed * (1 + purse.dashes)),
      };
    });
    this.panel.show({
      viewId: slot.tab.viewId, round: fight.round, state: { sceneId: slot.sceneId, active: true, tokens },
      sheets: tokenIds.map((tokenId) => ({ tokenId, name: gmNameOf(snapshot, slot.lastSent, tokenId), resources: [], sheet: sheets.get(tokenId) ?? null })),
    });
  }

  private gmAct(tokenId: string, act: TurnAct): void {
    const table = this.gmTable();
    if (!table?.tokenIds.includes(tokenId)) return;
    const { slot, snapshot, fight } = table;
    if (act.act === 'end') this.options.fight.nextTurn(slot.tab.viewId, slot.mapPath);
    else if (this.spend(this.purse(fight, snapshot, tokenId), true, act) && act.act === 'use') {
      this.options.onTold?.(slot.mapPath, `${gmNameOf(snapshot, slot.lastSent, tokenId)}: ${act.name}`, false);
    }
    this.showPanel();
  }

  private gmRoll(tokenId: string, ref: SheetRollRef, pool: TurnPool, side: AdvantageSide | null, targetId: string | null): void {
    const table = this.gmTable();
    if (!table?.tokenIds.includes(tokenId)) return;
    const { slot, snapshot, fight } = table;
    const sheet = this.sheet(snapshot.objects.tokens[tokenId]);
    const formula = sheet ? sheetRollFormula(sheet, ref) : null;
    if (!sheet || !formula) return;
    const written = writtenSide(formula);
    const roll: AimedRoll = {
      ...aimOfRoll({ sheet }, ref), pool, criticalFrom: criticalFrom(sheet),
      formula: written.formula, label: sheetRollLabel(sheet, ref), side: combinedSide(written.side, side),
    };
    const attacker = gmNameOf(snapshot, slot.lastSent, tokenId);
    const throwDice: Strike['throwDice'] = (dice, extras) => this.options.rollHidden?.(attacker, dice, extras) ?? null;
    const target = targetId === null ? undefined : snapshot.objects.tokens[targetId];
    const thrown = targetId !== null && target
      ? this.strike({ slot, attacker, targetId, targetName: gmNameOf(snapshot, slot.lastSent, targetId), target, roll, throwDice, shown: false })
      : throwDice(roll.formula, { abilityName: roll.label, ...(roll.side ? { advantage: roll.side } : {}) }) !== null;
    if (thrown) this.spend(this.purse(fight, snapshot, tokenId), true, { act: 'spend', pool });
    this.showPanel();
  }

  /**
   * Counts the metres the GM drags a token they play, from where it rested to where it rests.
   * shortcut: undoing a move counts as moving back; it holds nothing up, as the GM moves as they like.
   */
  private walk(tokenId: string, snapshot: SceneSnapshot): void {
    const { x, y } = snapshot.objects.tokens[tokenId]!;
    const walk = this.walks.get(tokenId) ?? { from: { x, y }, at: { x, y }, rest: null };
    this.walks.set(tokenId, walk);
    if (walk.at.x === x && walk.at.y === y) return;
    walk.at = { x, y };
    if (walk.rest !== null) window.clearTimeout(walk.rest);
    walk.rest = window.setTimeout(() => {
      walk.rest = null;
      const table = this.gmTable();
      if (table?.slot.lastSent && table.tokenIds.includes(tokenId)) this.purse(table.fight, table.snapshot, tokenId).moved += distance(table.slot.lastSent, walk.from, walk.at);
      walk.from = walk.at;
      this.showPanel();
    }, REST_MS);
  }

  private forgetWalks(kept: readonly string[]): void {
    for (const [tokenId, walk] of this.walks) {
      if (kept.includes(tokenId)) continue;
      if (walk.rest !== null) window.clearTimeout(walk.rest);
      this.walks.delete(tokenId);
    }
  }

  // ── The fight ─────────────────────────────────────────────────────────

  private rollInitiative(player: SessionPlayer, { slot, snapshot }: Table, tokenId: string): void {
    const entry = snapshot.initiative?.entries.find((candidate) => candidate.tokenId === tokenId);
    const token = snapshot.objects.tokens[tokenId];
    if (!entry || !token) return;
    // The GM's own modifier wins over the sheet's, as in Atlas's own roll.
    const own = entry.initiativeModifier !== 0 || (entry as { modifierByHand?: unknown }).modifierByHand === true;
    const bonus = own ? entry.initiativeModifier : this.sheet(token)?.skills.find((skill) => skill.label === 'Iniciativa')?.bonus ?? 0;
    const formula = `${this.options.initiativeRoll(slot.mapPath)}${bonus < 0 ? bonus : `+${bonus}`}`;
    const result = this.options.roll(player, formula, { abilityName: 'Iniciativa' });
    if (!result) return;
    const rolls = new Map(this.rolled.get(slot.mapPath)?.own).set(entry.id, { total: result.total, modifier: bonus });
    this.rolled.delete(slot.mapPath);
    if (!this.options.fight.setInitiative(slot.tab.viewId, slot.mapPath, entry.id, result.total, bonus)) return;
    const seen = new Map(snapshot.initiative.entries.map(({ id, initiative }) => [id, initiative])).set(entry.id, result.total);
    this.rolled.set(slot.mapPath, { viewId: slot.tab.viewId, own: rolls, seen });
  }

  /**
   * Atlas's button for everyone's initiative rolls the players' again: theirs is put back. One changed alone is the
   * GM's own doing and stays, as does one reset.
   */
  private keepRolled({ mapPath, initiative }: SceneSnapshot): void {
    const rolled = mapPath ? this.rolled.get(mapPath) : undefined;
    if (!mapPath || !rolled) return;
    // Written below, each entry is seen again: not as a change.
    this.rolled.delete(mapPath);
    const entries = initiative?.entries ?? [];
    const changed = entries.filter((entry) => rolled.seen.has(entry.id) && rolled.seen.get(entry.id) !== entry.initiative);
    const waits = (entry: object): boolean => (entry as { awaitingInitiative?: unknown }).awaitingInitiative === true;
    const again = changed.length > 1 ? changed.filter((entry) => rolled.own.has(entry.id) && !waits(entry)) : [];
    const kept = new Map([...rolled.own].filter(([id]) => again.some((entry) => entry.id === id) || entries.some((entry) => entry.id === id && !changed.includes(entry))));
    const seen = new Map(entries.map((entry) => [entry.id, entry.initiative]));
    for (const { id } of again) {
      const { total, modifier } = kept.get(id)!;
      if (this.options.fight.setInitiative(rolled.viewId, mapPath, id, total, modifier)) seen.set(id, total);
      else kept.delete(id);
    }
    // The next fight has its own rolls.
    if (initiative?.isActive !== true && kept.size > 0) this.rolled.set(mapPath, { ...rolled, own: kept, seen });
  }

  /** The fight of the snapshot's map as it stands now: a token whose turn began since has everything again. Null without one. */
  private follow(snapshot: SceneSnapshot): Fight | null {
    const { mapPath, initiative } = snapshot;
    if (!mapPath) return null;
    if (initiative?.isActive !== true) {
      this.fights.delete(mapPath);
      return null;
    }
    const acting = turnTokens(snapshot, this.options.resources(mapPath));
    const before = this.fights.get(mapPath);
    const fight: Fight = { round: initiative.round, acting, purses: before?.purses ?? new Map<string, Purse>() };
    for (const tokenId of acting) {
      if (before?.round !== fight.round || !before.acting.has(tokenId)) fight.purses.delete(tokenId);
    }
    this.fights.set(mapPath, fight);
    return fight;
  }

  private purse(fight: Fight, snapshot: SceneSnapshot, tokenId: string): Purse {
    let purse = fight.purses.get(tokenId);
    if (!purse) {
      purse = { action: 1, bonus: 1, reaction: 1, speed: speedMetres(this.sheet(snapshot.objects.tokens[tokenId])?.speed), dashes: 0, moved: 0 };
      fight.purses.set(tokenId, purse);
    }
    return purse;
  }

  private sheet(token: SceneSnapshot['objects']['tokens'][string] | undefined): PlayerSheet | null {
    if (token?.kind !== 'character') return null;
    try {
      return buildPlayerSheet(this.options.readStatblock(token), token.name);
    } catch (error) {
      console.warn('[Atlas VTT Connect] Could not read a stat block in a fight:', error);
      return null;
    }
  }

  /** The running fight `tokenId` is in, where the scene's players are shown it. */
  private fightShown(slot: SlotView, snapshot: SceneSnapshot, tokenId: string): Fight | null {
    if (slot.lastSent?.initiative?.active !== true || !inFight(snapshot.initiative, tokenId)) return null;
    return this.follow(snapshot);
  }

  private tableOf(playerId: string): Table | null {
    const slot = this.options.projection.slotOf(playerId);
    const snapshot = slot ? this.options.projection.shownSnapshot(slot.sceneId) : null;
    return slot?.lastSent?.initiative && snapshot ? { slot, scene: slot.lastSent, snapshot } : null;
  }

  /** What the player is told of a token of theirs; null when it is not in the list they are shown. */
  private tokenState({ slot, scene, snapshot }: Table, tokenId: string): TurnToken | null {
    const entry = snapshot.initiative?.entries.find((candidate) => candidate.tokenId === tokenId);
    if (!entry || !Object.hasOwn(scene.tokens, tokenId) || !scene.initiative?.entries.some((shown) => shown.tokenId === tokenId)) return null;
    const fight = this.fightShown(slot, snapshot, tokenId);
    const purse = fight ? this.purse(fight, snapshot, tokenId) : { action: 1, bonus: 1, reaction: 1, speed: 0, dashes: 0, moved: 0 };
    const turn = fight?.acting.has(tokenId) === true;
    // By sides or by cards nobody rolls a number of their own.
    const ordered = !scene.initiative.sides && !snapshot.initiative?.sides && !(snapshot.initiative as { cards?: unknown }).cards;
    return {
      tokenId, turn, canEnd: turn && ordered,
      initiative: ordered && this.rollsInitiative(slot.mapPath) && (entry as { awaitingInitiative?: unknown }).awaitingInitiative === true && entry.initiative === 0,
      action: purse.action, bonus: purse.bonus, reaction: purse.reaction, left: left(purse), speed: metres(purse.speed * (1 + purse.dashes)),
    };
  }

  /** Before a fight by sides starts, only the rules say it is one: they give no dice then. */
  private rollsInitiative(mapPath: string): boolean {
    return this.options.initiativeRoll(mapPath) !== '';
  }

  private sendAll(): void {
    for (const playerId of admitted(this.options.session.getPlayers())) this.send(playerId);
    this.showPanel();
  }

  private send(playerId: string): void {
    const slot = this.options.projection.slotOf(playerId);
    // A scene parked or loading keeps what its players have.
    if (slot?.lastSent && !this.options.projection.shownSnapshot(slot.sceneId)) return;
    const table = this.tableOf(playerId);
    const tokens = table ? this.options.control.tokensOf(playerId).flatMap((tokenId) => this.tokenState(table, tokenId) ?? []) : [];
    const state: TurnState = { sceneId: slot?.sceneId ?? 'none', active: table?.scene.initiative?.active === true && tokens.length > 0, tokens };
    const json = JSON.stringify(state);
    if (this.sent.get(playerId) === json || (tokens.length === 0 && !this.sent.has(playerId))) return;
    this.sent.set(playerId, json);
    this.options.session.send(playerId, { v: 1, type: 'turn-state', ...state });
  }
}

const distance = (scene: PlayerScene, from: ScenePoint, to: ScenePoint): number =>
  toolGridOf(scene).cells([{ x: from.x, y: from.y }, { x: to.x, y: to.y }]) * metresPerCell(scene.measurement);

/** The token's name as players read it, with the number that tells look-alikes apart. */
function nameOf(scene: PlayerScene, tokenId: string): string | null {
  const token = scene.tokens[tokenId];
  return token?.name ? `${token.name}${token.instance !== undefined ? ` ${token.instance}` : ''}` : null;
}

/** The token's name as the GM has it, with the same number. */
function gmNameOf(snapshot: SceneSnapshot, scene: PlayerScene | null, tokenId: string): string {
  const token = snapshot.objects.tokens[tokenId];
  const name = token?.kind === 'character' ? token.name?.trim() || token.statblockName?.trim() : undefined;
  const instance = scene?.tokens[tokenId]?.instance;
  return name ? `${name}${instance !== undefined ? ` ${instance}` : ''}` : NAMELESS;
}
