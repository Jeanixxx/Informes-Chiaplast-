package mx.chiaplast.mantenimiento

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import java.io.ByteArrayOutputStream
import android.Manifest
import android.content.ContentValues
import android.content.Context
import android.os.Environment
import android.provider.MediaStore
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.content.Intent
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.print.PrintAttributes
import android.print.PrintManager
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.OutputStream
import java.security.MessageDigest
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    private var pendingCameraFile: File? = null
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private val printViews = mutableListOf<WebView>()
    private var pageReady = false
    private var reminderToOpen: String? = null

    private val imagePicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) copyAndReturnEvidence(uri, "Imagen adjunta")
    }
    /* Selector de archivos de la página (<input type="file">): lo usa Restaurar. */
    private val fileChooser = registerForActivityResult(object : ActivityResultContracts.OpenMultipleDocuments() {
        /* Abre donde la app guarda los respaldos. En "Recientes" Android no enseña los .json. */
        override fun createIntent(context: Context, input: Array<String>): Intent =
            super.createIntent(context, input).putExtra(
                android.provider.DocumentsContract.EXTRA_INITIAL_URI,
                android.provider.DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:Download/Chiaplast")
            )
    }) { uris ->
        fileChooserCallback?.onReceiveValue(uris.toTypedArray())
        fileChooserCallback = null
    }
    private val cameraCapture = registerForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val file = pendingCameraFile
        if (ok && file != null && file.exists() && file.length() > 0) returnEvidence(file, "Fotografía")
        else file?.delete()
        pendingCameraFile = null
    }
    private val notificationPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        createNotificationChannel()
        webView = WebView(this)
        setContentView(webView)
        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/evidence/", WebViewAssetLoader.InternalStoragePathHandler(this, File(filesDir, "evidence")))
            .build()
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = false
        webView.settings.allowContentAccess = true
        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: android.webkit.WebResourceRequest) =
                assetLoader.shouldInterceptRequest(request.url)

            /* Ahora que hay internet: aquí dentro solo se abre la app. Cualquier otra dirección, también en un marco, se ignora. */
            override fun shouldOverrideUrlLoading(view: WebView, request: android.webkit.WebResourceRequest): Boolean =
                !request.url.toString().startsWith(APP_ASSETS)

            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                pageReady = true
                openPendingReminder()
            }
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams
            ): Boolean {
                fileChooserCallback?.onReceiveValue(null)
                fileChooserCallback = callback
                return try {
                    /* Android no siempre reconoce .json: se muestran todos y la página revisa el contenido. */
                    val images = params.acceptTypes.isNotEmpty() && params.acceptTypes.all { it.startsWith("image/") }
                    fileChooser.launch(arrayOf(if (images) "image/*" else "*/*"))
                    true
                } catch (_: Exception) {
                    fileChooserCallback = null
                    false
                }
            }
        }
        webView.addJavascriptInterface(ChiaplastBridge(this), "ChiaplastNative")
        /* Si Android la cerró y la está rehaciendo, este es el intent de la primera vez: ese aviso ya se abrió. El toque nuevo llega por onNewIntent. */
        if (savedInstanceState == null) handleNotificationIntent(intent)
        webView.loadUrl(APP_ASSETS + "www/index.html")
        requestNotificationPermissionIfNeeded()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleNotificationIntent(intent)
    }

    private fun handleNotificationIntent(source: Intent) {
        reminderToOpen = source.getStringExtra("open_reminder_id") ?: return
        openPendingReminder()
    }

    /** Al tocar una notificación con la app cerrada, Android avisa antes de que exista la página: se guarda hasta que termine de cargar. */
    private fun openPendingReminder() {
        val id = reminderToOpen ?: return
        if (!pageReady) return
        reminderToOpen = null
        webView.evaluateJavascript("window.openReminderFromNotification && window.openReminderFromNotification(${JSONObject.quote(id)})", null)
    }

    /** La página revisa los permisos y las alarmas. También pasa por aquí al cerrar la pregunta de un permiso. */
    override fun onResume() {
        super.onResume()
        if (pageReady) webView.evaluateJavascript("window.syncNativeReminders && window.syncNativeReminders()", null)
    }

    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        webView.evaluateJavascript("history.back()", null)
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = android.app.NotificationChannel(
                ReminderScheduler.CHANNEL, "Recordatorios de mantenimiento",
                android.app.NotificationManager.IMPORTANCE_HIGH
            )
            channel.description = "Avisos locales de tareas y mantenimiento"
            getSystemService(android.app.NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    inner class ChiaplastBridge(private val context: Context) {
        @JavascriptInterface fun scheduleReminder(json: String): String {
            return try {
                val item = JSONObject(json)
                val id = item.getString("id")
                val dateTime = LocalDateTime.parse(item.getString("when"), DateTimeFormatter.ISO_LOCAL_DATE_TIME)
                val atMillis = dateTime.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
                if (atMillis <= System.currentTimeMillis()) return "error"
                ReminderScheduler.schedule(context, item, atMillis)
                "ok"
            } catch (_: Exception) { "error" }
        }

        @JavascriptInterface fun cancelReminder(id: String): String {
            ReminderScheduler.cancel(context, id)
            return "ok"
        }

        /** Qué deja hacer Android hoy: enseñar notificaciones, el canal de los recordatorios y alarmas a la hora exacta. */
        @JavascriptInterface fun reminderStatus(): String = JSONObject()
            .put("notificaciones", ReminderScheduler.canNotify(context))
            .put("canal", ReminderScheduler.channelOpen(context))
            .put("exacta", ReminderScheduler.canBeExact(context))
            .toString()

        /** Abre el ajuste de lo que falta, lo más importante primero. */
        @JavascriptInterface fun openReminderSettings(): String {
            val screen = when {
                !ReminderScheduler.canNotify(context) -> Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
                !ReminderScheduler.channelOpen(context) -> Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, packageName).putExtra(Settings.EXTRA_CHANNEL_ID, ReminderScheduler.CHANNEL)
                else -> Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:$packageName"))
            }
            runOnUiThread {
                try { startActivity(screen) } catch (_: android.content.ActivityNotFoundException) {
                    android.widget.Toast.makeText(context, "Ábralo en Ajustes, Aplicaciones, Chiaplast", android.widget.Toast.LENGTH_LONG).show()
                }
            }
            return "ok"
        }

        /** Nombre con el que quedó el último archivo de saveReport: si ya había uno igual, Android le agrega un número. */
        private var savedReportName = ""

        @JavascriptInterface fun savedName(): String = savedReportName

        @JavascriptInterface fun saveReport(fileName: String, mime: String, base64: String): String {
            return try {
                val safeName = fileName.replace(Regex("[^A-Za-z0-9._-]"), "_").take(120).ifBlank { "reporte.xlsx" }
                val bytes = android.util.Base64.decode(base64, android.util.Base64.DEFAULT)
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                    put(MediaStore.Downloads.MIME_TYPE, mime.ifBlank { "application/octet-stream" })
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Chiaplast")
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return "error"
                contentResolver.openOutputStream(uri)?.use { it.write(bytes) } ?: return "error"
                savedReportName = displayName(uri) ?: safeName
                "ok"
            } catch (_: Exception) { "error" }
        }

        private fun displayName(uri: Uri): String? = try {
            contentResolver.query(uri, arrayOf(MediaStore.Downloads.DISPLAY_NAME), null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) cursor.getString(0) else null
            }
        } catch (_: Exception) { null }

        /* ----- Respaldo: un archivo de texto grande que llega por partes ----- */
        private var backupUri: Uri? = null
        private var backupStream: OutputStream? = null

        @JavascriptInterface fun backupBegin(fileName: String): String {
            backupCancel()
            return try {
                val safeName = fileName.replace(Regex("[^A-Za-z0-9._-]"), "_").take(120)
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                    put(MediaStore.Downloads.MIME_TYPE, "application/json")
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Chiaplast")
                    /* Invisible para otras apps hasta que termine: nadie copia un respaldo a medias. */
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return "error"
                backupUri = uri
                backupStream = contentResolver.openOutputStream(uri)?.buffered() ?: throw IllegalStateException()
                "ok"
            } catch (_: Exception) { backupCancel(); "error" }
        }

        @JavascriptInterface fun backupAppend(text: String): String {
            val stream = backupStream ?: return "error"
            return try { stream.write(text.toByteArray(Charsets.UTF_8)); "ok" } catch (_: Exception) { backupCancel(); "error" }
        }

        /** Devuelve "ok:<bytes>" con el tamaño que quedó en disco, para que la página lo compare. */
        @JavascriptInterface fun backupFinish(): String {
            val stream = backupStream ?: return "error"
            val uri = backupUri ?: return "error"
            return try {
                stream.close()
                backupStream = null
                val size = contentResolver.openFileDescriptor(uri, "r")?.use { it.statSize } ?: -1L
                contentResolver.update(uri, ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }, null, null)
                backupUri = null
                "ok:$size"
            } catch (_: Exception) { backupCancel(); "error" }
        }

        @JavascriptInterface fun backupCancel(): String {
            try { backupStream?.close() } catch (_: Exception) { }
            backupStream = null
            try { backupUri?.let { contentResolver.delete(it, null, null) } } catch (_: Exception) { }
            backupUri = null
            return "ok"
        }

        /* ----- Restaurar fotografías nativas sin tocar las que ya existen ----- */
        private var evidenceName: String? = null
        private var evidenceStream: OutputStream? = null
        private val evidenceDir get() = File(filesDir, "evidence")
        private val evidenceTemp get() = File(cacheDir, "restaurar_evidencia.tmp")

        @JavascriptInterface fun evidenceBegin(name: String): String {
            evidenceCancel()
            if (!name.matches(Regex("evidence_[A-Za-z0-9._*+-]+"))) return "error"
            return try {
                evidenceStream = FileOutputStream(evidenceTemp).buffered()
                evidenceName = name
                "ok"
            } catch (_: Exception) { evidenceCancel(); "error" }
        }

        @JavascriptInterface fun evidenceAppend(base64: String): String {
            val stream = evidenceStream ?: return "error"
            return try { stream.write(android.util.Base64.decode(base64, android.util.Base64.DEFAULT)); "ok" }
            catch (_: Exception) { evidenceCancel(); "error" }
        }

        /** "nueva:<nombre>" si se agregó, "igual:<nombre>" si esa misma foto ya estaba. */
        @JavascriptInterface fun evidenceFinish(): String {
            val stream = evidenceStream ?: return "error"
            val name = evidenceName ?: return "error"
            return try {
                stream.close()
                evidenceStream = null
                val dir = evidenceDir
                if (!dir.exists()) dir.mkdirs()
                var target = File(dir, name)
                var n = 1
                while (target.exists()) {
                    if (sameContent(target, evidenceTemp)) { evidenceCancel(); return "igual:${target.name}" }
                    target = File(dir, name.substringBeforeLast('.') + "_r" + n++ + "." + name.substringAfterLast('.', "jpg"))
                }
                evidenceTemp.copyTo(target)
                if (!sameContent(target, evidenceTemp)) { target.delete(); throw IllegalStateException() }
                evidenceCancel()
                "nueva:${target.name}"
            } catch (_: Exception) { evidenceCancel(); "error" }
        }

        @JavascriptInterface fun evidenceCancel(): String {
            try { evidenceStream?.close() } catch (_: Exception) { }
            evidenceStream = null
            evidenceName = null
            evidenceTemp.delete()
            return "ok"
        }

        private fun sameContent(a: File, b: File): Boolean =
            a.length() == b.length() && sha256(a.inputStream()).contentEquals(sha256(b.inputStream()))

        private fun sha256(input: java.io.InputStream): ByteArray = input.use {
            val digest = MessageDigest.getInstance("SHA-256")
            val buffer = ByteArray(64 * 1024)
            while (true) { val read = it.read(buffer); if (read < 0) break; digest.update(buffer, 0, read) }
            digest.digest()
        }

        /** Versión propia y, en la compilación de prueba, qué Chiaplast de trabajo tiene instalada esta tablet. Solo lee. */
        @JavascriptInterface fun appInfo(): String {
            return try {
                val own = signedInfo(packageName)
                val info = JSONObject().put("version", own.versionName ?: "").put("codigo", own.longVersionCode)
                val work = packageName.removeSuffix(".prueba")
                if (work != packageName) try {
                    val other = signedInfo(work)
                    info.put("otra", JSONObject()
                        .put("version", other.versionName ?: "")
                        .put("codigo", other.longVersionCode)
                        .put("depuracion", ((other.applicationInfo?.flags ?: 0) and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0)
                        .put("huella", fingerprint(other).take(16))
                        .put("mismaFirma", fingerprint(other) == fingerprint(own)))
                } catch (_: PackageManager.NameNotFoundException) { }
                info.toString()
            } catch (_: Exception) { "{}" }
        }

        private fun signedInfo(name: String): android.content.pm.PackageInfo =
            packageManager.getPackageInfo(name, PackageManager.GET_SIGNING_CERTIFICATES)

        private fun fingerprint(info: android.content.pm.PackageInfo): String {
            val signature = info.signingInfo?.apkContentsSigners?.firstOrNull() ?: return ""
            return sha256(signature.toByteArray().inputStream()).joinToString("") { "%02X".format(it) }
        }

        @JavascriptInterface fun openSavedReport(fileName: String, mime: String): String {
            return try {
                val projection = arrayOf(MediaStore.Downloads._ID)
                val selection = MediaStore.Downloads.DISPLAY_NAME + "=? AND " + MediaStore.Downloads.RELATIVE_PATH + "=?"
                val args = arrayOf(fileName, Environment.DIRECTORY_DOWNLOADS + "/Chiaplast/")
                val uri = contentResolver.query(
                    MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                    projection, selection, args, MediaStore.Downloads.DATE_ADDED + " DESC"
                )?.use { cursor ->
                    if (cursor.moveToFirst()) {
                        val id = cursor.getLong(cursor.getColumnIndexOrThrow(MediaStore.Downloads._ID))
                        Uri.withAppendedPath(MediaStore.Downloads.EXTERNAL_CONTENT_URI, id.toString())
                    } else null
                } ?: return "not_found"
                val view = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(uri, mime.ifBlank { "application/pdf" })
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                runOnUiThread { startActivity(Intent.createChooser(view, "Abrir reporte")) }
                "ok"
            } catch (_: Exception) { "error" }
        }

        /** Abre en el navegador el enlace firmado de la versión nueva. Solo de un proyecto de Supabase, por https. */
        @JavascriptInterface fun openDownload(url: String): String {
            if (!DOWNLOAD_URL.matches(url)) return "error"
            return try {
                val view = Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                applicationContext.startActivity(view)
                "ok"
            } catch (_: Exception) { "error" }
        }

        @JavascriptInterface fun shareReport(fileName: String, mime: String, base64: String): String {
            return try {
                val dir = File(cacheDir, "share_reports")
                if (!dir.exists()) dir.mkdirs()
                val safeName = fileName.replace(Regex("[^A-Za-z0-9._-]"), "_").take(120)
                val file = File(dir, safeName.ifBlank { "reporte.xlsx" })
                val bytes = android.util.Base64.decode(base64, android.util.Base64.DEFAULT)
                FileOutputStream(file).use { it.write(bytes) }
                val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.files", file)
                val send = Intent(Intent.ACTION_SEND).apply {
                    type = mime.ifBlank { "application/octet-stream" }
                    putExtra(Intent.EXTRA_STREAM, uri)
                    putExtra(Intent.EXTRA_TITLE, safeName)
                    clipData = android.content.ClipData.newUri(contentResolver, "Reporte Chiaplast", uri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                runOnUiThread { startActivity(Intent.createChooser(send, "Guardar o compartir reporte")) }
                "ok"
            } catch (_: Exception) { "error" }
        }

        @JavascriptInterface fun printHtmlReport(html: String, title: String): String {
            if (html.length > 12_000_000) return "error"
            runOnUiThread {
                val printView = WebView(this@MainActivity)
                printView.settings.javaScriptEnabled = false
                printView.webViewClient = object : WebViewClient() {
                    /* Lo que se imprime lleva texto y fotos de la tablet: no pide nada de internet ni va a otra página. */
                    override fun shouldInterceptRequest(view: WebView, request: android.webkit.WebResourceRequest): WebResourceResponse? {
                        val local = assetLoader.shouldInterceptRequest(request.url)
                        val web = request.url.scheme == "http" || request.url.scheme == "https"
                        return if (local == null && web) WebResourceResponse("text/plain", "utf-8", null) else local
                    }
                    override fun shouldOverrideUrlLoading(view: WebView, request: android.webkit.WebResourceRequest) = true
                    override fun onPageFinished(view: WebView, url: String) {
                        super.onPageFinished(view, url)
                        try {
                            val manager = getSystemService(Context.PRINT_SERVICE) as PrintManager
                            val safeTitle = title.replace(Regex("[^A-Za-z0-9 _.-]"), "_").take(80).ifBlank { "Nota_Chi​​aplast" }
                            manager.print(safeTitle, printView.createPrintDocumentAdapter(safeTitle), PrintAttributes.Builder().build())
                        } catch (_: Exception) {
                            android.widget.Toast.makeText(this@MainActivity, "No se pudo abrir la impresión", android.widget.Toast.LENGTH_LONG).show()
                        }
                    }
                }
                printViews.add(printView)
                printView.loadDataWithBaseURL("https://appassets.androidplatform.net/", html, "text/html", "UTF-8", null)
            }
            return "ok"
        }

        @JavascriptInterface fun deleteEvidence(uriString: String): String {
            return try {
                val name = Uri.parse(uriString).lastPathSegment ?: return "error"
                if (!name.matches(Regex("evidence_[A-Za-z0-9._*+-]+"))) return "error"
                val file = File(File(filesDir, "evidence"), name)
                if (file.canonicalPath.startsWith(File(filesDir, "evidence").canonicalPath + File.separator)) file.delete()
                "ok"
            } catch (_: Exception) { "error" }
        }

        @JavascriptInterface fun takePhoto(reminderId: String): String {
            return try {
                val dir = File(filesDir, "evidence")
                if (!dir.exists()) dir.mkdirs()
                val file = File(dir, "evidence_${System.currentTimeMillis()}.jpg")
                pendingCameraFile = file
                val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.files", file)
                runOnUiThread { cameraCapture.launch(uri) }
                "ok"
            } catch (_: Exception) { "error" }
        }

        @JavascriptInterface fun pickPhoto(reminderId: String): String {
            runOnUiThread { imagePicker.launch(arrayOf("image/*")) }
            return "ok"
        }
    }

    private fun copyAndReturnEvidence(uri: Uri, fallbackName: String) {
        try {
            val dir = File(filesDir, "evidence")
            if (!dir.exists()) dir.mkdirs()
            val ext = contentResolver.getType(uri)?.substringAfterLast('/')?.takeIf { it.matches(Regex("[a-z0-9]{1,8}")) }?.let { ".$it" } ?: ".jpg"
            val file = File(dir, "evidence_${System.currentTimeMillis()}$ext")
            contentResolver.openInputStream(uri)?.use { input ->
                FileOutputStream(file).use { output -> input.copyTo(output) }
            } ?: throw IllegalStateException("No se pudo leer la imagen")
            returnEvidence(file, fallbackName)
        } catch (_: Exception) {
            runOnUiThread { webView.evaluateJavascript("window.toast && window.toast('No se pudo guardar la imagen')", null) }
        }
    }

    private fun returnEvidence(file: File, fallbackName: String) {
        try {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeFile(file.absolutePath, bounds)
            var sample = 1
            while (bounds.outWidth / sample > 2560 || bounds.outHeight / sample > 2560) sample *= 2
            val decoded = BitmapFactory.decodeFile(file.absolutePath, BitmapFactory.Options().apply { inSampleSize = sample })
                ?: throw IllegalStateException("No se pudo decodificar la fotografía")
            val scale = minOf(1f, 1280f / maxOf(decoded.width, decoded.height))
            val resized = if (scale < 1f) Bitmap.createScaledBitmap(decoded, (decoded.width * scale).toInt().coerceAtLeast(1), (decoded.height * scale).toInt().coerceAtLeast(1), true) else decoded
            val output = ByteArrayOutputStream()
            resized.compress(Bitmap.CompressFormat.JPEG, 68, output)
            if (resized !== decoded) resized.recycle()
            decoded.recycle()
            val base64 = android.util.Base64.encodeToString(output.toByteArray(), android.util.Base64.NO_WRAP)
            val webUri = "https://appassets.androidplatform.net/evidence/${Uri.encode(file.name)}"
            val data = JSONObject()
                .put("uri", webUri)
                .put("dataUrl", "data:image/jpeg;base64," + base64)
                .put("name", fallbackName)
                .put("createdAt", System.currentTimeMillis())
            val js = "window.onEvidenceCaptured && window.onEvidenceCaptured(${JSONObject.quote(data.toString())})"
            runOnUiThread { webView.evaluateJavascript(js, null) }
        } catch (_: Exception) {
            runOnUiThread { webView.evaluateJavascript("window.toast && window.toast('No se pudo preparar la fotografía seleccionada')", null) }
        }
    }

    private companion object {
        const val APP_ASSETS = "https://appassets.androidplatform.net/assets/"
        val DOWNLOAD_URL = Regex("^https://[a-z0-9]{20}\\.supabase\\.co/storage/v1/object/sign/[A-Za-z0-9._~/?=&%+-]+$")
    }
}
