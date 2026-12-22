package com.khataauto.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.khataauto.app.ui.*
import com.khataauto.app.data.SupabaseSync
import com.khataauto.app.data.TransactionStore
import com.khataauto.app.data.TxnRecord
import com.khataauto.app.parser.TransactionParser
import com.khataauto.app.updater.AppUpdater
import java.util.Locale
import kotlin.concurrent.thread

private val Navy = Color(0xFF131921)
private val NavyLight = Color(0xFF232F3E)
private val Orange = Color(0xFFFF9900)
private val Teal = Color(0xFF007185)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            val ui = getSharedPreferences("khataauto_ui", MODE_PRIVATE)
            var isDark by remember { mutableStateOf(ui.getBoolean("dark", false)) }
            val scheme = if (isDark) {
                darkColorScheme(
                    background = Color(0xFF0F1111),
                    surface = Color(0xFF1A1F26),
                    surfaceVariant = Color(0xFF232F3E),
                    primary = Color(0xFF4FB3C4),
                    secondary = Color(0xFF10B981),
                    tertiary = Color(0xFF06B6D4)
                )
            } else {
                lightColorScheme(
                    background = Color(0xFFEAEDED),
                    surface = Color(0xFFFFFFFF),
                    surfaceVariant = Color(0xFFF0F2F2),
                    primary = Color(0xFF007185),
                    secondary = Color(0xFF059669),
                    tertiary = Color(0xFF0891B2)
                )
            }
            MaterialTheme(colorScheme = scheme) {
                KhataAutoApp(
                    isDark = isDark,
                    onToggleTheme = { isDark = !isDark; ui.edit().putBoolean("dark", isDark).apply() },
                    onOpenNotifAccess = { startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) },
                    onScanInbox = { scanPastSms(days = 30) },
                    onShareJson = { shareText("khataauto-export.json", TransactionStore.exportJson(this)) },
                    onShareCsv = { shareText("khataauto.csv", TransactionStore.exportCsv(this)) }
                )
            }
        }
    }

    private fun hasSmsPerm(): Boolean =
        ContextCompat.checkSelfPermission(this, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED

    private fun scanPastSms(days: Int): Int {
        if (!hasSmsPerm()) {
            Toast.makeText(this, "Allow SMS access first", Toast.LENGTH_SHORT).show()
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

    private fun shareText(subject: String, payload: String) {
        startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, subject)
            putExtra(Intent.EXTRA_TEXT, payload)
        }, "Share $subject"))
    }

    private fun inr(v: Double): String = "₹${String.format(Locale.US, "%,.0f", v)}"

    private fun modeBadgeColor(mode: String): Color = when (mode) {
        "PhonePe" -> Color(0xFF8B5CF6)
        "Google Pay" -> Color(0xFF3B82F6)
        "Paytm" -> Color(0xFF06B6D4)
        "Credit Card" -> Color(0xFFEF4444)
        "Debit Card" -> Color(0xFFF59E0B)
        "UPI" -> Color(0xFF10B981)
        else -> Color(0xFF60A5FA)
    }

    private fun categoryIcon(cat: String, type: String): String = when {
        type == "cc_payment" -> CARD
        cat == "Food & Dining" -> FOOD
        cat == "Groceries" || cat == "Shopping" -> CART
        cat == "Fuel & Auto" || cat == "Travel & Commute" -> CAR
        cat == "Bills & Recharge" -> ZAP
        cat == "Rent & Housing" -> HOME
        cat == "Loan & EMI" -> BANK
        cat == "Mutual Fund & Stocks" || cat == "Gold & Silver" -> COINS
        type == "income" -> TREND_UP
        else -> WALLET
    }

    @Composable
    private fun KhataAutoApp(
        isDark: Boolean,
        onToggleTheme: () -> Unit,
        onOpenNotifAccess: () -> Unit,
        onScanInbox: () -> Int,
        onShareJson: () -> Unit,
        onShareCsv: () -> Unit
    ) {
        var tab by rememberSaveable { mutableStateOf("Home") }
        var txns by remember { mutableStateOf(TransactionStore.loadAll(this)) }
        var sbCfg by remember { mutableStateOf(SupabaseSync.loadConfig(this)) }
        var showPasteDialog by remember { mutableStateOf(false) }
        var searchQuery by remember { mutableStateOf("") }
        var activeFilter by remember { mutableStateOf("All") }
        var updateInfo by remember { mutableStateOf<AppUpdater.UpdateInfo?>(null) }
        var updateProgress by remember { mutableStateOf<Int?>(null) }
        var deleteTx by remember { mutableStateOf<TxnRecord?>(null) }
        var smsGranted by remember { mutableStateOf(hasSmsPerm()) }
        val appVer = remember { AppUpdater.currentVersionName(this) }

        val permLauncher = rememberLauncherForActivityResult(
            ActivityResultContracts.RequestMultiplePermissions()
        ) {
            smsGranted = hasSmsPerm()
            Toast.makeText(this, if (smsGranted) "SMS access allowed" else "SMS access not allowed", Toast.LENGTH_SHORT).show()
        }

        // Reload when returning to the app, so SMS captured in the background shows up
        val owner = LocalLifecycleOwner.current
        DisposableEffect(owner) {
            val obs = LifecycleEventObserver { _, e ->
                if (e == Lifecycle.Event.ON_RESUME) {
                    txns = TransactionStore.loadAll(this@MainActivity)
                    smsGranted = hasSmsPerm()
                }
            }
            owner.lifecycle.addObserver(obs)
            onDispose { owner.lifecycle.removeObserver(obs) }
        }

        LaunchedEffect(Unit) {
            thread {
                AppUpdater.checkForUpdate(this@MainActivity).onSuccess { info ->
                    if (info.isNewer) runOnUiThread { updateInfo = info }
                }
            }
        }

        val totalIncome = txns.filter { it.type == "income" }.sumOf { it.amount }
        val totalExpense = txns.filter { it.type == "expense" }.sumOf { it.amount }
        val totalLoanEmi = txns.filter { it.category == "Loan & EMI" && it.type == "expense" }.sumOf { it.amount }
        val totalInvested = txns.filter { (it.category == "Mutual Fund & Stocks" || it.category == "Gold & Silver") && it.type == "expense" }.sumOf { it.amount }
        val netSavings = totalIncome - totalExpense

        val savingsPct = if (totalIncome > 0) ((totalIncome - totalExpense) / totalIncome) * 100.0 else if (totalExpense == 0.0) 50.0 else 0.0
        val savingsScore = when { savingsPct >= 35 -> 95; savingsPct >= 25 -> 85; savingsPct >= 15 -> 72; savingsPct >= 0 -> 48; else -> 22 }
        val dtiPct = if (totalIncome > 0) (totalLoanEmi / totalIncome) * 100.0 else 0.0
        val dtiScore = when { totalLoanEmi == 0.0 -> 92; dtiPct <= 25 -> 86; dtiPct <= 40 -> 72; dtiPct <= 55 -> 50; else -> 28 }
        val invScore = when { totalInvested >= 50000 -> 92; totalInvested >= 10000 -> 78; totalInvested > 0 -> 65; else -> 42 }
        val aiScore = (300 + (((savingsScore * 0.40) + (dtiScore * 0.35) + (invScore * 0.25)) / 100.0 * 600)).toInt().coerceIn(300, 900)
        val (gradeLabel, gradeColor) = when {
            aiScore >= 780 -> "Excellent" to Color(0xFF10B981)
            aiScore >= 720 -> "Very good" to Color(0xFF06B6D4)
            aiScore >= 650 -> "Good" to Color(0xFF3B82F6)
            aiScore >= 550 -> "Fair" to Color(0xFFF59E0B)
            else -> "Needs work" to Color(0xFFEF4444)
        }

        val surface = if (isDark) Color(0xFF1A1F26) else Color.White
        val bg = if (isDark) Color(0xFF0F1111) else Color(0xFFEAEDED)
        val borderCol = if (isDark) Color(0xFF2F3742) else Color(0xFFD5D9D9)
        val textMain = if (isDark) Color(0xFFF7F8F8) else Color(0xFF0F1111)
        val textMuted = if (isDark) Color(0xFFA7B0B8) else Color(0xFF565959)
        val link = if (isDark) Color(0xFF4FB3C4) else Teal

        fun scanSms() {
            if (!hasSmsPerm()) {
                permLauncher.launch(arrayOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS))
                return
            }
            Toast.makeText(this, "Scanning SMS...", Toast.LENGTH_SHORT).show()
            thread {
                val res = runCatching { onScanInbox() }
                runOnUiThread {
                    txns = TransactionStore.loadAll(this)
                    Toast.makeText(this, res.fold({ "Added $it new entries" }, { "Scan failed: ${it.message}" }), Toast.LENGTH_SHORT).show()
                }
            }
        }
        fun checkUpdate() {
            thread {
                val res = AppUpdater.checkForUpdate(this)
                runOnUiThread {
                    res.onSuccess { info ->
                        updateInfo = if (info.isNewer) info else null
                        Toast.makeText(this, if (info.isNewer) "Update v${info.versionName} is ready" else "You have the latest version $appVer", Toast.LENGTH_SHORT).show()
                    }.onFailure { Toast.makeText(this, "Check failed: ${it.message}", Toast.LENGTH_SHORT).show() }
                }
            }
        }

        Scaffold(
            containerColor = bg,
            topBar = {
                Column(Modifier.fillMaxWidth().background(Navy)) {
                    Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 6.dp, top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.Bottom) {
                                Text("Khata", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold)
                                Text("Auto", color = Orange, fontSize = 22.sp, fontWeight = FontWeight.Bold)
                            }
                            Text("v$appVer  |  Smart money tracker", color = Color(0xFFCCCCCC), fontSize = 11.sp)
                        }
                        IconButton(onClick = onToggleTheme) { Icon(icon(if (isDark) SUN else MOON), "Change theme", tint = Color.White) }
                        IconButton(onClick = { checkUpdate() }) { Icon(icon(REFRESH), "Check for update", tint = Color.White) }
                    }
                    Row(
                        Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp).height(46.dp)
                            .clip(RoundedCornerShape(50)).background(Color.White),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        BasicTextField(
                            value = searchQuery,
                            onValueChange = { searchQuery = it; if (it.isNotEmpty()) tab = "Ledger" },
                            singleLine = true,
                            textStyle = TextStyle(color = Color(0xFF0F1111), fontSize = 14.sp),
                            modifier = Modifier.weight(1f).padding(horizontal = 18.dp),
                            decorationBox = { inner ->
                                if (searchQuery.isEmpty()) Text("Search merchant, bank or mode", color = Color(0xFF767676), fontSize = 14.sp)
                                inner()
                            }
                        )
                        Box(
                            Modifier.width(54.dp).fillMaxHeight().background(Color(0xFFFEBD69)).clickable { tab = "Ledger" },
                            contentAlignment = Alignment.Center
                        ) { Icon(icon(if (searchQuery.isEmpty()) SEARCH else CLOSE), "Search", tint = Navy, modifier = Modifier.clickable { searchQuery = ""; tab = "Ledger" }) }
                    }
                    Row(Modifier.fillMaxWidth().background(NavyLight).padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(icon(WALLET), null, tint = Color.White, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Net balance  ${inr(netSavings)}", color = Color.White, fontSize = 13.sp, modifier = Modifier.weight(1f))
                        Text("${txns.size} entries", color = Color(0xFFCCCCCC), fontSize = 12.sp)
                    }
                }
            },
            bottomBar = {
                Column(Modifier.fillMaxWidth().background(surface)) {
                    HorizontalDivider(color = borderCol)
                    Row(Modifier.fillMaxWidth()) {
                        listOf("Home" to HOME, "Ledger" to BOOK, "Auto" to ZAP, "Cloud" to CLOUD).forEach { (name, ic) ->
                            val sel = tab == name
                            val c = if (sel) link else textMuted
                            Column(Modifier.weight(1f).clickable { tab = name }.padding(bottom = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                Box(Modifier.width(40.dp).height(3.dp).clip(RoundedCornerShape(50)).background(if (sel) link else Color.Transparent))
                                Spacer(Modifier.height(7.dp))
                                Icon(icon(ic), name, tint = c)
                                Text(name, color = c, fontSize = 11.sp, fontWeight = if (sel) FontWeight.Bold else FontWeight.Normal)
                            }
                        }
                    }
                }
            }
        ) { innerPadding ->
            Column(Modifier.fillMaxSize().padding(innerPadding)) {
                updateInfo?.let { info ->
                    Row(Modifier.fillMaxWidth().background(surface).padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Update v${info.versionName} available", color = textMain, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                            Text(if (updateProgress != null) "Downloading $updateProgress%" else "Install it inside the app", color = textMuted, fontSize = 12.sp)
                        }
                        YellowButton(if (updateProgress != null) "$updateProgress%" else "Update", DOWNLOAD, enabled = updateProgress == null) {
                            updateProgress = 0
                            thread {
                                val dl = AppUpdater.downloadApk(this@MainActivity, info.apkUrl) { pct -> runOnUiThread { updateProgress = pct } }
                                runOnUiThread {
                                    updateProgress = null
                                    dl.onSuccess { file ->
                                        if (!AppUpdater.installApk(this@MainActivity, file)) {
                                            Toast.makeText(this@MainActivity, "Allow 'Install unknown apps', then tap again", Toast.LENGTH_LONG).show()
                                        }
                                    }.onFailure { Toast.makeText(this@MainActivity, "Error: ${it.message}", Toast.LENGTH_LONG).show() }
                                }
                            }
                        }
                    }
                }

                when (tab) {
                    "Home" -> Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(Modifier.fillMaxWidth().background(surface).horizontalScroll(rememberScrollState()).padding(horizontal = 8.dp, vertical = 10.dp)) {
                            Shortcut(SCAN, "Scan SMS", textMain) { scanSms() }
                            Shortcut(PASTE, "Paste SMS", textMain) { showPasteDialog = true }
                            Shortcut(BELL, "Alerts", textMain) { onOpenNotifAccess() }
                            Shortcut(SHARE, "Export CSV", textMain) { onShareCsv() }
                            Shortcut(CLOUD, "Sync", textMain) { tab = "Cloud" }
                        }

                        // Hero scorecard banner
                        Column(
                            Modifier.fillMaxWidth().background(Brush.verticalGradient(if (isDark) listOf(Color(0xFF17414A), bg) else listOf(Color(0xFFA8DDE4), bg))).padding(12.dp)
                        ) {
                            Card(surface, borderCol) {
                                Text("Your money score", color = textMain, fontWeight = FontWeight.Bold, fontSize = 17.sp)
                                Text("Estimate only, not an official CIBIL score", color = textMuted, fontSize = 12.sp)
                                Spacer(Modifier.height(8.dp))
                                Row(verticalAlignment = Alignment.Bottom) {
                                    Text(if (txns.isEmpty()) "--" else "$aiScore", color = textMain, fontSize = 40.sp, fontWeight = FontWeight.Bold)
                                    Text("  / 900", color = textMuted, fontSize = 14.sp, modifier = Modifier.weight(1f).padding(bottom = 7.dp))
                                    Text(if (txns.isEmpty()) "Add entries" else gradeLabel, color = if (txns.isEmpty()) textMuted else gradeColor, fontWeight = FontWeight.Bold, fontSize = 14.sp, modifier = Modifier.padding(bottom = 7.dp))
                                }
                                Bar(if (txns.isEmpty()) 0f else (aiScore - 300) / 600f, Orange, borderCol)
                            }
                        }

                        Column(Modifier.padding(horizontal = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                KpiTile("Income", inr(totalIncome), TREND_UP, Color(0xFF007600), surface, borderCol, textMain, Modifier.weight(1f))
                                KpiTile("Expense", inr(totalExpense), TREND_DOWN, Color(0xFFB12704), surface, borderCol, textMain, Modifier.weight(1f))
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                KpiTile("Loan / EMI", inr(totalLoanEmi), BANK, Color(0xFFC45500), surface, borderCol, textMain, Modifier.weight(1f))
                                KpiTile("MF / Gold", inr(totalInvested), COINS, Teal, surface, borderCol, textMain, Modifier.weight(1f))
                            }

                            val modeTotals = txns.filter { it.type == "expense" }.groupBy { it.mode }.mapValues { e -> e.value.sumOf { it.amount } }.entries.sortedByDescending { it.value }
                            if (modeTotals.isNotEmpty()) Card(surface, borderCol) {
                                Text("Spending by payment mode", color = textMain, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                                val maxMode = modeTotals.first().value.coerceAtLeast(1.0)
                                modeTotals.take(5).forEach { (mode, amt) ->
                                    Spacer(Modifier.height(10.dp))
                                    Row {
                                        Text(mode, color = textMain, fontSize = 13.sp, modifier = Modifier.weight(1f))
                                        Text(inr(amt), color = textMain, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                                    }
                                    Spacer(Modifier.height(4.dp))
                                    Bar((amt / maxMode).toFloat(), modeBadgeColor(mode), borderCol)
                                }
                            }

                            Card(surface, borderCol) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text("Recent transactions", color = textMain, fontWeight = FontWeight.Bold, fontSize = 16.sp, modifier = Modifier.weight(1f))
                                    if (txns.isNotEmpty()) Text("See all", color = link, fontSize = 13.sp, modifier = Modifier.clickable { tab = "Ledger" }.padding(4.dp))
                                }
                                if (txns.isEmpty()) {
                                    Spacer(Modifier.height(8.dp))
                                    Text("No entries yet. Scan your SMS to get started.", color = textMuted, fontSize = 13.sp)
                                    Spacer(Modifier.height(10.dp))
                                    YellowButton("Scan SMS", SCAN, Modifier.fillMaxWidth()) { scanSms() }
                                }
                                txns.take(5).forEachIndexed { i, tx ->
                                    if (i > 0) HorizontalDivider(color = borderCol)
                                    TxnRow(tx, textMain, textMuted) { deleteTx = tx }
                                }
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                    }

                    "Ledger" -> {
                        Row(Modifier.fillMaxWidth().background(surface).horizontalScroll(rememberScrollState()).padding(horizontal = 10.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf("All", "Income", "Expense", "PhonePe", "GPay", "Card", "Loan/EMI", "MF/Gold").forEach { label ->
                                FilterChip(
                                    selected = activeFilter == label, onClick = { activeFilter = label },
                                    label = { Text(label, fontSize = 12.sp) }, shape = RoundedCornerShape(50),
                                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Color(0xFFFFD814), selectedLabelColor = Color(0xFF0F1111))
                                )
                            }
                        }
                        val filtered = txns.filter { tx ->
                            val okFilter = when (activeFilter) {
                                "Income" -> tx.type == "income"
                                "Expense" -> tx.type == "expense"
                                "PhonePe" -> tx.mode == "PhonePe"
                                "GPay" -> tx.mode == "Google Pay"
                                "Card" -> tx.mode.contains("Card", true)
                                "Loan/EMI" -> tx.category == "Loan & EMI"
                                "MF/Gold" -> tx.category == "Mutual Fund & Stocks" || tx.category == "Gold & Silver"
                                else -> true
                            }
                            val q = searchQuery.trim()
                            okFilter && (q.isEmpty() || "${tx.merchant} ${tx.bank} ${tx.mode} ${tx.category} ${tx.ref}".contains(q, true))
                        }
                        Text("${filtered.size} results", color = textMuted, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp))
                        LazyColumn(Modifier.fillMaxSize().background(surface)) {
                            if (filtered.isEmpty()) item { Text("No matching transactions.", color = textMuted, modifier = Modifier.padding(24.dp)) }
                            items(filtered, key = { it.id }) { tx ->
                                Column(Modifier.padding(horizontal = 14.dp)) {
                                    TxnRow(tx, textMain, textMuted) { deleteTx = tx }
                                    HorizontalDivider(color = borderCol)
                                }
                            }
                        }
                    }

                    "Auto" -> Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ActionCard(SMS, "SMS auto reader", if (smsGranted) "On: reading bank, card and EMI SMS" else "Permission needed to capture SMS", if (smsGranted) "Allowed" else "Allow", surface, borderCol, textMain, textMuted) {
                            permLauncher.launch(arrayOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS))
                        }
                        ActionCard(BELL, "Payment app alerts", "Captures PhonePe, GPay, Paytm, Groww and bank alerts", "Open", surface, borderCol, textMain, textMuted, onOpenNotifAccess)
                        ActionCard(SCAN, "Scan past 30 days", "Import bank, card, UPI, EMI and investment SMS", "Scan", surface, borderCol, textMain, textMuted) { scanSms() }
                        ActionCard(PASTE, "Paste one SMS", "Add an entry from any bank or card message", "Paste", surface, borderCol, textMain, textMuted) { showPasteDialog = true }
                        ActionCard(SHARE, "Export CSV", "Share your ledger as a spreadsheet file", "CSV", surface, borderCol, textMain, textMuted, onShareCsv)
                        ActionCard(SHARE, "Export JSON", "Backup, or import into the web app", "JSON", surface, borderCol, textMain, textMuted, onShareJson)
                        ActionCard(DOWNLOAD, "App update (v$appVer)", "Checks GitHub and installs the new version", "Check", surface, borderCol, textMain, textMuted) { checkUpdate() }
                    }

                    "Cloud" -> {
                        var urlInput by remember { mutableStateOf(sbCfg.url) }
                        var keyInput by remember { mutableStateOf(sbCfg.publishableKey) }
                        var emailInput by remember { mutableStateOf(sbCfg.email) }
                        var passInput by remember { mutableStateOf("") }
                        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(12.dp)) {
                            Card(surface, borderCol) {
                                Text("Cloud sync", color = textMain, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                                Text(if (sbCfg.isSignedIn) "Signed in as ${sbCfg.email}" else "Sign in once to sync new entries with the web app", color = textMuted, fontSize = 13.sp)
                                Spacer(Modifier.height(8.dp))
                                if (!sbCfg.isSignedIn) {
                                    val pill = RoundedCornerShape(50)
                                    OutlinedTextField(urlInput, { urlInput = it }, label = { Text("Project URL") }, singleLine = true, shape = pill, modifier = Modifier.fillMaxWidth())
                                    OutlinedTextField(keyInput, { keyInput = it }, label = { Text("Publishable key") }, singleLine = true, shape = pill, modifier = Modifier.fillMaxWidth())
                                    OutlinedTextField(emailInput, { emailInput = it }, label = { Text("Email") }, singleLine = true, shape = pill, modifier = Modifier.fillMaxWidth(),
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email))
                                    OutlinedTextField(passInput, { passInput = it }, label = { Text("Password") }, singleLine = true, shape = pill, modifier = Modifier.fillMaxWidth(),
                                        visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password))
                                    Spacer(Modifier.height(12.dp))
                                    YellowButton("Sign in", CLOUD, Modifier.fillMaxWidth()) {
                                        try {
                                            SupabaseSync.saveConfig(this@MainActivity, urlInput, keyInput)
                                            thread {
                                                val res = SupabaseSync.signIn(this@MainActivity, emailInput, passInput)
                                                runOnUiThread {
                                                    sbCfg = SupabaseSync.loadConfig(this@MainActivity)
                                                    Toast.makeText(this@MainActivity, res.fold({ "Signed in: $it" }, { "Login error: ${it.message}" }), Toast.LENGTH_LONG).show()
                                                }
                                            }
                                        } catch (e: Exception) {
                                            Toast.makeText(this@MainActivity, e.message ?: "Invalid settings", Toast.LENGTH_SHORT).show()
                                        }
                                    }
                                } else {
                                    YellowButton("Sync now", REFRESH, Modifier.fillMaxWidth()) {
                                        thread {
                                            val res = SupabaseSync.pushTransactions(this@MainActivity)
                                            runOnUiThread {
                                                Toast.makeText(this@MainActivity, res.fold({ "Synced $it entries" }, { "Sync error: ${it.message}" }), Toast.LENGTH_SHORT).show()
                                            }
                                        }
                                    }
                                    OutlinedButton(onClick = {
                                        SupabaseSync.signOut(this@MainActivity)
                                        sbCfg = SupabaseSync.loadConfig(this@MainActivity)
                                    }, modifier = Modifier.fillMaxWidth()) { Text("Sign out", color = textMain) }
                                }
                            }
                        }
                    }
                }
            }
        }

        deleteTx?.let { tx ->
            AlertDialog(
                onDismissRequest = { deleteTx = null },
                title = { Text("Delete this entry?") },
                text = { Text("${tx.merchant}  ${inr(tx.amount)}  on ${tx.date}") },
                confirmButton = {
                    TextButton(onClick = {
                        TransactionStore.deleteById(this, tx.id)
                        txns = TransactionStore.loadAll(this)
                        deleteTx = null
                    }) { Text("Delete") }
                },
                dismissButton = { TextButton(onClick = { deleteTx = null }) { Text("Cancel") } }
            )
        }

        if (showPasteDialog) {
            var smsText by remember { mutableStateOf("") }
            AlertDialog(
                onDismissRequest = { showPasteDialog = false },
                title = { Text("Paste SMS or backup") },
                text = { OutlinedTextField(smsText, { smsText = it }, label = { Text("Bank SMS, or JSON backup text") }, modifier = Modifier.fillMaxWidth().height(120.dp)) },
                confirmButton = {
                    Button(shape = RoundedCornerShape(50), colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFFFD814), contentColor = Color(0xFF0F1111)), onClick = {
                        if (smsText.trim().startsWith("[")) {
                            val n = runCatching {
                                val arr = org.json.JSONArray(smsText.trim())
                                TransactionStore.addBatch(this, List(arr.length()) { TxnRecord.fromJson(arr.getJSONObject(it)) })
                            }.getOrNull()
                            txns = TransactionStore.loadAll(this)
                            Toast.makeText(this, if (n != null) "Restored $n entries" else "Backup text is not valid", Toast.LENGTH_SHORT).show()
                            if (n != null) showPasteDialog = false
                            return@Button
                        }
                        val parsed = TransactionParser.parse(smsText, source = "sms")
                        if (parsed != null) {
                            TransactionStore.addIfUnique(this@MainActivity, parsed)
                            txns = TransactionStore.loadAll(this@MainActivity)
                            Toast.makeText(this@MainActivity, "Recorded: ${parsed.merchant} ${inr(parsed.amount)}", Toast.LENGTH_SHORT).show()
                            showPasteDialog = false
                        } else {
                            Toast.makeText(this@MainActivity, "No valid transaction found", Toast.LENGTH_SHORT).show()
                        }
                    }) { Text("Save entry") }
                },
                dismissButton = { TextButton(onClick = { showPasteDialog = false }) { Text("Cancel") } }
            )
        }
    }

    @Composable
    private fun Card(bg: Color, line: Color, content: @Composable ColumnScope.() -> Unit) {
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(bg).border(1.dp, line, RoundedCornerShape(10.dp)).padding(14.dp), content = content)
    }

    @Composable
    private fun Bar(value: Float, color: Color, track: Color) {
        Box(Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(50)).background(track)) {
            Box(Modifier.fillMaxWidth(value.coerceIn(0f, 1f)).fillMaxHeight().clip(RoundedCornerShape(50)).background(color))
        }
    }

    @Composable
    private fun YellowButton(text: String, ic: String, modifier: Modifier = Modifier, enabled: Boolean = true, onClick: () -> Unit) {
        Button(
            onClick = onClick, enabled = enabled, modifier = modifier, shape = RoundedCornerShape(50),
            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFFFD814), contentColor = Color(0xFF0F1111))
        ) {
            Icon(icon(ic), null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text(text, fontSize = 14.sp)
        }
    }

    @Composable
    private fun Shortcut(ic: String, label: String, color: Color, onClick: () -> Unit) {
        Column(Modifier.width(76.dp).clickable(onClick = onClick).padding(vertical = 4.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Icon(icon(ic), null, tint = color, modifier = Modifier.size(28.dp))
            Spacer(Modifier.height(5.dp))
            Text(label, color = color, fontSize = 11.sp, maxLines = 1)
        }
    }

    @Composable
    private fun KpiTile(label: String, value: String, ic: String, accent: Color, bg: Color, line: Color, textMain: Color, modifier: Modifier) {
        Column(modifier.clip(RoundedCornerShape(10.dp)).background(bg).border(1.dp, line, RoundedCornerShape(10.dp)).padding(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(label, color = textMain, fontSize = 13.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Icon(icon(ic), null, tint = accent, modifier = Modifier.size(20.dp))
            }
            Spacer(Modifier.height(8.dp))
            Text(value, color = accent, fontSize = 20.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }

    @Composable
    private fun ActionCard(ic: String, title: String, sub: String, btnText: String, bg: Color, line: Color, textMain: Color, textMuted: Color, onClick: () -> Unit) {
        Card(bg, line) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Icon(icon(ic), null, tint = textMain, modifier = Modifier.size(28.dp))
                Column(Modifier.weight(1f)) {
                    Text(title, color = textMain, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    Text(sub, color = textMuted, fontSize = 12.sp)
                }
                OutlinedButton(onClick = onClick, shape = RoundedCornerShape(50), contentPadding = PaddingValues(horizontal = 14.dp)) {
                    Text(btnText, color = textMain, fontSize = 12.sp)
                }
            }
        }
    }

    @Composable
    private fun TxnRow(tx: TxnRecord, textMain: Color, textMuted: Color, onDelete: () -> Unit) {
        val amtColor = when (tx.type) { "income" -> Color(0xFF007600); "cc_payment" -> Teal; else -> Color(0xFFB12704) }
        val sign = when (tx.type) { "income" -> "+"; "cc_payment" -> ""; else -> "-" }
        Row(Modifier.fillMaxWidth().padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Icon(icon(categoryIcon(tx.category, tx.type)), null, tint = modeBadgeColor(tx.mode), modifier = Modifier.size(26.dp))
            Column(Modifier.weight(1f)) {
                Text(tx.merchant, color = textMain, fontSize = 14.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text("${tx.date}  |  ${tx.mode}", color = textMuted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(tx.category, color = textMuted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Text("$sign${inr(tx.amount)}", color = amtColor, fontSize = 15.sp, fontWeight = FontWeight.Bold)
            Icon(icon(TRASH), "Delete", tint = textMuted, modifier = Modifier.size(34.dp).clickable(onClick = onDelete).padding(8.dp))
        }
    }
}
