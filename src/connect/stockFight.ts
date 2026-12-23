/**
 * The few things of a fight Connect writes for players and for the GM's clicks on a stock Atlas, through the map store's
 * own actions, so Atlas sorts, saves and undoes them as its own: the turn passed on, a rolled initiative, hit points.
 * A map the view does not hold (or is still reading), or an Atlas without the action, is not written: `false`.
 */
import { isObject, transact, type StoreView } from './stockStore';

/** Where a view's map is drawn, and which token is under a point of its window. */
export interface FightSurface { root: HTMLElement; tokenAt(clientX: number, clientY: number): string | null }

export interface StockFight {
  /** Where the GM's panel goes in a view; absent or null where there is none. */
  surface?(viewId: string): FightSurface | null;
  nextTurn(viewId: string, mapPath: string): boolean;
  /** `modifier` is what the roll added: it breaks ties, as in Atlas's own rolls. */
  setInitiative(viewId: string, mapPath: string, entryId: string, total: number, modifier: number): boolean;
  /** Takes `amount` off the token's hit points (adds it where negative), between 0 and their maximum. */
  hurt(viewId: string, mapPath: string, tokenId: string, amount: number): boolean;
}

/** The token's hit points as Atlas keeps them (`resources.hp`); null without any. */
export function hitPoints(token: unknown): { current: number; max: number } | null {
  const hp = isObject(token) && isObject(token.resources) ? token.resources.hp : undefined;
  return isObject(hp) && typeof hp.current === 'number' && typeof hp.max === 'number' ? hp as { current: number; max: number } : null;
}

export function stockFightApi(deps: { view(viewId: string): StoreView | null; surface?: (viewId: string) => FightSurface | null }): StockFight {
  /** Runs the store's action `name` with what `args` makes of the state; false where it cannot. */
  const act = (viewId: string, mapPath: string, name: string, args: (state: Record<string, unknown>) => unknown[] | null): boolean => {
    const view = deps.view(viewId);
    const state = view?.atlasStore.getState();
    if (!view || !isObject(state) || state.mapPath !== mapPath || state.mapLoaded === false || state.isMapLoading === true) return false;
    const action = state[name];
    const given = typeof action === 'function' ? args(state) : null;
    if (!given) return false;
    transact(view, () => { (action as (...values: unknown[]) => void)(...given); });
    return true;
  };
  return {
    ...(deps.surface ? { surface: deps.surface } : {}),
    nextTurn: (viewId, mapPath) => act(viewId, mapPath, 'nextTurn', () => []),
    setInitiative: (viewId, mapPath, entryId, total, modifier) =>
      act(viewId, mapPath, 'updateInitiativeEntry', () => [entryId, { initiative: total, rolledModifier: modifier }]),
    hurt: (viewId, mapPath, tokenId, amount) => act(viewId, mapPath, 'updateToken', (state) => {
      const tokens = isObject(state.objects) && isObject(state.objects.tokens) ? state.objects.tokens : {};
      const token = Object.hasOwn(tokens, tokenId) ? tokens[tokenId] : null;
      const hp = hitPoints(token);
      if (!hp) return null;
      const current = Math.max(0, Math.min(Math.max(hp.max, hp.current), hp.current - amount));
      return [tokenId, { resources: { ...(token as { resources: object }).resources, hp: { ...hp, current } } }];
    }),
  };
}
