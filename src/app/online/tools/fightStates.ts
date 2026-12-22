/**
 * A fight at one moment, for the combat log: as the GM has it (`gmFight`: everything, hidden combatants too) and as a
 * scene's players do (`playersFight`: only what their projection holds, hit points only as far as the GM shows them).
 */
import type { ConditionDefinition, InitiativeRules, ResourceDefinition, SceneSnapshot, TokenEntity } from '@atlas-vtt/api-types';
import { finiteOr } from '../scene/coerce';
import { displayName, projectConditions } from '../scene/projectForPlayers';
import { projectInitiative } from '../scene/projectPanels';
import { initiativeShare, isDowned } from '../scene/projectResources';
import { COLLECTION_SHOWS, type ResourceShow, type TokenResourceShows } from '../scene/resourceVisibility';
import type { PlayerCondition, PlayerInitiative, PlayerScene } from '../scene/sceneTypes';
import { visibleResources } from '../scene/visibleResources';
import { sidesTitle, turnNow } from '../view/turnBanner';
import type { FighterState, FightState, SeenHp } from './combatLog';

/** What the map's collection says of its tokens and fights. */
export interface FightRules {
  resources: readonly ResourceDefinition[];
  conditions: readonly ConditionDefinition[];
  initiativeRules?: InitiativeRules | undefined;
  resourceShows?: TokenResourceShows | undefined;
}

export const NO_FIGHT: FightState = { active: false, round: 0, turn: null, fighters: new Map() };

/** A combatant nobody may name (the player view hides names). */
const NAMELESS = 'alguien';
const HP_KEY = 'hp';

/** The token's hit points as far as `show` lets them be known: numbers only where they stand on the token. */
function seenHp(token: TokenEntity, resources: readonly ResourceDefinition[], showOf: (definition: ResourceDefinition) => ResourceShow): SeenHp | null {
  if (token.kind !== 'character') return null;
  const shown = visibleResources(token, resources, 'dm').find((entry) => entry.definition.key === HP_KEY);
  const show = shown ? showOf(shown.definition) : 'hidden';
  if (shown && (show === 'both' || show === 'numbers')) {
    const current = finiteOr(shown.value.current, 0);
    return show === 'both' ? { current, max: finiteOr(shown.value.max, 0) } : { current };
  }
  const share = initiativeShare(token, resources, showOf);
  return share === null ? null : { share };
}

const named = (conditions: readonly PlayerCondition[]): Map<string, string> =>
  new Map(conditions.map(({ id, name }) => [id, name ?? id]));

function turnOfFight(initiative: PlayerInitiative, fighters: ReadonlyMap<string, FighterState>): FightState['turn'] {
  const turn = turnNow(initiative);
  if (!turn) return null;
  if (!turn.entry) return { key: turn.key, title: sidesTitle(initiative, turn.sides) };
  // The token's name first: it carries the number that tells look-alikes apart.
  const fighter = turn.entry.tokenId ? fighters.get(turn.entry.tokenId) : undefined;
  return { key: turn.key, title: (fighter && fighter.name !== NAMELESS ? fighter.name : turn.entry.name?.trim()) || NAMELESS };
}

/** The fight as the GM has it, whatever players see of it. */
export function gmFight(snapshot: SceneSnapshot, rules: FightRules): FightState {
  const { initiative } = snapshot;
  if (initiative?.isActive !== true) return NO_FIGHT;
  const tokens = snapshot.objects.tokens;
  const names = new Map<string, number>();
  const nameOf = (token: TokenEntity): string => (token.kind === 'character' ? displayName(token) : null) ?? NAMELESS;
  for (const token of Object.values(tokens)) names.set(nameOf(token), (names.get(nameOf(token)) ?? 0) + 1);
  const fighters = new Map(Object.entries(tokens).map(([id, token]): [string, FighterState] => {
    const name = nameOf(token);
    // Tokens of one name are told apart by the number Atlas keeps on each.
    const number = (token as { instanceNumber?: unknown }).instanceNumber;
    return [id, {
      name: name !== NAMELESS && (names.get(name) ?? 0) > 1 && typeof number === 'number' ? `${name} ${number}` : name,
      hp: seenHp(token, rules.resources, () => 'both'),
      downed: isDowned(token, rules.resources),
      conditions: named(projectConditions(token, rules.conditions)),
    }];
  }));
  // The players' list, with nothing kept from it.
  const all = projectInitiative(
    { ...snapshot, initiativeTrackerOpen: true, initiative: { ...initiative, entries: initiative.entries.map((entry) => ({ ...entry, hiddenFromPlayers: false })) } },
    new Set(Object.keys(tokens)), { showGrid: true, showTokenNameplates: true, showWidgets: true, showInitiative: true }, rules.resources, rules.initiativeRules,
  );
  return { active: true, round: finiteOr(initiative.round, 0), turn: all ? turnOfFight(all, fighters) : null, fighters };
}

/** The fight as the players of `scene` see it; null while one runs that they are shown no list of. */
export function playersFight(scene: PlayerScene, snapshot: SceneSnapshot, rules: FightRules): FightState | null {
  const { initiative } = scene;
  // The GM may open the tracker only as the fight starts: before that, there is none to follow either way.
  if (snapshot.initiative?.isActive !== true || initiative?.active === false) return NO_FIGHT;
  if (!initiative) return null;
  const fighters = new Map(Object.entries(scene.tokens).map(([id, token]): [string, FighterState] => {
    const source = Object.hasOwn(snapshot.objects.tokens, id) ? snapshot.objects.tokens[id] : undefined;
    const showOf = (rules.resourceShows ?? COLLECTION_SHOWS)(id, source?.kind === 'character' ? source : {});
    return [id, {
      name: token.name ? `${token.name}${token.instance !== undefined ? ` ${token.instance}` : ''}` : NAMELESS,
      hp: source ? seenHp(source, rules.resources, showOf) : null,
      downed: token.downed === true,
      conditions: named(token.conditions),
    }];
  }));
  return { active: true, round: initiative.round, turn: turnOfFight(initiative, fighters), fighters };
}
