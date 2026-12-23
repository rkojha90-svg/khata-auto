package com.khataauto.app.receiver

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import org.json.JSONArray

/** Shows bill and EMI reminders, and re-arms them after a phone restart. */
class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            schedule(context, prefs(context).getString("items", "[]") ?: "[]")
            return
        }
        val title = intent.getStringExtra("title") ?: return
        val manager = context.getSystemService(NotificationManager::class.java)
        if (android.os.Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(NotificationChannel("due", "Due reminders", NotificationManager.IMPORTANCE_DEFAULT))
        }
        val open = context.packageManager.getLaunchIntentForPackage(context.packageName)
        val note = NotificationCompat.Builder(context, "due")
            .setSmallIcon(context.applicationInfo.icon)
            .setContentTitle(title)
            .setContentText(intent.getStringExtra("text"))
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setContentIntent(PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE))
            .setAutoCancel(true)
            .build()
        runCatching { manager.notify(intent.getIntExtra("id", 0), note) }
    }

    companion object {
        private const val MAX = 60

        private fun prefs(context: Context) = context.getSharedPreferences("khataauto_due", Context.MODE_PRIVATE)

        /** Replaces all reminders with the given list of {at, title, text}. */
        fun schedule(context: Context, json: String) {
            prefs(context).edit().putString("items", json).apply()
            val alarms = context.getSystemService(AlarmManager::class.java)
            val items = runCatching { JSONArray(json) }.getOrDefault(JSONArray())
            for (i in 0 until MAX) {
                val item = items.optJSONObject(i)
                val intent = Intent(context, ReminderReceiver::class.java).setAction("com.khataauto.app.DUE")
                if (item != null) intent.putExtra("id", i).putExtra("title", item.optString("title")).putExtra("text", item.optString("text"))
                val pending = PendingIntent.getBroadcast(context, i, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
                alarms.cancel(pending)
                if (item != null && item.optLong("at") > System.currentTimeMillis()) {
                    alarms.set(AlarmManager.RTC_WAKEUP, item.optLong("at"), pending)
                }
            }
        }
    }
}
