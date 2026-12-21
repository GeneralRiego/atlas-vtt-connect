# Guía rápida (español)

Este repositorio es un fork de [Connect for Atlas VTT](https://github.com/evolJoaoBento/atlas-vtt-connect) con **hojas de personaje editables** para los jugadores.

## Para los jugadores

1. Abre el enlace que te pasa el máster, escribe tu nombre (*Your name*) y espera a que te deje entrar.
2. Cuando el máster te asigne tu token, aparece arriba un botón con una **mochila**. Púlsalo para abrir tu hoja (*Character sheet*). No lo confundas con *Your sheets*, que son las fichas de estadísticas para tirar dados.
3. Rellena lo que quieras. La página está en inglés:
   - **Datos:** *Ancestry* (ascendencia), *Class* (clase), *Level* (nivel) y *Background* (trasfondo).
   - **Monedas (*Coins*):** CP, SP, EP, GP y PP, que son PC, PP, PE, PO y PPt.
   - **Inventario (*Inventory*):** pulsa *+ Add item*. Cada fila tiene cantidad (*Qty*), objeto (*Item*) y nota (*Note*). La × la borra.
   - **Conjuros y rasgos (*Spells and features*):** pulsa *+ Add spell or feature* y escribe el nombre y qué hace (*What it does*).
   - **Notas (*Notes*):** texto libre.
4. Se guarda solo en cuanto dejas de escribir. Mira el aviso junto al título:
   - *Saving…*: guardando. *Saved*: guardado.
   - *Not connected*: no se ha guardado. Reconecta y vuelve a escribirlo.
   - *Too long to save*: la hoja es demasiado larga. Acorta las notas o borra entradas.
5. Si llevas más de un personaje, arriba sale una pestaña por cada uno.

Si el máster cambia tu hoja mientras escribes, no pierdes lo tuyo: su cambio aparece cuando sales de la hoja.

## Para el máster

### Puesta en marcha (una sola vez)

1. **Publicar la página de jugadores:** en GitHub, ve a *Settings → Pages → Source* y elige **GitHub Actions**. Cada vez que se sube a `main` un cambio de la página, la acción `pages.yml` la publica en `https://generalriego.github.io/atlas-vtt-connect/`. También puedes lanzarla a mano desde *Actions*.
   - En una cuenta gratuita de GitHub, Pages solo funciona si el repositorio es **público**. Esto encaja con la licencia AGPL, que obliga a compartir el código igualmente.
2. **Instalar el plugin en tu Obsidian:**
   - **Opción A, con BRAT (recomendada):** instala el plugin *BRAT*, pulsa "Add beta plugin" y pega la dirección de este repositorio. Antes hay que crear una release: un tag con la misma versión que `manifest.json`, que dispara `release.yml`.
   - **Opción B, a mano:** ejecuta `npm ci` y luego `NODE_ENV=production npm run build`. Copia `dist/main.js`, `dist/styles.css` y `manifest.json` a `.obsidian/plugins/atlas-vtt-connect/` de tu bóveda.
   - **Ojo:** el plugin tiene el mismo id que el Connect original. Si actualizas Connect desde *Community plugins*, el fork se sobrescribe. Actualízalo solo con BRAT o a mano.
3. **En Obsidian no hace falta tocar nada.** El fork ya usa `https://generalriego.github.io/atlas-vtt-connect/` como página de jugadores, y si tenías guardada la del Connect original (`evoljoaobento.github.io/...`), la cambia sola. Puedes comprobarlo en *Settings → Connect for Atlas VTT → Player page*.

### En la partida

1. Abre el mapa y pulsa **Online session… → Start session → Copy link**. Pasa el enlace por Discord.
2. Cuando un jugador pida entrar, pulsa **Allow**.
3. Asígnale su token: clic derecho en el token y luego *Controlled by*.

### Dónde quedan las hojas

- Cada hoja es una nota en la carpeta `Character sheets/` de tu bóveda, con el nombre del personaje.
- La hoja va unida al **nombre del token** (sin importar mayúsculas), así que el personaje la conserva de un mapa a otro. Un token sin nombre no tiene hoja, y dos tokens con el mismo nombre comparten la misma.
- Si editas el bloque `connect-character` al final de la nota, los jugadores ven el cambio al momento.

## Limitaciones actuales

- La hoja solo está en la **página web**. Los jugadores que entran desde su propio Obsidian todavía no la tienen.
- Si dos jugadores escriben a la vez en la hoja del mismo personaje, se queda lo último que se guardó.
- La interfaz de la página está en inglés, igual que el resto de Connect.
