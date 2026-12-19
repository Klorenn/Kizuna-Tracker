package com.kizunatracker.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;
import java.util.TimeZone;

/** Compact "how far along is today" widget. */
public class KizunaProgressWidgetProvider extends AppWidgetProvider {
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
