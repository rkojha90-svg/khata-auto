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
import com.khataauto.app.data.SupabaseSync
import com.khataauto.app.data.TransactionStore
import com.khataauto.app.data.TxnRecord
import com.khataauto.app.parser.TransactionParser
import com.khataauto.app.updater.AppUpdater
import java.util.Locale
import kotlin.concurrent.thread

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            var isDark by remember { mutableStateOf(true) }
            val scheme = if (isDark) {
                darkColorScheme(
                    background = Color(0xFF0A0D14),
                    surface = Color(0xFF151B27),
                    surfaceVariant = Color(0xFF1E2636),
                    primary = Color(0xFF3B82F6),
                    secondary = Color(0xFF10B981),
                    tertiary = Color(0xFF06B6D4)
                )
            } else {
                lightColorScheme(
                    background = Color(0xFFF3F6FB),
                    surface = Color(0xFFFFFFFF),
                    surfaceVariant = Color(0xFFE7EEF9),
                    primary = Color(0xFF2563EB),
                    secondary = Color(0xFF059669),
                    tertiary = Color(0xFF0891B2)
                )
            }
            MaterialTheme(colorScheme = scheme) {
                KhataAutoApp(
                    isDark = isDark,
                    onToggleTheme = { isDark = !isDark },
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
            Toast.makeText(this, "Grant SMS permission first in Auto tab", Toast.LENGTH_SHORT).show()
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

    private fun categoryEmoji(cat: String, type: String): String = when {
        type == "cc_payment" -> "💳"
        cat == "Food & Dining" -> "🍔"
        cat == "Groceries" -> "🛒"
        cat == "Shopping" -> "🛍"
        cat == "Fuel & Auto" -> "⛽"
        cat == "Travel & Commute" -> "🚕"
        cat == "Bills & Recharge" -> "⚡"
        cat == "Rent & Housing" -> "🏠"
        cat == "Entertainment" -> "🎬"
        cat == "Medical & Health" -> "💊"
        cat == "Loan & EMI" -> "🏦"
        cat == "Mutual Fund & Stocks" -> "📈"
        cat == "Gold & Silver" -> "🪙"
        cat == "Salary" -> "💰"
        cat == "Refund / Cashback" -> "↩"
        else -> if (type == "income") "↗" else "💸"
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
        var tab by remember { mutableStateOf("Home") }
        var txns by remember { mutableStateOf(TransactionStore.loadAll(this)) }
        var sbCfg by remember { mutableStateOf(SupabaseSync.loadConfig(this)) }
        var showPasteDialog by remember { mutableStateOf(false) }
        var searchQuery by remember { mutableStateOf("") }
        var activeFilter by remember { mutableStateOf("All") }
        var updateInfo by remember { mutableStateOf<AppUpdater.UpdateInfo?>(null) }
        var updateProgress by remember { mutableStateOf<Int?>(null) }
        val appVer = remember { AppUpdater.currentVersionName(this) }

        val permLauncher = rememberLauncherForActivityResult(
            ActivityResultContracts.RequestMultiplePermissions()
        ) {
            Toast.makeText(this, "Permissions updated!", Toast.LENGTH_SHORT).show()
        }

        LaunchedEffect(Unit) {
            thread {
                AppUpdater.checkForUpdate(this@MainActivity).onSuccess { info ->
                    if (info.isNewer) runOnUiThread { updateInfo = info }
                }
            }
        }

        val bg = if (isDark) Color(0xFF0A0D14) else Color(0xFFF3F6FB)
        val surface = if (isDark) Color(0xFF151B27) else Color.White
        val soft = if (isDark) Color(0xFF10151F) else Color(0xFFEAF0FA)
        val borderCol = if (isDark) Color(0x2894A3B8) else Color(0x1E0F172A)
        val textMain = if (isDark) Color(0xFFF8FAFC) else Color(0xFF0F172A)
        val textMuted = if (isDark) Color(0xFF94A3B8) else Color(0xFF475569)

        val totalIncome = txns.filter { it.type == "income" }.sumOf { it.amount }
        val totalExpense = txns.filter { it.type == "expense" }.sumOf { it.amount }
        val totalLoanEmi = txns.filter { it.category == "Loan & EMI" && it.type == "expense" }.sumOf { it.amount }
        val totalInvested = txns.filter { it.category == "Mutual Fund & Stocks" || it.category == "Gold & Silver" }.sumOf { it.amount }
        val netSavings = totalIncome - totalExpense

        val savingsPct = if (totalIncome > 0) ((totalIncome - totalExpense) / totalIncome) * 100.0 else if (totalExpense == 0.0) 50.0 else 0.0
        val savingsScore = when { savingsPct >= 35 -> 95; savingsPct >= 25 -> 85; savingsPct >= 15 -> 72; savingsPct >= 0 -> 48; else -> 22 }
        val dtiPct = if (totalIncome > 0) (totalLoanEmi / totalIncome) * 100.0 else 0.0
        val dtiScore = when { totalLoanEmi == 0.0 -> 92; dtiPct <= 25 -> 86; dtiPct <= 40 -> 72; dtiPct <= 55 -> 50; else -> 28 }
        val invScore = when { totalInvested >= 50000 -> 92; totalInvested >= 10000 -> 78; totalInvested > 0 -> 65; else -> 42 }
        val aiScore = (300 + (((savingsScore * 0.40) + (dtiScore * 0.35) + (invScore * 0.25)) / 100.0 * 600)).toInt().coerceIn(300, 900)
        val (gradeLabel, gradeColor) = when {
            aiScore >= 780 -> "EXCELLENT" to Color(0xFF10B981)
            aiScore >= 720 -> "VERY GOOD" to Color(0xFF06B6D4)
            aiScore >= 650 -> "GOOD" to Color(0xFF3B82F6)
            aiScore >= 550 -> "FAIR" to Color(0xFFF59E0B)
            else -> "NEEDS WORK" to Color(0xFFEF4444)
        }

        Scaffold(
            containerColor = bg,
            topBar = {
                Row(
                    modifier = Modifier.fillMaxWidth().background(soft).border(0.5.dp, borderCol).padding(horizontal = 16.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Box(
                            modifier = Modifier.size(38.dp).clip(RoundedCornerShape(11.dp))
                                .background(Brush.linearGradient(listOf(Color(0xFF0EA5E9), Color(0xFF2563EB), Color(0xFF10B981)))),
                            contentAlignment = Alignment.Center
                        ) {
                            Text("₹", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Light)
                        }
                        Column {
                            Text("KhataAuto", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = textMain)
                            Text("v$appVer • Smart Wealth Hub", fontSize = 11.sp, color = textMuted)
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        IconChip(if (isDark) "☀" else "🌙", surface, borderCol, textMain) { onToggleTheme() }
                        IconChip("⟳", surface, borderCol, textMain) {
                            thread {
                                val res = AppUpdater.checkForUpdate(this@MainActivity)
                                runOnUiThread {
                                    res.onSuccess { info ->
                                        updateInfo = if (info.isNewer) info else null
                                        Toast.makeText(this@MainActivity, if (info.isNewer) "Update v${info.versionName} ready!" else "Latest v$appVer installed", Toast.LENGTH_SHORT).show()
                                    }.onFailure { Toast.makeText(this@MainActivity, "Check failed: ${it.message}", Toast.LENGTH_SHORT).show() }
                                }
                            }
                        }
                    }
                }
            },
            bottomBar = {
                NavigationBar(containerColor = soft, tonalElevation = 0.dp) {
                    listOf("Home" to "📊", "Hisab" to "📒", "Auto" to "⚡", "Cloud" to "☁").forEach { (name, ico) ->
                        NavigationBarItem(
                            selected = tab == name,
                            onClick = { tab = name },
                            icon = { Text(ico, fontSize = 18.sp) },
                            label = { Text(name, fontSize = 11.sp, fontWeight = if (tab == name) FontWeight.Bold else FontWeight.Medium) },
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = Color(0xFF3B82F6),
                                selectedTextColor = Color(0xFF3B82F6),
                                unselectedTextColor = textMuted,
                                indicatorColor = Color(0xFF3B82F6).copy(alpha = 0.16f)
                            )
                        )
                    }
                }
            }
        ) { innerPadding ->
            Column(modifier = Modifier.fillMaxSize().padding(innerPadding).padding(horizontal = 14.dp, vertical = 12.dp)) {
                // Global In-App Update Banner
                updateInfo?.let { info ->
                    Row(
                        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp))
                            .background(Color(0xFF10B981).copy(alpha = 0.18f))
                            .border(1.dp, Color(0xFF10B981).copy(alpha = 0.45f), RoundedCornerShape(14.dp))
                            .padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("🚀 Update v${info.versionName} Available", color = textMain, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text(if (updateProgress != null) "Downloading ${updateProgress}%..." else "Tap Update to install inside app", color = textMuted, fontSize = 11.sp)
                        }
                        Button(
                            enabled = updateProgress == null,
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF10B981)),
                            onClick = {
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
                            },
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                        ) { Text(if (updateProgress != null) "${updateProgress}%" else "Update", fontSize = 12.sp) }
                    }
                    Spacer(Modifier.height(10.dp))
                }

                when (tab) {
                    "Home" -> {
                        Column(modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            // Hero AI Financial Scorecard (CIBIL-style)
                            Column(
                                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp))
                                    .background(Brush.linearGradient(if (isDark) listOf(Color(0xFF162033), Color(0xFF10192A)) else listOf(Color.White, Color(0xFFEFF6FF))))
                                    .border(1.dp, borderCol, RoundedCornerShape(18.dp))
                                    .padding(16.dp)
                            ) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("AI Financial Scorecard", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = textMain)
                                        Text("CIBIL-style estimate (Not official CIBIL)", fontSize = 11.sp, color = textMuted)
                                    }
                                    Box(
                                        modifier = Modifier.clip(RoundedCornerShape(99.dp)).background(gradeColor.copy(alpha = 0.16f)).padding(horizontal = 10.dp, vertical = 4.dp)
                                    ) {
                                        Text(gradeLabel, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold, color = gradeColor)
                                    }
                                }
                                Spacer(Modifier.height(10.dp))
                                Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text("$aiScore", fontSize = 36.sp, fontWeight = FontWeight.ExtraBold, color = textMain)
                                    Text("/ 900", fontSize = 14.sp, color = textMuted, modifier = Modifier.padding(bottom = 6.dp))
                                    Spacer(Modifier.weight(1f))
                                    Text("Net: ${inr(netSavings)}", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = if (netSavings >= 0) Color(0xFF10B981) else Color(0xFFEF4444), modifier = Modifier.padding(bottom = 6.dp))
                                }
                                Spacer(Modifier.height(8.dp))
                                LinearProgressIndicator(
                                    progress = { ((aiScore - 300) / 600f).coerceIn(0.05f, 1f) },
                                    modifier = Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(99.dp)),
                                    color = gradeColor,
                                    trackColor = borderCol
                                )
                            }

                            // 2x2 Glossy Digital KPI Grid
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                KpiTile("INCOME", inr(totalIncome), "↗", Color(0xFF10B981), surface, borderCol, textMuted, Modifier.weight(1f))
                                KpiTile("EXPENSE", inr(totalExpense), "↘", Color(0xFFEF4444), surface, borderCol, textMuted, Modifier.weight(1f))
                            }
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                KpiTile("LOAN / EMI", inr(totalLoanEmi), "🏦", Color(0xFFF59E0B), surface, borderCol, textMuted, Modifier.weight(1f))
                                KpiTile("MF / GOLD", inr(totalInvested), "📈", Color(0xFF06B6D4), surface, borderCol, textMuted, Modifier.weight(1f))
                            }

                            // Quick Actions Strip
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = {
                                        val added = onScanInbox()
                                        txns = TransactionStore.loadAll(this@MainActivity)
                                        Toast.makeText(this@MainActivity, "Scanned 30d SMS: +$added new", Toast.LENGTH_SHORT).show()
                                    },
                                    modifier = Modifier.weight(1f),
                                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB))
                                ) { Text("⚡ Scan SMS", fontSize = 12.sp) }
                                OutlinedButton(onClick = { showPasteDialog = true }, modifier = Modifier.weight(1f)) {
                                    Text("+ Paste SMS", fontSize = 12.sp)
                                }
                            }

                            // Mode Breakdown Card
                            val modeTotals = txns.filter { it.type == "expense" }.groupBy { it.mode }.mapValues { e -> e.value.sumOf { it.amount } }.entries.sortedByDescending { it.value }
                            if (modeTotals.isNotEmpty()) {
                                Column(
                                    modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(surface).border(1.dp, borderCol, RoundedCornerShape(16.dp)).padding(14.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text("Payment Mode Breakdown", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = textMain)
                                    val maxMode = modeTotals.first().value.coerceAtLeast(1.0)
                                    modeTotals.take(5).forEach { (mode, amt) ->
                                        val c = modeBadgeColor(mode)
                                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                                Text(mode, fontSize = 12.sp, color = textMain, fontWeight = FontWeight.Medium)
                                                Text(inr(amt), fontSize = 12.sp, color = c, fontWeight = FontWeight.Bold)
                                            }
                                            LinearProgressIndicator(
                                                progress = { (amt / maxMode).toFloat().coerceIn(0.05f, 1f) },
                                                modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(99.dp)),
                                                color = c,
                                                trackColor = borderCol
                                            )
                                        }
                                    }
                                }
                            }

                            // Recent 5 Entries
                            if (txns.isNotEmpty()) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text("Recent Transactions", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = textMain)
                                    Text("View All →", fontSize = 12.sp, color = Color(0xFF3B82F6), fontWeight = FontWeight.SemiBold, modifier = Modifier.clickable { tab = "Hisab" })
                                }
                                txns.take(5).forEach { tx -> TxnRow(tx, surface, borderCol, textMain, textMuted) { TransactionStore.deleteById(this@MainActivity, tx.id); txns = TransactionStore.loadAll(this@MainActivity) } }
                            }
                            Spacer(Modifier.height(12.dp))
                        }
                    }

                    "Hisab" -> {
                        OutlinedTextField(
                            value = searchQuery,
                            onValueChange = { searchQuery = it },
                            placeholder = { Text("Search merchant, bank, mode...", fontSize = 13.sp) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp)
                        )
                        Spacer(Modifier.height(8.dp))
                        Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf("All", "Income", "Expense", "PhonePe", "GPay", "Card", "Loan/EMI", "MF/Gold").forEach { label ->
                                FilterChip(selected = activeFilter == label, onClick = { activeFilter = label }, label = { Text(label, fontSize = 11.sp) })
                            }
                        }
                        val filtered = remember(txns, activeFilter, searchQuery) {
                            txns.filter { tx ->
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
                                val q = searchQuery.trim().lowercase(Locale.US)
                                val okSearch = q.isEmpty() || "${tx.merchant} ${tx.bank} ${tx.mode} ${tx.category} ${tx.ref}".lowercase(Locale.US).contains(q)
                                okFilter && okSearch
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        Text("Showing ${filtered.size} entries", fontSize = 12.sp, color = textMuted)
                        Spacer(Modifier.height(8.dp))
                        if (filtered.isEmpty()) {
                            Box(modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(surface).border(1.dp, borderCol, RoundedCornerShape(14.dp)).padding(26.dp), contentAlignment = Alignment.Center) {
                                Text("No matching transactions yet.", color = textMuted, fontSize = 13.sp)
                            }
                        } else {
                            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                items(filtered, key = { it.id }) { tx ->
                                    TxnRow(tx, surface, borderCol, textMain, textMuted) {
                                        TransactionStore.deleteById(this@MainActivity, tx.id)
                                        txns = TransactionStore.loadAll(this@MainActivity)
                                    }
                                }
                            }
                        }
                    }

                    "Auto" -> {
                        Column(modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            ActionCard("📩", "SMS Auto-Reader", if (hasSmsPerm()) "Active — reading bank/card/EMI SMS" else "Permission needed for auto SMS capture", if (hasSmsPerm()) "GRANTED" else "ALLOW", Color(0xFF10B981), surface, borderCol, textMain, textMuted) {
                                permLauncher.launch(arrayOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS))
                            }
                            ActionCard("🔔", "PhonePe / GPay Notifications", "Auto-captures PhonePe, GPay, Paytm, Groww, Zerodha, Bajaj alerts", "OPEN", Color(0xFF3B82F6), surface, borderCol, textMain, textMuted, onOpenNotifAccess)
                            ActionCard("⚡", "Scan Past 30 Days SMS", "Import existing bank, card, UPI, EMI & investment alerts", "SCAN", Color(0xFF06B6D4), surface, borderCol, textMain, textMuted) {
                                val added = onScanInbox()
                                txns = TransactionStore.loadAll(this@MainActivity)
                                Toast.makeText(this@MainActivity, "Added $added new entries!", Toast.LENGTH_SHORT).show()
                            }
                            ActionCard("📋", "Paste Single SMS Manually", "Test any Bank, Card, EMI or Mutual Fund SMS immediately", "PASTE", Color(0xFF8B5CF6), surface, borderCol, textMain, textMuted) { showPasteDialog = true }
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                OutlinedButton(onClick = onShareJson, modifier = Modifier.weight(1f)) { Text("Export JSON", fontSize = 12.sp) }
                                OutlinedButton(onClick = onShareCsv, modifier = Modifier.weight(1f)) { Text("Export CSV", fontSize = 12.sp) }
                            }
                            ActionCard("🚀", "App Update (v$appVer)", "Checks GitHub Releases and installs new APK inside the app", "CHECK", Color(0xFFF59E0B), surface, borderCol, textMain, textMuted) {
                                thread {
                                    val res = AppUpdater.checkForUpdate(this@MainActivity)
                                    runOnUiThread {
                                        res.onSuccess { info ->
                                            updateInfo = if (info.isNewer) info else null
                                            Toast.makeText(this@MainActivity, if (info.isNewer) "Update v${info.versionName} ready at top!" else "You're on latest v$appVer", Toast.LENGTH_SHORT).show()
                                        }.onFailure { Toast.makeText(this@MainActivity, "Check failed: ${it.message}", Toast.LENGTH_SHORT).show() }
                                    }
                                }
                            }
                        }
                    }

                    "Cloud" -> {
                        var urlInput by remember { mutableStateOf(sbCfg.url) }
                        var keyInput by remember { mutableStateOf(sbCfg.publishableKey) }
                        var emailInput by remember { mutableStateOf(sbCfg.email) }
                        var passInput by remember { mutableStateOf("") }
                        Column(
                            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).clip(RoundedCornerShape(16.dp)).background(surface).border(1.dp, borderCol, RoundedCornerShape(16.dp)).padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text("☁ Supabase Cloud Sync", fontSize = 17.sp, fontWeight = FontWeight.Bold, color = textMain)
                            Text(if (sbCfg.isSignedIn) "Connected as ${sbCfg.email}" else "Sign in once — every auto-captured SMS/UPI syncs live with the Web App!", fontSize = 12.sp, color = if (sbCfg.isSignedIn) Color(0xFF10B981) else textMuted)
                            OutlinedTextField(urlInput, { urlInput = it }, label = { Text("Project URL") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                            OutlinedTextField(keyInput, { keyInput = it }, label = { Text("Publishable Key (sb_publishable_...)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                            if (!sbCfg.isSignedIn) {
                                OutlinedTextField(emailInput, { emailInput = it }, label = { Text("Email") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                OutlinedTextField(passInput, { passInput = it }, label = { Text("Password") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                Button(
                                    modifier = Modifier.fillMaxWidth(),
                                    onClick = {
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
                                            Toast.makeText(this@MainActivity, e.message ?: "Invalid config", Toast.LENGTH_SHORT).show()
                                        }
                                    }
                                ) { Text("Sign In & Enable Auto-Sync") }
                            } else {
                                Button(
                                    modifier = Modifier.fillMaxWidth(),
                                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF10B981)),
                                    onClick = {
                                        thread {
                                            val res = SupabaseSync.pushTransactions(this@MainActivity)
                                            runOnUiThread {
                                                Toast.makeText(this@MainActivity, res.fold({ "Synced $it entries to Supabase!" }, { "Sync error: ${it.message}" }), Toast.LENGTH_SHORT).show()
                                            }
                                        }
                                    }
                                ) { Text("🔄 Sync Now to Cloud") }
                                OutlinedButton(
                                    modifier = Modifier.fillMaxWidth(),
                                    onClick = {
                                        SupabaseSync.signOut(this@MainActivity)
                                        sbCfg = SupabaseSync.loadConfig(this@MainActivity)
                                        Toast.makeText(this@MainActivity, "Signed out", Toast.LENGTH_SHORT).show()
                                    }
                                ) { Text("Sign Out") }
                            }
                        }
                    }
                }
            }
        }

        if (showPasteDialog) {
            var smsText by remember { mutableStateOf("") }
            AlertDialog(
                onDismissRequest = { showPasteDialog = false },
                title = { Text("Paste SMS to Auto-Record") },
                text = { OutlinedTextField(smsText, { smsText = it }, label = { Text("Bank / UPI / Card / EMI / MF SMS") }, modifier = Modifier.fillMaxWidth().height(120.dp)) },
                confirmButton = {
                    Button(onClick = {
                        val parsed = TransactionParser.parse(smsText, source = "sms")
                        if (parsed != null) {
                            TransactionStore.addIfUnique(this@MainActivity, parsed)
                            txns = TransactionStore.loadAll(this@MainActivity)
                            Toast.makeText(this@MainActivity, "Recorded: ${parsed.merchant} ${inr(parsed.amount)}", Toast.LENGTH_SHORT).show()
                            showPasteDialog = false
                        } else {
                            Toast.makeText(this@MainActivity, "No valid transaction found", Toast.LENGTH_SHORT).show()
                        }
                    }) { Text("Auto-Record") }
                },
                dismissButton = { TextButton(onClick = { showPasteDialog = false }) { Text("Cancel") } }
            )
        }
    }

    @Composable
    private fun IconChip(text: String, bg: Color, borderCol: Color, textColor: Color, onClick: () -> Unit) {
        Box(
            modifier = Modifier.size(36.dp).clip(RoundedCornerShape(10.dp)).background(bg).border(1.dp, borderCol, RoundedCornerShape(10.dp)).clickable(onClick = onClick),
            contentAlignment = Alignment.Center
        ) { Text(text, fontSize = 15.sp, color = textColor) }
    }

    @Composable
    private fun KpiTile(label: String, value: String, ico: String, accent: Color, bg: Color, borderCol: Color, muted: Color, modifier: Modifier) {
        Column(
            modifier = modifier.clip(RoundedCornerShape(15.dp)).background(bg).border(1.dp, borderCol, RoundedCornerShape(15.dp)).padding(13.dp)
        ) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(label, fontSize = 10.sp, fontWeight = FontWeight.Bold, color = muted)
                Box(modifier = Modifier.size(24.dp).clip(CircleShape).background(accent.copy(alpha = 0.16f)), contentAlignment = Alignment.Center) {
                    Text(ico, fontSize = 12.sp, color = accent)
                }
            }
            Spacer(Modifier.height(6.dp))
            Text(value, fontSize = 19.sp, fontWeight = FontWeight.ExtraBold, color = accent, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }

    @Composable
    private fun ActionCard(ico: String, title: String, sub: String, btnText: String, accent: Color, bg: Color, borderCol: Color, textMain: Color, textMuted: Color, onClick: () -> Unit) {
        Row(
            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(bg).border(1.dp, borderCol, RoundedCornerShape(14.dp)).padding(13.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Box(modifier = Modifier.size(38.dp).clip(RoundedCornerShape(11.dp)).background(accent.copy(alpha = 0.16f)), contentAlignment = Alignment.Center) {
                Text(ico, fontSize = 17.sp)
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(title, fontWeight = FontWeight.Bold, fontSize = 13.5.sp, color = textMain)
                Text(sub, fontSize = 11.sp, color = textMuted, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            OutlinedButton(onClick = onClick, contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)) {
                Text(btnText, fontSize = 10.5.sp, fontWeight = FontWeight.Bold, color = accent)
            }
        }
    }

    @Composable
    private fun TxnRow(tx: TxnRecord, bg: Color, borderCol: Color, textMain: Color, textMuted: Color, onDelete: () -> Unit) {
        val amtColor = when (tx.type) { "income" -> Color(0xFF10B981); "cc_payment" -> Color(0xFF06B6D4); else -> Color(0xFFEF4444) }
        val sign = when (tx.type) { "income" -> "+"; "cc_payment" -> "⇄"; else -> "-" }
        val modeCol = modeBadgeColor(tx.mode)
        Row(
            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(bg).border(1.dp, borderCol, RoundedCornerShape(14.dp)).padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(modifier = Modifier.size(40.dp).clip(CircleShape).background(modeCol.copy(alpha = 0.16f)), contentAlignment = Alignment.Center) {
                Text(categoryEmoji(tx.category, tx.type), fontSize = 17.sp)
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(tx.merchant, fontWeight = FontWeight.Bold, color = textMain, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text("${tx.date} • ${tx.mode} • ${tx.category}", color = textMuted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Column(horizontalAlignment = Alignment.End) {
                Text("$sign${inr(tx.amount)}", color = amtColor, fontWeight = FontWeight.ExtraBold, fontSize = 14.5.sp)
                Text("✕", color = textMuted, fontSize = 11.sp, modifier = Modifier.clickable(onClick = onDelete).padding(horizontal = 4.dp, vertical = 2.dp))
            }
        }
    }
}
