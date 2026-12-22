/**
 * Share part on a selection in a Markdown note: the editor's right-click menu (flat "Share part: …" items,
 * since the Obsidian API has no public submenus) and the same four actions as commands, for hotkeys.
 * Each edit is one editor transaction, so one undo step, and the selection stays on the text.
 */
import { Notice, type Editor, type MarkdownFileInfo, type MarkdownView } from 'obsidian';
import type { PeopleBook } from '../people/PeopleBook';
import type { PartRule } from '../model/privateTags';
import type { SharingScope } from '../sharingScope';
import { shareSessionStore } from '../shareSessionStore';
import { shareWithEveryone, wrapSelection, type PartEdit } from './partEdits';
import { partPeopleFrom } from './partPeople';
import { openPartPeopleModal, type PartPeopleKind } from './PartPeopleModal';

interface PartAction {
  id: string;
  command: string;
  menu: string;
  icon: string;
  run(editor: Editor): void;
}

const NOTE_CHANGED = 'La nota ha cambiado mientras tanto y no se ha marcado nada. Vuelve a seleccionar el texto.';

function selectionOffsets(editor: Editor): { from: number; to: number } {
  const anchor = editor.posToOffset(editor.getCursor('from'));
  const head = editor.posToOffset(editor.getCursor('to'));
  return { from: Math.min(anchor, head), to: Math.max(anchor, head) };
}

function apply(editor: Editor, edit: PartEdit | { refused: string } | null): void {
  if (!edit) return;
  if ('refused' in edit) {
    new Notice(edit.refused);
    return;
  }
  const { change, selection } = edit;
  editor.transaction({ changes: [{ from: editor.offsetToPos(change.from), to: editor.offsetToPos(change.to), text: change.text }] });
  editor.setSelection(editor.offsetToPos(selection.from), editor.offsetToPos(selection.to));
}

function wrap(editor: Editor, rule: PartRule): void {
  const { from, to } = selectionOffsets(editor);
  apply(editor, wrapSelection(editor.getValue(), from, to, rule));
}

function pickAndWrap(plugin: Pick<SharingScope, 'app'>, people: PeopleBook, editor: Editor, kind: PartPeopleKind): void {
  const before = editor.getValue();
  const { from, to } = selectionOffsets(editor);
  void people.ready().then(() => openPartPeopleModal(plugin.app, kind, partPeopleFrom(shareSessionStore.getState(), people), (names) => {
    if (editor.getValue() !== before) {
      new Notice(NOTE_CHANGED);
      return;
    }
    apply(editor, wrapSelection(before, from, to, { kind, names }));
  }));
}

function actions(plugin: Pick<SharingScope, 'app'>, people: PeopleBook): PartAction[] {
  return [
    { id: 'part-private', command: 'Marcar la selección como privada', menu: 'Compartir parte: privada', icon: 'eye-off', run: (editor) => wrap(editor, { kind: 'private' }) },
    { id: 'part-only', command: 'Compartir la selección solo con…', menu: 'Compartir parte: solo con…', icon: 'user-check', run: (editor) => pickAndWrap(plugin, people, editor, 'only') },
    { id: 'part-except', command: 'Compartir la selección con todos menos…', menu: 'Compartir parte: todos menos…', icon: 'user-x', run: (editor) => pickAndWrap(plugin, people, editor, 'except') },
    {
      id: 'part-everyone', command: 'Compartir la selección con todos', menu: 'Compartir parte: todos', icon: 'users',
      run: (editor) => {
        const { from, to } = selectionOffsets(editor);
        apply(editor, shareWithEveryone(editor.getValue(), from, to));
      },
    },
  ];
}

const inMarkdownNote = (info: MarkdownView | MarkdownFileInfo): boolean => info.file?.extension === 'md';

export function registerPartCommands(plugin: Pick<SharingScope, 'app' | 'addCommand' | 'registerEvent'>, people: PeopleBook): void {
  const list = actions(plugin, people);
  for (const action of list) {
    plugin.addCommand({
      id: action.id, name: action.command, icon: action.icon,
      editorCheckCallback: (checking, editor, info) => {
        if (!editor.somethingSelected() || !inMarkdownNote(info)) return false;
        if (!checking) action.run(editor);
        return true;
      },
    });
  }
  plugin.registerEvent(plugin.app.workspace.on('editor-menu', (menu, editor, info) => {
    if (!editor.somethingSelected() || !inMarkdownNote(info)) return;
    for (const action of list) {
      menu.addItem((item) => item.setTitle(action.menu).setIcon(action.icon).setSection('selection').onClick(() => action.run(editor)));
    }
  }));
}
