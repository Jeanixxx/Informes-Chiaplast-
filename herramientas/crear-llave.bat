@echo off
rem Crea la llave fija de Informes en tu computadora, fuera del repositorio.
rem keytool pide la contrasena; este archivo no la guarda ni la muestra.
setlocal
set CARPETA=%USERPROFILE%\Chiaplast-llaves
set LLAVE=%CARPETA%\informes.jks
set KEYTOOL=keytool
if exist "%ProgramFiles%\Android\Android Studio\jbr\bin\keytool.exe" set KEYTOOL="%ProgramFiles%\Android\Android Studio\jbr\bin\keytool.exe"
if not exist "%CARPETA%" mkdir "%CARPETA%"
if exist "%LLAVE%" goto yaexiste
%KEYTOOL% -genkeypair -v -keystore "%LLAVE%" -storetype PKCS12 -keyalg RSA -keysize 4096 -validity 18250 -alias informes -dname "CN=Informes Chiaplast"
if errorlevel 1 goto falla
powershell -NoProfile -Command "[Convert]::ToBase64String([IO.File]::ReadAllBytes($env:LLAVE)) | Set-Clipboard"
echo.
echo Llave creada en %LLAVE%
echo El texto para ANDROID_KEYSTORE_BASE64 esta en el portapapeles. Sigue FIRMA.md.
goto fin
:yaexiste
echo Ya hay una llave en %LLAVE%. No se cambio. Si la reemplazas, las tablets no podran actualizarse.
goto fin
:falla
echo No se creo la llave. Hace falta Java o Android Studio.
:fin
pause
