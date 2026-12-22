/** Receiving: the Shared with me command and buttons, push prompts, and pulled files that follow renames. */
import { openPulledNote } from './receive/openPulled';
import { Notice, type App } from 'obsidian';
import type { ScenesApi } from '@atlas-vtt/api-types';
import { chooseAction, confirmAction, type ChoiceDialogOptions } from '../../ui/confirmDialog';
import { peopleListNames } from './model/forwardedParts';
import { undoLastMerge, type MergeHistory, type UndoOutcome } from './merge/MergeHistory';
import { createUpdatePolicy } from './merge/noteUpdate';
import { askUpdateChoice, openMergePage } from './merge/ui/mergeModals';
import type { PeopleBook } from './people/PeopleBook';
import type { PulledItems, PulledRecord } from './receive/PulledItems';
import { pushPromptListener } from './receive/pushPrompts';
import { codeKindsText, type CodeKind } from './receive/executableContent';
import { SharedWithMe, type PulledCodeChoice } from './receive/SharedWithMe';
import { showPushPrompt } from './receive/ui/pushPrompt';
import { openSharedWithMeModal } from './receive/ui/SharedWithMeModal';
import { setSharedOpener } from './sharedFromView';
import type { SharingScope } from './sharingScope';
import { shareSessionStore, type ShareSession } from './shareSessionStore';
import type { VaultChanges } from './vaultChanges';

const UNDO_NOTICE: Record<UndoOutcome, string> = {
  undone: 'Combinación deshecha.',
  declined: 'No se ha deshecho nada.',
  nothing: 'Esta nota no tiene ninguna combinación que deshacer.',
};

/**
 * The question for a received map changed here and shared again. With `replaces` (Atlas's `replaceMap`), the fork's:
 * Take theirs replaces the receiver's copy, so it has the warning style. Without it (an older Atlas, or a scene Connect
 * did not add), Atlas cannot replace the scene (`installUpdate` in mapPull.ts), so both answers add a scene and neither
 * destroys anything: no warning style.
 */
export const mapUpdateDialog = (title: string, replaces = false): ChoiceDialogOptions<'both' | 'theirs'> => (replaces
  ? {
    title: `${title} ha cambiado aquí y se ha vuelto a compartir`,
    message: ['Conservar las dos guarda la nueva versión como una segunda escena. Usar la suya sustituye tu copia.'],
    choices: [{ label: 'Conservar las dos', value: 'both' as const }, { label: 'Usar la suya', value: 'theirs' as const, style: 'warning' }],
  }
  : {
    title: `${title} ha cambiado aquí y se ha vuelto a compartir`,
    message: ['Las dos opciones añaden la nueva versión como una escena nueva y tu copia queda igual. Con Usar la suya, los próximos cambios irán a la escena nueva. Con Conservar las dos, a la tuya.'],
    choices: [{ label: 'Conservar las dos', value: 'both' as const }, { label: 'Usar la suya', value: 'theirs' as const }],
  });

const confirmMapUpdate = (title: string, replaces: boolean): Promise<'both' | 'theirs' | null> => chooseAction(mapUpdateDialog(title, replaces));

/**
 * The question for a pulled note that holds code other plugins run. Pull without code is the last button, so it has
 * focus; Pull as is names the sender, since their code then runs here wherever those plugins are installed.
 */
export const pulledCodeDialog = (title: string, personName: string, kinds: readonly CodeKind[]): ChoiceDialogOptions<PulledCodeChoice> => ({
  title: `${title} holds code`,
  message: [
    `Esta nota de ${personName} tiene código o contenido remoto: ${codeKindsText(kinds)}. Si tienes plugins como Dataview, Datacore, JS Engine o Templater, pueden ejecutar ese código con acceso completo a tu bóveda y a tu ordenador.`,
    'Traer sin código conserva el texto, pero impide que ese código se ejecute o cargue. Los ejemplos de código de la nota pueden cambiar un poco. Otros plugins pueden ejecutar otro código, así que tráela tal cual solo si te fías de la persona.',
  ],
  choices: [{ label: `Traer tal cual (me fío de ${personName})`, value: 'as-is', style: 'warning' }, { label: 'Traer sin código', value: 'without', style: 'cta' }],
});

const confirmCode = (title: string, personName: string, kinds: readonly CodeKind[]): Promise<PulledCodeChoice | null> =>
  chooseAction(pulledCodeDialog(title, personName, kinds));

const sessionName = (personId: string): string | null =>
  shareSessionStore.getState().people.find((person) => person.personId === personId)?.name ?? null;

export interface ReceivingServices {
  pulled: PulledItems;
  people: PeopleBook;
  history: MergeHistory;
  /** Where received maps are added (`Compartido conmigo`), and replaced where Atlas can (`replaceMap`). */
  scenes: Pick<ScenesApi, 'addToCollection' | 'list' | 'replaceMap'>;
  /** Whether a map file is open in a GM map view, where Atlas will not replace it; unknown without Atlas's `views`. */
  isOpen?: (mapPath: string) => boolean;
  /** The vault's renames and deletions, for the plugin's lifetime: pulled files follow them. */
  vaultChanges: Pick<VaultChanges, 'attach'>;
}

/** One service per share session: a new session (a new node) gets a fresh one. */
function sharedWithMeFor(app: App, services: ReceivingServices): () => SharedWithMe | null {
  const { pulled, history, people, scenes, isOpen } = services;
  // Choices and the merge page run only inside a pull the receiver started.
  const policy = createUpdatePolicy({
    pulled, ask: (context) => askUpdateChoice(app, context), merge: (request) => openMergePage(app, request), warn: (message) => new Notice(message),
  });
  const replaced = (record: PulledRecord, before: string, after: string): Promise<void> => history.add(record, { at: Date.now(), before, after });
  let current: { node: ShareSession['node']; service: SharedWithMe } | null = null;
  return () => {
    const session = shareSessionStore.getState().session;
    if (!session) return null;
    if (current?.node !== session.node) {
      current = {
        node: session.node,
        service: new SharedWithMe({
          app, pulled, node: session.node, tableId: session.tableId, policy, replaced, rehomed: (record) => history.clear(record),
          nameOf: (personId) => sessionName(personId) ?? 'Alguien',
          nameAt: peopleListNames(people, session.tableId),
          scenes, confirmMapUpdate, confirmCode, notify: (text) => new Notice(text), ...(isOpen ? { isOpen } : {}),
        }),
      };
    }
    return current.service;
  };
}

export function registerReceiving(plugin: SharingScope, services: ReceivingServices): void {
  const { pulled, people, history, vaultChanges } = services;
  void pulled.ready();
  void people.ready();
  const sharedWithMe = sharedWithMeFor(plugin.app, services);
  const open = (app: App): void => openSharedWithMeModal(app, sharedWithMe());
  plugin.addCommand({ id: 'shared-with-me', name: 'Compartido conmigo…', callback: () => open(plugin.app) });
  plugin.addCommand({
    id: 'undo-shared-merge', name: 'Deshacer la última combinación',
    checkCallback: (checking) => {
      const file = plugin.app.workspace.getActiveFile();
      const record = file ? pulled.byPath(file.path) : null;
      if (!record || record.kind !== 'note') return false;
      if (!checking) {
        void undoLastMerge(plugin.app, history, record, () => confirmAction({
          title: '¿Deshacer la última combinación?',
          message: ['Esta nota ha cambiado después de combinarla. Al deshacer, vuelve al texto de antes de la combinación.'],
          confirmLabel: 'Deshacer', destructive: true,
        })).then((outcome) => new Notice(UNDO_NOTICE[outcome]));
      }
      return true;
    },
  });
  plugin.addCommand({
    id: 'forget-shared-choice', name: 'Olvidar la opción recordada',
    checkCallback: (checking) => {
      const file = plugin.app.workspace.getActiveFile();
      const record = file ? pulled.byPath(file.path) : null;
      if (!record || record.kind !== 'note' || (record.choice === undefined && record.silent === undefined)) return false;
      if (!checking) {
        pulled.forgetChoice(record.key);
        new Notice('Opción olvidada. El próximo cambio de esta nota volverá a preguntar.');
      }
      return true;
    },
  });
  setSharedOpener(open);
  plugin.register(() => setSharedOpener(null));
  // A push shows a prompt; only Pull writes anything.
  const prompts = pushPromptListener({
    show: showPushPrompt, service: sharedWithMe, notify: (text) => new Notice(text),
    // A note the receiver allowed in opens, as a pull from Shared with me does.
    open: (path) => { void openPulledNote(plugin.app, path); },
  });
  plugin.register(shareSessionStore.subscribe(prompts));
  plugin.register(() => prompts.dispose());
  // Pulled files follow renames; a deleted one leaves its record without a path, so no later file is taken for it.
  // Heard for the plugin's lifetime: what changed while Atlas was away arrives first (`VaultChanges`).
  plugin.register(vaultChanges.attach((change) => {
    if ('rename' in change) pulled.renamed(change.rename[0], change.rename[1]);
    else pulled.deleted(change.removed);
  }));
}
