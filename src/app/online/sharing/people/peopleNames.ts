/** Names in the people list are compared like this: trimmed, case-insensitive. */
export function nameKey(name: string): string {
  return name.trim().toLocaleLowerCase();
}

/** `name`, or `name (2)`, `name (3)`, … while `taken` says the name is used. */
export function uniqueName(name: string, taken: (key: string) => boolean): string {
  if (!taken(nameKey(name))) return name;
  for (let n = 2; ; n++) {
    const candidate = `${name} (${n})`;
    if (!taken(nameKey(candidate))) return candidate;
  }
}

export const NAME_PROBLEM = 'Escribe un nombre de 40 caracteres como máximo.';

export const nameTakenMessage = (name: string): string => `Ya hay alguien en tu lista de personas que se llama ${name}.`;

/** Whether one of `names` is the name `key` (a `nameKey`). */
export const holdsName = (names: readonly string[], key: string): boolean => names.some((name) => nameKey(name) === key);
