import { describe, expect, it } from 'vitest';
import type { PlayerSessionState } from '../../../src/app/online/PlayerSession';
import { NOT_HELD_TEXT, pageScreen } from '../../../src/app/online/page/pageScreen';

const state = (overrides: Partial<PlayerSessionState>): PlayerSessionState => ({
  status: 'connecting', playerId: null, title: null, players: [], reason: null, ...overrides,
});
const UNREACHABLE = "No se ha podido conectar. Comprueba el enlace; si es correcto, puede que el máster tenga que añadir un servidor de retransmisión en los ajustes de Atlas.";

describe('join page screens', () => {
  it('shows the name form before joining', () => {
    expect(pageScreen(null, false)).toEqual({ kind: 'form' });
  });

  it('shows full-screen messages while connecting, waiting, refused or ended', () => {
    expect(pageScreen(state({ status: 'connecting' }), false)).toEqual({ kind: 'message', text: 'Conectando…', loading: true });
    expect(pageScreen(state({ status: 'waiting' }), false)).toEqual({ kind: 'message', text: 'Esperando a que el máster te deje entrar…', loading: true });
    expect(pageScreen(state({ status: 'admitted', title: 'Vault' }), false))
      .toEqual({ kind: 'message', text: 'Conectado a Vault. Esperando a que el máster muestre una escena.' });
    expect(pageScreen(state({ status: 'denied', reason: 'kicked' }), true)).toEqual({ kind: 'message', text: 'El máster te ha sacado de la sesión.' });
    expect(pageScreen(state({ status: 'lost', reason: 'ended' }), true)).toEqual({ kind: 'message', text: 'La sesión ha terminado.' });
    expect(pageScreen(state({ status: 'denied', reason: 'version' }), true)).toEqual({ kind: 'message', text: 'Esta mesa necesita la página de jugadores actualizada' });
    expect(NOT_HELD_TEXT).toBe("El Atlas del máster está en otro mapa; prueba otra vez en un momento.");
    expect(pageScreen(state({ status: 'lost', reason: 'something-new' }), false)).toEqual({ kind: 'message', text: UNREACHABLE });
    expect(pageScreen(state({ status: 'lost', reason: 'constructor' }), false)).toEqual({ kind: 'message', text: UNREACHABLE });
  });

  it('shows the table with a scene, also while reconnecting', () => {
    expect(pageScreen(state({ status: 'admitted', title: 'Vault' }), true)).toEqual({ kind: 'table', title: 'Vault', connection: 'Conectado' });
    expect(pageScreen(state({ status: 'connecting', title: 'Vault' }), true)).toEqual({ kind: 'table', title: 'Vault', connection: 'Reconectando…', reconnect: true });
    expect(pageScreen(state({ status: 'admitted' }), true)).toMatchObject({ kind: 'table', title: 'la mesa' });
  });

  it('offers to join again once the connection is lost for good, not when refused', () => {
    expect(pageScreen(state({ status: 'lost', reason: 'connection-lost' }), true)).toEqual({ kind: 'message', text: 'Se ha perdido la conexión con el máster.', rejoin: true });
    expect(pageScreen(state({ status: 'lost', reason: 'unreachable' }), false)).not.toHaveProperty('rejoin');
    expect(pageScreen(state({ status: 'denied', reason: 'kicked' }), false)).not.toHaveProperty('rejoin');
  });
});
