package com.kizunatracker.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import java.util.TimeZone;

/** The "Hoy" list widget. Other Kizuna widgets share the same cache, token and refresh. */
public class KizunaWidgetProvider extends AppWidgetProvider {
    static final String ACTION_REFRESH = "com.kizunatracker.widget.REFRESH";
    static final String ACTION_TOGGLE = "com.kizunatracker.widget.TOGGLE";
    static final String EXTRA_HABIT_ID = "habitId";

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_REFRESH.equals(action)) {
            WidgetSync.refresh(context, goAsync());
        } else if (ACTION_TOGGLE.equals(action)) {
            WidgetSync.toggle(context, intent.getStringExtra(EXTRA_HABIT_ID), goAsync());
        } else {
            super.onReceive(context, intent);
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        WidgetSync.refresh(context, goAsync());
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        WidgetSync.renderAll(context, new PayloadCache(context).load(new TokenStore(context).hasToken()));
    }

    @Override
    public void onEnabled(Context context) {
        RolloverScheduler.schedule(context, TimeZone.getDefault().getID());
    }

    @Override
    public void onDisabled(Context context) {
        WidgetSync.cancelRolloverIfIdle(context);
    }
}
