# Guía rápida (español)

Este repositorio es un fork de [Connect for Atlas VTT](https://github.com/evolJoaoBento/atlas-vtt-connect) con **hojas de personaje editables** para los jugadores.

## Qué añade

- En la página web de los jugadores aparece un botón con una **mochila**. Abre la hoja de personaje con:
  - **Datos:** ascendencia, clase, nivel y trasfondo.
  - **Monedas:** PC, PP, PE, PO y PPt (en la página salen como CP, SP, EP, GP y PP).
  - **Inventario:** cantidad, objeto y nota.
  - **Conjuros y rasgos:** nombre y qué hace.
  - **Notas libres.**
- Lo que escribe el jugador se guarda solo, medio segundo después de dejar de escribir.
- **El máster** tiene cada hoja como una nota en la carpeta `Character sheets/` de su bóveda de Obsidian. Cada nota lleva el nombre del personaje. Si el máster edita el bloque `connect-character` de la nota, los jugadores ven el cambio al momento.
- La hoja va unida al **nombre del token**, así que el personaje la conserva de un mapa a otro.

## Puesta en marcha (una sola vez)

1. **Publicar la página de jugadores:** en GitHub, ve a *Settings → Pages → Source* y elige **GitHub Actions**. Cada vez que se sube código a `main`, la acción `pages.yml` publica la página en `https://generalriego.github.io/atlas-vtt-connect/`.
   - En una cuenta gratuita de GitHub, Pages solo funciona si el repositorio es **público**. Esto encaja con la licencia AGPL, que obliga a compartir el código igualmente.
2. **Instalar el plugin en el Obsidian del máster:**
   - **Opción A, con BRAT (recomendada):** instala el plugin *BRAT*, pulsa "Add beta plugin" y pega la dirección de este repositorio. Antes hay que crear una release: un tag con la misma versión que `manifest.json`, que dispara `release.yml`.
   - **Opción B, a mano:** ejecuta `npm ci` y luego `NODE_ENV=production npm run build`. Copia `dist/main.js`, `dist/styles.css` y `manifest.json` a `.obsidian/plugins/atlas-vtt-connect/` de tu bóveda.
   - **Ojo:** el plugin tiene el mismo id que el Connect original. Si actualizas Connect desde *Community plugins*, el fork se sobrescribe. Actualízalo solo con BRAT o a mano.
3. **En Obsidian:** no hace falta tocar nada. Este fork ya usa por defecto `https://generalriego.github.io/atlas-vtt-connect/` como página de jugadores, y si tenías guardada la página del Connect original, la cambia sola. Puedes comprobarlo en *Settings → Connect for Atlas VTT → Player page*.

## En la partida

1. El máster abre el mapa y pulsa **Online session → Start online session → Copy link**, y pasa el enlace por Discord.
2. Cada amigo abre el enlace, escribe su nombre y espera a que el máster le deje entrar.
3. El máster le asigna su token: clic derecho en el token y luego *Controlled by*.
4. El jugador pulsa la mochila y rellena su hoja.

## Limitaciones actuales

- La hoja solo está en la **página web**. Los jugadores que entran desde su propio Obsidian todavía no la tienen.
- Si dos jugadores escriben a la vez en la hoja del mismo personaje, se queda lo último que se guardó.
- La interfaz de la página está en inglés, igual que el resto de Connect.
