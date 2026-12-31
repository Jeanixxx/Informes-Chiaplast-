@echo off
rem Copia los datos de la app de trabajo a "Informes Prueba" en la misma tablet.
rem De la app de trabajo solo lee. Requiere adb y depuracion USB. Ver RESCATE.md.
setlocal
set TRABAJO=mx.chiaplast.mantenimiento
set PRUEBA=mx.chiaplast.mantenimiento.prueba
rem Fuera del repositorio: la copia trae nombres, firmas y fotos.
set CARPETA=%USERPROFILE%\Chiaplast-rescate
if not exist "%CARPETA%" mkdir "%CARPETA%"
set COPIA=%CARPETA%\copia-%RANDOM%.tar
echo.
echo Cierra la app de trabajo en la tablet (boton Inicio) y pulsa una tecla.
pause >nul
rem "am kill" cierra lo que quedo en segundo plano sin apagar sus avisos. No usar force-stop.
adb shell am kill %TRABAJO%
adb exec-out run-as %TRABAJO% tar cf - app_webview files > "%COPIA%"
adb exec-out run-as %TRABAJO% ls app_webview | findstr /i "Default" >nul
if errorlevel 1 goto nolee
for %%F in ("%COPIA%") do if %%~zF LSS 10240 goto nolee
echo Copia guardada en %COPIA%
adb shell run-as %PRUEBA% ls >nul
if errorlevel 1 goto noprueba
adb shell am force-stop %PRUEBA%
adb push "%COPIA%" /data/local/tmp/chiaplast-copia.tar
if errorlevel 1 goto falla
adb shell run-as %PRUEBA% rm -rf app_webview files
adb shell run-as %PRUEBA% tar xf /data/local/tmp/chiaplast-copia.tar
if errorlevel 1 goto falla
adb shell rm /data/local/tmp/chiaplast-copia.tar
echo Listo. Abre "Informes Prueba", compara los conteos y toca Respaldar.
goto fin
:nolee
echo No se pudieron leer los datos: la app instalada no es de prueba o la tablet lo bloquea. No se cambio nada.
goto fin
:noprueba
echo Falta instalar "Informes Prueba" y abrirla una vez. La copia si quedo guardada.
goto fin
:falla
adb shell rm -f /data/local/tmp/chiaplast-copia.tar
echo La copia no llego a "Informes Prueba". La app de trabajo sigue igual.
:fin
pause
