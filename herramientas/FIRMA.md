# La llave fija de Informes

Android solo instala una versión encima de otra si las dos traen la misma firma. Hasta hoy GitHub hacía una llave nueva en cada compilación, así que ninguna entra encima de otra.

## Crear y guardar la llave (una sola vez)

1. En tu computadora corre `crear-llave.bat`. Escribe una contraseña larga cuando la pida. Se usa la misma para la llave y el archivo.
2. Copia `Chiaplast-llaves\informes.jks` en **dos lugares** que no sean GitHub ni la tablet. Guarda la contraseña aparte. Si se pierden, nadie puede rehacerlas.
3. En GitHub abre el repositorio, *Settings*, *Secrets and variables*, *Actions*, *New repository secret*, y crea cuatro:

| Nombre | Qué lleva |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | El texto que quedó en el portapapeles |
| `ANDROID_KEYSTORE_PASSWORD` | La contraseña |
| `ANDROID_KEY_ALIAS` | `informes` |
| `ANDROID_KEY_PASSWORD` | La misma contraseña |

4. En *Actions*, *Build Android APK*, *Run workflow*, elige la rama. Sale `chiaplast-android-release-apk`.

No pegues la llave ni la contraseña en un chat, un correo o el repositorio.

## El primer cambio en cada tablet

La app instalada hoy tiene otra firma. Android va a rechazar la versión final encima de ella, sin borrar nada. Para pasar hay que desinstalar, y eso borra los datos. Por eso primero va el rescate completo de `RESCATE.md`, con la copia ya abierta en otro aparato. Después de ese cambio, todas las versiones siguientes entran encima.
