package com.khataauto.app.receiver

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import com.khataauto.app.data.TransactionStore
import com.khataauto.app.parser.TransactionParser

class SmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isNullOrEmpty()) return

        val sender = messages.first().displayOriginatingAddress ?: ""
        val body = messages.joinToString(separator = "") { it.displayMessageBody ?: "" }
        val ts = messages.first().timestampMillis

        val parsed = TransactionParser.parse(
            rawText = body,
            sender = sender,
            source = "sms",
            timestampMs = ts
        )
        if (parsed != null) {
            TransactionStore.addIfUnique(context.applicationContext, parsed)
        }
    }
}
