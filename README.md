# Chiaplast Mantenimiento

Aplicación HTML para reportes de mantenimiento y proyecto Android nativo (Kotlin + WebView) para generar una APK sin Capacitor.

Consulta `ANDROID_NATIVE_SETUP.md` para compilar y probar la aplicación Android. Todo se guarda primero en la tablet y funciona sin internet. Desde la 1.5.0, si se conecta con la cuenta de la tablet, además deja una copia de los preventivos y los recorridos en la nube para Chiaplast Statistics. Desde la 1.6.0, las tareas de Kanban y los recordatorios van y vienen entre las dos, y uno puesto en la computadora suena en la tablet.

**Cuándo llega:** la tablet recibe lo de Statistics mientras la app está abierta y con internet (al abrirla, al volver a ella, al volver la red y cada 5 minutos a la vista). Una vez que llegó, suena aunque la app esté cerrada. Si nadie abre la app entre que se pone el recordatorio y su hora, no suena. Tampoco suena si en la tablet falta permitir las notificaciones: Recordatorios y la tarjeta Nube lo dicen mientras falte.

No utiliza Google Drive.
