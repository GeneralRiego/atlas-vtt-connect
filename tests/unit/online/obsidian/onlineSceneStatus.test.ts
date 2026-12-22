import { describe, expect, it } from 'vitest';
import { onlineSceneStatus } from '../../../../src/app/online/obsidian/onlineSceneStatus';
import type { PlayerSessionState } from '../../../../src/app/online/PlayerSession';

const state = (status: PlayerSessionState['status'], reason: string | null = null, title: string | null = 'Table'): PlayerSessionState => ({
  status, playerId: 'p1', title, players: [], reason,
});

describe('onlineSceneStatus', () => {
  it('names the session and its connection', () => {
    expect(onlineSceneStatus(state('admitted'), true)).toEqual({ title: 'Table', connection: 'Conectado', tone: 'connected', message: null, reconnect: false });
    expect(onlineSceneStatus(state('admitted'), false).message).toBe('Esperando a que el máster muestre una escena.');
    expect(onlineSceneStatus(state('connecting', null, null), false)).toMatchObject({ title: 'the table', connection: 'Conectando…', tone: 'pending' });
    expect(onlineSceneStatus(state('connecting'), true).connection).toBe('Reconectando…');
    expect(onlineSceneStatus(state('waiting'), false)).toMatchObject({ connection: 'Esperando al máster', message: 'Esperando a que el máster te deje entrar…' });
    expect(onlineSceneStatus(null, false)).toMatchObject({ title: 'the table', connection: 'Conectando…' });
  });

  it("says why the session ended in the join page's words, and offers Reconnect after a lost connection", () => {
    expect(onlineSceneStatus(state('lost', 'ended'), true)).toEqual({ title: 'Table', connection: 'Desconectado', tone: 'ended', message: 'La sesión ha terminado.', reconnect: false });
    expect(onlineSceneStatus(state('lost', 'connection-lost'), true)).toMatchObject({ message: 'Se ha perdido la conexión con el máster.', reconnect: true });
    expect(onlineSceneStatus(state('lost', 'unreachable'), false)).toMatchObject({ reconnect: true });
    expect(onlineSceneStatus(state('denied', 'kicked'), true)).toMatchObject({ message: 'El máster te ha sacado de la sesión.', reconnect: false });
    expect(onlineSceneStatus(state('denied', 'version'), true).message).toBe('Esta mesa necesita la página de jugadores actualizada');
    expect(onlineSceneStatus(state('lost', 'replaced'), true).message).toBe('Has entrado desde otra pestaña.');
  });
});
