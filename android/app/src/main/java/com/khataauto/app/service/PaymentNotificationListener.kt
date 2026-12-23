package com.khataauto.app.service

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.khataauto.app.data.SupabaseSync
import com.khataauto.app.data.TransactionStore
import com.khataauto.app.parser.TransactionParser
import kotlin.concurrent.thread

/**
 * Listens to PhonePe, Google Pay, Paytm, Amazon Pay, CRED and major Indian bank app notifications
 * so transactions are auto-recorded even when SMS is delayed.
 */
class PaymentNotificationListener : NotificationListenerService() {

    private val allowedPackages = setOf(
        "com.mobikwik_new",
        "com.freecharge.android",
        "com.kotak811mobilebankingapp.instantsavingsupiscanandpayrecharge",
        "com.bankofbaroda.mconnect",
        "com.Version1",
        "com.canarabank.mobility",
        "com.indusind.indie",
        "com.atombank.yesbank",
        "com.phonepe.app",
        "com.google.android.apps.nbu.paisa.user", // Google Pay
        "net.one97.paytm",
        "in.amazon.mShop.android.shopping",
        "com.dreamplug.androidapp", // CRED
        "com.csam.icici.bank.imobile",
        "com.snapwork.hdfc",
        "com.sbi.lotusintouch",
        "com.axis.mobile",
        "com.msf.kbank.mobile",
        "in.org.npci.upiapp", // BHIM
        "com.naviapp", // Navi UPI
        "money.super.payments", // super.money
        "com.slice.app", // Slice
        "money.jupiter", // Jupiter
        "com.epifi.paisa", // Fi Money
        "com.idfcfirstbank.optimus", // IDFC First
        "com.tatadigital.tcp", // Tata Neu
        "in.gokiwi.kiwitpap", // Kiwi
        "com.bajajfinserv.consumer", // Bajaj Finserv
        "com.whizdm.moneyview.loans", // MoneyView
        "com.kreditbee.android", // KreditBee
        "com.muthootfinance.muthoot", // Muthoot Finance
        "com.earlysalary.android", // Fibe / EarlySalary
        "com.nextbillion.groww", // Groww
        "com.zerodha.kite3", // Zerodha Kite
        "com.zerodha.coin", // Zerodha Coin
        "in.upstox.app", // Upstox
        "com.msf.angelmobile", // Angel One
        "in.indwealth", // INDmoney
        "com.jar.app" // Jar Gold
    )

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        val pkg = sbn.packageName ?: return
        if (!allowedPackages.contains(pkg)) return

        val extras = sbn.notification.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty()
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString().orEmpty()

        val combined = listOf(title, bigText.ifBlank { text }).filter { it.isNotBlank() }.joinToString(" - ")
        if (combined.isBlank()) return

        val hintSender = when (pkg) {
            "com.phonepe.app" -> "PhonePe"
            "com.google.android.apps.nbu.paisa.user" -> "Google Pay"
            "net.one97.paytm" -> "Paytm"
            "com.dreamplug.androidapp" -> "CRED"
            else -> ""
        }

        val parsed = TransactionParser.parse(
            rawText = combined,
            sender = hintSender,
            source = "notification",
            timestampMs = sbn.postTime
        )
        if (parsed != null) {
            val added = TransactionStore.addIfUnique(applicationContext, parsed)
            if (added && SupabaseSync.loadConfig(applicationContext).isSignedIn) {
                thread { SupabaseSync.pushTransactions(applicationContext) }
            }
        }
    }
}
