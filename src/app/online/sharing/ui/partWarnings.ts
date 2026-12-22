/** What Share with… tells the sender about a note's part tags: warnings, and the error that stops it being shared. */
import { strayEndProblem } from '../model/noteFilter';
import type { PartProblems } from '../model/privateParts';
import { END_TAG } from '../model/privateTags';

const MAX_UNREADABLE_WARNINGS = 3;
export const OLD_CALLOUTS_WARNING = 'Esta nota aún usa los recuadros antiguos > [!private], que no se comparten. Usa Marcar la selección como privada en su lugar.';
export const TAG_IN_CODE_WARNING = 'Una etiqueta dentro de código o de un enlace no funciona. El resto de la nota no se comparte.';
export const UNCLOSED_COMMENT_WARNING = 'A %% comment is never closed before the next tag (a %% in code counts too), so everything after it is hidden from everyone.';

export function partWarnings(problems: PartProblems): string[] {
  const { strayText } = problems;
  return [
    ...(problems.tagInCodeOrLink ? [TAG_IN_CODE_WARNING] : []),
    ...(strayText?.oldCallout ? [OLD_CALLOUTS_WARNING] : []),
    ...(strayText && !strayText.oldCallout
      ? [`"${strayText.text}" parece una etiqueta, pero no lo es, así que lo que sigue queda oculto para todos. Usa Compartir parte sobre la selección para marcar partes.`]
      : []),
    ...[...new Set(problems.malformed)].slice(0, MAX_UNREADABLE_WARNINGS)
      .map((start) => `No se ha podido leer la etiqueta privada "${start}". Lo que marca queda oculto para todos.`),
    ...(problems.unclosed ? [`Una etiqueta privada no se cierra con ${END_TAG}, así que lo que sigue queda oculto para todos.`] : []),
    ...(problems.unclosedComment ? [UNCLOSED_COMMENT_WARNING] : []),
  ];
}

/** The reason the note is not shared at all, or null. */
export function partError(problems: PartProblems): string | null {
  const line = problems.strayEndLines[0];
  return line === undefined ? null : strayEndProblem(line);
}
