import type { Plugin } from 'vite';

/**
 * The 3D board in Spanish, for the player page: the vendored bundle carries Atlas's own Spanish texts but always shows
 * the English ones, so its language is switched as the page is built, and what Tabletop wrote only in English and players
 * see is replaced here. `vendor/tabletop` itself stays as it came.
 */

/** The bundle's choice of language: the base one, its plural rules, and the two in use set to them. */
const LANGUAGE = /([\w$]+)="en",([\w$]+)=new Intl\.PluralRules\(\1\),([\w$]+)=\1,([\w$]+)=\2/;

/** Text in the bundle, as it is written there → what players read. Short words carry the code beside them, so no other use of the word changes. */
const TEXTS: ReadonlyArray<readonly [string, string]> = ([
  // Damage and shapes
  ['{acid:"Acid",bludgeoning:"Bludgeoning",cold:"Cold",explosion:"Explosion",fire:"Fire",force:"Force",lightning:"Lightning",necrotic:"Necrotic",piercing:"Piercing",poison:"Poison",psychic:"Psychic",radiant:"Radiant",slashing:"Slashing",thunder:"Thunder"}',
    '{acid:"Ácido",bludgeoning:"Contundente",cold:"Frío",explosion:"Explosión",fire:"Fuego",force:"Fuerza",lightning:"Relámpago",necrotic:"Necrótico",piercing:"Perforante",poison:"Veneno",psychic:"Psíquico",radiant:"Radiante",slashing:"Cortante",thunder:"Trueno"}'],
  ['{sphere:"Sphere",cube:"Cube",cylinder:"Cylinder / line",cone:"Cone",wall:"Wall"}', '{sphere:"Esfera",cube:"Cubo",cylinder:"Cilindro o línea",cone:"Cono",wall:"Muro"}'],
  ['{sphere:"Radius",cube:"Side",cylinder:"Radius",cone:"Length",wall:"Thick"}', '{sphere:"Radio",cube:"Lado",cylinder:"Radio",cone:"Largo",wall:"Grosor"}'],
  // A spell's card
  ['"Cantrip":`Level ${', '"Truco":`Nivel ${'],
  ['"Casting time"', '"Tiempo de lanzamiento"'], ['["Range",t.range]', '["Alcance",t.range]'], ['["Area",', '["Área",'],
  ['["Damage",`', '["Daño",`'], ['["Save",t.save]', '["Salvación",t.save]'], ['["Attack","Spell attack"]', '["Ataque","Ataque de conjuro"]'],
  ['["Components",', '["Componentes",'], ['["Duration",', '["Duración",'],
  ['radius${t.from==="self"?" round the caster":" sphere"}', 'de radio${t.from==="self"?" alrededor del lanzador":""}'],
  ['cube${t.from==="self"?" from the caster":""}', 'de cubo${t.from==="self"?" desde el lanzador":""}'],
  ['`Show ${e.name}`', '`Ver ${e.name}`'], ['"Fold the spell"', '"Plegar el conjuro"'], ['dataset.label="Fold"', 'dataset.label="Plegar"'],
  // Finding a spell
  ['"Find a spell"', '"Buscar un conjuro"'], ['"Search spells\\u2026"', '"Buscar conjuros…"'], ['"Search spells"', '"Buscar conjuros"'],
  ['"No spell note by that name."', '"No hay ninguna nota de conjuro con ese nombre."'],
  [`'No spell notes found: put them in a folder named with "Spells".'`, `'No hay notas de conjuros: ponlas en una carpeta con "Spells" en el nombre.'`],
  ['"This spell has no area: set one below, or cast it as it is."', '"Este conjuro no tiene área: ponle una abajo o lánzalo tal cual."'],
  ['"Pick a spell to see it, or set an area below."', '"Elige un conjuro para verlo o pon un área abajo."'],
  ['i("Shape","shape"', 'i("Forma","shape"'], ['"Starts","from"', '"Empieza","from"'], ['"From the caster"', '"En el lanzador"'], ['"At a point"', '"En un punto"'],
  ['o("Length","length")', 'o("Largo","length")'], ['o("High","length")', 'o("Alto","length")'], ['o("Longest","longest")', 'o("Largo máximo","longest")'],
  ['i("Damage","effect",[["","None"]', 'i("Daño","effect",[["","Ninguno"]'],
  ['?`Effects: ${l5(a)}`:"Effects"', '?`Efectos: ${l5(a)}`:"Efectos"'], ['?`Effects: ${l5(this.draft.rules)}`:"Effects"', '?`Efectos: ${l5(this.draft.rules)}`:"Efectos"'],
  // Casting it
  ['"Damage type"', '"Tipo de daño"'], ['"atlas-tabletop-spellbar__size-name","Damage"', '"atlas-tabletop-spellbar__size-name","Daño"'], ['("option","","None")', '("option","","Ninguno")'],
  ['`${e} in squares`', '`${e} en casillas`'], ['`Less ${e.toLowerCase()}`', '`Menos ${e.toLowerCase()}`'], ['`More ${e.toLowerCase()}`', '`Más ${e.toLowerCase()}`'],
  ['"Back (Esc)":"Back"', '"Volver (Esc)":"Volver"'], ['"Cast a spell":"Cast a spell (F)"', '"Lanzar un conjuro":"Lanzar un conjuro (F)"'],
  ['words:"Cast"', 'words:"Lanzar"'], ['button("Cast"', 'button("Lanzar"'], ['words:"Find"', 'words:"Buscar"'], ['"Clear my spells"', '"Borrar mis conjuros"'],
  ['"Leave (Esc)":"Leave"', '"Salir (Esc)":"Salir"'], ['"F: cast \\xB7 right click: free the mouse":"Click the view to look around"', '"F: lanzar · clic derecho: soltar el ratón":"Pulsa en la vista para mirar alrededor"'],
  ['"From me"', '"Desde mí"'], ['stepper("Length"', 'stepper("Largo"'], ['stepper("High"', 'stepper("Alto"'], ['stepper("Longest"', 'stepper("Largo máximo"'],
  ['label:"Aim"', 'label:"Apuntar"'], ['button("Aim"', 'button("Apuntar"'], ['words:"Aim"', 'words:"Apuntar"'], ['button("Place"', 'button("Colocar"'], ['words:"Place"', 'words:"Colocar"'],
  ['button("Next"', 'button("Siguiente"'], ['words:"Next"', 'words:"Siguiente"'], ['button("Cancel"', 'button("Cancelar"'], ['label:"Cancel"', 'label:"Cancelar"'],
  ['`GM asks ${', '`El máster pide a ${'], ['"Aim the spell asked"', '"Apuntar el conjuro pedido"'], ['button("Decline"', 'button("Rechazar"'], ['words:"Decline"', 'words:"Rechazar"'],
  ['"hits nothing you see":`hits ${', '"no alcanza a nadie que veas":`alcanza a ${'], ['name??"Asked"', 'name??"Pedido"'],
  [`"the wall's other end":"where the wall starts"`, '"el otro extremo del muro":"dónde empieza el muro"'], ['"which way it goes":"its middle"', '"hacia dónde va":"su centro"'],
  ['"Click":"Aim and Place"} to set ${', '"Pulsa":"Apunta y Colocar"} para elegir ${'],
  ['Drag the arrows to move it, the rings to turn it (Shift: freely)', 'Arrastra las flechas para moverlo y los anillos para girarlo (Mayús: libremente)'], ['", from you":""', '", desde ti":""'],
  // The board, its dice and its notices
  ['"Loading the board"', '"Cargando el tablero"'], ['textContent="Stop POV"', 'textContent="Dejar de mirar"'],
  ['"Red","Orange","Yellow","Mint","Sky blue","Blue","Pink","White"', '"Rojo","Naranja","Amarillo","Menta","Azul cielo","Azul","Rosa","Blanco"'],
  ['"Sky blue, blue and white stay clear for colour-blind players."', '"El azul cielo, el azul y el blanco se distinguen bien con daltonismo."'],
  ['textContent="Throw all"', 'textContent="Tirar todos"'], ['this.clear.textContent="Clear"', 'this.clear.textContent="Quitar"'], ['"Clear the dice off the table"', '"Quitar los dados de la mesa"'],
  ['`Sent to the GM: ${e.total} \\xB7 drag a die to throw it again`', '`Enviado al máster: ${e.total} · arrastra un dado para volver a tirarlo`'],
  [`"Couldn't send the roll to the GM."`, '"No se ha podido enviar la tirada al máster."'],
  ['"The tray is empty."', '"La bandeja está vacía."'], ['`Take one ${o} back`', '`Quitar un ${o}`'], ['"Decrease modifier"', '"Bajar el modificador"'], ['"Increase modifier"', '"Subir el modificador"'],
  ['"Advantage for the next roll"', '"Ventaja en la próxima tirada"'],
] as const);

/** The board's code with its texts in Spanish; `missing` are the English ones it no longer has. */
export function boardInSpanish(code: string): { code: string; missing: string[] } {
  if (!LANGUAGE.test(code)) throw new Error('vendor/tabletop: its choice of language is not where vite/boardInSpanish.mts looks for it');
  const missing: string[] = [];
  let out = code.replace(LANGUAGE, '$1="en",$2=new Intl.PluralRules($1),$3="es",$4=new Intl.PluralRules("es")');
  for (const [english, spanish] of TEXTS) {
    if (!out.includes(english)) missing.push(english);
    out = out.replaceAll(english, () => spanish);
  }
  return { code: out, missing };
}

export function spanishBoard(): Plugin {
  return {
    name: 'spanish-board',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('vendor/tabletop/tabletop-player-board.js')) return null;
      const board = boardInSpanish(code);
      for (const text of board.missing) this.warn(`the 3D board no longer says ${text}`);
      return { code: board.code, map: null };
    },
  };
}
