package mx.chiaplast.mantenimiento

import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

/** Los avisos que faltan por sonar. Cada uno sale de la lista al sonar o al atenderse: lo vencido que siga en ella no ha sonado. */
object ReminderScheduler {
    const val CHANNEL = "chiaplast_reminders"
    private const val PREFS = "chiaplast_native_reminders"
    private const val LATE_LIMIT = 24 * 60 * 60 * 1000L

    private fun list(context: Context): SharedPreferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private fun alarms(context: Context): AlarmManager = context.getSystemService(AlarmManager::class.java)
    private fun notifications(context: Context): NotificationManager = context.getSystemService(NotificationManager::class.java)

    fun canNotify(context: Context): Boolean = notifications(context).areNotificationsEnabled()
    fun channelOpen(context: Context): Boolean =
        notifications(context).getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE
    fun canBeExact(context: Context): Boolean = alarms(context).canScheduleExactAlarms()

    /** Sin el permiso de alarmas exactas se pone de todos modos: suena con retraso. */
    fun schedule(context: Context, item: JSONObject, atMillis: Long) {
        val id = item.getString("id")
        /* "v": hasta la 1.5.0 lo que ya había sonado se quedaba en la lista. Sin esta marca, lo vencido no se vuelve a avisar. */
        list(context).edit().putString(id, item.put("v", 2).toString()).apply()
        val pending = pendingIntent(context, id)
        if (canBeExact(context)) alarms(context).setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMillis, pending)
        else alarms(context).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMillis, pending)
    }

    fun cancel(context: Context, id: String) {
        alarms(context).cancel(pendingIntent(context, id))
        list(context).edit().remove(id).apply()
        /* Si ya había sonado y se atendió en otra parte, su notificación también se quita. */
        notifications(context).cancel(id.hashCode())
    }

    /** Saca un aviso de la lista para enseñarlo; null si ya no estaba. */
    fun take(context: Context, id: String): JSONObject? {
        val raw = list(context).getString(id, null) ?: return null
        list(context).edit().remove(id).apply()
        return try { JSONObject(raw) } catch (_: Exception) { null }
    }

    fun show(context: Context, id: String, item: JSONObject) {
        var title = item.optString("title").ifBlank { "Recordatorio de mantenimiento" }
        /* La tablet estuvo apagada y se encendió al día siguiente. */
        if (item.optString("when").take(10) != LocalDate.now().toString()) title = title.replaceFirst("Vence hoy · ", "Venció · ")
        val machine = item.optString("machine")
        val openApp = context.packageManager.getLaunchIntentForPackage(context.packageName)?.putExtra("open_reminder_id", id)
        val contentIntent = openApp?.let {
            PendingIntent.getActivity(context, id.hashCode(), it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }
        val text = if (machine.isBlank()) title else "$title · $machine"
        val notification = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setContentIntent(contentIntent)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .build()
        notifications(context).notify(id.hashCode(), notification)
    }

    /** Vuelve a poner lo que falta. Lo vencido que no alcanzó a sonar se avisa ahora si no tiene más de 24 horas; lo más viejo se quita. */
    fun rescheduleAll(context: Context) {
        val now = System.currentTimeMillis()
        list(context).all.toMap().forEach { (id, raw) ->
            try {
                val item = JSONObject(raw as String)
                val atMillis = LocalDateTime.parse(item.getString("when")).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
                if (atMillis > now) {
                    schedule(context, item, atMillis)
                } else {
                    alarms(context).cancel(pendingIntent(context, id))
                    if (take(context, id) != null && item.optInt("v") >= 2 && now - atMillis <= LATE_LIMIT) show(context, id, item)
                }
            } catch (_: Exception) { list(context).edit().remove(id).apply() }
        }
    }

    private fun pendingIntent(context: Context, id: String): PendingIntent = PendingIntent.getBroadcast(
        context, id.hashCode(), Intent(context, ReminderReceiver::class.java).putExtra("id", id),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
}
