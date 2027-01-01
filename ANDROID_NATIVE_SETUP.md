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

## Respaldo
En Herramientas, **Respaldar** guarda en Descargas/Chiaplast un solo archivo con historial, formatos en curso con firmas, fotos, notas, avisos y calendario. **Restaurar** revisa el archivo completo, enseña los conteos, guarda antes una copia de lo que hay y cambia todo o nada. El archivo no va cifrado: contiene nombres y firmas.

Pruebas: `npm install --no-save jsdom@31.3.0 fake-indexeddb@6.2.9`, y luego `node pruebas/respaldo.test.cjs`, `etapa2`, `etapa3`, `etapa4` y `node pruebas/ejemplo.cjs`.

## Capacidades
- Formularios, borradores, recordatorios, Kanban y calendario local de mantenimiento preventivo en WebView. El calendario permite programar una máquina para un día o un periodo de siete días, abrir la orden y marcarla como hecha o aún no hecha.
- Centro de control adaptable a tabletas con indicadores locales de reportes, tareas y órdenes preventivas; navegación rápida a los flujos existentes de inspección, planificación, bitácora y configuración.
- Alarmas exactas con `AlarmManager`, reprogramación tras reinicio y notificaciones locales.
- Cámara y selección de imágenes con almacenamiento privado local.
- Impresión de notas con fotografías mediante el diálogo nativo de Android (incluye Guardar como PDF).
- Exportación Excel/PDF mediante el diálogo nativo de compartir/guardar.
- Las notas y fotografías caducadas se eliminan cuando la app vuelve a ejecutarse; Android no ejecuta la limpieza de IndexedDB mientras el proceso está cerrado.

## Permisos y límites
Android 13+ solicita permiso de notificaciones. Android 12+ puede pedir autorización de alarmas exactas en Ajustes. Si el usuario la niega, no se puede garantizar puntualidad exacta. La optimización de batería del fabricante también puede afectar avisos. Validar en un dispositivo real antes de uso en planta.
