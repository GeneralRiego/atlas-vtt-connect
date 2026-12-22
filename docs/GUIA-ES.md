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
4. Lo que escribes se guarda solo. El aviso junto al título dice si se ha guardado.
5. Si llevas más de un personaje, arriba sale una pestaña por cada uno.

## Para el máster

### Puesta en marcha (una sola vez)

1. **Publicar la página de jugadores:** en GitHub, ve a *Settings → Pages → Source* y elige **GitHub Actions**. Cada vez que se sube a `main` un cambio de la página, la acción `pages.yml` la publica en `https://generalriego.github.io/atlas-vtt-connect/`.
2. **Instalar el plugin en tu Obsidian:** con *BRAT*, pulsa "Add beta plugin" y pega la dirección de este repositorio. O a mano: copia `main.js`, `styles.css` y `manifest.json` de la última release a `.obsidian/plugins/atlas-vtt-connect/` de tu bóveda.
   - **Ojo:** el plugin tiene el mismo id que el Connect original. Si actualizas Connect desde *Community plugins*, el fork se sobrescribe.
   - Los menús de Atlas siguen el idioma de Obsidian: ponlo en *Settings → General → Language → Español*.
   - La página y el plugin van juntos: con un plugin anterior a la 0.15.1, la página nueva no recibe la parte editable de la ficha.
3. **Elegir D&D 5e en cada colección o campaña nueva de Atlas:** *Gestor de recursos → los tres puntos → Ajustes de la colección → Sistema de juego → D&D 5e → Guardar*. Sin esto, la ventaja y la desventaja tiran un solo dado.

### En la partida

1. Abre el mapa y pulsa **Sesión en línea… → Empezar sesión → Copiar enlace**. Pasa el enlace por Discord.
2. Cuando un jugador pida entrar, pulsa **Permitir**.
3. Asígnale su token: clic derecho en el token y luego *Controlado por*.

### De dónde sale la ficha

- **Tiradas** sale de la ficha (stat block) que el token tiene enlazada en Atlas. Las salvaciones y habilidades que no escribas aparecen con el modificador de su característica. Si el personaje tiene competencia, escribe el total en la ficha.
- **El resto** es una nota en la carpeta `Character sheets/` de tu bóveda, con el nombre del personaje. Si editas el bloque `connect-character` del final, los jugadores ven el cambio al momento.
- La nota va unida al **nombre del token**, así que el personaje la conserva de un mapa a otro. Un token sin nombre no la tiene, y dos tokens con el mismo nombre la comparten.

## Limitaciones actuales

- La parte editable solo está en la **página web**, no en el Obsidian de un jugador.
- Si dos jugadores escriben a la vez en la ficha del mismo personaje, se queda lo último que se guardó.
- No hay un botón que recupere todos los usos tras un descanso: se desmarcan a mano.
- Siguen en inglés el modo de realidad aumentada (solo para móviles) y los nombres de las carpetas `Character sheets/` y `Shared/`.
