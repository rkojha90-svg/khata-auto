package com.khataauto.app.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

/**
 * Zero-dependency Supabase Auth + REST Sync client for Android.
 * Accepts ONLY Publishable keys (sb_publishable_...) or legacy anon keys — never secret/service_role keys.
 * Sends publishable key strictly in `apikey` header and user JWT in `Authorization: Bearer`.
 */
object SupabaseSync {
    private const val PREFS = "khataauto_sb_prefs"
    private const val K_URL = "sb_url"
    private const val K_KEY = "sb_key"
    private const val K_TOKEN = "sb_access_token"
    private const val K_EMAIL = "sb_email"
    private const val K_USER_ID = "sb_user_id"
    private const val DEFAULT_URL = "https://cbgasdkqovsbqutojwoz.supabase.co"
    private const val DEFAULT_PUBLISHABLE_KEY = "sb_publishable_B563bY8VkkrTj2zqUlb52A_HQDS3e97"

    data class Config(val url: String, val publishableKey: String, val email: String, val isSignedIn: Boolean)

    fun loadConfig(context: Context): Config {
        val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val token = p.getString(K_TOKEN, "").orEmpty()
        return Config(
            url = p.getString(K_URL, "").orEmpty().ifBlank { DEFAULT_URL },
            publishableKey = p.getString(K_KEY, "").orEmpty().ifBlank { DEFAULT_PUBLISHABLE_KEY },
            email = p.getString(K_EMAIL, "").orEmpty(),
            isSignedIn = token.isNotBlank()
        )
    }

    fun saveConfig(context: Context, url: String, key: String) {
        val cleanUrl = url.trim().trimEnd('/')
        val cleanKey = key.trim()
        require(!cleanKey.startsWith("sb_secret_", ignoreCase = true)) {
            "Secret key is not allowed in the mobile app. Use Publishable key (sb_publishable_...)."
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString(K_URL, cleanUrl)
            .putString(K_KEY, cleanKey)
            .apply()
    }

    fun signOut(context: Context) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .remove(K_TOKEN)
            .remove("sb_refresh_token")
            .remove(K_USER_ID)
            .remove(K_EMAIL)
            .apply()
    }

    /** Blocking network call — invoke from a background thread / coroutine Dispatchers.IO */
    fun signIn(context: Context, email: String, password: String): Result<String> = runCatching {
        val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val baseUrl = p.getString(K_URL, "").orEmpty().trimEnd('/')
        val apiKey = p.getString(K_KEY, "").orEmpty()
        require(baseUrl.isNotBlank() && apiKey.isNotBlank()) { "Set Supabase URL and Publishable Key first" }

        val body = JSONObject().put("email", email.trim()).put("password", password).toString()
        val resp = request("POST", "$baseUrl/auth/v1/token?grant_type=password", apiKey, null, body)
        val json = JSONObject(resp)
        val token = json.getString("access_token")
        val userObj = json.getJSONObject("user")
        val userId = userObj.getString("id")
        val userEmail = userObj.optString("email", email.trim())

        p.edit()
            .putString(K_TOKEN, token)
            .putString("sb_refresh_token", json.optString("refresh_token"))
            .putString(K_USER_ID, userId)
            .putString(K_EMAIL, userEmail)
            .apply()
        userEmail
    }

    /** Pushes all locally captured SMS/notification transactions to public.khata_transactions (ignores duplicates). */
    fun pushTransactions(context: Context): Result<Int> = runCatching {
        val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val baseUrl = p.getString(K_URL, "").orEmpty().trimEnd('/')
        val apiKey = p.getString(K_KEY, "").orEmpty()
        var token = p.getString(K_TOKEN, "").orEmpty()
        // Access tokens expire in about an hour, so renew before pushing
        val refresh = p.getString("sb_refresh_token", "").orEmpty()
        if (refresh.isNotBlank()) runCatching {
            val j = JSONObject(request("POST", "$baseUrl/auth/v1/token?grant_type=refresh_token", apiKey, null,
                JSONObject().put("refresh_token", refresh).toString()))
            token = j.getString("access_token")
            p.edit().putString(K_TOKEN, token).putString("sb_refresh_token", j.optString("refresh_token", refresh)).apply()
        }
        val userId = p.getString(K_USER_ID, "").orEmpty()
        require(baseUrl.isNotBlank() && apiKey.isNotBlank() && token.isNotBlank() && userId.isNotBlank()) {
            "Sign in to Supabase first"
        }

        val all = TransactionStore.loadAll(context)
        if (all.isEmpty()) return@runCatching 0

        val arr = JSONArray()
        for (tx in all) {
            arr.put(JSONObject().apply {
                put("id", tx.id)
                put("user_id", userId)
                put("date", tx.date)
                put("time", tx.time)
                put("type", tx.type)
                put("amount", tx.amount)
                put("mode", tx.mode)
                put("category", tx.category)
                put("merchant", tx.merchant)
                put("bank", tx.bank)
                put("account_last4", tx.accountLast4)
                put("ref", tx.ref)
                put("source", tx.source)
                put("signature", tx.signature)
                put("raw_text", tx.rawText.take(280))
                if (tx.createdAt.isNotBlank()) put("created_at", tx.createdAt)
            })
        }

        request(
            method = "POST",
            urlStr = "$baseUrl/rest/v1/khata_transactions?on_conflict=user_id,signature",
            apiKey = apiKey,
            bearerToken = token,
            body = arr.toString(),
            extraHeaders = mapOf("Prefer" to "resolution=ignore-duplicates,return=minimal")
        )
        all.size
    }

    private fun request(
        method: String,
        urlStr: String,
        apiKey: String,
        bearerToken: String?,
        body: String?,
        extraHeaders: Map<String, String> = emptyMap()
    ): String {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 15_000
            readTimeout = 15_000
            setRequestProperty("apikey", apiKey)
            setRequestProperty("Content-Type", "application/json")
            if (!bearerToken.isNullOrBlank()) {
                setRequestProperty("Authorization", "Bearer $bearerToken")
            }
            extraHeaders.forEach { (k, v) -> setRequestProperty(k, v) }
            if (body != null) {
                doOutput = true
                OutputStreamWriter(outputStream, Charsets.UTF_8).use { it.write(body) }
            }
        }
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
        conn.disconnect()
        if (code !in 200..299) {
            throw IllegalStateException("HTTP $code: ${text.take(200)}")
        }
        return text
    }
}
