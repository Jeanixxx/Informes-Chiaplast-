package mx.chiaplast.mantenimiento

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getStringExtra("id") ?: return
        /* Si ya no está en la lista, ya sonó o se atendió: no suena dos veces. */
        val item = ReminderScheduler.take(context, id) ?: return
        ReminderScheduler.show(context, id, item)
    }
}
