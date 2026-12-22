// online-client/manual.mts
/**
 * The players' manual, the last part of the sheet drawer: how the page works and the D&D 5e (2024) rules they need at
 * the table, summed up in our own words. Each chapter opens on its own, so a doubt is two clicks away.
 */
type Entry = readonly [term: string, text: string];

export const MANUAL: ReadonlyArray<readonly [chapter: string, entries: readonly Entry[]]> = [
  ['Cómo usar esta página', [
    ['Moverte por el mapa', 'Arrastra el fondo para desplazarte y usa la rueda del ratón para acercarte o alejarte.'],
    ['Mover tu personaje', 'Con Mover elegido, arrastra tu token. Mientras lo arrastras ves la distancia. Pulsa Espacio para fijar una esquina del camino y Escape para cancelar.'],
    ['Tirar', 'En Tiradas, pulsa el número que te pida el máster. Los dados de tus ataques, conjuros y rasgos también se pulsan.'],
    ['Ventaja y desventaja', 'Activa el interruptor antes de tirar y apágalo después. Para una sola tirada, pulsa con Mayús (ventaja) o con Alt (desventaja).'],
    ['El panel de combate', 'En combate sale abajo. Arriba están tus espacios y usos, tu acción, tu acción adicional, tu reacción y los metros que te quedan. Debajo, una tarjeta por cada cosa que puedes hacer. Cuando acabes, pulsa Terminar turno.'],
    ['Atacar a alguien', 'En combate, pulsa el arma o el conjuro y luego a tu objetivo, en el mapa o en su retrato de arriba. Con V tiras con ventaja y con D, con desventaja. El máster te cuenta cómo ha ido el golpe.'],
    ['Dados sueltos', 'El botón Dados de la barra de abajo abre la bandeja: elige los dados y pulsa Tirar.'],
    ['Medir', 'Arrastra sobre el mapa para saber una distancia. La medida se borra sola.'],
    ['Plantilla', 'Arrastra para dejar en el mapa la zona de un conjuro. Para quitarla, púlsala con la herramienta Plantilla.'],
    ['Señalar algo', 'En la flecha junto a Mover están el puntero láser y Señalar un punto. Los ve toda la mesa.'],
    ['Historial', 'El botón del reloj con la flecha, arriba a la derecha, guarda las tiradas. En su parte Combate está lo que ha pasado en la pelea.'],
    ['Gastar conjuros y usos', 'En Conjuros y usos, marca una casilla al gastarla y desmárcala al recuperarla.'],
    ['Tus puntos de golpe', 'Los cambia el máster. Dile cuándo te curas.'],
  ]],
  ['Tiradas: lo básico', [
    ['La tirada', 'Un d20 más tu número. Si igualas o superas la dificultad que tiene en mente el máster, lo consigues.'],
    ['Prueba', 'Para intentar algo: trepar, mentir, buscar. El máster te dice qué característica o habilidad usar.'],
    ['Salvación', 'Para resistir algo que te pasa: un veneno, una explosión, un hechizo.'],
    ['Ventaja', 'Tiras dos d20 y te quedas con el mejor. Con desventaja, con el peor. Si tienes las dos, se anulan.'],
    ['Inspiración heroica', 'Gástala para repetir un dado que acabes de tirar. Te quedas con el resultado nuevo.'],
  ]],
  ['Qué habilidad es cada una', [
    ['Fuerza', 'Atletismo: trepar, saltar, nadar.'],
    ['Destreza', 'Acrobacias: mantener el equilibrio. Juego de manos: robar o esconder algo pequeño. Sigilo: que no te vean ni te oigan.'],
    ['Inteligencia', 'Arcanos: magia. Historia: el pasado. Investigación: sacar conclusiones de las pistas. Naturaleza: animales, plantas y terreno. Religión: dioses y ritos.'],
    ['Sabiduría', 'Medicina: saber qué le pasa a un herido. Percepción: ver u oír algo. Perspicacia: notar si alguien miente. Supervivencia: seguir rastros y orientarte. Trato con animales: calmarlos o guiarlos.'],
    ['Carisma', 'Engaño: mentir. Interpretación: actuar o tocar música. Intimidación: asustar. Persuasión: convencer por las buenas.'],
    ['Constitución', 'No tiene habilidades. Se usa para aguantar y para mantener la concentración.'],
  ]],
  ['Tu turno en combate', [
    ['Movimiento', 'Hasta tu velocidad, y puedes repartirlo antes y después de actuar. Cada casilla son 5 pies (1,5 m). El terreno difícil cuesta el doble.'],
    ['Una acción', 'Atacar, lanzar un conjuro o cualquiera de la lista de acciones.'],
    ['Una acción adicional', 'Solo si un rasgo, un conjuro o un objeto dice que la usa. Beber una poción de curación es una.'],
    ['Una reacción', 'Una por ronda, también fuera de tu turno. La recuperas al empezar tu turno.'],
    ['Ataque de oportunidad', 'Si un enemigo que ves sale de tu alcance cuerpo a cuerpo, puedes gastar tu reacción para atacarle una vez. A ti te pueden hacer lo mismo.'],
    ['Gratis', 'Hablar un poco y tocar un objeto, como abrir una puerta.'],
  ]],
  ['Acciones que puedes hacer', [
    ['Atacar', 'Un ataque con un arma o sin armas. Puedes sacar o guardar un arma como parte del ataque.'],
    ['Magia', 'Lanzas un conjuro o usas un objeto mágico.'],
    ['Correr', 'Te mueves otra vez tu velocidad.'],
    ['Destrabarse', 'Este turno, moverte no provoca ataques de oportunidad.'],
    ['Esquivar', 'Hasta tu próximo turno, te atacan con desventaja si ves al atacante, y tienes ventaja en las salvaciones de Destreza.'],
    ['Ayudar', 'Das ventaja a un compañero en una prueba que sepas hacer, o en su ataque contra un enemigo que tengas a 5 pies (1,5 m).'],
    ['Esconderse', 'Sin que te vean y tras una buena cobertura o a oscuras, tira Sigilo contra 15.'],
    ['Buscar', 'Una prueba de Sabiduría para encontrar o notar algo.'],
    ['Estudiar', 'Una prueba de Inteligencia para recordar o deducir algo.'],
    ['Influir', 'Una prueba, casi siempre de Carisma, para que una criatura haga lo que pides.'],
    ['Preparar', 'Dices qué harás y cuándo. Si ocurre, lo haces con tu reacción.'],
    ['Utilizar', 'Usas un objeto que necesita una acción.'],
  ]],
  ['Atacar y hacer daño', [
    ['Acertar', 'Tira tu ataque. Si igualas o superas la clase de armadura del enemigo, aciertas y tiras el daño.'],
    ['20 natural', 'Aciertas siempre y es un crítico: tiras el doble de dados de daño. Lo que se suma no se dobla.'],
    ['1 natural', 'El ataque falla siempre.'],
    ['Cobertura', 'Media: +2 a la clase de armadura y a las salvaciones de Destreza. Tres cuartos: +5. Completa: no te pueden elegir como objetivo.'],
    ['Disparar de cerca', 'Con un enemigo a 5 pies (1,5 m) que te vea, tus ataques a distancia tienen desventaja.'],
  ]],
  ['Conjuros', [
    ['Trucos', 'Los lanzas todas las veces que quieras.'],
    ['Espacios', 'Los demás conjuros gastan un espacio de su nivel o de uno mayor. Solo puedes gastar un espacio por turno en lanzar conjuros.'],
    ['Concentración', 'Solo puedes mantener un conjuro de concentración a la vez. Si te hacen daño, tira una salvación de Constitución contra 10 o la mitad del daño, lo que sea mayor (30 como mucho). Si fallas, se acaba.'],
    ['Conjuro con salvación', 'No tiras tú: tira el objetivo, contra tu dificultad de conjuros.'],
    ['Ritual', 'Si lo tienes preparado y dice ritual, puedes tardar 10 minutos más y no gastar espacio.'],
  ]],
  ['Si te quedas sin puntos de golpe', [
    ['Caes inconsciente', 'Al empezar cada turno tuyo tiras un d20 sin sumar nada: es la salvación contra la muerte.'],
    ['10 o más', 'Un éxito. Con tres éxitos te estabilizas: sigues inconsciente, pero ya no tiras.'],
    ['9 o menos', 'Un fallo. Con tres fallos, mueres.'],
    ['20 natural', 'Recuperas 1 punto de golpe y despiertas.'],
    ['1 natural', 'Cuenta como dos fallos.'],
    ['Si te hacen daño', 'Un fallo, o dos si es un crítico.'],
    ['Cómo salvar a alguien', 'Cualquier curación lo despierta. Sin curación, usa Ayudar y tira Medicina contra 10 para estabilizarlo.'],
  ]],
  ['Descansos', [
    ['Corto (1 hora)', 'Puedes gastar dados de golpe: tira cada uno, suma tu Constitución y cúrate eso.'],
    ['Largo (8 horas)', 'Recuperas todos los puntos de golpe, los dados de golpe y los espacios de conjuro, y pierdes un nivel de agotamiento.'],
    ['Tus usos', 'Cada rasgo dice con qué descanso vuelve. Desmarca sus casillas en Conjuros y usos.'],
  ]],
  ['Estados', [
    ['Agarrado', 'No puedes moverte. Atacas con desventaja a quien no sea el que te agarra.'],
    ['Agotamiento', 'Por cada nivel, restas 2 a tus tiradas de d20 y 5 pies (1,5 m) a tu velocidad. Con 6 niveles mueres.'],
    ['Apresado', 'No puedes moverte. Te atacan con ventaja, y tú atacas y te salvas con Destreza con desventaja.'],
    ['Asustado', 'Mientras veas lo que te asusta, tienes desventaja en ataques y pruebas. No puedes acercarte a ello.'],
    ['Aturdido', 'Incapacitado. Fallas las salvaciones de Fuerza y Destreza, y te atacan con ventaja.'],
    ['Cegado', 'No ves. Te atacan con ventaja y tú atacas con desventaja.'],
    ['Derribado', 'Atacas con desventaja. Te atacan con ventaja si están a 5 pies (1,5 m) y con desventaja desde más lejos. Levantarte cuesta la mitad de tu velocidad.'],
    ['Ensordecido', 'No oyes, y fallas las pruebas que dependan de oír.'],
    ['Envenenado', 'Desventaja en ataques y pruebas.'],
    ['Hechizado', 'No puedes atacar a quien te hechizó, y tiene ventaja para convencerte.'],
    ['Incapacitado', 'No tienes acciones, acciones adicionales ni reacciones. No puedes hablar y pierdes la concentración.'],
    ['Inconsciente', 'Incapacitado y derribado. No puedes moverte y sueltas lo que llevas. Fallas las salvaciones de Fuerza y Destreza, te atacan con ventaja, y si te aciertan desde 5 pies (1,5 m) es un crítico.'],
    ['Invisible', 'Atacas con ventaja y te atacan con desventaja, salvo quien pueda verte. Tienes ventaja en la iniciativa.'],
    ['Paralizado', 'Incapacitado y sin moverte. Fallas las salvaciones de Fuerza y Destreza, te atacan con ventaja, y si te aciertan desde 5 pies (1,5 m) es un crítico.'],
    ['Petrificado', 'Eres de piedra: incapacitado y sin moverte. Te atacan con ventaja y fallas las salvaciones de Fuerza y Destreza, pero resistes todo el daño y no te afecta el veneno.'],
  ]],
];

/** The manual as elements, its chapters closed. */
export function manualContent(doc: Document): HTMLElement {
  const manual = doc.createElement('div');
  manual.className = 'manual';
  for (const [chapter, entries] of MANUAL) {
    const details = doc.createElement('details');
    const summary = doc.createElement('summary');
    summary.className = 'sheet-section';
    summary.textContent = chapter;
    details.append(summary, ...entries.map(([term, text]) => {
      const line = doc.createElement('p');
      const strong = doc.createElement('strong');
      strong.textContent = `${term}. `;
      line.append(strong, text);
      return line;
    }));
    manual.append(details);
  }
  return manual;
}
