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
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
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
                    primary = Color(0xFF3B82F6),
                    secondary = Color(0xFF10B981),
                    tertiary = Color(0xFF06B6D4)
                )
            } else {
                lightColorScheme(
                    background = Color(0xFFF3F6FB),
                    surface = Color(0xFFFFFFFF),
                    primary = Color(0xFF2563EB),
                    secondary = Color(0xFF059669),
                    tertiary = Color(0xFF0891B2)
                )
            }
            MaterialTheme(colorScheme = scheme) {
                KhataAutoScreen(
                    isDark = isDark,
                    onToggleTheme = { isDark = !isDark },
                    onOpenNotifAccess = {
                        startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                    },
                    onScanInbox = { scanPastSms(days = 30) },
                    onShareExport = { shareJsonExport() }
                )
            }
        }
    }

    private fun scanPastSms(days: Int): Int {
        val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED
        if (!granted) {
            Toast.makeText(this, "Please grant SMS permission first", Toast.LENGTH_SHORT).show()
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

    private fun shareJsonExport() {
        val json = TransactionStore.exportJson(this)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, "khataauto-export.json")
            putExtra(Intent.EXTRA_TEXT, json)
        }
        startActivity(Intent.createChooser(intent, "Share KhataAuto JSON to Web App"))
    }

    @Composable
    private fun KhataAutoScreen(
        isDark: Boolean,
        onToggleTheme: () -> Unit,
        onOpenNotifAccess: () -> Unit,
        onScanInbox: () -> Int,
        onShareExport: () -> Unit
    ) {
        var txns by remember { mutableStateOf(TransactionStore.loadAll(this)) }
        var sbCfg by remember { mutableStateOf(SupabaseSync.loadConfig(this)) }
        var showCloudDialog by remember { mutableStateOf(false) }
        var showPasteDialog by remember { mutableStateOf(false) }
        var activeFilter by remember { mutableStateOf("All") }
        var updateInfo by remember { mutableStateOf<AppUpdater.UpdateInfo?>(null) }
        var updateProgress by remember { mutableStateOf<Int?>(null) }
        val appVer = remember { AppUpdater.currentVersionName(this) }

        // Auto-check GitHub Releases once on app launch
        LaunchedEffect(Unit) {
            thread {
                AppUpdater.checkForUpdate(this@MainActivity).onSuccess { info ->
                    if (info.isNewer) {
                        runOnUiThread { updateInfo = info }
                    }
                }
            }
        }
        val permLauncher = rememberLauncherForActivityResult(
            ActivityResultContracts.RequestMultiplePermissions()
        ) {
            Toast.makeText(this, "SMS permissions updated!", Toast.LENGTH_SHORT).show()
        }

        val totalIncome = txns.filter { it.type == "income" }.sumOf { it.amount }
        val totalExpense = txns.filter { it.type == "expense" }.sumOf { it.amount }
        val totalLoanEmi = txns.filter { it.category == "Loan & EMI" && it.type == "expense" }.sumOf { it.amount }
        val totalInvested = txns.filter { it.category == "Mutual Fund & Stocks" || it.category == "Gold & Silver" }.sumOf { it.amount }
        val cardText = if (isDark) Color(0xFFF8FAFC) else Color(0xFF0F172A)
        val mutedText = if (isDark) Color(0xFF94A3B8) else Color(0xFF475569)
        val cardBg = if (isDark) Color(0xFF151B27) else Color.White

        // CIBIL-style estimated financial health score (300-900)
        val savingsPct = if (totalIncome > 0) ((totalIncome - totalExpense) / totalIncome) * 100.0 else if (totalExpense == 0.0) 50.0 else 0.0
        val savingsScore = when { savingsPct >= 35 -> 95; savingsPct >= 25 -> 85; savingsPct >= 15 -> 72; savingsPct >= 0 -> 48; else -> 22 }
        val dtiPct = if (totalIncome > 0) (totalLoanEmi / totalIncome) * 100.0 else 0.0
        val dtiScore = when { totalLoanEmi == 0.0 -> 92; dtiPct <= 25 -> 86; dtiPct <= 40 -> 72; dtiPct <= 55 -> 50; else -> 28 }
        val invScore = when { totalInvested >= 50000 -> 92; totalInvested >= 10000 -> 78; totalInvested > 0 -> 65; else -> 42 }
        val aiScore = (300 + (((savingsScore * 0.40) + (dtiScore * 0.35) + (invScore * 0.25)) / 100.0 * 600)).toInt().coerceIn(300, 900)
        val (gradeLabel, gradeColor) = when {
            aiScore >= 780 -> "EXCELLENT" to Color(0xFF10B981)
            aiScore >= 720 -> "VERY GOOD" to Color(0xFF22D3EE)
            aiScore >= 650 -> "GOOD" to Color(0xFF6366F1)
            aiScore >= 550 -> "FAIR" to Color(0xFFF59E0B)
            else -> "NEEDS WORK" to Color(0xFFF43F5E)
        }

        Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            Column(modifier = Modifier.padding(16.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("KhataAuto v$appVer", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = cardText)
                        Text("SMS • UPI • Cards • EMI • MF/Gold • AI Score", fontSize = 11.sp, color = mutedText)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        OutlinedButton(
                            onClick = {
                                thread {
                                    val res = AppUpdater.checkForUpdate(this@MainActivity)
                                    runOnUiThread {
                                        res.onSuccess { info ->
                                            updateInfo = if (info.isNewer) info else null
                                            val msg = if (info.isNewer) "Update v${info.versionName} available!" else "You are on latest v$appVer"
                                            Toast.makeText(this@MainActivity, msg, Toast.LENGTH_SHORT).show()
                                        }.onFailure { err ->
                                            Toast.makeText(this@MainActivity, "Update check failed: ${err.message}", Toast.LENGTH_SHORT).show()
                                        }
                                    }
                                }
                            },
                            contentPadding = PaddingValues(horizontal = 9.dp, vertical = 4.dp)
                        ) { Text("⟳", fontSize = 13.sp) }
                        OutlinedButton(onClick = onToggleTheme, contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)) {
                            Text(if (isDark) "☀️" else "🌙", fontSize = 12.sp)
                        }
                    }
                }

                // In-App Update Available Banner
                updateInfo?.let { info ->
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth().background(Color(0xFF10B981).copy(alpha = 0.2f), RoundedCornerShape(12.dp)).padding(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("🚀 Update v${info.versionName} Ready!", color = cardText, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text(
                                if (updateProgress != null) "Downloading... ${updateProgress}%" else "Tap to download & install in-place",
                                color = mutedText,
                                fontSize = 11.sp
                            )
                        }
                        Button(
                            enabled = updateProgress == null,
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF10B981)),
                            onClick = {
                                updateProgress = 0
                                thread {
                                    val dl = AppUpdater.downloadApk(this@MainActivity, info.apkUrl) { pct ->
                                        runOnUiThread { updateProgress = pct }
                                    }
                                    runOnUiThread {
                                        updateProgress = null
                                        dl.onSuccess { file ->
                                            val started = AppUpdater.installApk(this@MainActivity, file)
                                            if (!started) {
                                                Toast.makeText(this@MainActivity, "Allow 'Install unknown apps', then tap Update again", Toast.LENGTH_LONG).show()
                                            }
                                        }.onFailure { err ->
                                            Toast.makeText(this@MainActivity, "Download error: ${err.message}", Toast.LENGTH_LONG).show()
                                        }
                                    }
                                }
                            },
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                        ) { Text(if (updateProgress != null) "${updateProgress}%" else "Update Now", fontSize = 11.sp) }
                    }
                }

                Spacer(Modifier.height(10.dp))

                // Glossy AI Financial Scorecard banner (CIBIL-style 300-900 estimate)
                Row(
                    modifier = Modifier.fillMaxWidth().background(cardBg, RoundedCornerShape(14.dp)).padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("AI Financial Score (Est.)", fontSize = 11.sp, color = mutedText)
                        Text("CIBIL-style • Not official CIBIL", fontSize = 10.sp, color = mutedText)
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text("$aiScore / 900", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = gradeColor)
                        Text(gradeLabel, fontSize = 10.sp, fontWeight = FontWeight.Bold, color = gradeColor)
                    }
                }

                Spacer(Modifier.height(10.dp))

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StatCard("Income", "₹${String.format(Locale.US, "%,.0f", totalIncome)}", Color(0xFF10B981), cardBg, mutedText, Modifier.weight(1f))
                    StatCard("Expense", "₹${String.format(Locale.US, "%,.0f", totalExpense)}", Color(0xFFF43F5E), cardBg, mutedText, Modifier.weight(1f))
                    StatCard("Loan/EMI", "₹${String.format(Locale.US, "%,.0f", totalLoanEmi)}", Color(0xFFF59E0B), cardBg, mutedText, Modifier.weight(1f))
                }

                Spacer(Modifier.height(12.dp))

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = { permLauncher.launch(arrayOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS)) },
                        modifier = Modifier.weight(1f)
                    ) { Text("Allow SMS", fontSize = 12.sp) }
                    OutlinedButton(onClick = onOpenNotifAccess, modifier = Modifier.weight(1f)) {
                        Text("Allow Notifs", fontSize = 12.sp)
                    }
                }

                Spacer(Modifier.height(8.dp))

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = {
                            val added = onScanInbox()
                            txns = TransactionStore.loadAll(this@MainActivity)
                            Toast.makeText(this@MainActivity, "Scanned 30d SMS: +$added new", Toast.LENGTH_SHORT).show()
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF10B981)),
                        modifier = Modifier.weight(1f)
                    ) { Text("Scan 30d SMS", fontSize = 12.sp) }

                    OutlinedButton(onClick = onShareExport, modifier = Modifier.weight(1f)) {
                        Text("Export JSON", fontSize = 12.sp)
                    }
                }

                Spacer(Modifier.height(8.dp))

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = { showCloudDialog = true },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(if (sbCfg.isSignedIn) "Cloud: ${sbCfg.email.take(12)}" else "Setup Cloud Sync", fontSize = 12.sp)
                    }
                    if (sbCfg.isSignedIn) {
                        Button(
                            onClick = {
                                thread {
                                    val res = SupabaseSync.pushTransactions(this@MainActivity)
                                    runOnUiThread {
                                        val msg = res.fold(
                                            onSuccess = { "Synced $it entries to Supabase!" },
                                            onFailure = { "Sync error: ${it.message}" }
                                        )
                                        Toast.makeText(this@MainActivity, msg, Toast.LENGTH_SHORT).show()
                                    }
                                }
                            },
                            modifier = Modifier.weight(1f)
                        ) { Text("Sync Cloud", fontSize = 12.sp) }
                    }
                }

                if (showCloudDialog) {
                    var urlInput by remember { mutableStateOf(sbCfg.url) }
                    var keyInput by remember { mutableStateOf(sbCfg.publishableKey) }
                    var emailInput by remember { mutableStateOf(sbCfg.email) }
                    var passInput by remember { mutableStateOf("") }
                    AlertDialog(
                        onDismissRequest = { showCloudDialog = false },
                        title = { Text("Supabase Cloud Sync") },
                        text = {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(urlInput, { urlInput = it }, label = { Text("Project URL") }, singleLine = true)
                                OutlinedTextField(keyInput, { keyInput = it }, label = { Text("Publishable Key") }, singleLine = true)
                                OutlinedTextField(emailInput, { emailInput = it }, label = { Text("Email") }, singleLine = true)
                                OutlinedTextField(passInput, { passInput = it }, label = { Text("Password") }, singleLine = true)
                            }
                        },
                        confirmButton = {
                            Button(onClick = {
                                try {
                                    SupabaseSync.saveConfig(this@MainActivity, urlInput, keyInput)
                                    thread {
                                        val res = SupabaseSync.signIn(this@MainActivity, emailInput, passInput)
                                        runOnUiThread {
                                            sbCfg = SupabaseSync.loadConfig(this@MainActivity)
                                            showCloudDialog = false
                                            val msg = res.fold(
                                                onSuccess = { "Signed in as $it" },
                                                onFailure = { "Login failed: ${it.message}" }
                                            )
                                            Toast.makeText(this@MainActivity, msg, Toast.LENGTH_SHORT).show()
                                        }
                                    }
                                } catch (e: Exception) {
                                    Toast.makeText(this@MainActivity, e.message ?: "Invalid config", Toast.LENGTH_SHORT).show()
                                }
                            }) { Text("Sign In") }
                        },
                        dismissButton = {
                            TextButton(onClick = {
                                if (sbCfg.isSignedIn) {
                                    SupabaseSync.signOut(this@MainActivity)
                                    sbCfg = SupabaseSync.loadConfig(this@MainActivity)
                                }
                                showCloudDialog = false
                            }) { Text(if (sbCfg.isSignedIn) "Sign Out" else "Cancel") }
                        }
                    )
                }

                Spacer(Modifier.height(10.dp))
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    listOf("All", "Income", "Expense", "PhonePe", "GPay", "Card", "Loan/EMI").forEach { label ->
                        FilterChip(
                            selected = activeFilter == label,
                            onClick = { activeFilter = label },
                            label = { Text(label, fontSize = 11.sp) }
                        )
                    }
                    OutlinedButton(onClick = { showPasteDialog = true }, contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)) {
                        Text("+ Paste SMS", fontSize = 11.sp)
                    }
                    OutlinedButton(
                        onClick = {
                            val csv = TransactionStore.exportCsv(this@MainActivity)
                            startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
                                type = "text/plain"
                                putExtra(Intent.EXTRA_SUBJECT, "khataauto.csv")
                                putExtra(Intent.EXTRA_TEXT, csv)
                            }, "Export CSV"))
                        },
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                    ) { Text("CSV", fontSize = 11.sp) }
                }

                if (showPasteDialog) {
                    var smsText by remember { mutableStateOf("") }
                    AlertDialog(
                        onDismissRequest = { showPasteDialog = false },
                        title = { Text("Paste SMS to Auto-Record") },
                        text = {
                            OutlinedTextField(
                                value = smsText,
                                onValueChange = { smsText = it },
                                label = { Text("Bank / UPI / Card / EMI SMS") },
                                modifier = Modifier.fillMaxWidth().height(120.dp)
                            )
                        },
                        confirmButton = {
                            Button(onClick = {
                                val parsed = TransactionParser.parse(smsText, source = "sms")
                                if (parsed != null) {
                                    TransactionStore.addIfUnique(this@MainActivity, parsed)
                                    txns = TransactionStore.loadAll(this@MainActivity)
                                    Toast.makeText(this@MainActivity, "Recorded: ${parsed.merchant} ₹${parsed.amount}", Toast.LENGTH_SHORT).show()
                                    showPasteDialog = false
                                } else {
                                    Toast.makeText(this@MainActivity, "No valid transaction found in SMS", Toast.LENGTH_SHORT).show()
                                }
                            }) { Text("Auto-Record") }
                        },
                        dismissButton = {
                            TextButton(onClick = { showPasteDialog = false }) { Text("Cancel") }
                        }
                    )
                }

                val visibleTxns = remember(txns, activeFilter) {
                    when (activeFilter) {
                        "Income" -> txns.filter { it.type == "income" }
                        "Expense" -> txns.filter { it.type == "expense" }
                        "PhonePe" -> txns.filter { it.mode == "PhonePe" }
                        "GPay" -> txns.filter { it.mode == "Google Pay" }
                        "Card" -> txns.filter { it.mode.contains("Card", ignoreCase = true) }
                        "Loan/EMI" -> txns.filter { it.category == "Loan & EMI" }
                        else -> txns
                    }
                }

                Spacer(Modifier.height(10.dp))
                Text("Captured Transactions (${visibleTxns.size})", fontWeight = FontWeight.SemiBold, color = cardText)
                Spacer(Modifier.height(8.dp))

                if (visibleTxns.isEmpty()) {
                    Box(
                        modifier = Modifier.fillMaxWidth().background(cardBg, RoundedCornerShape(14.dp)).padding(24.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text("No matching transactions. Tap 'Scan 30d SMS' or '+ Paste SMS'.", color = mutedText, fontSize = 13.sp)
                    }
                } else {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(visibleTxns, key = { it.id }) { tx ->
                            val amtColor = when (tx.type) {
                                "income" -> Color(0xFF10B981)
                                "cc_payment" -> Color(0xFF38BDF8)
                                else -> Color(0xFFF43F5E)
                            }
                            val sign = if (tx.type == "income") "+" else if (tx.type == "cc_payment") "⇄" else "-"
                            Row(
                                modifier = Modifier.fillMaxWidth().background(cardBg, RoundedCornerShape(12.dp)).padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(tx.merchant, fontWeight = FontWeight.Bold, color = cardText, fontSize = 14.sp)
                                    Text("${tx.date} • ${tx.mode} • ${tx.category}", color = mutedText, fontSize = 11.sp)
                                }
                                Text("$sign₹${String.format(Locale.US, "%,.0f", tx.amount)}", color = amtColor, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    "✕",
                                    color = mutedText,
                                    fontSize = 14.sp,
                                    modifier = Modifier.clickable {
                                        TransactionStore.deleteById(this@MainActivity, tx.id)
                                        txns = TransactionStore.loadAll(this@MainActivity)
                                    }.padding(4.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    @Composable
    private fun StatCard(label: String, value: String, accent: Color, bg: Color, labelColor: Color, modifier: Modifier) {
        Column(modifier = modifier.background(bg, RoundedCornerShape(14.dp)).padding(12.dp)) {
            Text(label, fontSize = 11.sp, color = labelColor)
            Spacer(Modifier.height(4.dp))
            Text(value, fontSize = 18.sp, fontWeight = FontWeight.ExtraBold, color = accent)
        }
    }
}
