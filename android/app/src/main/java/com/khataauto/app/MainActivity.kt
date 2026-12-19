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
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import java.util.Locale
import kotlin.concurrent.thread

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(
                background = Color(0xFF0B1020),
                surface = Color(0xFF151E35),
                primary = Color(0xFF6366F1),
                secondary = Color(0xFF10B981)
            )) {
                KhataAutoScreen(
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
        onOpenNotifAccess: () -> Unit,
        onScanInbox: () -> Int,
        onShareExport: () -> Unit
    ) {
        var txns by remember { mutableStateOf(TransactionStore.loadAll(this)) }
        var sbCfg by remember { mutableStateOf(SupabaseSync.loadConfig(this)) }
        var showCloudDialog by remember { mutableStateOf(false) }
        val permLauncher = rememberLauncherForActivityResult(
            ActivityResultContracts.RequestMultiplePermissions()
        ) {
            Toast.makeText(this, "SMS permissions updated!", Toast.LENGTH_SHORT).show()
        }

        val totalIncome = txns.filter { it.type == "income" }.sumOf { it.amount }
        val totalExpense = txns.filter { it.type == "expense" }.sumOf { it.amount }
        val totalLoanEmi = txns.filter { it.category == "Loan & EMI" && it.type == "expense" }.sumOf { it.amount }

        Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text("KhataAuto Auto-Reader", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = Color.White)
                Text("SMS + PhonePe + GPay + Cards + Loan/EMI auto-capture", fontSize = 12.sp, color = Color(0xFF94A3B8))

                Spacer(Modifier.height(14.dp))

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StatCard("Income", "₹${String.format(Locale.US, "%,.0f", totalIncome)}", Color(0xFF10B981), Modifier.weight(1f))
                    StatCard("Expense", "₹${String.format(Locale.US, "%,.0f", totalExpense)}", Color(0xFFF43F5E), Modifier.weight(1f))
                    StatCard("Loan/EMI", "₹${String.format(Locale.US, "%,.0f", totalLoanEmi)}", Color(0xFFF59E0B), Modifier.weight(1f))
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

                Spacer(Modifier.height(14.dp))
                Text("Captured Transactions (${txns.size})", fontWeight = FontWeight.SemiBold, color = Color.White)
                Spacer(Modifier.height(8.dp))

                if (txns.isEmpty()) {
                    Box(
                        modifier = Modifier.fillMaxWidth().background(Color(0xFF151E35), RoundedCornerShape(14.dp)).padding(24.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text("Tap 'Allow SMS' & 'Scan 30d SMS' to auto-record transactions.", color = Color(0xFF94A3B8), fontSize = 13.sp)
                    }
                } else {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(txns, key = { it.id }) { tx ->
                            val amtColor = when (tx.type) {
                                "income" -> Color(0xFF10B981)
                                "cc_payment" -> Color(0xFF38BDF8)
                                else -> Color(0xFFF43F5E)
                            }
                            val sign = if (tx.type == "income") "+" else if (tx.type == "cc_payment") "⇄" else "-"
                            Row(
                                modifier = Modifier.fillMaxWidth().background(Color(0xFF151E35), RoundedCornerShape(12.dp)).padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(tx.merchant, fontWeight = FontWeight.Bold, color = Color.White, fontSize = 14.sp)
                                    Text("${tx.date} • ${tx.mode} • ${tx.category}", color = Color(0xFF94A3B8), fontSize = 11.sp)
                                }
                                Text("$sign₹${String.format(Locale.US, "%,.0f", tx.amount)}", color = amtColor, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                            }
                        }
                    }
                }
            }
        }
    }

    @Composable
    private fun StatCard(label: String, value: String, accent: Color, modifier: Modifier) {
        Column(modifier = modifier.background(Color(0xFF151E35), RoundedCornerShape(14.dp)).padding(14.dp)) {
            Text(label, fontSize = 11.sp, color = Color(0xFF94A3B8))
            Spacer(Modifier.height(4.dp))
            Text(value, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = accent)
        }
    }
}
