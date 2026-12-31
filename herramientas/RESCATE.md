# Rescatar Informes de una tablet antes de cambiar la app

**No desinstales la app ni aceptes una actualización que lo pida.** Todo vive en la tablet y desinstalar lo borra.

Los dos caminos por cable funcionaron en un Android 14 simulado. Todavía no se han probado en una tablet real. Los tres solo leen la app de trabajo.

## 1. Saber qué hay instalado

Instala la compilación de prueba (`Informes Prueba`). Queda como otra app, con otro icono y sus propios datos; la de trabajo no se toca. Ábrela y entra a Herramientas: abajo dice la versión y la firma de la app de trabajo.

| Dice | Qué significa |
|---|---|
| De prueba, bajada de GitHub | Su llave ya no existe. No se puede actualizar encima. Sigue con el paso 2 |
| De prueba, hecha en una computadora | Se puede actualizar encima solo si esa computadora conserva `.android/debug.keystore`. Guarda ese archivo y haz de todos modos el paso 2 |
| Versión final | Se actualiza encima con la misma llave |

## 2. Sacar el respaldo con cable

En la tablet: Ajustes, Información, tocar siete veces el número de compilación; luego Opciones de desarrollador, Depuración USB. No borra nada.

**Camino A, con Chrome.** Abre la app de trabajo, conecta el cable y entra a `chrome://inspect` en la computadora. Si aparece la app, toca *inspect*, abre *Console*, pega todo `rescate-informes.js` y Enter. Deja uno o varios archivos `Rescate_Informes_…parte001.json` en Descargas/Chiaplast.

**Camino B, si la app no aparece en Chrome.** Con `adb` instalado y la app de trabajo cerrada, corre `copiar-a-prueba.bat`. Copia los datos de la app de trabajo a Informes Prueba en la misma tablet. Abre Informes Prueba, Herramientas, Respaldar.

## 3. Comprobar la copia

En otra tablet o teléfono con Informes Prueba: Herramientas, Restaurar, y elige **todas** las partes juntas. Compara los conteos con la tablet original y abre un formato en curso para ver firma y fotos.

Los PDF y Excel ya generados no van en el archivo: copia también la carpeta Descargas/Chiaplast.

Guarda dos copias de todo fuera de la tablet y fuera del repositorio. Solo entonces se instala la versión nueva.
