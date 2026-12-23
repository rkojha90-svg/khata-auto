package com.khataauto.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.KeyguardManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.Settings
import android.view.View
import android.webkit.*
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.webkit.WebViewAssetLoader
import com.khataauto.app.data.TransactionStore
import com.khataauto.app.data.TxnRecord
import com.khataauto.app.parser.TransactionParser
import com.khataauto.app.updater.AppUpdater
import org.json.JSONArray
import java.io.File
import kotlin.concurrent.thread

/** Shows the web app (bundled in assets) and feeds it the SMS and alerts captured natively. */
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private var lastCheck = 0L
    private var update = org.json.JSONObject()
    private var apkUrl = ""
    private var waitingPermission = false
    private var unlocked = false
    private var asking = false
    private var leftAt = 0L
    private val lockPrefs get() = getSharedPreferences("khataauto_lock", MODE_PRIVATE)
    private val confirmLock = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        asking = false
        if (it.resultCode == RESULT_OK) { unlocked = true; web.visibility = View.VISIBLE } else finish()
    }
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    private val pickFile = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        fileCallback?.onReceiveValue(if (uri != null) arrayOf(uri) else null)
        fileCallback = null
    }
    private val askSms = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        toast(if (hasSmsPerm()) "SMS access allowed" else "SMS access not allowed")
    }

    private val askNotifications = registerForActivityResult(ActivityResultContracts.RequestPermission()) {
        if (!it) toast("Notifications are not allowed")
    }

    private var scanUri: Uri? = null
    private var scanHindi = false

    private val takeBill = registerForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val uri = scanUri
        val file = File(cacheDir, "scans/bill.jpg")
        if (!ok || uri == null) { file.delete(); return@registerForActivityResult }
        val fail = { file.delete(); toast(if (scanHindi) "बिल पढ़ा नहीं जा सका" else "Could not read the bill") }
        try {
            com.google.mlkit.vision.text.TextRecognition
                .getClient(com.google.mlkit.vision.text.latin.TextRecognizerOptions.DEFAULT_OPTIONS)
                .process(com.google.mlkit.vision.common.InputImage.fromFilePath(this, uri))
                .addOnSuccessListener { result ->
                    file.delete()
                    web.evaluateJavascript("window.onBillText && window.onBillText(${org.json.JSONObject.quote(result.text)})", null)
                }
                .addOnFailureListener { fail() }
        } catch (e: Exception) { fail() }
    }

    private val hear = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        val said = it.data?.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
        if (said != null) web.evaluateJavascript("window.onVoiceText && window.onVoiceText(${org.json.JSONObject.quote(said)})", null)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        applySecure()
        setContentView(web)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        val loader = WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) = loader.shouldInterceptRequest(request.url)
            // Only our own pages stay inside the app, so no outside site can reach the native bridge
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.host == HOST) return false
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                pickFile.launch("*/*")
                return true
            }
        }
        web.addJavascriptInterface(Bridge(), "Native")
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                web.evaluateJavascript("(()=>{const h=document.querySelector('.bnav-btn[data-view=dashboard]');if(h.classList.contains('active'))return false;h.click();return true})()") {
                    if (it != "true") finish()
                }
            }
        })
        web.loadUrl("https://$HOST/assets/index.html")
    }

    override fun onResume() {
        super.onResume()
        guard()
        // Catch up on any SMS the background receiver missed
        if (hasSmsPerm()) thread {
            if (runCatching { scanPastSms(3) }.getOrDefault(0) > 0) runOnUiThread { refresh() }
        }
        if (waitingPermission && android.os.Build.VERSION.SDK_INT >= 26 && packageManager.canRequestPackageInstalls()) { waitingPermission = false; install() }
        refresh()
        // Look for a new version on open and whenever the app is returned to after 5 minutes
        if (System.currentTimeMillis() - lastCheck > 5 * 60 * 1000L) {
            lastCheck = System.currentTimeMillis()
            checkUpdate(quiet = true)
        }
    }

    override fun onStop() {
        super.onStop()
        if (!asking) leftAt = System.currentTimeMillis()
    }

    /** Asks for the phone PIN or fingerprint when app lock is on, after 15 seconds away. */
    @Suppress("DEPRECATION")
    private fun guard() {
        if (asking) return
        if (unlocked && System.currentTimeMillis() - leftAt > 15_000L && leftAt > 0) unlocked = false
        val km = getSystemService(KEYGUARD_SERVICE) as KeyguardManager
        if (!lockPrefs.getBoolean("on", false) || unlocked || !km.isDeviceSecure) { web.visibility = View.VISIBLE; return }
        web.visibility = View.INVISIBLE
        asking = true
        if (android.os.Build.VERSION.SDK_INT >= 29) askFingerprint() else askPin(km)
    }

    @Suppress("DEPRECATION")
    private fun askPin(km: KeyguardManager) {
        val intent = km.createConfirmDeviceCredentialIntent("KhataAuto is locked", null)
        if (intent != null) confirmLock.launch(intent) else { asking = false; web.visibility = View.VISIBLE }
    }

    /** Fingerprint or face first, with the phone PIN as the other way in. */
    @androidx.annotation.RequiresApi(29)
    @Suppress("DEPRECATION")
    private fun askFingerprint() {
        val builder = android.hardware.biometrics.BiometricPrompt.Builder(this).setTitle("KhataAuto is locked")
        if (android.os.Build.VERSION.SDK_INT >= 30) builder.setAllowedAuthenticators(
            android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_WEAK or
                android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL)
        else builder.setDeviceCredentialAllowed(true)
        builder.build().authenticate(android.os.CancellationSignal(), mainExecutor,
            object : android.hardware.biometrics.BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: android.hardware.biometrics.BiometricPrompt.AuthenticationResult) {
                    asking = false; unlocked = true; web.visibility = View.VISIBLE
                }
                override fun onAuthenticationError(code: Int, message: CharSequence) {
                    asking = false
                    // Cancelled by the system (app went to background): ask again on return. Otherwise close.
                    if (code != android.hardware.biometrics.BiometricPrompt.BIOMETRIC_ERROR_CANCELED) finish()
                }
            })
    }

    private fun publish(state: String, extra: org.json.JSONObject.() -> Unit = {}) {
        update = org.json.JSONObject().put("state", state).put("current", AppUpdater.currentVersionName(this))
            .put("version", update.optString("version")).apply(extra)
        web.evaluateJavascript("window.onUpdate && window.onUpdate($update)", null)
    }

    /** Hides the app from screenshots, screen recording and screen sharing. */
    private fun applySecure() {
        val flag = android.view.WindowManager.LayoutParams.FLAG_SECURE
        if (lockPrefs.getBoolean("secure", true)) window.addFlags(flag) else window.clearFlags(flag)
    }

    private fun refresh() = web.evaluateJavascript("window.nativeSync && window.nativeSync()", null)
    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()
    private fun requestSms() = askSms.launch(arrayOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS))

    inner class Bridge {
        private val prefs get() = getSharedPreferences("khataauto_bridge", MODE_PRIVATE)

        @JavascriptInterface fun pending(): String {
            val done = prefs.getStringSet("done", emptySet()).orEmpty()
            val arr = JSONArray()
            TransactionStore.loadAll(this@MainActivity).filterNot { it.id in done }.forEach { arr.put(it.toJson()) }
            return arr.toString()
        }

        /** Remembers what the screen already has, so a deleted entry does not come back. */
        @JavascriptInterface fun ack(ids: String) {
            val a = JSONArray(ids)
            val done = prefs.getStringSet("done", emptySet()).orEmpty().toMutableSet()
            for (i in 0 until a.length()) done.add(a.getString(i))
            prefs.edit().putStringSet("done", done).apply()
        }

        @JavascriptInterface fun updateState(): String =
            if (update.length() > 0) update.toString() else org.json.JSONObject().put("state", "idle")
                .put("current", AppUpdater.currentVersionName(this@MainActivity)).toString()

        @JavascriptInterface fun installUpdate() = runOnUiThread { install() }

        @JavascriptInterface fun secureOn(): Boolean = lockPrefs.getBoolean("secure", true)

        @JavascriptInterface fun setSecure(on: Boolean) = runOnUiThread {
            lockPrefs.edit().putBoolean("secure", on).apply()
            applySecure()
        }

        @JavascriptInterface fun remoteApps(): String = listOf(
            "com.anydesk.anydeskandroid" to "AnyDesk", "com.teamviewer.quicksupport.market" to "TeamViewer QuickSupport",
            "com.carriez.flutter_hbb" to "RustDesk", "com.sand.airmirror" to "AirMirror",
        ).filter { runCatching { packageManager.getPackageInfo(it.first, 0) }.isSuccess }.joinToString { it.second }

        @JavascriptInterface fun setReminders(json: String) = com.khataauto.app.receiver.ReminderReceiver.schedule(applicationContext, json)

        @JavascriptInterface fun askNotify() = runOnUiThread {
            if (android.os.Build.VERSION.SDK_INT >= 33) askNotifications.launch("android.permission.POST_NOTIFICATIONS")
        }

        @Suppress("DEPRECATION")
        @JavascriptInterface fun setBars(dark: Boolean) = runOnUiThread {
            val color = android.graphics.Color.parseColor(if (dark) "#0F131C" else "#FFFFFF")
            window.statusBarColor = color
            window.navigationBarColor = color
            window.decorView.setBackgroundColor(color)
            val bars = androidx.core.view.WindowCompat.getInsetsController(window, window.decorView)
            bars.isAppearanceLightStatusBars = !dark
            bars.isAppearanceLightNavigationBars = !dark
        }

        @JavascriptInterface fun scanBill(hindi: Boolean) = runOnUiThread {
            scanHindi = hindi
            try {
                val file = File(cacheDir, "scans/bill.jpg").apply { parentFile?.mkdirs() }
                val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.fileprovider", file)
                scanUri = uri
                takeBill.launch(uri)
            } catch (e: Exception) { toast(if (hindi) "कैमरा नहीं खुला" else "Camera could not open") }
        }

        @JavascriptInterface fun listen(hindi: Boolean) = runOnUiThread {
            try {
                hear.launch(Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                    .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, if (hindi) "hi-IN" else "en-IN"))
            } catch (e: Exception) { toast(if (hindi) "इस फ़ोन में आवाज़ पहचान नहीं है" else "Voice input is not available on this phone") }
        }

        @JavascriptInterface fun exitApp() = runOnUiThread { finish() }

        @JavascriptInterface fun lockOn(): Boolean = lockPrefs.getBoolean("on", false)

        @JavascriptInterface fun setLock(on: Boolean) = runOnUiThread {
            val km = getSystemService(KEYGUARD_SERVICE) as KeyguardManager
            if (on && !km.isDeviceSecure) {
                toast("Set a screen lock on your phone first")
                web.evaluateJavascript("window.syncLock && window.syncLock()", null)
            } else {
                unlocked = true
                lockPrefs.edit().putBoolean("on", on).apply()
            }
        }

        @JavascriptInterface fun allowSms() = runOnUiThread { requestSms() }

        @JavascriptInterface fun scanSms() = scan(30)

        @JavascriptInterface fun scanYear() = scan(365)

        private fun scan(days: Int) = runOnUiThread {
            if (!hasSmsPerm()) requestSms() else {
                toast("Scanning SMS...")
                thread {
                    val res = runCatching { scanPastSms(days) }
                    runOnUiThread {
                        toast(res.fold({ "Found $it new entries" }, { "Scan failed: ${it.message}" }))
                        refresh()
                    }
                }
            }
        }

        @JavascriptInterface fun openAlerts() = runOnUiThread { startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) }

        @JavascriptInterface fun checkUpdate() = runOnUiThread { this@MainActivity.checkUpdate(quiet = false) }

        @JavascriptInterface fun share(name: String, content: String) = runOnUiThread {
            val dir = File(externalCacheDir ?: cacheDir, "updates").apply { mkdirs() }
            val file = File(dir, File(name).name).apply { writeText(content) }
            val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.fileprovider", file)
            startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
                type = if (name.endsWith(".csv")) "text/csv" else "application/json"
                putExtra(Intent.EXTRA_STREAM, uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }, name))
        }

        @JavascriptInterface fun shareText(text: String) = runOnUiThread {
            startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), "Share summary"))
        }

        @JavascriptInterface fun fetchNews(url: String) {
            if (!url.startsWith("https://news.google.com/rss/")) return
            Thread {
                val items = org.json.JSONArray()
                try {
                    val c = java.net.URL(url).openConnection() as java.net.HttpURLConnection
                    c.connectTimeout = 15000
                    c.readTimeout = 15000
                    val xml = c.inputStream.bufferedReader().use { it.readText() }
                    for (m in Regex("<item>.*?<title>(.*?)</title>.*?<link>(.*?)</link>", RegexOption.DOT_MATCHES_ALL).findAll(xml).take(12)) {
                        items.put(org.json.JSONObject().put("title", android.text.Html.fromHtml(m.groupValues[1], 0).toString()).put("link", m.groupValues[2]))
                    }
                } catch (_: Exception) {
                }
                runOnUiThread { web.evaluateJavascript("window.onNews && window.onNews($items)", null) }
            }.start()
        }

        @JavascriptInterface fun print() = runOnUiThread {
            (getSystemService(PRINT_SERVICE) as PrintManager)
                .print("KhataAuto report", web.createPrintDocumentAdapter("KhataAuto report"), PrintAttributes.Builder().build())
        }
    }

    private fun checkUpdate(quiet: Boolean) {
        thread {
            val res = AppUpdater.checkForUpdate(this)
            runOnUiThread {
                if (update.optString("state") == "downloading") return@runOnUiThread
                val info = res.getOrNull()
                if (info != null && info.isNewer) {
                    apkUrl = info.apkUrl
                    publish("available") { put("version", info.versionName) }
                } else {
                    publish(if (info != null) "latest" else "error")
                    if (!quiet) toast(if (info != null) "You have the latest version" else "Update check failed")
                }
            }
        }
    }

    private fun install() {
        if (apkUrl.isEmpty() || update.optString("state") == "downloading") return
        val ready = File(externalCacheDir ?: cacheDir, "updates/KhataAuto-latest.apk")
        if (update.optString("state") == "ready" && ready.exists()) {
            if (!AppUpdater.installApk(this, ready)) waitingPermission = true
            return
        }
        publish("downloading") { put("pct", 0) }
        thread {
            val dl = AppUpdater.downloadApk(this, apkUrl) { p -> runOnUiThread { publish("downloading") { put("pct", p) } } }
            runOnUiThread {
                dl.onSuccess {
                    publish("ready")
                    if (!AppUpdater.installApk(this, it)) {
                        waitingPermission = true
                        toast("Turn on 'Allow from this source', then come back")
                    }
                }.onFailure {
                    publish("available")
                    toast("Download failed: ${it.message}")
                }
            }
        }
    }

    private fun hasSmsPerm(): Boolean =
        ContextCompat.checkSelfPermission(this, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED

    private fun scanPastSms(days: Int): Int {
        if (!hasSmsPerm()) {
            return 0
        }
        val sinceMs = System.currentTimeMillis() - (days.toLong() * 24L * 60L * 60L * 1000L)
        val parsed = mutableListOf<TxnRecord>()
        contentResolver.query(
            Uri.parse("content://sms/inbox"),
            arrayOf("address", "body", "date"),
            "date >= ?",
            arrayOf(sinceMs.toString()),
            "date DESC"
        )?.use { cursor ->
            val addrIdx = cursor.getColumnIndex("address")
            val bodyIdx = cursor.getColumnIndex("body")
            val dateIdx = cursor.getColumnIndex("date")
            while (cursor.moveToNext()) {
                val addr = if (addrIdx >= 0) cursor.getString(addrIdx).orEmpty() else ""
                val body = if (bodyIdx >= 0) cursor.getString(bodyIdx).orEmpty() else ""
                val date = if (dateIdx >= 0) cursor.getLong(dateIdx) else System.currentTimeMillis()
                TransactionParser.parse(body, addr, "inbox_scan", date)?.let { parsed.add(it) }
            }
        }
        return TransactionStore.addBatch(this, parsed)
    }


    private companion object { const val HOST = "appassets.androidplatform.net" }
}
