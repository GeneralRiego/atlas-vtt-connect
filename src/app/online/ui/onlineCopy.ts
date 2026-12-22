/** The GM's online play copy, shared by the panel, the toolbar, the palette and the eye button. */
export const ONLINE_SESSION_LABEL = 'Sesión en línea';
export const START_SESSION_LABEL = 'Empezar sesión en línea';
export const STOP_SESSION_LABEL = 'Terminar sesión en línea';
export const CURTAIN_DOWN_LABEL = 'Hide the map from players';
export const SHOW_HANDOUT_LABEL = 'Mostrar una imagen a los jugadores…';
export const STOP_HANDOUT_LABEL = 'Dejar de mostrar la imagen';
export const CLEAR_TEMPLATES_LABEL = "Borrar las plantillas de los jugadores";
export const PRESENT_LABEL = 'Mostrar a los jugadores';
export const STOP_PRESENTING_LABEL = 'Dejar de mostrar';
export const REMOVE_PLAYER_LABEL = 'Sacar al jugador';
export const ONLINE_SECTION_TITLE = 'Juego en línea';
export const JOIN_SESSION_LABEL = 'Entrar en una sesión…';
export const SHARED_WITH_ME_BUTTON = 'Compartido conmigo…';
export const OBSIDIAN_PLAYER_LABEL = 'Joined from Obsidian';
export const KNOWN_PERSON_MARK = '(known)';
export const NEW_PERSON_MARK = '(new)';
/** `notMet`: the name is of someone you added by name, who has never joined (Link hands over what you prepared for them). */
export const sameNameWarning = (name: string, notMet = false): string => (notMet
  ? `${name} está añadido por su nombre y aún no ha entrado`
  : `Ya hay alguien llamado ${name} en tu lista de personas`);
/** A join under the name of a player in the session, from another client than theirs (`GmSession`'s `sameNameAs`). */
export const otherClientWarning = (name: string, connected: boolean): string => (connected
  ? `${name} ya está conectado desde otro navegador o equipo. Si lo permites, habrá dos ${name}.`
  : `No es el navegador ni el equipo que ${name} usó antes. Si lo permites, recibe el sitio y los tokens de ${name}.`);
export const linkToLabel =(name: string): string => `Enlazar con ${name}`;
export const PEOPLE_LABEL = 'Personas';
