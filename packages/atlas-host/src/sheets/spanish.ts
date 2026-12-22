/**
 * The Spanish names of D&D 5e's terms: what a note or Atlas writes in English (an ability, a skill, a condition, "HP")
 * is shown to players in Spanish. A term it does not know stays as it was written.
 */

/** STR to CHA, as a creature's `stats` lists them. */
export const ABILITY_NAMES = ['Fuerza', 'Destreza', 'Constitución', 'Inteligencia', 'Sabiduría', 'Carisma'] as const;

/** The skills of 5e (2024) by their English key: the Spanish name and the ability (its place in `stats`) behind it. */
const SKILLS: Readonly<Record<string, readonly [name: string, ability: number]>> = {
  acrobatics: ['Acrobacias', 1], 'animal handling': ['Trato con animales', 4], arcana: ['Arcanos', 3], athletics: ['Atletismo', 0],
  deception: ['Engaño', 5], history: ['Historia', 3], insight: ['Perspicacia', 4], intimidation: ['Intimidación', 5],
  investigation: ['Investigación', 3], medicine: ['Medicina', 4], nature: ['Naturaleza', 3], perception: ['Percepción', 4],
  performance: ['Interpretación', 5], persuasion: ['Persuasión', 5], religion: ['Religión', 3], 'sleight of hand': ['Juego de manos', 1],
  stealth: ['Sigilo', 1], survival: ['Supervivencia', 4],
};
export const SKILL_BASES = Object.values(SKILLS);

const TERMS = new Map<string, string>([
  ...['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'].map((key, index) => [key, ABILITY_NAMES[index]!] as const),
  ...['str', 'dex', 'con', 'int', 'wis', 'cha'].map((key, index) => [key, ABILITY_NAMES[index]!] as const),
  ...Object.entries(SKILLS).map(([key, [name]]) => [key, name] as const),
  ['initiative', 'Iniciativa'], ['hp', 'PG'], ['hit points', 'PG'], ['temp hp', 'PG temporales'], ['temporary hit points', 'PG temporales'],
  ['blinded', 'Cegado'], ['charmed', 'Hechizado'], ['concentrating', 'Concentrado'], ['concentration', 'Concentración'], ['dead', 'Muerto'],
  ['deafened', 'Ensordecido'], ['exhaustion', 'Agotamiento'], ['frightened', 'Asustado'], ['grappled', 'Agarrado'], ['incapacitated', 'Incapacitado'],
  ['invisible', 'Invisible'], ['paralyzed', 'Paralizado'], ['petrified', 'Petrificado'], ['poisoned', 'Envenenado'], ['prone', 'Derribado'],
  ['restrained', 'Apresado'], ['stunned', 'Aturdido'], ['unconscious', 'Inconsciente'],
]);

/** `term` in Spanish, or as it is where it is no term of 5e. */
export function inSpanish(term: string): string {
  return TERMS.get(term.trim().toLowerCase().replace(/_/g, ' ')) ?? term;
}
