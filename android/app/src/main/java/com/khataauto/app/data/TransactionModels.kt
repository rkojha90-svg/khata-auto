package com.khataauto.app.data

import org.json.JSONObject

data class TxnRecord(
    val id: String,
    val date: String,
    val time: String,
    val type: String, // "income" | "expense" | "cc_payment"
    val amount: Double,
    val mode: String, // PhonePe, Google Pay, Paytm, Credit Card, Debit Card, UPI, Bank Transfer, ATM Cash
    val category: String,
    val merchant: String,
    val bank: String = "",
    val accountLast4: String = "",
    val ref: String = "",
    val source: String = "sms", // "sms" | "notification" | "inbox_scan"
    val signature: String,
    val rawText: String = "",
    val createdAt: String = ""
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("date", date)
        put("time", time)
        put("type", type)
        put("amount", amount)
        put("mode", mode)
        put("category", category)
        put("merchant", merchant)
        put("bank", bank)
        put("accountLast4", accountLast4)
        put("ref", ref)
        put("source", source)
        put("signature", signature)
        put("rawText", rawText)
        put("createdAt", createdAt)
    }

    companion object {
        fun fromJson(obj: JSONObject): TxnRecord = TxnRecord(
            id = obj.optString("id"),
            date = obj.optString("date"),
            time = obj.optString("time", "12:00"),
            type = obj.optString("type", "expense"),
            amount = obj.optDouble("amount", 0.0),
            mode = obj.optString("mode", "UPI"),
            category = obj.optString("category", "Other Expense"),
            merchant = obj.optString("merchant", "Unknown"),
            bank = obj.optString("bank", ""),
            accountLast4 = obj.optString("accountLast4", ""),
            ref = obj.optString("ref", ""),
            source = obj.optString("source", "sms"),
            signature = obj.optString("signature", ""),
            rawText = obj.optString("rawText", ""),
            createdAt = obj.optString("createdAt", "")
        )
    }
}
