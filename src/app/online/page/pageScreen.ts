/**
 * What the join page shows for the session: the name form, a full-screen message
 * (connecting, waiting to be let in or for a scene, refused, ended), or the table with
 * the map. A player who was in keeps the map while reconnecting. Pure; the page shows
 * the texts through `textContent`. Shared with the web page.
 */
import type { PlayerSessionState } from '../PlayerSession';

export type PageScreen =
  | { kind: 'form' }
  /**
   * `loading`: the page is waiting on something (the GM, the connection) and shows a loader beside the text. `rejoin`:
   * the connection was lost, and a Reconnect button joins again.
   */
  | { kind: 'message'; text: string; loading?: true; rejoin?: true }
  /** `reconnect`: the connection dropped and is being tried again; a Reconnect button tries at once. */
  | { kind: 'table'; title: string; connection: string; reconnect?: true };

export const INCOMPLETE_LINK_TEXT = 'Este enlace está incompleto. Pídele otra vez el enlace al máster.';
export const NAME_PROBLEM_TEXT = 'Escribe un nombre de 40 caracteres como mucho.';
export const NO_CANVAS_TEXT = 'Este navegador no puede dibujar el mapa. Prueba con otro.';

/** A page or player that is not a build of the GM's fusion step. */
export const STALE_PAGE_TEXT = 'Esta mesa necesita la página de jugadores actualizada';
/** A move refused because the GM's Atlas holds another map just now. */
export const NOT_HELD_TEXT = 'El Atlas del máster está en otro mapa; prueba otra vez en un momento.';
/** A spell or a template refused because the player, or the scene, has as many as it may. */
export const LIMIT_TEXT = 'No caben más conjuros ni plantillas aquí: quita uno antes.';
/** A spell or a template refused because the map's level holds as many areas as Atlas keeps. */
export const FULL_TEXT = 'En este mapa no caben más áreas: pídele al máster que quite alguna.';

const DENIED_TEXT = 'El máster no te ha dejado entrar.';
const UNREACHABLE_TEXT = 'No se ha podido conectar. Comprueba el enlace; si es correcto, puede que el máster tenga que añadir un servidor de retransmisión en los ajustes de Atlas.';
const REASONS: Record<string, string> = {
  denied: DENIED_TEXT,
  kicked: 'El máster te ha sacado de la sesión.',
  full: 'La sesión está llena.',
  version: STALE_PAGE_TEXT,
  ended: 'La sesión ha terminado.',
  replaced: 'Has entrado desde otra pestaña.',
  unreachable: UNREACHABLE_TEXT,
  'connection-lost': 'Se ha perdido la conexión con el máster.',
};
/** Why a session ended, as the join page says it. Own keys only: a reason from the network such as `constructor` must not reach the prototype. */
export function sessionReasonText(reason: string | null | undefined, fallback: 'denied' | 'unreachable'): string {
  const key = reason ?? fallback;
  return Object.hasOwn(REASONS, key) ? REASONS[key]! : REASONS[fallback]!;
}
const DEFAULT_TITLE = 'la mesa';

export function pageScreen(state: PlayerSessionState | null, hasScene: boolean): PageScreen {
  if (!state) return { kind: 'form' };
  const title = state.title ?? DEFAULT_TITLE;
  switch (state.status) {
    case 'denied':
      return { kind: 'message', text: sessionReasonText(state.reason, 'denied') };
    case 'lost':
      // Lost after being let in: joining again is one tap.
      return state.reason === 'connection-lost'
        ? { kind: 'message', text: sessionReasonText(state.reason, 'unreachable'), rejoin: true }
        : { kind: 'message', text: sessionReasonText(state.reason, 'unreachable') };
    case 'waiting':
      return { kind: 'message', text: 'Esperando a que el máster te deje entrar…', loading: true };
    case 'connecting':
      return hasScene ? { kind: 'table', title, connection: 'Reconectando…', reconnect: true } : { kind: 'message', text: 'Conectando…', loading: true };
    case 'admitted':
      return hasScene
        ? { kind: 'table', title, connection: 'Conectado' }
        : { kind: 'message', text: `Conectado a ${title}. Esperando a que el máster muestre una escena.` };
  }
}
