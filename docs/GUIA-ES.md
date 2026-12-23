# Guía rápida (español)

Este repositorio es un fork de [Connect for Atlas VTT](https://github.com/evolJoaoBento/atlas-vtt-connect) con la página de jugadores **en español** y una **ficha de personaje única** para D&D 5e (reglas de 2024).

## Para los jugadores

1. Abre en un ordenador el enlace que te pasa el máster, escribe tu nombre y espera a que te deje entrar.
2. Cuando el máster te asigne tu token, aparece arriba a la derecha el botón del **pergamino**. Abre tu ficha, que tiene cinco partes:
   - **Tiradas:** tus PG, las características, las salvaciones, las habilidades y los ataques. Pulsa un número para tirar. Si el máster dice "tirad Investigación", pulsa *Investigación*. Nada de esta parte se edita, y los PG los cambia el máster.
   - **Conjuros y usos:** una casilla por cada espacio de conjuro o uso. Márcala al gastarlo y desmárcala al recuperarlo. Debajo están tus conjuros y rasgos, y sus dados también se pulsan.
   - **Inventario:** monedas y objetos.
   - **Notas:** especie, clase, nivel, trasfondo y texto libre.
   - **Manual:** cómo se usa la página y un resumen de las reglas: tu turno, acciones, conjuros, caer a 0 PG, descansos y estados. El texto está en `online-client/manual.mts`.
3. **Ventaja y desventaja:** junto a la clase de armadura, y también encima de los conjuros, hay dos interruptores. Con uno activado, todas las tiradas de d20 salen así hasta que lo apagues. Para una sola tirada, pulsa con Mayús (ventaja) o con Alt (desventaja), o usa el clic derecho.
4. **Historial:** el botón del reloj con la flecha, arriba a la derecha, tiene dos partes. *Tiradas* enseña todas las tiradas y *Combate* cuenta la pelea: rondas, turnos, tiradas, daño, curas, condiciones y quién cae.
5. **Tu turno:** en combate sale un panel abajo, como en Baldur's Gate 3. Primero tiras iniciativa.
   - **Arriba** ves tus espacios de conjuro y usos (pulsa un punto para gastarlo o recuperarlo), tu acción (verde), tu acción adicional (naranja), tu reacción (violeta), los metros que te quedan y *Terminar turno*. Pulsa *Acción*, *Adicional* o *Reacción* para ver solo lo que la gasta. Si una está gastada, su **+** la recupera.
   - **Debajo** hay una tarjeta por cada cosa que puedes hacer: armas, acciones, conjuros y rasgos, y objetos. *Correr* te da otra vez tu velocidad. La flecha de la derecha esconde las tarjetas.
6. **Atacar:** pulsa el arma (o **V** con ventaja y **D** con desventaja) y luego al enemigo, en el mapa o en su retrato de arriba. Los interruptores de la ficha también valen aquí. El máster te cuenta cómo ha ido el golpe. Si hace daño, ves tus dados de daño cuando lo aplica. *Sin objetivo* tira como siempre. También vale pulsar el ataque en la ficha.
7. Lo que escribes se guarda solo. El aviso junto al título dice si se ha guardado.
8. Si llevas más de un personaje, arriba sale una pestaña por cada uno.

## Para el máster

### Puesta en marcha (una sola vez)

1. **Publicar la página de jugadores:** en GitHub, ve a *Settings → Pages → Source* y elige **GitHub Actions**. Cada vez que se sube a `main` un cambio de la página, la acción `pages.yml` la publica en `https://generalriego.github.io/atlas-vtt-connect/`.
2. **Instalar el plugin en tu Obsidian:** con *BRAT*, pulsa "Add beta plugin" y pega la dirección de este repositorio. O a mano: copia `main.js`, `styles.css` y `manifest.json` de la última release a `.obsidian/plugins/atlas-vtt-connect/` de tu bóveda.
   - **Ojo:** el plugin tiene el mismo id que el Connect original. Si actualizas Connect desde *Community plugins*, el fork se sobrescribe.
   - Los menús de Atlas siguen el idioma de Obsidian: ponlo en *Settings → General → Language → Español*.
   - La página y el plugin van juntos: con un plugin anterior a la 0.15.1, la página nueva no recibe la parte editable de la ficha, con uno anterior a la 0.16.0 la pestaña *Combate* se queda vacía, y con uno anterior a la 0.17.0 no salen la barra de turno ni los objetivos.
3. **Elegir D&D 5e en cada colección o campaña nueva de Atlas:** *Gestor de recursos → los tres puntos → Ajustes de la colección → Sistema de juego → D&D 5e → Guardar*. Sin esto, la ventaja y la desventaja tiran un solo dado.

### En la partida

1. Abre el mapa y pulsa **Sesión en línea… → Empezar sesión → Copiar enlace**. Pasa el enlace por Discord.
2. Cuando un jugador pida entrar, pulsa **Permitir**.
3. Asígnale su token: clic derecho en el token y luego *Controlado por*.

### El combate de los jugadores

- Todo esto funciona con la sesión en línea abierta y el control de iniciativa abierto.
- **Iniciativa:** añade los tokens al control de iniciativa y cada jugador tira la suya desde la página. Tú tiras la de los enemigos y empiezas el combate. Con «Tirar iniciativa» de Atlas los jugadores que ya tiraron conservan su número; si cambias uno a mano, vale el tuyo.
- **Tus NPC:** cuando le toca a un token que no lleva ningún jugador conectado, te sale en Atlas el mismo panel que a ellos, con lo que dice su ficha. Pulsa un ataque (o **V** y **D**) y luego a su objetivo en el mapa. La tirada, si impacta y el daño solo los ves tú; los jugadores ven bajar los PG cuando aplicas el daño. El panel cuenta acciones y metros, pero no te impide nada. No cuenta las recargas ni las acciones legendarias.
- **Ataques:** el plugin compara la tirada con la CA de la ficha del objetivo. El resultado te sale **solo a ti**, para que narres el golpe, y se queda en pantalla hasta que pulses. Si falla, pulsa *Vale*. Si impacta, el daño ya está tirado y puedes *Quitar N PG*, *Mitad* o *No aplicar*; en las tiradas sin ataque, también *Curar*. Los PG solo cambian cuando pulsas tú. El jugador ve su tirada de ataque, pero no si impacta. Sus dados de daño le salen cuando aplicas el daño. Si el objetivo no tiene CA, te pregunta si impacta. Los jugadores nunca ven la CA.
- **Movimiento:** en combate, un jugador solo mueve su token en su turno y hasta donde le llega la velocidad de su ficha (9 m si no la pone). Una casilla de 5 pies son 1,5 m. Lo que muevas tú no gasta nada, así que mueve tú el token si hay un empujón o un movimiento fuera de turno.
- **Acciones:** atacar gasta la acción, la acción adicional o la reacción según dónde esté escrito el ataque en la ficha. No bloquea nunca, para que sirva Ataque adicional. Todo se recupera al empezar su turno.
- **De dónde salen las tarjetas:** las armas son los ataques del bloque *actions* de la ficha (stat block), y los conjuros, rasgos y objetos, los de la nota del personaje. Al usar algo sin tirada, como Esquivar o una poción, te sale un aviso y se apunta en el historial. Los espacios de conjuro y las cantidades no bajan solos.
- El plugin no comprueba el alcance, ni los conjuros con varios objetivos: cada tirada va a uno. En combates por bandos o con cartas, los turnos los sigues pasando tú.

### Historial de combate

- Con la sesión en línea abierta, cada combate que empieces en el control de iniciativa se guarda en una nota de la carpeta `Historial de combate/` de tu bóveda, con todo: también los enemigos ocultos y tus tiradas privadas. No la edites hasta que acabe el combate, porque se reescribe con cada cambio.
- Los jugadores solo leen lo que ya ven en la partida. Si en Atlas les ocultas los PG de un enemigo, su historial no dice cuánto daño recibe; si solo ven la barra, dice el porcentaje que le queda.
- Si cierras el control de iniciativa, el historial de los jugadores se para hasta que lo abras. Tu nota sigue.
- Si el jugador elige objetivo, el historial dice a quién ataca. Si impacta solo sale en tu nota. Tus propios ataques no llevan objetivo: apunta la tirada y, aparte, los PG que cambias en el token.

### De dónde sale la ficha

- **Tiradas** sale de la ficha (stat block) que el token tiene enlazada en Atlas. Las salvaciones y habilidades que no escribas aparecen con el modificador de su característica. Si el personaje tiene competencia, escribe el total en la ficha.
- **El resto** es una nota en la carpeta `Character sheets/` de tu bóveda, con el nombre del personaje. Si editas el bloque `connect-character` del final, los jugadores ven el cambio al momento.
- La nota va unida al **nombre del token**, así que el personaje la conserva de un mapa a otro. Un token sin nombre no la tiene, y dos tokens con el mismo nombre la comparten.

## Limitaciones actuales

- La parte editable solo está en la **página web**, no en el Obsidian de un jugador.
- Si dos jugadores escriben a la vez en la ficha del mismo personaje, se queda lo último que se guardó.
- No hay un botón que recupere todos los usos tras un descanso: se desmarcan a mano.
- Siguen en inglés el modo de realidad aumentada (solo para móviles) y los nombres de las carpetas `Character sheets/` y `Shared/`.
