# Buitrelandia

Juego de mesa satírico y de código abierto (MIT). Eres un fondo buitre: compra barrios de Madrid, construye, subasta y negocia hasta arruinar a los demás. De 2 a 8 jugadores, online o contra bots. Tablero, textos, cifras y dibujos son originales.

## Ponerlo online gratis

Hace falta hacerlo una vez, mejor desde un ordenador. Después tus amigos solo abren un enlace.

1. **GitHub** (guarda el código). Crea una cuenta en github.com, crea un repositorio nuevo y sube **todos los archivos de esta carpeta**, sueltos, sin meterlos en otra carpeta.
2. **Upstash** (guarda las partidas). Crea una cuenta en upstash.com y una base de datos Redis gratuita. Copia los dos datos de su apartado REST: `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`.
3. **Render** (hace funcionar el juego). Crea una cuenta en render.com, elige *New > Blueprint* y conecta el repositorio. Cuando pida las dos variables, pega los datos de Upstash.
4. Al terminar, Render te da una dirección. Ábrela, crea una sala y comparte el enlace.

No publiques nunca el TOKEN en GitHub: va solo en Render.

**A tener en cuenta**

- Sin Upstash el juego funciona, pero en Render gratuito las partidas se pierden cuando el servidor se duerme.
- Render gratuito se duerme a los 15 minutos sin uso. La primera visita tarda alrededor de un minuto.
- Una partida sin tocar se borra a los 60 días. Upstash puede borrar una base de datos gratuita tras unos 30 días sin ningún uso; antes avisa por correo.

## Probarlo en tu ordenador

Instala Node.js 20 o superior, abre una terminal en esta carpeta y ejecuta `node server.js`. Entra en http://localhost:3000. No hay que instalar nada más. Otros dispositivos de tu misma wifi pueden entrar con la IP de tu ordenador, por ejemplo http://192.168.1.20:3000.

## Pruebas

`npm test`

## Archivos

- `engine.js`: tablero, precios, cartas y reglas. Aquí se cambian barrios y cifras.
- En `engine.js` también están las cartas (`CARDS`), los gobiernos y lo que cambia cada uno (`GOBS`), la duración de la legislatura y las frases del juzgado.
- `server.js`: salas, conexión y guardado.
- `index.html`, `style.css`, `app.js`, `logo.svg`: lo que se ve.
- `tablero3d.js`: el tablero en 3D, sus animaciones y la luz de día o de noche según la hora de Madrid.
- `desahucios.js`: las escenas de desahucio: vecinos, frases, edificios y formas de echarlos. Para verlas todas, añade `?escenas` a la dirección. Los rótulos marcados como DATO REAL son del CGPJ y del INE.
- `vecinos.js`: el modelo en 3D de personas, perros y gatos (caras, peinados, telas, manos).
- `lib/`: copia de Three.js 0.180 (licencia MIT, en `lib/LICENSE-three.txt`). No hay que instalarla.

Si un dispositivo no puede con el 3D, el juego usa solo el tablero plano. También se elige a mano en el menú.
