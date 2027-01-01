# Chiaplast Mantenimiento — APK Android nativa

Proyecto Android Studio con Kotlin + WebView, sin Capacitor. La interfaz se toma directamente de la carpeta `www/` (`www/index.html`) en cada compilación. Los cambios en el HTML se verán en Android al generar e instalar una APK actualizada; la aplicación instalada no descarga automáticamente la versión web. En tabletas, la pantalla principal ofrece un centro de control con navegación lateral, resumen operativo, acceso por área, Kanban, calendario, notas e historial; los formularios y acciones de mantenimiento existentes se conservan.

## Requisitos
- Android Studio estable y JDK 17.
- Android SDK 35.
- Android 12 o posterior para instalar y validar.

## Generar APK local
1. Descargar o clonar el repositorio y abrir su raíz en Android Studio.
2. Esperar la sincronización de Gradle. Si Android Studio solicita un Gradle local, usar Gradle 8.9.
3. Ejecutar la configuración `app`, o desde terminal ejecutar `gradle assembleDebug`.
4. La APK de depuración queda en `app/build/outputs/apk/debug/app-debug.apk`.

## Compilación automática
La acción de GitHub `Build Android APK` entrega dos cosas distintas:

- `PRUEBA-se-instala-aparte-apk`: se llama **Informes Prueba**, tiene su propio icono y sus propios datos. Sirve para probar junto a la app de trabajo sin tocarla. Cada compilación trae una llave distinta, así que no se actualiza encima.
- `chiaplast-android-release-apk`: la versión final. Solo sale si están los cuatro secretos de la llave fija. Los pasos están en `herramientas/FIRMA.md`.

La versión se cambia en un solo lugar, `appVersion` en `app/build.gradle.kts`, y solo sube.

Las tablets que ya tienen una versión anterior tienen otra firma: antes de cambiarlas hay que rescatar sus datos con `herramientas/RESCATE.md`. **Desinstalar borra todo.**

## Nube (1.5.0)
En Herramientas, tarjeta **Nube**: correo y contraseña de la cuenta de la tablet y **Conectar**. Antes, en Statistics, hay que correr `supabase/etapa-6/1-tablets.sql` y dar de alta la cuenta con `chiaplast_alta_tablet`. Una cuenta de persona no sirve para esto.

- Se envía solo lo que se libere, marque o recorra desde que se conecta, con o sin internet en ese momento. Lo de antes se cuenta aparte y se envía si se toca **Enviar también lo de antes**.
- De preventivos y recorridos, la tablet solo deja copias: no los lee, no los cambia y no los borra. Repetir un envío no duplica.
- No se envían fotos ni firmas dibujadas; el registro solo dice cuántas hay. **Enviar archivo a Statistics** sigue igual.
- La contraseña no se guarda. La sesión es de esa tablet: no va en el respaldo ni cambia al restaurar.
- Con sesión, pregunta cada 6 horas si hay una versión nueva. Lee `informes.json` del almacén privado `chiaplast-versiones`, por ejemplo `{"version":"1.7.0","notas":"Qué trae","android":{"archivo":"informes-1.7.0.apk"}}`. Se puede agregar `sha256` dentro de `android`. Si no existe, no dice nada.

## Pendientes y recordatorios con Statistics (1.6.0)
Hace falta Statistics 1.8.0 y haber corrido `supabase/etapa-7/1-pendientes.sql`. Mientras no se corra, la app sigue como la 1.5.0 y no dice nada.

**Llegan con la app abierta; después suenan aunque esté cerrada.** La lista se pide al abrir la app, al volver a ella, al volver la red, después de enviar y cada 5 minutos con la app a la vista. Con la app cerrada no llega nada nuevo.

- **Suena:** un recordatorio, a su fecha y hora (sin hora, 8:00 a. m.); una tarea con fecha límite, ese día a las 8:00 a. m. si no está terminada. Solo lo de las áreas elegidas en la tarjeta **Nube** y lo de toda la planta; lo demás se ve, no suena. Lo que se pone en la misma tablet suena siempre.
- Si en la computadora se atiende, se termina, se elimina o cambia de fecha, la alarma se quita o se mueve cuando llega la lista. Lo que se atiende en una tablet se apaga en las demás igual.
- Si llega uno con su hora ya pasada no suena: se avisa una vez en pantalla y queda «Vencido».
- Android acepta 500 alarmas por app. Se ponen hasta 400: primero lo de esta tablet y lo de Statistics, por hora, y al final lo de otras tablets, que nunca ocupa más de 100. Las demás dicen «Se programa más adelante» y entran al abrir la app. «Programado» quiere decir que su alarma está puesta.
- Atender un aviso termina su tarea solo si no le quedan otros abiertos. Terminar una tarea atiende sus avisos abiertos; al reabrirla regresan esos, no los que ya estaban atendidos.
- Lo que nació en Statistics dice «De Statistics». Aquí se mueve, se termina y se le programa aviso; el texto se cambia y se elimina en Statistics.
- Se envían también «No liberada · …» y «Seguimiento · …», y su término. Uno nuevo de un área que no está elegida se queda en la tablet; sin máquina, siempre se envía. Los cambios, términos y bajas de algo que ya está en la nube se envían siempre.
- Lo de antes de conectar se cuenta con «de antes, sin enviar». Solo se ofrecen los que no están terminados.
- Si la nube no acepta uno, por largo u otro motivo, la tarjeta **Nube** y el mismo pendiente lo dicen. Al corregirlo viaja otra vez; los demás no se detienen.
- Si se cambió lo mismo en los dos lados, gana el cambio más nuevo. Cada cambio dice además qué tenía la tablet a la vista, para que el reloj adelantado de una computadora no lo borre. La regla está en `www/js/pendientes-regla.js` y es la de `src/domain/pendientes.js` de Statistics; las dos se prueban con `envios-casos.json`.
- El respaldo lleva los pendientes, no los cambios sin enviar. Restaurar no manda nada, y al llegar la lista queda como esté en la nube. En una tablet sin conectar, lo que ya andaba en la nube se ve pero no suena hasta conectarla.

Con el interruptor **Enviar a la nube** apagado, desconectada o con la sesión vencida no se envía ni se recibe; lo que ya llegó sigue sonando, y la tarjeta lo dice.

## Nube de trabajo y nube de prueba
La dirección de la nube de trabajo está solo en `app/src/release/assets/www/js/nube-config.js`, que va en la versión final. **Informes Prueba** no la trae y no la acepta: pide la dirección y la clave pública de una nube de prueba. Gradle detiene la compilación si esto no se cumple.

Para probar sin internet: `node pruebas/nube-simulada.mjs 54321`, `adb reverse tcp:54321 tcp:54321`, y en Informes Prueba la dirección `http://localhost:54321`.

## Respaldo
En Herramientas, **Respaldar** guarda en Descargas/Chiaplast un solo archivo con historial, formatos en curso con firmas, fotos, notas, avisos y calendario. **Restaurar** revisa el archivo completo, enseña los conteos, guarda antes una copia de lo que hay y cambia todo o nada. Lleva también los recorridos que se guardan para la nube. El archivo no va cifrado: contiene nombres y firmas.

Pruebas: `npm install --no-save jsdom@31.3.0 fake-indexeddb@6.2.9`, y luego `node pruebas/respaldo.test.cjs`, `etapa2`, `etapa3`, `etapa4`, `etapa4-doc`, `etapa6`, `etapa7` y `node pruebas/ejemplo.cjs`.

## Capacidades
- Formularios, borradores, recordatorios, Kanban y calendario local de mantenimiento preventivo en WebView. El calendario permite programar una máquina para un día o un periodo de siete días, abrir la orden y marcarla como hecha o aún no hecha.
- Centro de control adaptable a tabletas con indicadores locales de reportes, tareas y órdenes preventivas; navegación rápida a los flujos existentes de inspección, planificación, bitácora y configuración.
- Alarmas exactas con `AlarmManager`, reprogramación tras reinicio, también de las que llegaron de Statistics, y notificaciones locales. Tocar una abre ese recordatorio o esa tarea.
- Cámara y selección de imágenes con almacenamiento privado local.
- Impresión de notas con fotografías mediante el diálogo nativo de Android (incluye Guardar como PDF).
- Exportación Excel/PDF mediante el diálogo nativo de compartir/guardar.
- Las notas y fotografías caducadas se eliminan cuando la app vuelve a ejecutarse; Android no ejecuta la limpieza de IndexedDB mientras el proceso está cerrado.

## Permisos y límites
Internet y estado de la red se usan solo para la nube. Dentro de la app solo se abre la app: la página no carga nada de fuera (regla de contenido en `www/index.html`) y cualquier otra dirección se ignora.

Android 13+ solicita permiso de notificaciones. Android 12+ puede pedir autorización de alarmas exactas en Ajustes. Sin la primera los avisos no suenan; sin la segunda suenan con retraso. Mientras falte una, Recordatorios y la tarjeta **Nube** lo dicen, con un botón que abre ese ajuste, y Statistics sabe si en esa tablet suenan. Si la tablet estaba apagada a la hora de un aviso, suena al encenderla si no pasaron más de 24 horas. «Forzar cierre» borra las alarmas en Android; se ponen otra vez al abrir la app, igual que al encender, al actualizar y al cambiar la hora. La optimización de batería del fabricante también puede afectar avisos. Validar en un dispositivo real antes de uso en planta.
