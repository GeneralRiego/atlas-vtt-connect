/**
 * "Nueva clave de mesa": replaces the GM's table key with a new one, for when a copy of the old one may have reached
 * someone else (a vault, sync history or backup made before keys moved out of the settings file, or the online play
 * preview's settings). Every player then joins as a new device and must be approved again.
 */
import type { Plugin } from 'obsidian';
import { Notice } from 'obsidian';
import { webIdentityCrypto, type IdentityCrypto } from '../app/online/sharing/identity/identityCrypto';
import { newTableIdentity, storedTable } from '../app/online/sharing/identity/tableKey';
import type { ConnectSettingsStore } from './settingsStore';
import { onlineSessionStore } from '../app/online/onlineSessionStore';
import { confirmAction, type ConfirmDialogOptions } from '../app/ui/confirmDialog';

export const NEW_TABLE_KEY_LABEL = 'Nueva clave de mesa';
export const NEW_TABLE_KEY_CONFIRM: ConfirmDialogOptions = {
  title: '¿Crear una nueva clave de mesa?',
  message: [
    'Tu mesa recibe una clave nueva, guardada solo en este equipo. La antigua deja de servir.',
    'Tendrás que dar paso otra vez a cada jugador: entran como equipos nuevos, que puedes enlazar con sus personas.',
  ],
  confirmLabel: 'Crear una clave nueva',
  destructive: true,
};
export const STOP_HOSTING_FIRST = 'Termina primero la sesión y luego crea la clave nueva.';
export const NEW_TABLE_KEY_DONE = 'Clave nueva creada. Da paso otra vez a tus jugadores cuando entren.';
export const NEW_TABLE_KEY_NOT_KEPT = "No se ha podido guardar una clave nueva en este equipo, así que tu mesa conserva la antigua.";
/** Shown once after a table key moved out of the settings file or came over from the online play preview. */
export const KEY_MOVED_NOTICE = 'Connect for Atlas VTT guarda ahora la clave de tu mesa solo en este equipo. Si una copia de tu bóveda, su historial de sincronización o una copia de seguridad ha llegado a otra persona, elige Nueva clave de mesa en los ajustes.';

type KeySettings = Pick<ConnectSettingsStore, 'replaceTable'>;

export interface NewTableKeyDeps {
  settings: KeySettings;
  crypto?: IdentityCrypto;
  /** Whether a session is hosted or starting (`onlineSessionStore`). */
  isHosting?: () => boolean;
  confirm?: (options: ConfirmDialogOptions) => Promise<boolean>;
  notify?: (message: string) => void;
}

const hosting = (): boolean => ['hosting', 'starting'].includes(onlineSessionStore.getState().status);

/**
 * `hosting`: refused while a session runs; `cancelled`: the GM said no; `made`: the new key is stored; `not-kept`:
 * local storage refused the new key, so the old one stays.
 */
export async function newTableKey(deps: NewTableKeyDeps): Promise<'made' | 'cancelled' | 'hosting' | 'not-kept'> {
  const isHosting = deps.isHosting ?? hosting;
  const notify = deps.notify ?? ((message: string): void => { new Notice(message); });
  if (isHosting()) {
    notify(STOP_HOSTING_FIRST);
    return 'hosting';
  }
  if (!(await (deps.confirm ?? confirmAction)(NEW_TABLE_KEY_CONFIRM))) return 'cancelled';
  // A session started while the dialog was open keeps the key it started with.
  if (isHosting()) {
    notify(STOP_HOSTING_FIRST);
    return 'hosting';
  }
  const table = await newTableIdentity(deps.crypto ?? webIdentityCrypto);
  if (!deps.settings.replaceTable(storedTable(table))) {
    notify(NEW_TABLE_KEY_NOT_KEPT);
    return 'not-kept';
  }
  notify(NEW_TABLE_KEY_DONE);
  return 'made';
}

/** The command; there whether or not Atlas is bound, since the key is Connect's own. */
export function registerNewTableKey(plugin: Pick<Plugin, 'addCommand'>, settings: KeySettings): void {
  plugin.addCommand({ id: 'new-table-key', name: `${NEW_TABLE_KEY_LABEL}…`, callback: () => { void newTableKey({ settings }); } });
}
