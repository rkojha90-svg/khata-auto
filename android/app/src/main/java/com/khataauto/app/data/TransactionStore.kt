package com.khataauto.app.data

import android.content.Context
import org.json.JSONArray

object TransactionStore {
    private const val PREFS_NAME = "khataauto_prefs"
    private const val KEY_TXNS = "transactions_json"

    fun loadAll(context: Context): List<TxnRecord> {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_TXNS, "[]") ?: "[]"
        return try {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    add(TxnRecord.fromJson(arr.getJSONObject(i)))
                }
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    @Synchronized
    fun addIfUnique(context: Context, record: TxnRecord): Boolean {
        val existing = loadAll(context).toMutableList()
        if (existing.any { it.signature == record.signature }) return false
        existing.add(0, record)
        saveAll(context, existing)
        return true
    }

    @Synchronized
    fun addBatch(context: Context, records: List<TxnRecord>): Int {
        val existing = loadAll(context).toMutableList()
        val sigs = existing.map { it.signature }.toMutableSet()
        var added = 0
        for (r in records) {
            if (sigs.add(r.signature)) {
                existing.add(r)
                added++
            }
        }
        existing.sortByDescending { "${it.date} ${it.time}" }
        saveAll(context, existing)
        return added
    }

    fun exportJson(context: Context): String {
        val arr = JSONArray()
        loadAll(context).forEach { arr.put(it.toJson()) }
        return arr.toString(2)
    }

    fun exportCsv(context: Context): String {
        fun esc(v: String) = "\"${v.replace("\"", "\"\"")}\""
        val header = "Date,Type,Amount,Mode,Category,Merchant,Bank,Last4,Ref,Source"
        val rows = loadAll(context).map { t ->
            listOf(t.date, t.type, t.amount.toString(), t.mode, t.category, t.merchant, t.bank, t.accountLast4, t.ref, t.source)
                .joinToString(",") { esc(it) }
        }
        return (listOf(header) + rows).joinToString("\n")
    }

    @Synchronized
    fun deleteById(context: Context, id: String) {
        val updated = loadAll(context).filterNot { it.id == id }
        saveAll(context, updated)
    }

    fun clearAll(context: Context) {
        saveAll(context, emptyList())
    }

    private fun saveAll(context: Context, list: List<TxnRecord>) {
        val arr = JSONArray()
        list.forEach { arr.put(it.toJson()) }
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_TXNS, arr.toString())
            .apply()
    }
}
