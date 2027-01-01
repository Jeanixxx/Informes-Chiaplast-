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
- La tablet solo deja cosas: no lee, no cambia y no borra nada de la nube. Repetir un envío no duplica.
- No se envían fotos ni firmas dibujadas; el registro solo dice cuántas hay. **Enviar archivo a Statistics** sigue igual.
- La contraseña no se guarda. La sesión es de esa tablet: no va en el respaldo ni cambia al restaurar.
- Con sesión, pregunta cada 6 horas si hay una versión nueva. Lee `informes.json` del almacén privado `chiaplast-versiones`, por ejemplo `{"version":"1.6.0","notas":"Qué trae","android":{"archivo":"informes-1.6.0.apk"}}`. Se puede agregar `sha256` dentro de `android`. Si no existe, no dice nada.

La dirección de la nube de trabajo está solo en `app/src/release/assets/www/js/nube-config.js`, que va en la versión final. **Informes Prueba** no la trae y no la acepta: pide la dirección y la clave pública de una nube de prueba. Gradle detiene la compilación si esto no se cumple.

Para probar sin internet: `node pruebas/nube-simulada.mjs 54321`, `adb reverse tcp:54321 tcp:54321`, y en Informes Prueba la dirección `http://localhost:54321`.

## Respaldo
En Herramientas, **Respaldar** guarda en Descargas/Chiaplast un solo archivo con historial, formatos en curso con firmas, fotos, notas, avisos y calendario. **Restaurar** revisa el archivo completo, enseña los conteos, guarda antes una copia de lo que hay y cambia todo o nada. Lleva también los recorridos que se guardan para la nube. El archivo no va cifrado: contiene nombres y firmas.

Pruebas: `npm install --no-save jsdom@31.3.0 fake-indexeddb@6.2.9`, y luego `node pruebas/respaldo.test.cjs`, `etapa2`, `etapa3`, `etapa4`, `etapa4-doc`, `etapa6` y `node pruebas/ejemplo.cjs`.

## Capacidades
- Formularios, borradores, recordatorios, Kanban y calendario local de mantenimiento preventivo en WebView. El calendario permite programar una máquina para un día o un periodo de siete días, abrir la orden y marcarla como hecha o aún no hecha.
- Centro de control adaptable a tabletas con indicadores locales de reportes, tareas y órdenes preventivas; navegación rápida a los flujos existentes de inspección, planificación, bitácora y configuración.
- Alarmas exactas con `AlarmManager`, reprogramación tras reinicio y notificaciones locales.
- Cámara y selección de imágenes con almacenamiento privado local.
- Impresión de notas con fotografías mediante el diálogo nativo de Android (incluye Guardar como PDF).
- Exportación Excel/PDF mediante el diálogo nativo de compartir/guardar.
- Las notas y fotografías caducadas se eliminan cuando la app vuelve a ejecutarse; Android no ejecuta la limpieza de IndexedDB mientras el proceso está cerrado.

## Permisos y límites
Internet y estado de la red se usan solo para la nube. Dentro de la app solo se abre la app: la página no carga nada de fuera (regla de contenido en `www/index.html`) y cualquier otra dirección se ignora.

Android 13+ solicita permiso de notificaciones. Android 12+ puede pedir autorización de alarmas exactas en Ajustes. Si el usuario la niega, no se puede garantizar puntualidad exacta. La optimización de batería del fabricante también puede afectar avisos. Validar en un dispositivo real antes de uso en planta.
