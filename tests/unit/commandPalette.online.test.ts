import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PaletteCommand } from '@atlas-vtt/api-types';
import { onlineSessionStore, resetOnlineSessionStore } from '../../src/app/online/onlineSessionStore';
import { gmUiHarness, type GmUiHarness } from './online/gmUiFixtures';

let harness: GmUiHarness;

beforeEach(() => { harness = gmUiHarness(); });
afterEach(() => {
  harness.gm();
  act(() => { resetOnlineSessionStore(); });
});

const commands = (): PaletteCommand[] => harness.ui.palette(harness.scene.view).find((section) => section.id === 'online')?.commands ?? [];
const command = (label: string): PaletteCommand | undefined => commands().find((entry) => entry.label === label);

describe('Online play in the command palette', () => {
  it('is the section "Juego en línea", which always offers the online session panel', () => {
    expect(harness.ui.palette(harness.scene.view).map((section) => section.title)).toEqual(['Juego en línea']);
    expect(command('Terminar sesión en línea')).toBeUndefined();
    expect(command('Dejar de mostrar')).toBeUndefined();
    expect(command('Sesión en línea')).toMatchObject({ icon: 'network', keywords: ['online', 'players', 'join', 'link', 'host'] });
    command('Sesión en línea')!.run();
    expect(harness.ui.panelContainer('online', harness.scene.view)).not.toBeNull();
  });

  it('offers Present to players for an open scene not presented, and Stop presenting while one is', async () => {
    expect(commands().map((entry) => entry.id)).toEqual(['online-session', 'present-to-players']);
    await act(async () => { command('Mostrar a los jugadores')!.run(); });
    expect(harness.atlas.presentation.current()).toMatchObject({ tabId: 'tavern' });
    expect(command('Mostrar a los jugadores')).toBeUndefined();
    command('Dejar de mostrar')!.run();
    expect(harness.atlas.presentation.current()).toBeNull();
  });

  it('offers to present again once the view shows another tab', () => {
    harness.present(harness.scene.view, harness.scene.tavern);
    expect(command('Mostrar a los jugadores')).toBeUndefined();
    harness.scene.tabs.getState().setActiveTab(harness.scene.dungeon);
    expect(command('Mostrar a los jugadores')).toBeDefined();
    expect(command('Dejar de mostrar')).toBeDefined();
  });

  it('offers Stop online session while hosting', () => {
    harness.host();
    command('Terminar sesión en línea')!.run();
    expect(harness.service.stop).toHaveBeenCalledOnce();
  });

  it('offers nothing in a player view', () => {
    // a player window is not one of Atlas's listed map views: no slot draws in it
    expect(harness.ui.palette('player')).toEqual([]);
  });

  it('is read again, not stale: a session that starts or a scene presented shows in the next draw', () => {
    onlineSessionStore.setState({ status: 'hosting' });
    expect(command('Terminar sesión en línea')).toBeDefined();
    onlineSessionStore.setState({ status: 'idle' });
    expect(command('Terminar sesión en línea')).toBeUndefined();
  });
});

describe('Online play in the map\'s More options menu', () => {
  const items = (): string[] => harness.ui.viewMenu(harness.scene.view).map((item) => item.label);

  it('offers "Online session…", which opens the panel, and Present to players', () => {
    expect(items()).toEqual(['Sesión en línea…', 'Mostrar a los jugadores']);
    harness.ui.viewMenu(harness.scene.view)[0]!.onClick!();
    expect(harness.ui.panelContainer('online', harness.scene.view)).not.toBeNull();
  });

  it('offers Stop presenting while a scene is presented, and Present to players runs the presentation', async () => {
    await act(async () => { harness.ui.viewMenu(harness.scene.view)[1]!.onClick!(); });
    expect(harness.atlas.presentation.current()).toMatchObject({ tabId: 'tavern' });
    expect(items()).toEqual(['Sesión en línea…', 'Dejar de mostrar']);
    harness.ui.viewMenu(harness.scene.view)[1]!.onClick!();
    expect(harness.atlas.presentation.current()).toBeNull();
  });

  it('is empty in a player view', () => {
    // a player window is not one of Atlas's listed map views: no slot draws in it
    expect(harness.ui.viewMenu('player')).toEqual([]);
  });
});
