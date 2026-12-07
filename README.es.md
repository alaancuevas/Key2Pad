<h1><img src="resources/icon-256.png" width="56" height="56" alt="" align="absmiddle"> Key2Pad</h1>

Key2Pad convierte tu teclado en un control de Xbox 360 virtual en Windows. Los juegos que solo aceptan gamepad ven un control real; vos jugás con las teclas.

Es gratuito y de código abierto (MIT). Sin cuenta, sin activación, sin telemetría.

[English](README.md)

<p>
  <img src="docs/screenshots/profiles.png" width="49%" alt="Pantalla de perfiles con Importar, Nuevo perfil y las acciones de editar, duplicar, exportar y eliminar en una tarjeta">
  <img src="docs/screenshots/editor.png" width="49%" alt="Editor de perfiles esperando una tecla para el botón B, con la prueba del control a la derecha">
</p>
<p align="center">
  <img src="docs/screenshots/triggers.gif" width="80%" alt="Animación de la pestaña Gatillos del perfil de Assetto Corsa: W aprieta y suelta el gatillo derecho muy suave, después LCtrl pasa a ser la tecla de nivel y LCtrl + W deja el gatillo al 50 %">
</p>

## Tus propios perfiles

- **Creá** un perfil desde cero, o cambiá uno de fábrica en su lugar.
- **Asigná cualquier tecla**: elegí un botón, una dirección de la cruceta o del stick, o un gatillo, y apretá la tecla que quieras. Las teclas ya usadas, la de pausa y las del sistema se marcan antes de guardar.
- **Probá antes de jugar**: el dibujo del control sigue las teclas que apretás, sin mandar nada al juego.
- **Compartí perfiles** como archivos `.k2p` con tu nombre de autor. Quien importe uno puede cambiar sus teclas, pero no su nombre, y no lo puede volver a exportar.
- **También podés cambiar los de fábrica**: muestran «Modificado» y pueden volver al original. Los perfiles eliminados esperan en Ajustes hasta que los restaures o los borres para siempre.
- **Elegí tu tecla de pausa** en Ajustes. Por defecto es F12.

## Sticks y gatillos suaves

- **Entran de a poco en vez de saltar**: cada stick y cada gatillo puede tardar 150 ms (Suave) o 300 ms (Muy suave) en llegar a fondo. Instantáneo mantiene el comportamiento de antes.
- **Los sticks no se frenan**: un stick suave gira por el borde al pasar a una dirección vecina, en vez de caer al centro. Además, cualquier stick puede tomarse su propio tiempo para volver al centro (Al soltar).
- **Ajustes de manejo para LT y RT**: velocidad al soltar, un tope, un arranque que saltea la zona muerta del juego y una tecla de nivel que lleva el gatillo a un porcentaje fijo mientras la mantenés (medio acelerador, por ejemplo).
- **Perfiles de fábrica para Assetto Corsa y Forza Horizon 4**, pensados para manejar con teclado. El de Assetto Corsa se probó con el mod Advanced Gamepad Assist.

## Descarga

Bajá el instalador de la [última versión](https://github.com/alaancuevas/Key2Pad/releases/latest) y ejecutalo. Windows 10 u 11, 64 bits.

El instalador no está firmado, así que Windows SmartScreen muestra un aviso la primera vez: elegí **Más información** y después **Ejecutar de todas formas**.

En el primer arranque un asistente corto instala el driver ViGEmBus si falta y te deja elegir un perfil.

## Cómo funciona

1. Un hook de teclado de bajo nivel lee cada tecla.
2. La tecla se traduce a botones, gatillos o direcciones de stick según el perfil activo.
3. El resultado se envía a un control de Xbox 360 virtual creado con [ViGEmBus](https://github.com/nefarius/ViGEmBus).

Mientras el motor está encendido, las teclas van al control y no a Windows. Con la tecla de pausa (**F12**, salvo que la hayas cambiado) recuperás el teclado; apretándola de nuevo, reanudás.

Key2Pad trae 33 perfiles: cinco genéricos y 28 ajustados a juegos concretos. Un overlay en pantalla muestra el estado del control mientras jugás.

## Juegos online y anti-cheat

Key2Pad crea un control virtual a nivel de driver. Algunos juegos online con anti-cheat agresivo (Easy Anti-Cheat, BattlEye, Vanguard) pueden detectar controles virtuales y sancionar la cuenta. Usalo en juegos de un jugador y en cooperativo local o remoto. En juegos online competitivos lo usás bajo tu propio riesgo.

## Privacidad

Key2Pad no recopila ni envía nada sobre vos. Se conecta a dos servicios:

- **GitHub**, para saber si hay una versión nueva y descargarla cuando lo pedís. Podés desactivar la búsqueda en Ajustes.
- **El CDN público de Steam**, para mostrar las portadas de los juegos en la lista de perfiles.

Los perfiles y los ajustes quedan en tu computadora, en `%APPDATA%\Key2Pad`.

## Limitaciones conocidas

- **Solo Windows.** El hook de teclado y el driver del control virtual son componentes de Windows.
- **El driver ya no tiene mantenimiento.** Su autor retiró ViGEmBus en 2023. Una actualización futura de Windows podría romperlo y no habría arreglo de origen.
- **Se captura todo el teclado mientras el motor está encendido.** Las teclas que no forman parte del perfil no pasan a Windows. Pausá para escribir.
- **Los sticks se mueven por tecla, no por presión.** Una tecla lleva el stick en una dirección hasta su recorrido, de golpe o en el tiempo de la suavidad. La zona muerta y la curva existen en el formato de perfil, pero el motor todavía no las usa.
- **Solo Xbox 360.** Los otros tipos de control del formato de perfil no están implementados.

## Compilar desde el código

Requisitos: Windows 10 u 11, Node.js 22, Visual Studio 2022 Build Tools con la carga «Desarrollo para el escritorio con C++» y CMake.

```powershell
git clone https://github.com/alaancuevas/Key2Pad.git
cd Key2Pad
npm ci
npm run fetch-drivers   # baja los instaladores de ViGEmBus y HidHide, con hash verificado
npm run build:vigem     # compila vendor/ViGEmClient como biblioteca estática
npm run build:native    # compila el addon en C++ contra las cabeceras de Electron
npm run dev             # ejecuta la app
```

Para generar el instalador: `npm run build` y después `npm run dist -- --publish never`. El resultado queda en `release/`. `scripts/build-electron.ps1` corre todos los pasos en orden.

Comprobaciones que corren en cualquier plataforma:

```bash
npm ci --ignore-scripts
npm run typecheck
npm run lint
npm test
```

## Estructura

| Ruta | Qué es |
|---|---|
| `src/native/` | Addon en C++: hook de teclado, traducción de tecla a control, cliente de ViGEm |
| `src/main/` | Proceso principal de Electron: IPC, perfiles, drivers, actualizador, ventana del overlay |
| `src/preload/` | La API que se expone a las ventanas |
| `src/renderer/` | Interfaz en React y overlay |
| `src/shared/` | Tipos compartidos entre procesos |
| `vendor/ViGEmClient/` | SDK cliente de ViGEm (MIT) |
| `tests/` | Tests unitarios |
| `e2e/` | Test de arranque |
| `docs/screenshots/` | Imágenes de este README |

## Contribuir y seguridad

Ver [CONTRIBUTING.md](CONTRIBUTING.md). Para reportar una vulnerabilidad, ver [SECURITY.md](SECURITY.md).

## Licencia

[MIT](LICENSE). Los componentes de terceros están en [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
