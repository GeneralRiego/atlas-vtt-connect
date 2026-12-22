import { describe, expect, it } from 'vitest';
import { App, Setting, type Plugin, type SettingDefinitionRender } from 'obsidian';
import { UPDATE_ATLAS_TO_SHARE } from '../../../src/connect/connectSharing';
import { ConnectSettingTab } from '../../../src/connect/settingTab';
import { ConnectSettingsStore } from '../../../src/connect/settingsStore';
import { fakeDataPlugin } from './fakeDataPlugin';
import { memoryKeyValueStore } from '../../../src/app/online/sharing/identity/deviceKeys';

async function renderTab(): Promise<{ tab: ConnectSettingTab; store: ConnectSettingsStore; el: HTMLElement }> {
  const store = await ConnectSettingsStore.load(fakeDataPlugin(null), memoryKeyValueStore());
  const tab = new ConnectSettingTab(new App(), {} as Plugin, store);
  tab.display();
  return { tab, store, el: tab.containerEl };
}

function rowOf(el: HTMLElement, name: string): HTMLElement {
  const row = [...el.querySelectorAll<HTMLElement>('.setting-item')]
    .find((item) => item.querySelector('.setting-item-name')?.textContent === name);
  if (!row) throw new Error(`No row "${name}"`);
  return row;
}

function type(input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

describe('ConnectSettingTab', () => {
  it('shows the online rows', async () => {
    const { el } = await renderTab();
    const names = [...el.querySelectorAll('.setting-item-name')].map((node) => node.textContent);
    for (const name of ['Servidor de conexión', 'Dirección de tu servidor', 'Servidores de retransmisión (TURN)', 'Página de jugadores', 'Propiedades de las notas compartidas', 'Registrar los eventos del juego en línea']) {
      expect(names).toContain(name);
    }
  });

  it('offers New table key, which asks before replacing the key', async () => {
    const store = await ConnectSettingsStore.load(fakeDataPlugin(null), memoryKeyValueStore());
    let asked = 0;
    const tab = new ConnectSettingTab(new App(), {} as Plugin, store, () => null, () => { asked++; });
    tab.display();
    const button = rowOf(tab.containerEl, 'Clave de mesa').querySelector('button')!;
    expect(button.textContent).toBe('Nueva clave de mesa');
    button.click();
    expect(asked).toBe(1);
  });

  it('offers the same rows to Obsidian 1.13 and later as definitions, with search terms', async () => {
    const { tab, store } = await renderTab();
    const definitions = tab.getSettingDefinitions() as SettingDefinitionRender[];
    expect(definitions.map((definition) => definition.name)).toEqual([...tab.containerEl.querySelectorAll('.setting-item-name')].map((node) => node.textContent));
    expect(definitions.find((definition) => definition.name === 'Servidores de retransmisión (TURN)')!.aliases).toContain('turn');
    const host = document.createElement('div');
    const pageRow = definitions.find((definition) => definition.name === 'Página de jugadores')!;
    pageRow.render(new Setting(host), undefined as never);
    type(host.querySelector('input')!, 'https://other.example/');
    expect(store.get().playerPageUrl).toBe('https://other.example/');
  });

  it('saves a new player page address, and ignores one that is not a web address', async () => {
    const { el, store } = await renderTab();
    const input = rowOf(el, 'Página de jugadores').querySelector('input')!;
    type(input, 'https://my.example/join/');
    expect(store.get().playerPageUrl).toBe('https://my.example/join/');
    type(input, 'not a url');
    expect(store.get().playerPageUrl).toBe('https://my.example/join/');
  });

  it('keeps the own server fields disabled while the PeerJS cloud is chosen, and enables them for a custom server', async () => {
    const { el, store } = await renderTab();
    const address = rowOf(el, 'Dirección de tu servidor');
    const inputs = [...address.querySelectorAll('input')];
    expect(inputs.map((input) => input.getAttribute('aria-label'))).toEqual(['Servidor', 'Puerto', 'Ruta']);
    expect(inputs.every((input) => input.disabled)).toBe(true);
    expect(address.classList.contains('is-disabled')).toBe(true);
    const select = rowOf(el, 'Servidor de conexión').querySelector('select')!;
    select.value = 'custom';
    select.dispatchEvent(new Event('change'));
    expect(store.get().signaling.mode).toBe('custom');
    expect(inputs.every((input) => !input.disabled)).toBe(true);
    expect(address.classList.contains('is-disabled')).toBe(false);
    expect(rowOf(el, 'Clave y TLS de tu servidor').classList.contains('is-disabled')).toBe(false);
  });

  it('gives the own server address and other wide controls their own row, with the host widest', async () => {
    const { el } = await renderTab();
    for (const name of ['Dirección de tu servidor', 'Servidores de retransmisión (TURN)', 'Página de jugadores', 'Propiedades de las notas compartidas']) {
      expect(rowOf(el, name).classList.contains('atlas-setting-wrap--below')).toBe(true);
    }
    expect(rowOf(el, 'Dirección de tu servidor').querySelector('input[aria-label="Servidor"]')!.classList.contains('atlas-setting-wrap__wide')).toBe(true);
  });

  it('saves the relay list and the shared properties', async () => {
    const { el, store } = await renderTab();
    type(rowOf(el, 'Servidores de retransmisión (TURN)').querySelector('textarea')!, 'turn:relay.example.org:3478 user secret');
    expect(store.get().turnServers).toEqual([{ urls: 'turn:relay.example.org:3478', username: 'user', credential: 'secret' }]);
    type(rowOf(el, 'Propiedades de las notas compartidas').querySelector('input')!, 'tags, atlas-share, status');
    expect(store.get().shareableProperties).toEqual(['tags', 'status']);
  });

  it('stops following the settings once the tab is hidden', async () => {
    const { tab, store, el } = await renderTab();
    const address = rowOf(el, 'Dirección de tu servidor');
    tab.hide();
    store.set({ signaling: { ...store.get().signaling, mode: 'custom' } });
    expect(address.classList.contains('is-disabled')).toBe(true);
  });

  it('says to update Atlas while the bound Atlas cannot share notes and maps, and not otherwise', async () => {
    const store = await ConnectSettingsStore.load(fakeDataPlugin(null), memoryKeyValueStore());
    let notice: string | null = UPDATE_ATLAS_TO_SHARE;
    const tab = new ConnectSettingTab(new App(), {} as Plugin, store, () => notice);
    tab.display();
    expect(rowOf(tab.containerEl, 'Compartir notas y mapas').querySelector('.setting-item-description')?.textContent).toBe('Actualiza Atlas VTT para compartir notas y mapas.');
    notice = null;
    tab.display();
    expect(() => rowOf(tab.containerEl, 'Compartir notas y mapas')).toThrow();
  });
});
